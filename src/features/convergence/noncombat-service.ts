import "server-only";
import {guardCharacter} from "@/features/tabletop-multiplayer/state";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import type { db } from "@/db";
import { campaignSessionEncounter, campaignSessionEncounterParticipant, campaignSessionSceneMember, campaignSessionRoll } from "@/db/tabletop-operations-schema";
import { assertNoncombatEncounterType, assertNoncombatRollRequest, combatComingSoonMessage } from "./retirement";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Scope = { campaignId: number; sessionId?: number };

/** Shared sheet/source-use boundary, including G.O.D. and multi-role callers. */
export async function assertNoActiveCombatCharacters(tx: Transaction, characterIds: readonly number[]): Promise<void> {
  for (const id of [...new Set(characterIds)].sort((a, b) => a - b)) {
    await guardCharacter(tx,id);
    const participants = tx.select({ id: campaignSessionEncounterParticipant.encounterId }).from(campaignSessionEncounterParticipant).where(eq(campaignSessionEncounterParticipant.characterId, id));
    const scenes = tx.select({ id: campaignSessionSceneMember.sceneId }).from(campaignSessionSceneMember).where(eq(campaignSessionSceneMember.characterId, id));
    const active = await tx.select({ id: campaignSessionEncounter.id }).from(campaignSessionEncounter).where(and(
      eq(campaignSessionEncounter.status, "active"), eq(campaignSessionEncounter.encounterType, "combat"),
      or(inArray(campaignSessionEncounter.id, participants), inArray(campaignSessionEncounter.sceneId, scenes)),
    )).orderBy(asc(campaignSessionEncounter.id)).for("update");
    if (active.length) throw new Error(combatComingSoonMessage);
  }
}

/** Call inside the existing authorized transaction; scope prevents foreign-ID inspection. */
export async function assertNoncombatEncounterInTransaction(tx: Transaction, encounterId: number | null | undefined, scope: Scope): Promise<void> {
  if (encounterId == null) return;
  if (!Number.isSafeInteger(encounterId) || encounterId < 1) throw new Error("Encounter is invalid.");
  const [row] = await tx.select({ encounterType: campaignSessionEncounter.encounterType }).from(campaignSessionEncounter).where(and(
    eq(campaignSessionEncounter.id, encounterId),
    eq(campaignSessionEncounter.campaignId, scope.campaignId),
    scope.sessionId === undefined ? undefined : eq(campaignSessionEncounter.sessionId, scope.sessionId),
  )).limit(1).for("update");
  if (!row) throw new Error("That Encounter is unavailable in this Session.");
  assertNoncombatEncounterType(row.encounterType);
}

export async function assertNoncombatStoredRollInTransaction(tx: Transaction, sessionId: number, rollId: number, campaignId: number): Promise<void> {
  const [row] = await tx.select({ purposeKind: campaignSessionRoll.purposeKind, pendingActionId: campaignSessionRoll.pendingActionId, reactionId: campaignSessionRoll.reactionId, encounterId: campaignSessionRoll.encounterId }).from(campaignSessionRoll).where(and(
    eq(campaignSessionRoll.id, rollId), eq(campaignSessionRoll.sessionId, sessionId), eq(campaignSessionRoll.campaignId, campaignId),
  )).limit(1);
  if (!row) throw new Error("That Roll is unavailable in this Session.");
  assertNoncombatRollRequest(row);
  await assertNoncombatEncounterInTransaction(tx, row.encounterId, { campaignId, sessionId });
}
