"use server";
import { requireCombatUnavailable } from "@/features/convergence/combat-retirement";
import { assertCombatWritableInTransaction } from "@/features/tabletop-operations/combat-freeze-service";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { campaign } from "@/db/campaign-schema";
import {
  campaignSession,
  campaignSessionEncounter,
  campaignSessionEncounterActionDeclaration,
  campaignSessionEncounterInitiative,
  campaignSessionEncounterInitiativeParticipant,
  campaignSessionEncounterParticipant,
  campaignSessionEncounterPendingAction,
  campaignSessionScene,
} from "@/db/tabletop-operations-schema";
import {
  resolveInitiativeCapacityInTransaction,
  resolveInitiativeCapacityOptionsInTransaction,
} from "@/features/tabletop-operations/initiative-capacity-service";
import type { InitiativeTrackerCapacityInput } from "@/features/tabletop-operations/initiative-tracker";
import {
  addDeferredInitiativeCost,
  adjustPendingInitiativeActionRemainingCost,
  advanceInitiativeRound,
  advanceInitiativeToNextEvent,
  applyDirectInitiativeDelta,
  changeNormalTotalInitiative,
  closeInitiativeRuntime,
  completePendingInitiativeActionManually,
  correctInitiativeRuntimePosition,
  endPendingInitiativeAction,
  holdInitiative,
  initializeInitiativeRuntime,
  interruptPendingInitiativeAction,
  passInitiative,
  restartPendingInitiativeAction,
  resumePendingInitiativeAction,
  resumePendingInitiativeActionWithAdjustedCost,
  setCurrentInitiative,
  settleDeferredInitiativeCost,
  abandonPendingInitiativeAction,
  type CapacityChangeMode,
  type InitiativeEngineState,
  type InitiativeParticipationStatus,
  type InitiativeRuntimeStatus,
  type PendingInitiativeActionStatus,
} from "@/features/tabletop-operations/initiative-runtime";
import { assertCampaignSessionOwner } from "@/features/tabletop-operations/session-foundation";
import { publishTabletopInvalidationInTransaction } from "@/features/tabletop-operations/tabletop-live-events";
import { assertCombatParticipantKey } from "@/features/tabletop-operations/combat-participant-identity";
import { assertActionChoiceAuthority } from "@/features/tabletop-operations/action-declaration-service";
import { requireGod } from "@/lib/server-access";
import { initiativeStateToken, assertExpectedInitiativeState } from "@/features/tabletop-operations/initiative-state-token";
import {
  assertNoOpenDeclarationCheckpoint, beginDeclarationCheckpointInTransaction,
  finishDeclarationCheckpointChoiceInTransaction, projectRevealedInitiativeInTransaction,
} from "@/features/tabletop-operations/declaration-checkpoint-service";
import {
  recordLongActionRoundContinuationsInTransaction,
} from "@/features/tabletop-operations/action-declaration-service";

type TabletopTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type OwnedEncounterContext = {
  encounterId: number;
  sceneId: number;
  sessionId: number;
  campaignId: number;
  encounterStatus: "planned" | "active" | "completed";
  sceneStatus: "planned" | "active" | "completed";
  sessionStatus: "planned" | "active" | "completed";
  ownerUserId: string;
};

export type InitiativeRuntimeView = {
  stateToken: string;
  runtime: {
    encounterId: number;
    status: InitiativeRuntimeStatus;
    roundNumber: number;
    stepNumber: number;
    timelineInitiative: number;
    startedAt: string;
    closedAt: string | null;
  };
  participants: Array<{
    encounterId: number;
    characterId: number;
    normalTotalInitiative: number;
    currentInitiative: number;
    participationStatus: InitiativeParticipationStatus;
    deferredInitiativeCost: number;
    lastSatisfiedStep: number;
    movementMode: string;
  }>;
  pendingActions: Array<{
    id: number;
    encounterId: number;
    actorCharacterId: number;
    label: string;
    actionKind: string;
    allowsMultiRound: boolean;
    originalInitiativeCost: number;
    initiativeSpent: number;
    remainingInitiativeCost: number;
    startInitiative: number;
    startTimelineInitiative: number;
    expectedCompletionInitiative: number;
    status: PendingInitiativeActionStatus;
    startedRound: number;
    completedRound: number | null;
  }>;
};

