"use server";
import { requireCombatUnavailable } from "@/features/convergence/combat-retirement";
import { assertCombatWritableInTransaction } from "@/features/tabletop-operations/combat-freeze-service";

import { and, eq, sql } from "drizzle-orm";
import { isDeepStrictEqual } from "node:util";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { campaignSessionEncounterActionDeclaration } from "@/db/tabletop-operations-schema";
import { readCharacterEquipmentStateInTransaction } from "@/features/items/equipment-state-service";
import { resolveCharacterWeaponGovernanceInTransaction } from "@/features/items/character-weapon-governance-service";
import {
  commitActionDeclarationInTransaction,
  createActionDeclarationDraftInTransaction,
  lockActionDeclarationInTransaction,
} from "@/features/tabletop-operations/action-declaration-service";
import { parseActionDeclarationDraft } from "@/features/tabletop-operations/action-declaration";
import { applyRoutineCombatConsequencesInTransaction } from "@/features/tabletop-operations/action-effect-plan-service";
import {
  declareDefenseInterventionInTransaction,
  recordDeclaredAttackRollInTransaction,
  recordDeclaredResponseRollInTransaction,
  resolveDeclaredDefensesAfterResponseIfReadyInTransaction,
  resolveDeclaredDefensesIfReadyInTransaction,
} from "@/features/tabletop-operations/defense-intervention-service";
import {
  commitFirearmAttackTriggerInTransaction,
  declareFirearmAttackInTransaction,
  fireFirearmAttackInTransaction,
} from "@/features/tabletop-operations/firearm-attack-service";
import type { FirearmPartialLoadDisposition, FirearmPreparationOperation } from "@/features/tabletop-operations/firearm-readiness";
import { startFirearmPreparationInTransaction } from "@/features/tabletop-operations/firearm-readiness-service";
import {
  addPlayerCombatClarificationInTransaction,
  cancelPlayerCombatRulingRequestInTransaction,
  createPlayerCombatRulingRequestInTransaction,
  lockPlayerCombatContextInTransaction,
  readPlayerCombatRulingRequestsInTransaction,
} from "@/features/tabletop-operations/player-combat-ruling-service";
import type { CampaignSessionPlayerRulingRequestType } from "@/db/tabletop-operations-schema";
import { publishTabletopInvalidationInTransaction } from "@/features/tabletop-operations/tabletop-live-events";
import {
  holdParticipantInitiativeInTransaction,
  passParticipantInitiativeInTransaction,
} from "@/features/tabletop-operations/runtime-integration-service";
import type { RollMethod } from "@/features/tabletop-operations/roll-runtime";
import { requirePlayer } from "@/lib/server-access";
import { declareCombatMovementInTransaction, type CombatMovementCommand } from "@/features/tabletop-operations/combat-movement-service";

export async function declarePlayerCombatMovement(characterId: number, encounterId: number, command: Omit<CombatMovementCommand, "participantId">) {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", (tx, context, actor) =>
    declareCombatMovementInTransaction(tx, context, actor, { ...command, participantId: actor.characterId }));
}

type PlayerActor = { authority: "player"; userId: string; characterId: number };

