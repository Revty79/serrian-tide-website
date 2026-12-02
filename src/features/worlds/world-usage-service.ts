import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { world } from "@/db/world-schema";
import { worldUsageChange, worldUsageGrant } from "@/db/world-usage-schema";
import { activeWorldSession, collaborationAvailable, databaseClock, editorTokenHash, worldActor, type WorldConnection, type WorldTransaction } from "./world-access-service";
import { worldRequestAuthority } from "./world-authorization-context";
import { readWorldCanon } from "./world-canon-state";
import { WorldError, worldUnavailable } from "./world-errors";
import { assertWorldSourceUse } from "./source-rights-store";
import { decideWorldUsage, usageGrantCommandSchema, type UsageGrantPage, type WorldUsageDecision } from "./world-usage";
import { isCampaignContinuityWorld } from "./world-continuity-state";

export async function worldUsageAvailable(connection: Pick<WorldConnection, "execute"> = db) {
  return !!(await connection.execute<{ available: boolean }>(sql`select to_regclass('public.world_usage_grant') is not null and to_regclass('public.world_usage_change') is not null available`)).rows[0]?.available;
}
export async function requireWorldUsageSchema(connection: WorldConnection) {
  if (!await worldUsageAvailable(connection)) throw new WorldError("World usage grants require migration 0168. Existing Worlds and acquired Campaign content are retained.", 503);
}
/** Request sessions are checked both before work and immediately before commit. */
export async function currentWorldUsageActor(connection: WorldConnection, userId: string, requireRequest = false) {
  const actor = await worldActor(userId, connection), authority = worldRequestAuthority();
  if (requireRequest && !authority || authority && (authority.review || !await activeWorldSession(connection, userId, authority.sessionId, await databaseClock(connection)))) throw new WorldError("Sign in again before changing World usage.", 401);
  return actor;
}
export async function assertWorldUsage(connection: WorldConnection, userId: string, worldId: string, options: { releaseId?: string; protectedContent?: boolean } = {}): Promise<WorldUsageDecision> {
  const actor = await currentWorldUsageActor(connection, userId);
  if (await isCampaignContinuityWorld(connection, worldId)) throw new WorldError("A Campaign continuity is private acquired content, not an independently redistributable original World. Its existing work is retained.", 403);
  const [parent] = await connection.select().from(world).where(eq(world.id, worldId));
  if (!parent) throw worldUnavailable();
  const canon = await collaborationAvailable(connection) ? await readWorldCanon(connection, worldId) : { isCanon: false, revision: 0 };
  const [grant] = await worldUsageAvailable(connection) ? await connection.select().from(worldUsageGrant).where(and(eq(worldUsageGrant.worldId, worldId), eq(worldUsageGrant.recipientId, userId))) : [];
  const decision = decideWorldUsage({ worldId, ownerId: parent.ownerId, actorId: userId, archived: !!parent.archivedAt, canManageCampaign: actor.canCreate, canon, grant, ...options });
  if (!decision) throw new WorldError("This World is not authorized for new Campaign use or source imports. Viewing or editing the original does not grant usage rights. Acquired Campaign work is retained.", 403);
  // A World grant never licenses its third-party content implicitly.
  await assertWorldSourceUse(connection, worldId, decision.source === "owner" ? ["display", "modify"] : ["display", "customer-access", "editable-data"], decision.source !== "owner");
  return decision;
}
async function usageOwner(connection: WorldConnection, userId: string, worldId: string, lock = false) {
  await currentWorldUsageActor(connection, userId, true);
  await requireWorldUsageSchema(connection);
  const query = connection.select().from(world).where(and(eq(world.id, worldId), eq(world.ownerId, userId)));
  const [parent] = await (lock ? query.for("update") : query);
  if (!parent) throw worldUnavailable();
  if (await isCampaignContinuityWorld(connection, worldId)) throw new WorldError("Campaign continuities cannot issue original World usage grants.", 403);
  return parent;
}
export async function worldUsageGrants(userId: string, worldId: string, offset = 0): Promise<UsageGrantPage> {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10000) throw new WorldError("Invalid usage history page.", 400);
  await usageOwner(db, userId, worldId);
  const rows = await db.select({ grant: worldUsageGrant, username: user.username, name: user.name }).from(worldUsageGrant).innerJoin(user, eq(user.id, worldUsageGrant.recipientId)).where(eq(worldUsageGrant.worldId, worldId)).orderBy(asc(worldUsageGrant.createdAt), asc(worldUsageGrant.id)).limit(51).offset(offset);
  return { grants: rows.slice(0, 50).map(({ grant, username, name }) => ({ id: grant.id, recipientId: grant.recipientId, username: username ?? "", name, state: grant.state as "active" | "revoked", revision: grant.revision, releaseIds: grant.releaseIds, protectedContent: grant.protectedContent, createdAt: grant.createdAt.toISOString(), updatedAt: grant.updatedAt.toISOString() })), hasMore: rows.length > 50, offset };
}
export async function worldUsageHistory(userId: string, worldId: string, offset = 0) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10000) throw new WorldError("Invalid usage history page.", 400);
  await usageOwner(db, userId, worldId);
  const rows = await db.select().from(worldUsageChange).where(eq(worldUsageChange.worldId, worldId)).orderBy(desc(worldUsageChange.createdAt), desc(worldUsageChange.id)).limit(51).offset(offset);
  return { events: rows.slice(0, 50), hasMore: rows.length > 50, offset };
}
export async function changeWorldUsageGrant(userId: string, worldId: string, input: unknown) {
  const command = usageGrantCommandSchema.parse(input), hash = editorTokenHash(JSON.stringify(command));
  return db.transaction(async tx => {
    const parent = await usageOwner(tx, userId, worldId, true);
    const [receipt] = await tx.select().from(worldUsageChange).where(and(eq(worldUsageChange.worldId, worldId), eq(worldUsageChange.actorId, userId), eq(worldUsageChange.requestId, command.requestId)));
    if (receipt) {
      if (receipt.inputHash !== hash) throw new WorldError("This request identity has different original usage details.", 409);
      return receipt.after;
    }
    const recent = await tx.execute<{ count: number }>(sql`select count(*)::integer count from world_usage_change where actor_id=${userId} and created_at>clock_timestamp()-interval '1 minute'`);
    if (recent.rows[0].count >= 30) throw new WorldError("Usage decisions are limited to 30 per minute. Retain this request and retry shortly.", 429);
    if (parent.archivedAt && command.state === "active") throw new WorldError("Restore the source World before granting new usage.", 409);
    // Exact registered usernames only; no account search or implicit self-grants.
    const [recipient] = await tx.select({ id: user.id }).from(user).where(eq(user.username, command.username.toLowerCase())).limit(1);
    if (!recipient || recipient.id === userId) throw new WorldError("Choose another registered account by its exact username.", 400);
    const [old] = await tx.select().from(worldUsageGrant).where(and(eq(worldUsageGrant.worldId, worldId), eq(worldUsageGrant.recipientId, recipient.id)));
    if ((old?.revision ?? 0) !== command.revision) throw new WorldError("This usage grant changed. Load its latest revision; the original request is retained.", 409);
    if (!old && command.state === "revoked") throw worldUnavailable();
    if (!old && (await tx.execute<{ count: number }>(sql`select count(*)::integer count from world_usage_grant where world_id=${worldId}`)).rows[0].count >= 200) throw new WorldError("This World supports 200 retained manual usage grants. Existing grants and history remain intact.", 409);
    if (command.state === "active") await assertWorldSourceUse(tx, worldId, ["display", "customer-access", "editable-data"], true);
    const now = await databaseClock(tx), values = { state: command.state, releaseIds: command.releaseIds, protectedContent: command.protectedContent, updatedAt: now, revision: command.revision + 1 };
    const [next] = old ? await tx.update(worldUsageGrant).set(values).where(eq(worldUsageGrant.id, old.id)).returning() : await tx.insert(worldUsageGrant).values({ ...values, id: randomUUID(), worldId, issuerId: userId, recipientId: recipient.id, source: "manual-owner" }).returning();
    await tx.insert(worldUsageChange).values({ id: randomUUID(), worldId, grantId: next.id, actorId: userId, requestId: command.requestId, inputHash: hash, note: command.note, before: old ?? null, after: next, createdAt: now });
    await currentWorldUsageActor(tx, userId, true);
    return next;
  });
}

/** Lock ordering: Campaign, then source Worlds, then grant/release rows. */
export async function lockWorldUsage(tx: WorldTransaction, userId: string, worldId: string, options: { releaseId?: string; protectedContent?: boolean } = {}) {
  await tx.select({ id: world.id }).from(world).where(eq(world.id, worldId)).for("update");
  return assertWorldUsage(tx, userId, worldId, options);
}
