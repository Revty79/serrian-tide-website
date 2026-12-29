"use server";
import { notifyGrantees } from "@/features/tabletop-multiplayer/audience";
import { liveAction } from "@/features/tabletop-multiplayer/intent";
import type { LiveIntent } from "@/features/tabletop-multiplayer/model";
import { assertNoncombatRollRequest } from "@/features/convergence/retirement";
import { assertNoncombatEncounterInTransaction, assertNoncombatStoredRollInTransaction } from "@/features/convergence/noncombat-service";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { campaign } from "@/db/campaign-schema";
import { campaignSession } from "@/db/tabletop-operations-schema";
import {
  readRollLedgerInTransaction,
  readRollWorkspaceInTransaction,
  correctRollInTransaction,
  recordRollRulingInTransaction,
  recordRollInTransaction,
  voidRollInTransaction,
  type AuthorizedRollActor,
  type RollLedgerFilters,
  type RollLedgerPage,
  type RollLedgerEntry,
  type RollWorkspaceView,
  type RollCorrectionRequest,
  type RollRulingRequest,
} from "@/features/tabletop-operations/roll-runtime-service";
import type { RollRecordRequest } from "@/features/tabletop-operations/roll-runtime";
import {
  recordGodWeaponGovernanceRollInTransaction,
  type GodWeaponGovernanceRollRequest,
} from "@/features/items/weapon-governance-management-service";
import { publishTabletopInvalidationInTransaction, rollAudience } from "@/features/tabletop-operations/tabletop-live-events";
import { requireGod } from "@/lib/server-access";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function refreshRolls(): void {
  revalidatePath("/heavens/tabletop");
  revalidatePath("/heavens");
}

async function getGodRollActor(
  tx: Transaction,
  sessionId: number,
  userId: string,
): Promise<AuthorizedRollActor> {
  if (!Number.isInteger(sessionId) || sessionId <= 0) throw new Error("Session is invalid.");
  const [context] = await tx.select({
    campaignId: campaignSession.campaignId,
    ownerUserId: campaign.createdByUserId,
  }).from(campaignSession)
    .innerJoin(campaign, eq(campaign.id, campaignSession.campaignId))
    .where(and(eq(campaignSession.id, sessionId), eq(campaign.createdByUserId, userId)))
    .limit(1);
  if (!context) throw new Error("Only the Campaign-owning G.O.D. may use this Session Roll Ledger.");
  return {
    userId,
    campaignId: context.campaignId,
    readAs: "god-owner",
    canRecordGodOnly: true,
    characterId: null,
  };
}

export async function getGodRollWorkspace(
  sessionId: number,
  selectedSceneId: number | null,
  selectedEncounterId: number | null,
): Promise<RollWorkspaceView> {
  const access = await requireGod();
  return db.transaction(async (tx) => {
    const actor = await getGodRollActor(tx, sessionId, access.user.id);
    return readRollWorkspaceInTransaction(tx, actor, sessionId, selectedSceneId, selectedEncounterId);
  });
}

export async function getGodRollHistory(
  sessionId: number,
  filters: RollLedgerFilters,
): Promise<RollLedgerPage> {
  const access = await requireGod();
  return db.transaction(async (tx) => {
    const actor = await getGodRollActor(tx, sessionId, access.user.id);
    return readRollLedgerInTransaction(tx, actor, sessionId, filters);
  });
}

export async function recordGodRoll(input: RollRecordRequest, intent: LiveIntent): Promise<RollLedgerEntry> {
  const access = await requireGod();
  assertNoncombatRollRequest(input);
  // Pre-rebuild clients have no stamp. Preserve the explicit retirement refusal
  // for a disguised combat request without entering the live writer.
  if (!intent && input.encounterId != null) {
    await db.transaction(async tx => {
      const actor = await getGodRollActor(tx, input.sessionId, access.user.id);
      await assertNoncombatEncounterInTransaction(tx, input.encounterId, { campaignId: actor.campaignId, sessionId: input.sessionId });
    });
    throw new Error("This table changed. Refresh before acting.");
  }
  const result = await db.transaction(async (tx) => liveAction(tx,intent,access.user.id,"god",{session:input.sessionId},"recordGodRoll",[input],async()=>{
    const actor = await getGodRollActor(tx, input.sessionId, access.user.id);
    await assertNoncombatEncounterInTransaction(tx, input.encounterId, { campaignId: actor.campaignId, sessionId: input.sessionId });
    const recorded = await recordRollInTransaction(tx, actor, input);
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: actor.campaignId,
      sessionId: input.sessionId,
      sceneId: recorded.sceneId,
      encounterId: recorded.encounterId,
      ...rollAudience(recorded),
      category: "roll",
    });
    return recorded;
  }));
  refreshRolls();
  return result;
}