function positiveId(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${label} is invalid.`);
  return value;
}

function participantId(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value === 0) throw new Error(`${label} is invalid.`);
  return value;
}

function text(value: string, label: string, maximum: number): string {
  const normalized = value.trim();
  if (!normalized || normalized.length > maximum) throw new Error(`${label} is invalid.`);
  return normalized;
}

function key(value: string): string {
  const normalized = value.trim();
  if (!/^[a-f0-9]{32}$/.test(normalized)) throw new Error("The submission identity is invalid.");
  return normalized;
}

function automationBlocker(requestType: CampaignSessionPlayerRulingRequestType, sourceKind: string): string {
  if (requestType === "called-shot") return "Called Shot penalty and approval are G.O.D.-authoritative.";
  if (requestType === "ally-defense") return "Ally-defense eligibility and timing require independent Player authority or a G.O.D. ruling.";
  if (requestType === "tackle") return "Tackle eligibility, timing, and consequences require a G.O.D. ruling.";
  if (requestType === "intervention") return "Intervention eligibility, timing, and consequences require a G.O.D. ruling.";
  if (requestType === "firearm-preparation") return "Firearm preparation has unresolved authored or runtime mechanics that require a G.O.D. ruling.";
  if (requestType === "weapon-distance") return "Player-entered shot distance requires a durable Campaign-owning G.O.D. ruling before the attack can commit.";
  if (sourceKind === "spell") return "The canonical Spell model does not author a safe combat Roll resolution mode.";
  if (sourceKind === "item") return "Combat Item timing or resolution requires an authoritative declaration and G.O.D. review.";
  if (sourceKind === "derived-ability") return "Combat activation or resolution requires an authoritative declaration and G.O.D. review.";
  return "Exceptional eligibility or manual mechanics cannot be resolved automatically.";
}

async function withPlayerCombat<T>(
  characterIdInput: number,
  encounterIdInput: number,
  category: "initiative" | "action" | "reaction" | "roll",
  work: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0], context: Awaited<ReturnType<typeof lockPlayerCombatContextInTransaction>>, actor: PlayerActor) => Promise<T>,
): Promise<T> {
  const access = await requirePlayer();
  const characterId = positiveId(characterIdInput, "Player Character");
  const encounterId = positiveId(encounterIdInput, "Encounter");
  const result = await db.transaction(async (tx) => {
    const context = await lockPlayerCombatContextInTransaction(tx, encounterId, characterId, access.user.id);
    await assertCombatWritableInTransaction(tx, encounterId);
    const actor: PlayerActor = { authority: "player", userId: access.user.id, characterId };
    const value = await work(tx, context, actor);
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: context.campaignId,
      sessionId: context.sessionId,
      sceneId: context.sceneId,
      encounterId: context.encounterId,
      characterIds: [],
      category,
    });
    return value;
  });
  revalidatePath("/realms/tabletop");
  revalidatePath("/heavens/tabletop");
  return result;
}

export async function setPlayerInitiativeDisposition(
  characterId: number,
  encounterId: number,
  disposition: "hold" | "pass",
): Promise<void> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "initiative", async (tx, context, actor) => {
    if (disposition === "hold") await holdParticipantInitiativeInTransaction(tx, context, actor.characterId);
    else await passParticipantInitiativeInTransaction(tx, context, actor.characterId);
  });
}

export async function submitPlayerCombatRulingRequest(
  characterId: number,
  encounterId: number,
  input: {
    requestType: CampaignSessionPlayerRulingRequestType;
    targetParticipantId?: number | null;
    sourceKind: string;
    sourceRef?: string;
    sourceInstanceId?: number | null;
    intent: string;
    requestedTiming?: string;
    objective?: string;
    locationNumber?: number | null;
    idempotencyKey: string;
    attackMode?: "melee" | "ranged";
    distance?: number | null;
    distanceUnit?: string;
    firingModeId?: number | null;
    beyondLongModifier?: number | null;
    beyondLongReason?: string;
  },
): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", async (tx, context, actor) => {
    const created = await createPlayerCombatRulingRequestInTransaction(tx, context, actor, {
      requestType: input.requestType,
      targetParticipantId: input.targetParticipantId == null ? null : participantId(input.targetParticipantId, "Target"),
      sourceKind: text(input.sourceKind, "Source kind", 80),
      sourceRef: input.sourceRef?.trim() ?? "",
      sourceInstanceId: input.sourceInstanceId == null ? null : positiveId(input.sourceInstanceId, "Source instance"),
      intent: text(input.intent, "Player intent", 2000),
      requestedTiming: input.requestedTiming?.trim() ?? "",
      blockedReason: automationBlocker(input.requestType, input.sourceKind.trim()),
      frozenRequest: {
        objective: input.objective?.trim() ?? input.intent.trim(),
        locationNumber: input.locationNumber == null ? null : input.locationNumber,
        sourceKind: input.sourceKind.trim(),
        sourceRef: input.sourceRef?.trim() ?? "",
        sourceInstanceId: input.sourceInstanceId ?? null,
          attackMode: input.attackMode ?? null,
          distance: input.distance ?? null,
          unit: input.distanceUnit?.trim() ?? "",
          firingModeId: input.firingModeId ?? null,
          beyondLongModifier: input.beyondLongModifier ?? null,
          beyondLongReason: input.beyondLongReason?.trim() ?? "",
        targetParticipantId: input.targetParticipantId ?? null,
      },
      idempotencyKey: key(input.idempotencyKey),
    });
    return created.requestId;
  });
}

export async function clarifyPlayerCombatRulingRequest(characterId: number, encounterId: number, requestId: number, clarification: string): Promise<void> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", (tx, context, actor) => (
    addPlayerCombatClarificationInTransaction(tx, context, actor, positiveId(requestId, "Ruling request"), clarification)
  ));
}

export async function cancelPlayerCombatRulingRequest(characterId: number, encounterId: number, requestId: number, reason: string): Promise<void> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", (tx, context, actor) => (
    cancelPlayerCombatRulingRequestInTransaction(tx, context, actor, positiveId(requestId, "Ruling request"), reason)
  ));
}

export async function startPlayerFirearmPreparation(
  characterId: number,
  encounterId: number,
  input: {
    itemInstanceId: number;
    operation: FirearmPreparationOperation;
    combineFollowUp?: boolean;
    requestedRounds?: number | null;
    magazineInstanceId?: number | null;
    replaceCurrentLoad?: boolean;
    partialLoadDisposition?: FirearmPartialLoadDisposition;
    discardReason?: string;
    targetFiringModeId?: number | null;
    idempotencyKey: string;
  },
): Promise<void> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", async (tx, context, actor) => {
    await startFirearmPreparationInTransaction(tx, context, actor, {
      characterId: actor.characterId,
      itemInstanceId: positiveId(input.itemInstanceId, "Firearm instance"),
      operation: input.operation,
      combineFollowUp: input.combineFollowUp,
      requestedRounds: input.requestedRounds,
      magazineInstanceId: input.magazineInstanceId == null ? input.magazineInstanceId : positiveId(input.magazineInstanceId, "Magazine instance"),
      replaceCurrentLoad: input.replaceCurrentLoad,
      partialLoadDisposition: input.partialLoadDisposition,
      godReason: input.partialLoadDisposition === "discard"
        ? text(input.discardReason ?? "", "Ammunition discard reason", 2000)
        : undefined,
      targetFiringModeId: input.targetFiringModeId,
      idempotencyKey: key(input.idempotencyKey),
    });
  });
}

export async function declarePlayerWeaponAttack(
  characterId: number,
  encounterId: number,
  input: { targetParticipantId: number; itemId: number; instanceId: number | null; idempotencyKey: string; roll?: { method: RollMethod; enteredTotal?: number | null } },
): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", async (tx, context, actor) => {
    const submissionId = key(input.idempotencyKey);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`serrian-tide:player-action:${context.campaignId}:${actor.userId}:${submissionId}`}))`);
    const existing = await tx.select({ id: campaignSessionEncounterActionDeclaration.id, draft: campaignSessionEncounterActionDeclaration.draftJson })
      .from(campaignSessionEncounterActionDeclaration)
      .where(and(
        eq(campaignSessionEncounterActionDeclaration.encounterId, context.encounterId),
        eq(campaignSessionEncounterActionDeclaration.actorCharacterId, actor.characterId),
        eq(campaignSessionEncounterActionDeclaration.createdByUserId, actor.userId),
      ));
    const target = participantId(input.targetParticipantId, "Target participant");
    const reused = existing.find(({ draft }) => parseActionDeclarationDraft(draft).sourcePayload?.submissionId === submissionId);
    if (reused) {
      const draft = parseActionDeclarationDraft(reused.draft);
      if (draft.targetCharacterIds.length !== 1
        || draft.targetCharacterIds[0] !== target
        || draft.weaponItemId !== input.itemId
        || draft.sourceInstanceId !== input.instanceId) {
        throw new Error("That submission identity was already used for a different exact weapon action.");
      }
      return reused.id;
    }
    const equipment = await readCharacterEquipmentStateInTransaction(tx, actor.characterId);
    const weapon = equipment.wieldedWeapons.find(({ itemId, instanceId }) => itemId === input.itemId && instanceId === input.instanceId);
    if (!weapon) throw new Error("That exact owned weapon is no longer wielded.");
    if (weapon.firingModes.some(({ id }) => id !== null)) throw new Error("Use the firearm attack workflow for an exact firearm instance.");
    if (weapon.initiativeCost === null) throw new Error("This weapon has no authored Initiative Cost; submit a G.O.D. ruling request.");
    const governance = await resolveCharacterWeaponGovernanceInTransaction(tx, { userId: actor.userId }, {
      campaignId: context.campaignId,
      characterId: actor.characterId,
      itemId: weapon.itemId,
      firingModeId: null,
    });
    if (
      governance.status !== "resolved-normal"
      && governance.status !== "resolved-persistent-override"
      && governance.status !== "resolved-one-action-override"
    ) {
      throw new Error(`${governance.explanation} Submit a G.O.D. ruling request before spending Initiative.`);
    }
    const declarationId = await createActionDeclarationDraftInTransaction(tx, context, actor, {
      actorCharacterId: actor.characterId,
      targetCharacterIds: [target],
      label: `${weapon.itemName} attack`,
      actionKind: "weapon-attack",
      sourceKind: "weapon",
      sourceRef: weapon.ownershipKey,
      sourceInstanceId: weapon.instanceId,
      sourcePayload: { submissionId },
      weaponItemId: weapon.itemId,
      firingModeId: null,
      attackMode: "Melee / authored weapon attack",
      initiativeCost: weapon.initiativeCost,
      allowsMultiRound: false,
      heldIntervention: false,
      windowKind: "melee-overlap",
      aimDeclared: false,
      calledShot: { declared: false, label: "", assignedPenalty: null },
      explicitModifiers: [],
      preparesForDeclarationId: null,
      godNotes: "",
    });
    await lockActionDeclarationInTransaction(tx, context, actor, declarationId);
    await commitActionDeclarationInTransaction(tx, context, actor, declarationId, input.roll);
    return declarationId;
  });
}