function assertPositiveId(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${label} is invalid.`);
}

function refreshInitiative(): void {
  revalidatePath("/heavens/tabletop");
  revalidatePath("/heavens");
}

function assertActiveHierarchy(context: OwnedEncounterContext): void {
  if (context.sessionStatus !== "active" || context.sceneStatus !== "active" || context.encounterStatus !== "active") {
    throw new Error("Initiative requires an active Session, Scene, and Encounter.");
  }
}

async function lockOwnedEncounter(
  tx: TabletopTransaction,
  encounterId: number,
  actingUserId: string,
): Promise<OwnedEncounterContext> {
  const [context] = await tx
    .select({
      encounterId: campaignSessionEncounter.id,
      sceneId: campaignSessionEncounter.sceneId,
      sessionId: campaignSessionEncounter.sessionId,
      campaignId: campaignSessionEncounter.campaignId,
      encounterStatus: campaignSessionEncounter.status,
      sceneStatus: campaignSessionScene.status,
      sessionStatus: campaignSession.status,
      ownerUserId: campaign.createdByUserId,
    })
    .from(campaignSessionEncounter)
    .innerJoin(campaignSessionScene, and(
      eq(campaignSessionScene.id, campaignSessionEncounter.sceneId),
      eq(campaignSessionScene.sessionId, campaignSessionEncounter.sessionId),
      eq(campaignSessionScene.campaignId, campaignSessionEncounter.campaignId),
    ))
    .innerJoin(campaignSession, and(
      eq(campaignSession.id, campaignSessionEncounter.sessionId),
      eq(campaignSession.campaignId, campaignSessionEncounter.campaignId),
    ))
    .innerJoin(campaign, eq(campaign.id, campaignSessionEncounter.campaignId))
    .where(eq(campaignSessionEncounter.id, encounterId))
    .limit(1)
    .for("update");
  if (!context) throw new Error("That Encounter no longer exists.");
  assertCampaignSessionOwner(context.ownerUserId, actingUserId);
  return context;
}

async function loadInitiativeEngine(
  tx: TabletopTransaction,
  encounterId: number,
  lock: boolean,
): Promise<InitiativeEngineState | null> {
  let runtimeQuery = tx
    .select({
      encounterId: campaignSessionEncounterInitiative.encounterId,
      status: campaignSessionEncounterInitiative.status,
      roundNumber: campaignSessionEncounterInitiative.roundNumber,
      stepNumber: campaignSessionEncounterInitiative.stepNumber,
      timelineInitiative: campaignSessionEncounterInitiative.timelineInitiative,
      startedAt: campaignSessionEncounterInitiative.startedAt,
      closedAt: campaignSessionEncounterInitiative.closedAt,
    })
    .from(campaignSessionEncounterInitiative)
    .where(eq(campaignSessionEncounterInitiative.encounterId, encounterId))
    .limit(1);
  if (lock) runtimeQuery = runtimeQuery.for("update") as typeof runtimeQuery;
  const [runtime] = await runtimeQuery;
  if (!runtime) return null;

  let participantQuery = tx
    .select({
      encounterId: campaignSessionEncounterInitiativeParticipant.encounterId,
      characterId: campaignSessionEncounterInitiativeParticipant.characterId,
      normalTotalInitiative: campaignSessionEncounterInitiativeParticipant.normalTotalInitiative,
      currentInitiative: campaignSessionEncounterInitiativeParticipant.currentInitiative,
      participationStatus: campaignSessionEncounterInitiativeParticipant.participationStatus,
      deferredInitiativeCost: campaignSessionEncounterInitiativeParticipant.deferredInitiativeCost,
      lastSatisfiedStep: campaignSessionEncounterInitiativeParticipant.lastSatisfiedStep,
      movementMode: campaignSessionEncounterInitiativeParticipant.movementMode,
    })
    .from(campaignSessionEncounterInitiativeParticipant)
    .where(eq(campaignSessionEncounterInitiativeParticipant.encounterId, encounterId))
    .orderBy(
      asc(campaignSessionEncounterInitiativeParticipant.characterId),
    );
  if (lock) participantQuery = participantQuery.for("update") as typeof participantQuery;
  const participants = await participantQuery;

  let actionQuery = tx
    .select({
      id: campaignSessionEncounterPendingAction.id,
      encounterId: campaignSessionEncounterPendingAction.encounterId,
      actorCharacterId: campaignSessionEncounterPendingAction.actorCharacterId,
      label: campaignSessionEncounterPendingAction.label,
      actionKind: campaignSessionEncounterPendingAction.actionKind,
      allowsMultiRound: campaignSessionEncounterPendingAction.allowsMultiRound,
      originalInitiativeCost: campaignSessionEncounterPendingAction.originalInitiativeCost,
      additionalInitiativeCost: campaignSessionEncounterPendingAction.additionalInitiativeCost,
      initiativeSpent: campaignSessionEncounterPendingAction.initiativeSpent,
      remainingInitiativeCost: campaignSessionEncounterPendingAction.remainingInitiativeCost,
      startInitiative: campaignSessionEncounterPendingAction.startInitiative,
      startTimelineInitiative: campaignSessionEncounterPendingAction.startTimelineInitiative,
      expectedCompletionInitiative: campaignSessionEncounterPendingAction.expectedCompletionInitiative,
      status: campaignSessionEncounterPendingAction.status,
      startedRound: campaignSessionEncounterPendingAction.startedRound,
      completedRound: campaignSessionEncounterPendingAction.completedRound,
    })
    .from(campaignSessionEncounterPendingAction)
    .where(eq(campaignSessionEncounterPendingAction.encounterId, encounterId))
    .orderBy(asc(campaignSessionEncounterPendingAction.id));
  if (lock) actionQuery = actionQuery.for("update") as typeof actionQuery;
  const pendingActions = await actionQuery;

  return { runtime, participants, pendingActions };
}

function toView(state: InitiativeEngineState): InitiativeRuntimeView {
  return {
    stateToken: initiativeStateToken(state),
    runtime: {
      ...state.runtime,
      startedAt: state.runtime.startedAt.toISOString(),
      closedAt: state.runtime.closedAt?.toISOString() ?? null,
    },
    participants: state.participants,
    pendingActions: state.pendingActions,
  };
}

async function persistEngine(
  tx: TabletopTransaction,
  context: OwnedEncounterContext,
  before: InitiativeEngineState,
  after: InitiativeEngineState,
  durationPassage: "elapsed" | "correction" = "elapsed",
): Promise<void> {
  const { persistInitiativeEngineInTransaction } = await import("@/features/tabletop-operations/runtime-integration-service");
  await persistInitiativeEngineInTransaction(tx, context, before, after, durationPassage);
}

async function assertLegacyPendingActionControl(
  tx: TabletopTransaction,
  encounterId: number,
  actionId: number,
): Promise<void> {
  const [declaration] = await tx.select({ id: campaignSessionEncounterActionDeclaration.id })
    .from(campaignSessionEncounterActionDeclaration)
    .where(and(
      eq(campaignSessionEncounterActionDeclaration.encounterId, encounterId),
      eq(campaignSessionEncounterActionDeclaration.pendingActionId, actionId),
    )).limit(1);
  if (declaration) {
    throw new Error("Use the Action Declarations workspace for this declared action so its ruling and audit history remain synchronized.");
  }
}

async function mutateOwnedInitiative(
  encounterId: number,
  mutate: (
    state: InitiativeEngineState,
    context: OwnedEncounterContext,
    tx: TabletopTransaction,
  ) => Promise<InitiativeEngineState> | InitiativeEngineState,
  options: { durationPassage?: "elapsed" | "correction"; disposition?: { participantId: number; kind: "hold" | "pass" } } = {},
): Promise<InitiativeRuntimeView> {
  assertPositiveId(encounterId, "Encounter");
  const access = await requireGod();
  const next = await db.transaction(async (tx) => {
    const context = await lockOwnedEncounter(tx, encounterId, access.user.id);
    assertActiveHierarchy(context);
    await assertCombatWritableInTransaction(tx, encounterId);
    const current = await loadInitiativeEngine(tx, encounterId, true);
    if (!current) throw new Error("Initiative has not been initialized for this Encounter.");
    const disposition = options.disposition;
    if (disposition) await assertActionChoiceAuthority(tx, context, { authority: "god-owner", userId: access.user.id }, disposition.participantId);
    if (disposition && current.participants.find(({ characterId }) => characterId === disposition.participantId)?.participationStatus === (disposition.kind === "hold" ? "holding" : "passed")) {
      return projectRevealedInitiativeInTransaction(tx, current);
    }
    const checkpointId = disposition
      ? await beginDeclarationCheckpointInTransaction(tx, encounterId, current, disposition.participantId,
        current.participants.find(({ characterId }) => characterId === disposition.participantId)?.participationStatus === "holding")
      : null;
    if (!disposition) await assertNoOpenDeclarationCheckpoint(tx, encounterId);
    const changed = await mutate(current, context, tx);
    await persistEngine(tx, context, current, changed, options.durationPassage);
    if (checkpointId !== null && disposition) await finishDeclarationCheckpointChoiceInTransaction(tx, checkpointId, {
      participantId: disposition.participantId, kind: disposition.kind, declarationId: null, reactionId: null,
    }, context);
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: context.campaignId,
      sessionId: context.sessionId,
      sceneId: context.sceneId,
      encounterId: context.encounterId,
      characterIds: [],
      category: "initiative",
    });
    return projectRevealedInitiativeInTransaction(tx, (await loadInitiativeEngine(tx, encounterId, false))!);
  });
  refreshInitiative();
  return toView(next);
}

export async function getEncounterInitiativeRuntime(encounterId: number): Promise<InitiativeRuntimeView | null> {
  await requireCombatUnavailable();
  assertPositiveId(encounterId, "Encounter");
  const access = await requireGod();
  const state = await db.transaction(async (tx) => {
    await lockOwnedEncounter(tx, encounterId, access.user.id);
    const engine = await loadInitiativeEngine(tx, encounterId, false);
    return engine ? projectRevealedInitiativeInTransaction(tx, engine) : null;
  });
  return state ? toView(state) : null;
}

export async function getEncounterInitiativeCapacityOptions(
  encounterId: number,
): Promise<InitiativeTrackerCapacityInput[]> {
  await requireCombatUnavailable();
  assertPositiveId(encounterId, "Encounter");
  const access = await requireGod();
  return db.transaction(async (tx) => {
    const context = await lockOwnedEncounter(tx, encounterId, access.user.id);
    const participants = await tx
      .select({ characterId: campaignSessionEncounterParticipant.characterId })
      .from(campaignSessionEncounterParticipant)
      .where(and(
        eq(campaignSessionEncounterParticipant.encounterId, encounterId),
        eq(campaignSessionEncounterParticipant.sceneId, context.sceneId),
        eq(campaignSessionEncounterParticipant.sessionId, context.sessionId),
        eq(campaignSessionEncounterParticipant.campaignId, context.campaignId),
      ))
      .orderBy(
        asc(campaignSessionEncounterParticipant.sortOrder),
        asc(campaignSessionEncounterParticipant.characterId),
      );
    const capacities: InitiativeTrackerCapacityInput[] = [];
    for (const participant of participants) {
      try {
        const resolved = await resolveInitiativeCapacityOptionsInTransaction(
          tx,
          participant.characterId,
          context.campaignId,
        );
        capacities.push({
          characterId: participant.characterId,
          movementModes: resolved.movementModes,
          error: null,
        });
      } catch (error) {
        capacities.push({
          characterId: participant.characterId,
          movementModes: [],
          error: error instanceof Error ? error.message : "Initiative capacity could not be resolved.",
        });
      }
    }
    return capacities;
  });
}

export async function initializeEncounterInitiative(
  encounterId: number,
  movementModes: ReadonlyArray<{ characterId: number; movementMode: string }> = [],
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(encounterId, "Encounter");
  const access = await requireGod();
  const requestedModes = new Map(movementModes.map((entry) => [entry.characterId, entry.movementMode]));
  const initialized = await db.transaction(async (tx) => {
    const context = await lockOwnedEncounter(tx, encounterId, access.user.id);
    assertActiveHierarchy(context);
    await assertCombatWritableInTransaction(tx, encounterId);
    if (await loadInitiativeEngine(tx, encounterId, true)) {
      throw new Error("Initiative has already been initialized for this Encounter.");
    }
    const encounterParticipants = await tx
      .select({ characterId: campaignSessionEncounterParticipant.characterId })
      .from(campaignSessionEncounterParticipant)
      .where(and(
        eq(campaignSessionEncounterParticipant.encounterId, encounterId),
        eq(campaignSessionEncounterParticipant.sceneId, context.sceneId),
        eq(campaignSessionEncounterParticipant.sessionId, context.sessionId),
        eq(campaignSessionEncounterParticipant.campaignId, context.campaignId),
      ))
      .orderBy(
        asc(campaignSessionEncounterParticipant.sortOrder),
        asc(campaignSessionEncounterParticipant.characterId),
      )
      .for("update");
    const capacities = [];
    for (const participant of encounterParticipants) {
      capacities.push(await resolveInitiativeCapacityInTransaction(
        tx,
        participant.characterId,
        context.campaignId,
        requestedModes.get(participant.characterId),
      ));
    }
    const engine = initializeInitiativeRuntime(encounterId, capacities);
    await tx.insert(campaignSessionEncounterInitiative).values({
      encounterId,
      sceneId: context.sceneId,
      sessionId: context.sessionId,
      campaignId: context.campaignId,
      status: engine.runtime.status,
      roundNumber: engine.runtime.roundNumber,
      stepNumber: engine.runtime.stepNumber,
      timelineInitiative: engine.runtime.timelineInitiative,
      startedAt: engine.runtime.startedAt,
    });
    if (engine.participants.length) {
      await tx.insert(campaignSessionEncounterInitiativeParticipant).values(engine.participants.map((participant) => ({
        encounterId,
        sceneId: context.sceneId,
        sessionId: context.sessionId,
        campaignId: context.campaignId,
        characterId: participant.characterId,
        normalTotalInitiative: participant.normalTotalInitiative,
        currentInitiative: participant.currentInitiative,
        participationStatus: participant.participationStatus,
        deferredInitiativeCost: participant.deferredInitiativeCost,
        lastSatisfiedStep: participant.lastSatisfiedStep,
        movementMode: participant.movementMode,
      })));
    }
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: context.campaignId,
      sessionId: context.sessionId,
      sceneId: context.sceneId,
      encounterId: context.encounterId,
      characterIds: [],
      category: "initiative",
    });
    return engine;
  });
  refreshInitiative();
  return toView(initialized);
}

export async function enrollLateEncounterInitiativeParticipant(encounterId: number, characterId: number, movementMode?: string): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  const { changeCombatParticipation } = await import("./combat-participation-actions");
  await changeCombatParticipation(encounterId, { participantId: characterId, operation: "arrive", movementMode,
    expectedRevision: 0, requestKey: `retained-enrollment-${characterId}`, reason: "G.O.D. confirmed late Initiative enrollment." });
  return (await getEncounterInitiativeRuntime(encounterId))!;
}

export async function beginGenericInitiativeAction(
  encounterId: number,
  input: {
    actorCharacterId: number;
    label: string;
    actionKind?: string;
    initiativeCost: number;
    allowsMultiRound: boolean;
    heldIntervention?: boolean;
  },
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(input.actorCharacterId);
  assertPositiveId(encounterId, "Encounter");
  await requireGod();
  throw new Error("Create, lock, and commit an Action Declaration for this participant. Untracked generic starts are retired; the declaration ID identifies retries.");
}

export async function advanceEncounterInitiativeTimeline(encounterId: number, expectedStateToken: string): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  return mutateOwnedInitiative(encounterId, (state) => {
    assertExpectedInitiativeState(state, expectedStateToken);
    return advanceInitiativeToNextEvent(state);
  });
}

export async function holdEncounterInitiative(encounterId: number, characterId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, (state) => holdInitiative(state, characterId), { disposition: { participantId: characterId, kind: "hold" } });
}

export async function passEncounterInitiative(encounterId: number, characterId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, (state) => passInitiative(state, characterId), { disposition: { participantId: characterId, kind: "pass" } });
}

export async function setEncounterInitiativeParticipationStatus(encounterId: number, characterId: number, status: InitiativeParticipationStatus,
  expectedRevision = 0, requestKey = `retained-participation-${characterId}-${status}-${expectedRevision}`): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  if (status === "holding") return holdEncounterInitiative(encounterId, characterId);
  if (status === "passed") return passEncounterInitiative(encounterId, characterId);
  if (status !== "active" && status !== "suspended") throw new Error("Choose a valid participation state.");
  const { changeCombatParticipation } = await import("./combat-participation-actions");
  await changeCombatParticipation(encounterId, { participantId: characterId, operation: status === "active" ? "arrive" : "withdraw",
    expectedRevision, requestKey, reason: "G.O.D. confirmed participation through the retained Initiative control." });
  return (await getEncounterInitiativeRuntime(encounterId))!;
}

export async function resumeSuspendedEncounterInitiative(encounterId: number, characterId: number, expectedRevision: number, requestKey: string): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  return setEncounterInitiativeParticipationStatus(encounterId, characterId, "active", expectedRevision, requestKey);
}

export async function overrideCurrentEncounterInitiative(
  encounterId: number,
  characterId: number,
  currentInitiative: number,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, (state) => setCurrentInitiative(state, characterId, currentInitiative));
}

export async function applyEncounterInitiativeDelta(
  encounterId: number,
  characterId: number,
  delta: number,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, (state) => applyDirectInitiativeDelta(state, characterId, delta));
}

export async function overrideNormalEncounterInitiative(
  encounterId: number,
  characterId: number,
  normalTotalInitiative: number,
  mode: CapacityChangeMode,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, (state) => changeNormalTotalInitiative(
    state,
    characterId,
    normalTotalInitiative,
    mode,
  ));
}

export async function refreshEncounterInitiativeCapacity(
  encounterId: number,
  characterId: number,
  mode: CapacityChangeMode,
  movementMode?: string,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, async (state, context, tx) => {
    const capacity = await resolveInitiativeCapacityInTransaction(tx, characterId, context.campaignId, movementMode);
    return changeNormalTotalInitiative(
      state,
      characterId,
      capacity.normalTotalInitiative,
      mode,
      capacity.movementMode,
    );
  });
}

export async function addEncounterDeferredInitiativeCost(
  encounterId: number,
  characterId: number,
  amount: number,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, (state) => addDeferredInitiativeCost(state, characterId, amount));
}

export async function settleEncounterDeferredInitiativeCost(
  encounterId: number,
  characterId: number,
  amount?: number,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertCombatParticipantKey(characterId);
  return mutateOwnedInitiative(encounterId, (state) => settleDeferredInitiativeCost(state, characterId, amount));
}

export async function interruptEncounterPendingAction(encounterId: number, actionId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return interruptPendingInitiativeAction(state, actionId);
  });
}

export async function abandonEncounterPendingAction(encounterId: number, actionId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return abandonPendingInitiativeAction(state, actionId);
  });
}

export async function endEncounterPendingAction(encounterId: number, actionId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return endPendingInitiativeAction(state, actionId);
  });
}

export async function resumeEncounterPendingAction(encounterId: number, actionId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return resumePendingInitiativeAction(state, actionId);
  });
}

export async function restartEncounterPendingAction(encounterId: number, actionId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return restartPendingInitiativeAction(state, actionId);
  });
}

export async function adjustEncounterPendingActionRemainingCost(
  encounterId: number,
  actionId: number,
  remainingInitiativeCost: number,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return adjustPendingInitiativeActionRemainingCost(state, actionId, remainingInitiativeCost);
  });
}

export async function resumeEncounterPendingActionWithAdjustedCost(
  encounterId: number,
  actionId: number,
  remainingInitiativeCost: number,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return resumePendingInitiativeActionWithAdjustedCost(state, actionId, remainingInitiativeCost);
  });
}

export async function completeEncounterPendingActionManually(
  encounterId: number,
  actionId: number,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  assertPositiveId(actionId, "Pending Action");
  return mutateOwnedInitiative(encounterId, async (state, _context, tx) => {
    await assertLegacyPendingActionControl(tx, encounterId, actionId);
    return completePendingInitiativeActionManually(state, actionId);
  });
}

export async function advanceEncounterInitiativeRound(
  encounterId: number,
  force = false,
  expectedStateToken: string,
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  return mutateOwnedInitiative(encounterId, async (state, context, tx) => {
    assertExpectedInitiativeState(state, expectedStateToken);
    const changed = advanceInitiativeRound(state, force);
    await recordLongActionRoundContinuationsInTransaction(
      tx,
      context,
      state.runtime.roundNumber,
      changed.runtime.roundNumber,
      changed,
      context.ownerUserId,
    );
    return changed;
  });
}

export async function correctEncounterInitiativeRuntime(
  encounterId: number,
  input: { roundNumber: number; stepNumber: number; timelineInitiative: number },
): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  return mutateOwnedInitiative(
    encounterId,
    (state) => correctInitiativeRuntimePosition(state, input),
    { durationPassage: "correction" },
  );
}

export async function closeEncounterInitiative(encounterId: number): Promise<InitiativeRuntimeView> {
  await requireCombatUnavailable();
  return mutateOwnedInitiative(encounterId, (state) => closeInitiativeRuntime(state));
}
