import { and, eq, sql } from "drizzle-orm";

import type { db } from "@/db";
import { campaignSession, campaignSessionRoster } from "@/db/tabletop-operations-schema";

export const TABLETOP_LIVE_CHANNEL = "serrian_tide_tabletop";
export const TABLETOP_INVALIDATION_CATEGORIES = [
  "hierarchy",
  "initiative",
  "action",
  "reaction",
  "roll",
  "called-check",
  "character-state",
  "shop-visit",
  "shop-commerce",
] as const;

export type TabletopInvalidationCategory = (typeof TABLETOP_INVALIDATION_CATEGORIES)[number];
export type TabletopInvalidation = {
  campaignId: number;
  sessionId: number;
  sceneId: number | null;
  encounterId: number | null;
  characterIds: number[];
  category: TabletopInvalidationCategory;
  audience?: "all" | "god-only";
};

type LiveEventTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function optionalPositiveId(value: unknown): number | null {
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : null;
}

export function parseTabletopInvalidation(value: unknown): TabletopInvalidation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const campaignId = optionalPositiveId(row.campaignId);
  const sessionId = optionalPositiveId(row.sessionId);
  const sceneId = row.sceneId === null ? null : optionalPositiveId(row.sceneId);
  const encounterId = row.encounterId === null ? null : optionalPositiveId(row.encounterId);
  // Only an intentional empty list can address the whole table.
  if (!Array.isArray(row.characterIds) || row.characterIds.some(id => optionalPositiveId(id) === null)) return null;
  const characterIds = [...new Set<number>(row.characterIds)];
  if (
    campaignId === null
    || sessionId === null
    || (row.sceneId !== null && sceneId === null)
    || (row.encounterId !== null && encounterId === null)
    || typeof row.category !== "string"
    || !TABLETOP_INVALIDATION_CATEGORIES.includes(row.category as TabletopInvalidationCategory)
    || (row.audience !== undefined && row.audience !== "all" && row.audience !== "god-only")
  ) return null;
  return {
    campaignId,
    sessionId,
    sceneId,
    encounterId,
    characterIds,
    category: row.category as TabletopInvalidationCategory,
    ...(row.audience === undefined ? {} : { audience: row.audience as "all" | "god-only" }),
  };
}

export function eventMatchesGodSubscription(event: TabletopInvalidation, campaignId: number): boolean {
  return event.campaignId === campaignId;
}

export function eventMatchesPlayerSubscription(
  event: TabletopInvalidation,
  subscription: { campaignId: number; encounterId: number | null; characterId: number },
): boolean {
  if (event.audience === "god-only") return false;
  if (event.campaignId !== subscription.campaignId) return false;
  if (
    subscription.encounterId !== null
    && event.encounterId !== null
    && event.encounterId !== subscription.encounterId
  ) return false;
  return event.characterIds.length === 0 || event.characterIds.includes(subscription.characterId);
}

/** PostgreSQL delivers pg_notify only when the caller-owned transaction commits. */
export async function publishTabletopInvalidationInTransaction(
  tx: LiveEventTransaction,
  input: TabletopInvalidation,
): Promise<void> {
  const event = parseTabletopInvalidation(input);
  if (!event) throw new Error("Tabletop live invalidation is invalid.");
  if (event.category === "shop-commerce" && event.sceneId !== null) {
    // All current visitors need the new stock, only the purchaser reads their receipt.
    const peers=await tx.execute(sql`select distinct m.character_id from campaign_session_scene_shop_visit_member m
      join campaign_session_scene_shop_visit v on v.id=m.visit_id
      where v.session_id=${event.sessionId} and v.scene_id=${event.sceneId} and v.status='active' and m.status='active'
      and exists(select 1 from campaign_session_scene_shop_visit_member buyer where buyer.visit_id=v.id
        and buyer.character_id=any(${sql.param(event.characterIds)}::int[]))`);
    event.characterIds=[...new Set([...event.characterIds,...peers.rows.map(row=>Number(row.character_id))])];
  }
  await tx.execute(sql`select pg_notify(${TABLETOP_LIVE_CHANNEL}, ${JSON.stringify(event)})`);
}

export async function publishCharacterStateInvalidationInTransaction(tx: LiveEventTransaction, characterId: number): Promise<void> {
  const sessions = await tx.select({ sessionId: campaignSession.id, campaignId: campaignSession.campaignId })
    .from(campaignSessionRoster)
    .innerJoin(campaignSession, and(eq(campaignSession.id, campaignSessionRoster.sessionId), eq(campaignSession.campaignId, campaignSessionRoster.campaignId)))
    .where(and(eq(campaignSessionRoster.characterId, characterId), eq(campaignSession.status, "active")));
  for (const session of sessions) {
    await publishTabletopInvalidationInTransaction(tx, { ...session, sceneId: null, encounterId: null, characterIds: [characterId], category: "character-state" });
  }
}

// The notification itself must not disclose a secret check, even to its subject.
export function rollAudience(roll: Pick<import("./roll-runtime-service").RollLedgerEntry, "visibility" | "rollerCharacterId" | "targetCharacterId">) {
  if (roll.visibility === "table") return { characterIds: [] };
  if (roll.visibility === "private" && roll.rollerCharacterId !== null) return { characterIds: [roll.rollerCharacterId] };
  return { audience: "god-only" as const, characterIds: [] };
}