export async function declarePlayerDefense(
  characterId: number,
  encounterId: number,
  input: { opportunityId: number; reactionType: "no-reaction" | "dodge" | "parry" | "block"; protectedTargetParticipantId: number; itemId?: number | null; instanceId?: number | null; roll?: { method: RollMethod; enteredTotal?: number | null } },
): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "reaction", (tx, context, actor) => (
    declareDefenseInterventionInTransaction(tx, context, actor, {
      opportunityId: positiveId(input.opportunityId, "Responder opportunity"),
      reactionType: input.reactionType,
      protectedTargetCharacterId: participantId(input.protectedTargetParticipantId, "Protected target"),
      itemId: input.itemId,
      instanceId: input.instanceId,
    }, input.roll)
  ));
}

export async function rollPlayerDeclaredResponse(characterId: number, encounterId: number, reactionId: number, input: { method: RollMethod; enteredTotal?: number | null }): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "roll", async (tx, context, actor) => {
    const roll = await recordDeclaredResponseRollInTransaction(tx, context, actor, positiveId(reactionId, "Response"), input);
    await resolveDeclaredDefensesAfterResponseIfReadyInTransaction(tx, context, actor, reactionId);
    return roll.id;
  });
}

export async function declarePlayerSpell(
  characterId: number, encounterId: number,
  input: { sourceRef: string; targetParticipantIds: number[]; selections: { targetGroups: Record<string, number[]>; applications: Record<string, Record<string, unknown>> };
    heldIntervention?: boolean; idempotencyKey: string; roll?: { method: RollMethod; enteredTotal?: number | null } },
): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", async (tx, context, actor) => {
    const submissionId = key(input.idempotencyKey);
    const request = JSON.parse(JSON.stringify(input));
    const rows = await tx.select({ id: campaignSessionEncounterActionDeclaration.id, draft: campaignSessionEncounterActionDeclaration.draftJson })
      .from(campaignSessionEncounterActionDeclaration).where(and(eq(campaignSessionEncounterActionDeclaration.encounterId, encounterId),
        eq(campaignSessionEncounterActionDeclaration.actorCharacterId, characterId), eq(campaignSessionEncounterActionDeclaration.createdByUserId, actor.userId)));
    const prior = rows.find(({ draft }) => parseActionDeclarationDraft(draft).sourcePayload?.submissionId === submissionId);
    if (prior) {
      if (!isDeepStrictEqual(parseActionDeclarationDraft(prior.draft).sourcePayload?.request, request)) throw new Error("This submission identity already describes a different Spell cast.");
      return prior.id;
    }
    const declarationId = await createActionDeclarationDraftInTransaction(tx, context, actor, {
      actorCharacterId: characterId, targetCharacterIds: input.targetParticipantIds.map((id) => participantId(id, "Spell target")),
      label: "Cast Spell", actionKind: "spell-cast", sourceKind: "spell", sourceRef: text(input.sourceRef, "Owned Spell source", 500), sourceInstanceId: null,
      sourcePayload: { submissionId, request, selections: input.selections }, weaponItemId: null, firingModeId: null, attackMode: "",
      initiativeCost: 1, // Replaced at lock by the canonical casting service's actual cost.
      allowsMultiRound: true, heldIntervention: input.heldIntervention === true, windowKind: "ordinary", aimDeclared: false,
      calledShot: { declared: false, label: "", assignedPenalty: null }, explicitModifiers: [], preparesForDeclarationId: null, godNotes: "",
    });
    await lockActionDeclarationInTransaction(tx, context, actor, declarationId);
    await commitActionDeclarationInTransaction(tx, context, actor, declarationId, input.roll);
    return declarationId;
  });
}

