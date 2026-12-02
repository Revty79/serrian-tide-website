import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { world, worldTimeline } from "@/db/world-schema";
import { worldSourceBlob, worldSourceRecord, worldSourceRelease } from "@/db/world-continuity-schema";
import { assertWorldUsage, currentWorldUsageActor, lockWorldUsage } from "./world-usage-service";
import type { WorldTransaction } from "./world-access-service";
import { continuitySchemaAvailable } from "./world-continuity-state";
import { captureWorldDefinitionRows } from "./world-continuity-capture";
import { stableWorldJson, worldContentHash, type WorldSnapshotRow } from "./world-continuity-codec";
import { WorldError, worldUnavailable } from "./world-errors";
import { worldCanonStateSql } from "./world-canon-state";
import { TIMELINE_LIMIT } from "./branching-history";
import { sourceReleaseCommandSchema, type SourceReleaseChoice } from "./world-continuity";

export async function requireContinuitySchema(tx: WorldTransaction | typeof db) {
  if (!await continuitySchemaAvailable(tx)) throw new WorldError("Independent Campaign Worlds require migration 0169. Existing Worlds, associations and Campaign gameplay remain retained.", 503);
}
export async function createSourceReleaseInTransaction(tx: WorldTransaction, userId: string, input: unknown) {
  await requireContinuitySchema(tx); const command = sourceReleaseCommandSchema.parse(input), inputHash = worldContentHash(command);
  await currentWorldUsageActor(tx, userId, true);
  const decision = await lockWorldUsage(tx, userId, command.worldId, { protectedContent: command.scope === "protected" });
  if (decision.source !== "owner" && (decision.source !== "system-canon" || command.scope !== "ordinary" || !command.published)) throw new WorldError("Only the original owner can prepare private/protected source releases. Other accounts use deliberately published authorized releases.", 403);
  const [old] = await tx.select().from(worldSourceRelease).where(and(eq(worldSourceRelease.actorId, userId), eq(worldSourceRelease.requestId, command.requestId)));
  if (old) { if (old.inputHash !== inputHash) throw new WorldError("The original source-release request has different details.", 409); return old; }
  const recent = (await tx.execute<{ count: number }>(sql`select count(*)::integer count from world_source_release where actor_id=${userId} and created_at>clock_timestamp()-interval '1 hour'`)).rows[0].count;
  if (recent >= 30) throw new WorldError("Source preparation is limited to 30 releases per hour. Existing immutable baselines remain available.", 429);
  const [parent] = await tx.select().from(world).where(eq(world.id, command.worldId)), [timeline] = await tx.select().from(worldTimeline).where(and(eq(worldTimeline.worldId, command.worldId), eq(worldTimeline.id, command.timelineId)));
  if (!parent || !timeline || timeline.archivedAt) throw worldUnavailable();
  const rows = await captureWorldDefinitionRows(tx, command.worldId, timeline.id, command.scope === "protected");
  const counts: Record<string, number> = {};
  for (const family of new Set(rows.map(r => r.family))) counts[family] = new Set(rows.filter(r => r.family === family).map(r => r.unitKey)).size;
  const contentHash = worldContentHash(rows.map(r => ({ key: r.key, hash: r.hash, dependencies: r.dependencies, unitKey: r.unitKey }))), bytes = Buffer.byteLength(stableWorldJson(rows));
  const [release] = await tx.insert(worldSourceRelease).values({ id: randomUUID(), worldId: parent.id, timelineId: timeline.id, ownerId: parent.ownerId, actorId: userId, requestId: command.requestId, inputHash, name: parent.name, description: parent.description, timelineName: timeline.name, scope: command.scope, published: command.published, contentHash, recordCount: rows.length, bytes, counts }).returning();
  const blobs = [...new Map(rows.map(r => [r.hash, { hash: r.hash, payload: r.payload, bytes: Buffer.byteLength(stableWorldJson(r.payload)) }])).values()];
  for (let offset = 0; offset < blobs.length; offset += 100) await tx.insert(worldSourceBlob).values(blobs.slice(offset, offset + 100)).onConflictDoNothing();
  for (let offset = 0; offset < rows.length; offset += 100) await tx.insert(worldSourceRecord).values(rows.slice(offset, offset + 100).map(({ payload: _, ...row }) => { void _; return { ...row, releaseId: release.id }; }));
  await currentWorldUsageActor(tx, userId, true);
  const current = await assertWorldUsage(tx, userId, parent.id, { protectedContent: command.scope === "protected" });
  if (stableWorldJson(current) !== stableWorldJson(decision)) throw new WorldError("Source authority changed during preparation. No release was published.", 409);
  return release;
}
export async function createSourceRelease(userId: string, input: unknown) { return db.transaction(tx => createSourceReleaseInTransaction(tx, userId, input)); }
export async function authorizedSourceRelease(tx: WorldTransaction, userId: string, releaseId: string) {
  await requireContinuitySchema(tx);
  const [release] = await tx.select().from(worldSourceRelease).where(eq(worldSourceRelease.id, releaseId)); if (!release) throw worldUnavailable();
  const [timeline]=await tx.select({archivedAt:worldTimeline.archivedAt}).from(worldTimeline).where(and(eq(worldTimeline.id,release.timelineId),eq(worldTimeline.worldId,release.worldId)));
  if(!timeline||timeline.archivedAt)throw worldUnavailable();
  const authority = await assertWorldUsage(tx, userId, release.worldId, { releaseId: release.id, protectedContent: release.scope === "protected" });
  if (authority.publishedOnly && !release.published) throw worldUnavailable();
  return { release, authority };
}
export async function sourceReleaseRows(tx: WorldTransaction, releaseId: string): Promise<WorldSnapshotRow[]> {
  const [header] = await tx.select().from(worldSourceRelease).where(eq(worldSourceRelease.id, releaseId));
  if (!header || header.recordCount > 20000 || header.bytes > 33554432) throw worldUnavailable();
  const rows = await tx.select({ record: worldSourceRecord, payload: worldSourceBlob.payload }).from(worldSourceRecord).innerJoin(worldSourceBlob, eq(worldSourceBlob.hash, worldSourceRecord.hash)).where(eq(worldSourceRecord.releaseId, releaseId)).orderBy(worldSourceRecord.key).limit(20001);
  if (rows.length !== header.recordCount) throw new WorldError("This source baseline is incomplete. Retained Campaign work is unchanged.", 409);
  const result = rows.map(({ record: { releaseId: _, ...record }, payload }) => { void _; if (worldContentHash(payload) !== record.hash) throw new WorldError("This source payload failed its immutable hash check.", 409); return { ...record, payload }; });
  result.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  if (worldContentHash(result.map(r => ({ key: r.key, hash: r.hash, dependencies: r.dependencies, unitKey: r.unitKey }))) !== header.contentHash) throw new WorldError("This source manifest failed its immutable identity check.", 409);
  return result;
}
export async function sourceReleaseChoices(userId: string, input: { worldId?: string; offset?: number; search?: string } = {}): Promise<{ releases: SourceReleaseChoice[]; hasMore: boolean }> {
  const actor = await currentWorldUsageActor(db, userId); if (!actor.canCreate) throw worldUnavailable();
  if (!await continuitySchemaAvailable(db)) return { releases: [], hasMore: false };
  const query = z.object({ worldId: z.string().uuid().optional(), offset: z.number().int().min(0).max(10000).default(0), search: z.string().trim().max(160).default("") }).parse(input);
  const canon = worldCanonStateSql(sql`w.id`);
  const rows = (await db.execute<{ id: string; world_id: string; timeline_id: string; primary:boolean; name: string; timeline_name: string; owner_name: string; scope: "ordinary" | "protected"; content_hash: string; counts: Record<string, number>; created_at: Date }>(sql`
    select r.id,r.world_id,r.timeline_id,t.is_primary "primary",r.name,r.timeline_name,u.name owner_name,r.scope,r.content_hash,r.counts,r.created_at
    from world_source_release r join world w on w.id=r.world_id join world_timeline t on t.id=r.timeline_id and t.world_id=w.id join "user" u on u.id=r.owner_id
    left join world_usage_grant g on g.world_id=w.id and g.recipient_id=${userId} and g.state='active'
    where w.archived_at is null and t.archived_at is null and not exists(select 1 from world_campaign_continuity c where c.world_id=w.id)
      and (w.owner_id=${userId} or r.published and (((${canon}->>'isCanon')::boolean and r.scope='ordinary') or g.id is not null and (r.scope='ordinary' or g.protected_content) and (g.release_ids='[]'::jsonb or g.release_ids ? r.id)))
      ${query.worldId ? sql`and w.id=${query.worldId}` : sql``}
      ${query.search ? sql`and r.name ilike ${query.search.replace(/[\\%_]/g, "\\$&") + "%"} escape chr(92)` : sql``}
    order by r.created_at desc,r.id desc limit 51 offset ${query.offset}`)).rows;
  return { releases: rows.slice(0, 50).map(r => ({ id: r.id, worldId: r.world_id, timelineId: r.timeline_id, primary:r.primary, name: r.name, timelineName: r.timeline_name, ownerName: r.owner_name, scope: r.scope, hash: r.content_hash, counts: r.counts, createdAt: new Date(r.created_at).toISOString() })), hasMore: rows.length > 50 };
}
export async function sourceWorldChoices(userId: string, input: { worldId?: string; offset?: number; search?: string } = {}) {
  const actor = await currentWorldUsageActor(db, userId); if (!actor.canCreate) throw worldUnavailable();
  if (!await continuitySchemaAvailable(db)) return { sources: [], sourcesHaveMore: false };
  const query = z.object({ worldId: z.string().uuid().optional(), offset: z.number().int().min(0).max(10000).default(0), search: z.string().trim().max(160).default("") }).parse(input);
  const canon = worldCanonStateSql(sql`w.id`);
  const rows = (await db.execute<{ id: string; name: string; owner_name: string; owned: boolean; timeline_id: string; timeline_name: string }>(sql`select w.id,w.name,u.name owner_name,(w.owner_id=${userId}) owned,t.id timeline_id,t.name timeline_name from world w join "user" u on u.id=w.owner_id join world_timeline t on t.world_id=w.id and t.is_primary where w.archived_at is null and (w.owner_id=${userId} or (${canon}->>'isCanon')::boolean) and not exists(select 1 from world_campaign_continuity c where c.world_id=w.id) ${query.worldId ? sql`and w.id=${query.worldId}` : sql``} ${query.search ? sql`and w.name ilike ${query.search.replace(/[\\%_]/g, "\\$&") + "%"} escape chr(92)` : sql``} order by w.name,w.id limit 51 offset ${query.offset}`)).rows;
  return { sources: rows.slice(0, 50).map(r => ({ id: r.id, name: r.name, ownerName: r.owner_name, owned: r.owned, primaryTimelineId: r.timeline_id, primaryTimelineName: r.timeline_name })), sourcesHaveMore: rows.length > 50 };
}
export async function sourceTimelineChoices(userId:string,worldId:string){
  return db.transaction(async tx=>{
    await requireContinuitySchema(tx);
    const permission=await assertWorldUsage(tx,userId,worldId);
    if(permission.source!=="owner"&&permission.source!=="system-canon")return {timelines:[]};
    const rows=await tx.select({id:worldTimeline.id,name:worldTimeline.name}).from(worldTimeline).where(and(eq(worldTimeline.worldId,worldId),sql`${worldTimeline.archivedAt} is null`)).orderBy(sql`${worldTimeline.primary} desc`,worldTimeline.name,worldTimeline.id).limit(TIMELINE_LIMIT+1);
    if(rows.length>TIMELINE_LIMIT)throw new WorldError("This source exceeds the existing timeline selector allowance.",409);
    await assertWorldUsage(tx,userId,worldId);
    return {timelines:rows};
  });
}