export async function recordGodWeaponGovernanceRoll(
  input: GodWeaponGovernanceRollRequest, intent: LiveIntent,
): Promise<RollLedgerEntry> {
  const access = await requireGod();
  assertNoncombatRollRequest(input);
  const recorded = await db.transaction(async (tx) => liveAction(tx,intent,access.user.id,"god",{session:input.sessionId},"recordGodWeaponGovernanceRoll",[input],async()=>{
    const actor = await getGodRollActor(tx, input.sessionId, access.user.id);
    await assertNoncombatEncounterInTransaction(tx, input.encounterId, { campaignId: actor.campaignId, sessionId: input.sessionId });
    const created = await recordGodWeaponGovernanceRollInTransaction(tx, actor, input);
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: actor.campaignId,
      sessionId: input.sessionId,
      sceneId: created.sceneId,
      encounterId: created.encounterId,
      ...rollAudience(created),
      category: "roll",
    });
    return created;
  }));
  refreshRolls();
  return recorded;
}

export async function voidGodRoll(
  sessionId: number,
  rollId: number,
  reason: string, intent: LiveIntent,
): Promise<RollLedgerEntry> {
  const access = await requireGod();
  const result = await db.transaction(async (tx) => liveAction(tx,intent,access.user.id,"god",{session:sessionId},"voidGodRoll",[sessionId,rollId,reason],async()=>{
    const actor = await getGodRollActor(tx, sessionId, access.user.id);
    await assertNoncombatStoredRollInTransaction(tx, sessionId, rollId, actor.campaignId);
    await notifyGrantees(tx,sessionId,rollId,actor.campaignId);
    const voided = await voidRollInTransaction(tx, actor, sessionId, rollId, reason);
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: actor.campaignId,
      sessionId,
      sceneId: voided.sceneId,
      encounterId: voided.encounterId,
      ...rollAudience(voided),
      category: "roll",
    });
    return voided;
  }));
  refreshRolls();
  return result;
}

async function publishRollAmendment(
  intent:LiveIntent, operation:string, payload:unknown,
  sessionId: number,
  mutate: (tx: Transaction, actor: AuthorizedRollActor) => Promise<RollLedgerEntry>,
  rollId: number,
): Promise<RollLedgerEntry> {
  const access = await requireGod();
  const result = await db.transaction(tx=>liveAction(tx,intent,access.user.id,"god",{session:sessionId},operation,payload,async()=>{
    const actor = await getGodRollActor(tx, sessionId, access.user.id);
    await assertNoncombatStoredRollInTransaction(tx, sessionId, rollId, actor.campaignId);
    const amended = await mutate(tx, actor);
    await notifyGrantees(tx,sessionId,rollId,actor.campaignId);
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: actor.campaignId,
      sessionId,
      sceneId: amended.sceneId,
      encounterId: amended.encounterId,
      ...rollAudience(amended),
      category: "roll",
    });
    return amended;
  }));
  refreshRolls();
  return result;
}

export async function correctGodRoll(input: RollCorrectionRequest, intent:LiveIntent): Promise<RollLedgerEntry> {
  return publishRollAmendment(intent,"correct",input,input.sessionId, (tx, actor) => correctRollInTransaction(tx, actor, input), input.rollId);
}

export async function recordGodRollRuling(input: RollRulingRequest, intent:LiveIntent): Promise<RollLedgerEntry> {
  return publishRollAmendment(intent,"ruling",input,input.sessionId, (tx, actor) => recordRollRulingInTransaction(tx, actor, input), input.rollId);
}