export async function applyPlayerCombatConsequences(characterId: number, encounterId: number, declarationId: number) {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", (tx, context, actor) =>
    applyRoutineCombatConsequencesInTransaction(tx, context, actor, positiveId(declarationId, "Declaration")));
}

export async function declarePlayerItemOrAbility(
  characterId: number, encounterId: number,
  input: { sourceKind: "item" | "derived-ability"; sourceRef: string; sourceInstanceId?: number | null; targetParticipantIds: number[];
    effectSelections?: Record<string, Record<string, unknown>>; eventKey?: string; heldIntervention?: boolean; idempotencyKey: string;
    roll?: { method: RollMethod; enteredTotal?: number | null } },
): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", async (tx, context, actor) => {
    if (!["item", "derived-ability"].includes(input.sourceKind)) throw new Error("Choose an owned Item or Derived Ability.");
    const submissionId = key(input.idempotencyKey);
    const request = JSON.parse(JSON.stringify(input));
    const rows = await tx.select({ id: campaignSessionEncounterActionDeclaration.id, draft: campaignSessionEncounterActionDeclaration.draftJson })
      .from(campaignSessionEncounterActionDeclaration).where(and(eq(campaignSessionEncounterActionDeclaration.encounterId, encounterId),
        eq(campaignSessionEncounterActionDeclaration.actorCharacterId, characterId), eq(campaignSessionEncounterActionDeclaration.createdByUserId, actor.userId)));
    const prior = rows.find(({ draft }) => parseActionDeclarationDraft(draft).sourcePayload?.submissionId === submissionId);
    if (prior) {
      if (!isDeepStrictEqual(parseActionDeclarationDraft(prior.draft).sourcePayload?.request, request)) throw new Error("This submission identity already describes a different combat choice.");
      return prior.id;
    }
    const declarationId = await createActionDeclarationDraftInTransaction(tx, context, actor, {
      actorCharacterId: characterId, targetCharacterIds: input.targetParticipantIds.map((id) => participantId(id, "Action target")),
      label: input.sourceKind === "item" ? "Use Item" : "Use Ability", actionKind: input.sourceKind === "item" ? "item-use" : "ability-use",
      sourceKind: input.sourceKind, sourceRef: text(input.sourceRef, "Owned source", 500), sourceInstanceId: input.sourceInstanceId == null ? null : positiveId(input.sourceInstanceId, "Item instance"),
      sourcePayload: { submissionId, request, effectSelections: input.effectSelections ?? {}, eventKey: input.eventKey ?? null },
      weaponItemId: null, firingModeId: null, attackMode: "", initiativeCost: 1, allowsMultiRound: true,
      heldIntervention: input.heldIntervention === true, windowKind: "ordinary", aimDeclared: false,
      calledShot: { declared: false, label: "", assignedPenalty: null }, explicitModifiers: [], preparesForDeclarationId: null, godNotes: "",
    });
    // Lock requires authored timing or a recorded G.O.D. source ruling. The
    // Player supplies identity and choices, never a resource or timing cost.
    await lockActionDeclarationInTransaction(tx, context, actor, declarationId);
    await commitActionDeclarationInTransaction(tx, context, actor, declarationId, input.roll);
    return declarationId;
  });
}

