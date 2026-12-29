import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { campaignSessionSceneTownNpc } from "@/db/tabletop-location-schema";
import { campaignSessionEncounter, campaignSessionEncounterParticipant, campaignSessionSceneMember } from "@/db/tabletop-operations-schema";
import { normalizeSceneMemberOrder } from "@/features/tabletop-operations/scene-foundation";
import { assertNoActiveShopMembershipInTransaction } from "@/features/tabletop-operations/shop-visit-service";
import type { Tx as TabletopTransaction } from "@/features/tabletop-session/authority";

async function normalizePersistedMemberOrder(
  tx: TabletopTransaction,
  sceneId: number,
): Promise<void> {
  const rows = await tx
    .select({ characterId: campaignSessionSceneMember.characterId, sortOrder: campaignSessionSceneMember.sortOrder })
    .from(campaignSessionSceneMember)
    .where(eq(campaignSessionSceneMember.sceneId, sceneId));
  for (const entry of normalizeSceneMemberOrder(rows)) {
    await tx
      .update(campaignSessionSceneMember)
      .set({ sortOrder: entry.sortOrder, updatedAt: new Date() })
      .where(and(
        eq(campaignSessionSceneMember.sceneId, sceneId),
        eq(campaignSessionSceneMember.characterId, entry.characterId),
      ));
  }
}

export async function withdraw(tx: TabletopTransaction, locked:{sessionId:number;campaignId:number}, sceneId:number, characterId:number){
    const [encounterUse] = await tx
      .select({ encounterId: campaignSessionEncounterParticipant.encounterId })
      .from(campaignSessionEncounterParticipant)
      .innerJoin(campaignSessionEncounter, and(
        eq(campaignSessionEncounter.id, campaignSessionEncounterParticipant.encounterId),
        eq(campaignSessionEncounter.sceneId, sceneId),
        eq(campaignSessionEncounter.sessionId, locked.sessionId),
        eq(campaignSessionEncounter.campaignId, locked.campaignId),
      ))
      .where(and(
        eq(campaignSessionEncounterParticipant.sceneId, sceneId),
        eq(campaignSessionEncounterParticipant.characterId, characterId),
        inArray(campaignSessionEncounter.status, ["planned", "active"]),
      ))
      .limit(1);
    if (encounterUse) {
      throw new Error("This Scene member is still used by a planned or active Encounter. Remove or resolve that Encounter participation first.");
    }
    const [locationUse] = await tx.select({ townId: campaignSessionSceneTownNpc.townId })
      .from(campaignSessionSceneTownNpc)
      .where(and(
        eq(campaignSessionSceneTownNpc.sceneId, sceneId),
        eq(campaignSessionSceneTownNpc.npcCharacterId, characterId),
        eq(campaignSessionSceneTownNpc.included, true),
      ))
      .limit(1);
    if (locationUse) {
      throw new Error("This NPC is included by a Town placement. Exclude or detach that Town content before removing the Scene member.");
    }
    await assertNoActiveShopMembershipInTransaction(tx, characterId);
    const removed = await tx
      .delete(campaignSessionSceneMember)
      .where(and(
        eq(campaignSessionSceneMember.sceneId, sceneId),
        eq(campaignSessionSceneMember.characterId, characterId),
      ))
      .returning({ characterId: campaignSessionSceneMember.characterId });
    if (!removed.length) throw new Error("That Character or NPC is not in this Scene.");
    await normalizePersistedMemberOrder(tx, sceneId);
}