export async function rollPlayerDeclaredAttack(characterId: number, encounterId: number, declarationId: number, input: { method: RollMethod; enteredTotal?: number | null }): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "roll", async (tx, context, actor) => {
    const roll = await recordDeclaredAttackRollInTransaction(tx, context, actor, positiveId(declarationId, "Declaration"), input);
    await resolveDeclaredDefensesIfReadyInTransaction(tx, context, actor, declarationId);
    return roll.id;
  });
}

export async function declarePlayerFirearmAttack(
  characterId: number,
  encounterId: number,
  input: { targetParticipantId: number; itemInstanceId: number; firingModeId: number; aimInitiative: number; firingDurationInitiative?: number | null; calledShotRequestId?: number | null; idempotencyKey: string; roll?: { method: RollMethod; enteredTotal?: number | null } },
): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", async (tx, context, actor) => {
    const targetParticipantId = participantId(input.targetParticipantId, "Target participant");
    const itemInstanceId = positiveId(input.itemInstanceId, "Firearm instance");
    const requestId = input.calledShotRequestId == null ? null : positiveId(input.calledShotRequestId, "Called Shot request");
    const request = requestId === null ? null : (await readPlayerCombatRulingRequestsInTransaction(tx, context.encounterId, actor.characterId, actor.userId)).find(({ id }) => id === requestId) ?? null;
    if (requestId !== null && (!request || request.requestType !== "called-shot" || request.status !== "approved")) {
      throw new Error("The selected Called Shot request is not approved for this Player and Encounter.");
    }
    if (request && (request.sourceInstanceId !== itemInstanceId || request.targetParticipantId !== targetParticipantId)) {
      throw new Error("The approved Called Shot request does not match this exact firearm and target.");
    }
    const rulingPenalty = request && typeof request.ruling.penalty === "number" ? request.ruling.penalty : null;
    const rulingReason = request && typeof request.ruling.reason === "string" ? request.ruling.reason : "";
    if (request && (rulingPenalty === null || !rulingReason.trim())) throw new Error("The approved Called Shot ruling lacks an authoritative penalty or reason.");
    const location = request && Number.isSafeInteger(request.frozenRequest.locationNumber) ? Number(request.frozenRequest.locationNumber) : null;
    const objective = request && typeof request.frozenRequest.objective === "string" ? request.frozenRequest.objective : "";
    const declared = await declareFirearmAttackInTransaction(tx, context, actor, {
      actorParticipantId: actor.characterId,
      targetParticipantId,
      itemInstanceId,
      firingModeId: positiveId(input.firingModeId, "Firing Mode"),
      aimInitiative: input.aimInitiative,
      firingDurationInitiative: input.firingDurationInitiative,
      roll: input.roll,
      calledShot: { declared: request !== null, objective, locationNumber: location, penalty: rulingPenalty, reason: rulingReason },
      playerRulingRequestId: requestId,
      idempotencyKey: key(input.idempotencyKey),
    });
    return declared.attackId;
  });
}

export async function commitPlayerFirearmTrigger(characterId: number, encounterId: number, attackId: number, roll?: { method: RollMethod; enteredTotal?: number | null }): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "action", (tx, context, actor) => (
    commitFirearmAttackTriggerInTransaction(tx, context, actor, positiveId(attackId, "Firearm attack"), roll)
  ));
}

export async function firePlayerFirearmAttack(characterId: number, encounterId: number, attackId: number, input: { method: RollMethod; enteredTotal?: number | null }): Promise<number> {
  await requireCombatUnavailable();
  return withPlayerCombat(characterId, encounterId, "roll", async (tx, context, actor) => {
    const result = await fireFirearmAttackInTransaction(tx, context, actor, positiveId(attackId, "Firearm attack"), input);
    return result.rollId;
  });
}
