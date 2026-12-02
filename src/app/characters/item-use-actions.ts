"use server";
import { assertNoActiveCombatCharacters } from "@/features/convergence/noncombat-service";
import { assertFormEquipmentUseInTransaction } from '@/features/forms/form-capability-service';
import { assertExactInventoryAvailable, assertLooseStackAvailable } from "@/features/items/inventory-access-service";
import { resolveRuntimeMechanicalPlansInTransaction } from "@/features/incoming-effects/runtime-plan-service";
import { readItemIncomingFactsInTransaction } from "@/features/incoming-effects/source-facts-service";
import { resolveActiveHealthView } from "@/features/active-state/health-rules";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { authorizeOwnedCreatureInTransaction } from "@/features/creatures/owned-creature-service";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { userRole } from "@/db/authorization-schema";
import { campaign, campaignPlayer } from "@/db/campaign-schema";
import { item, itemEffect, itemRuntimeProfile } from "@/db/item-schema";
import {
  campaignCharacter,
  campaignCharacterItem,
  campaignCreatureNpcProfile,
  campaignInventoryItem,
} from "@/db/realm-schema";
import { campaignSessionEncounterInitiative, campaignSessionEncounter, campaignSessionEncounterParticipant } from "@/db/tabletop-operations-schema";
import {
  readActiveHealthInTransaction,
  type ActiveHealthTransaction,
} from "@/features/active-state/active-health-service";
import {
  persistPlannedMechanicalEffectInTransaction,
  type PersistedMechanicalEffectObserver,
} from "@/features/active-state/mechanical-effect-service";
import {
  assertConsumableHasInactiveQuantityInTransaction,
  lockEquipmentStateCharacterInTransaction,
  reconcileItemPassiveEffectsInTransaction,
} from "@/features/items/equipment-state-service";
import {
  readItemChargeStateInTransaction,
  spendItemChargesInTransaction,
} from "@/features/items/item-charge-service";
import { lockActiveItemRootInTransaction } from "@/features/items/active-item-root-service";
import {
  canExecuteItemUse,
  executeItemUseInTransaction,
  getItemUseOwnershipRequirement,
  planItemUse,
  type ItemUseDefinition,
  type ItemUseExecutionResult,
  type ItemUsePlan,
  type ItemUseRequest,
  type ItemUseResource,
} from "@/features/items/item-use";
import {
  DEFAULT_ITEM_RUNTIME_PROFILE,
  validateItemRuntimeProfile,
  type ItemRuntimeProfile,
  type ItemUseMode,
} from "@/features/items/item-runtime";
import { resolveActivePlayerEncounterInTransaction } from "@/features/tabletop-operations/player-encounter-service";
import { publishTabletopInvalidationInTransaction } from "@/features/tabletop-operations/tabletop-live-events";
import { requireSession } from "@/lib/server-access";

export type ItemUseTargetOption = {
  characterId: number;
  name: string;
  isNpc: boolean;
  npcKind: "race" | "creature";
};

export type ItemUsePreparation = {
  plan: ItemUsePlan;
  targetOptions: ItemUseTargetOption[];
  canChooseTarget: boolean;
};

type AccessEntity = {
  characterId: number;
  campaignId: number;
  name: string;
  playerUserId: string;
  campaignOwnerUserId: string;
  isNpc: boolean;
  npcKind: "race" | "creature";
  isCampaignMember: boolean;
  ownerCharacterId: number | null;
};

type LoadedUse = {
  plan: ItemUsePlan;
  targetAnatomy: ItemUsePlan["initialHealth"]["anatomy"];
};

type RuntimeColumns = {
  runtimeUseMode: string | null;
  runtimeQuantityPerUse: number | null;
  runtimeMaximumCharges: number | null;
  runtimeChargesPerUse: number | null;
  runtimeRechargeNotes: string | null;
  runtimeActivationLabel: string | null;
  runtimeUseNotes: string | null;
};

function readRuntimeProfile(row: RuntimeColumns): ItemRuntimeProfile {
  const validation = validateItemRuntimeProfile(
    row.runtimeUseMode === null
      ? DEFAULT_ITEM_RUNTIME_PROFILE
      : {
          useMode: row.runtimeUseMode as ItemUseMode,
          quantityPerUse: row.runtimeQuantityPerUse,
          maximumCharges: row.runtimeMaximumCharges,
          chargesPerUse: row.runtimeChargesPerUse,
          rechargeNotes: row.runtimeRechargeNotes,
          activationLabel: row.runtimeActivationLabel,
          useNotes: row.runtimeUseNotes,
        },
  );
  if (!validation.valid) {
    throw new Error(validation.issues.map(({ message }) => message).join(" "));
  }
  return validation.profile;
}

function validateRequest(request: ItemUseRequest): ItemUseRequest {
  if (!Number.isInteger(request.sourceCharacterId) || request.sourceCharacterId <= 0) {
    throw new Error("Item use requires a saved source Character.");
  }
  if (!Number.isInteger(request.itemId) || request.itemId <= 0) {
    throw new Error("Item use requires a saved Item.");
  }
  if (
    request.itemInstanceId !== null
    && (!Number.isInteger(request.itemInstanceId) || request.itemInstanceId <= 0)
  ) {
    throw new Error("The selected owned Item copy is invalid.");
  }
  if (
    request.targetCharacterId !== null
    && (!Number.isInteger(request.targetCharacterId) || request.targetCharacterId <= 0)
  ) {
    throw new Error("The selected target Character is invalid.");
  }
  if (
    typeof request.effectSelections !== "object"
    || request.effectSelections === null
    || Array.isArray(request.effectSelections)
  ) {
    throw new Error("Item effect selections are invalid.");
  }
  return request;
}

async function loadAccessEntity(
  tx: ActiveHealthTransaction,
  characterId: number,
  userId: string,
  lock: boolean,
): Promise<AccessEntity> {
  const query = tx
    .select({
      characterId: campaignCharacter.id,
      campaignId: campaignCharacter.campaignId,
      name: campaignCharacter.name,
      playerUserId: campaignCharacter.playerUserId,
      campaignOwnerUserId: campaign.createdByUserId,
      isNpc: campaignCharacter.isNpc,
      npcKind: campaignCharacter.npcKind,
      ownerCharacterId: campaignCharacter.ownerCharacterId,
      membershipUserId: campaignPlayer.userId,
    })
    .from(campaignCharacter)
    .innerJoin(campaign, eq(campaign.id, campaignCharacter.campaignId))
    .leftJoin(
      campaignPlayer,
      and(
        eq(campaignPlayer.campaignId, campaignCharacter.campaignId),
        eq(campaignPlayer.userId, userId),
      ),
    )
    .where(and(
      eq(campaignCharacter.id, characterId),
      isNull(campaignCharacter.archivedAt),
      isNull(campaign.archivedAt),
    ))
    .limit(1);
  const rows = lock
    ? await query.for("update", { of: campaignCharacter })
    : await query;
  const entity = rows[0];
  if (!entity) throw new Error("Character not found.");
  return {
    characterId: entity.characterId,
    campaignId: entity.campaignId,
    name: entity.name,
    playerUserId: entity.playerUserId,
    campaignOwnerUserId: entity.campaignOwnerUserId,
    isNpc: entity.isNpc,
    npcKind: entity.npcKind === "creature" ? "creature" : "race",
    isCampaignMember: entity.membershipUserId === userId,
    ownerCharacterId: entity.ownerCharacterId,
  };
}

async function loadDefinition(
  tx: ActiveHealthTransaction,
  campaignId: number,
  itemId: number,
): Promise<ItemUseDefinition> {
  const [row] = await tx
    .select({
      id: item.id,
      name: item.name,
      runtimeUseMode: itemRuntimeProfile.useMode,
      runtimeQuantityPerUse: itemRuntimeProfile.quantityPerUse,
      runtimeMaximumCharges: itemRuntimeProfile.maximumCharges,
      runtimeChargesPerUse: itemRuntimeProfile.chargesPerUse,
      runtimeRechargeNotes: itemRuntimeProfile.rechargeNotes,
      runtimeActivationLabel: itemRuntimeProfile.activationLabel,
      runtimeUseNotes: itemRuntimeProfile.useNotes,
    })
    .from(campaignInventoryItem)
    .innerJoin(item, eq(item.id, campaignInventoryItem.itemId))
    .leftJoin(itemRuntimeProfile, eq(itemRuntimeProfile.itemId, item.id))
    .where(and(
      eq(campaignInventoryItem.campaignId, campaignId),
      eq(campaignInventoryItem.itemId, itemId),
      isNull(item.archivedAt),
    ))
    .limit(1);
  if (!row) throw new Error("That Item is not authorized for the source Character's Campaign.");
  const effects = await tx
    .select({
      id: itemEffect.id,
      schemaVersion: itemEffect.schemaVersion,
      effectJson: itemEffect.effectJson,
      sortOrder: itemEffect.sortOrder,
    })
    .from(itemEffect)
    .where(eq(itemEffect.itemId, itemId))
    .orderBy(asc(itemEffect.sortOrder), asc(itemEffect.id));
  return {
    id: row.id,
    name: row.name,
    runtimeProfile: readRuntimeProfile(row),
    effects,
  };
}

async function loadResource(
  tx: ActiveHealthTransaction,
  request: ItemUseRequest,
  profile: ItemRuntimeProfile,
  lock: boolean,
): Promise<ItemUseResource> {
  const requirement = getItemUseOwnershipRequirement(profile);
  if (requirement === "instance") {
    if (request.itemInstanceId === null) {
      throw new Error("Choose the specific owned Item copy to use.");
    }
    await assertExactInventoryAvailable(tx, request.sourceCharacterId, request.itemInstanceId);
    const owned = await readItemChargeStateInTransaction(tx, {
      characterId: request.sourceCharacterId,
      itemId: request.itemId,
      instanceId: request.itemInstanceId,
    }, lock);
    return {
      kind: "instance",
      instanceId: request.itemInstanceId,
      currentCharges: owned.currentCharges,
    };
  }

  if (request.itemInstanceId !== null) {
    throw new Error("This Item is stack-owned and cannot use an Item-copy identity.");
  }
  const query = tx
    .select({ quantity: campaignCharacterItem.quantity })
    .from(campaignCharacterItem)
    .where(and(
      eq(campaignCharacterItem.characterId, request.sourceCharacterId),
      eq(campaignCharacterItem.itemId, request.itemId),
    ))
    .limit(1);
  const rows = lock ? await query.for("update") : await query;
  return { kind: "stack", quantity: rows[0]?.quantity ?? 0 };
}

async function loadUse(
  tx: ActiveHealthTransaction,
  request: ItemUseRequest,
  userId: string,
  lock: boolean,
): Promise<LoadedUse> {
  const roles = await tx
    .select({ role: userRole.role })
    .from(userRole)
    .where(eq(userRole.userId, userId));
  const subject = { userId, roles: roles.map(({ role }) => role) };
  const source = await loadAccessEntity(tx, request.sourceCharacterId, userId, lock);
  const targetId = request.targetCharacterId ?? request.sourceCharacterId;
  const target = targetId === source.characterId
    ? source
    : await loadAccessEntity(tx, targetId, userId, lock);
  if (!canExecuteItemUse(subject, source, target)) {
    throw new Error("You do not have permission to use this Item with that source and target.");
  }

  const definition = await loadDefinition(tx, source.campaignId, request.itemId);
  const resource = await loadResource(tx, request, definition.runtimeProfile, lock);
  if (resource.kind === "stack" && resource.quantity > 0) await assertLooseStackAvailable(tx, request.sourceCharacterId, request.itemId, Math.max(1, definition.runtimeProfile.quantityPerUse ?? 1));
  const health = await readActiveHealthInTransaction(
    tx,
    target.characterId,
    target.npcKind,
  );
  const plan = planItemUse({
      definition,
      resource,
      requestedItemInstanceId: request.itemInstanceId,
      target: {
        characterId: target.characterId,
        name: target.name,
        anatomy: health.anatomy,
        state: health.state,
      },
      effectSelections: request.effectSelections,
    });
  const incomingPlans = await resolveRuntimeMechanicalPlansInTransaction(tx, { campaignId: source.campaignId,
    source: { kind: "item", displayName: plan.item.name, authoredData: {}, incomingSourceFacts: await readItemIncomingFactsInTransaction(tx, request.itemId, "item", null) },
    health: new Map([[target.characterId, health]]), entries: plan.effects.map((entry) => ({ plan: entry.plan, targetId: target.characterId,
      application: { targetCharacterId: target.characterId, ...request.effectSelections[String(entry.effectId)] } })) });
  plan.effects.forEach((entry, index) => { entry.plan = incomingPlans[index]; });
  const finalState = [...incomingPlans].reverse().find(({ healthResult }) => healthResult)?.healthResult?.nextState ?? health.state;
  plan.finalHealth = resolveActiveHealthView(health.anatomy, finalState);
  if (incomingPlans.some(({ incomingEffect, status }) => incomingEffect && status === "manual")) {
    plan.status = "not-executable"; plan.ready = false;
    plan.issues.push(...incomingPlans.filter(({ status }) => status === "manual").map(({ summary }) => summary));
  }
  return { plan, targetAnatomy: health.anatomy };
}

async function listTargetOptions(
  tx: ActiveHealthTransaction,
  source: AccessEntity,
  userId: string,
  roles: readonly string[],
): Promise<{ options: ItemUseTargetOption[]; canChooseTarget: boolean }> {
  const canChooseTarget = roles.includes("god") && source.campaignOwnerUserId === userId;
  if (!canChooseTarget) {
    const companions = !source.isNpc && source.playerUserId === userId && source.isCampaignMember && roles.includes("player")
      ? await tx.select({ characterId: campaignCharacter.id, name: campaignCharacter.name })
        .from(campaignCharacter).innerJoin(campaignCreatureNpcProfile, eq(campaignCreatureNpcProfile.characterId, campaignCharacter.id))
        .where(and(eq(campaignCharacter.campaignId, source.campaignId), eq(campaignCharacter.ownerCharacterId, source.characterId),
          eq(campaignCharacter.isNpc, true), eq(campaignCharacter.npcKind, "creature"), isNull(campaignCharacter.archivedAt)))
        .orderBy(asc(campaignCharacter.name), asc(campaignCharacter.id)) : [];
    const activeIds = await activeEncounterCharacters(tx, [source.characterId, ...companions.map(row => row.characterId)], false);
    const eligible = activeIds.has(source.characterId) ? [] : companions.filter(row => !activeIds.has(row.characterId));
    return {
      canChooseTarget: eligible.length > 0,
      options: [{
        characterId: source.characterId,
        name: eligible.length ? `Self · ${source.name}` : source.name,
        isNpc: source.isNpc,
        npcKind: source.npcKind,
      }, ...eligible.map(row => ({ ...row, isNpc: true, npcKind: "creature" as const }))],
    };
  }
  const rows = await tx
    .select({
      characterId: campaignCharacter.id,
      name: campaignCharacter.name,
      isNpc: campaignCharacter.isNpc,
      npcKind: campaignCharacter.npcKind,
    })
    .from(campaignCharacter)
    .where(and(
      eq(campaignCharacter.campaignId, source.campaignId),
      isNull(campaignCharacter.archivedAt),
    ))
    .orderBy(asc(campaignCharacter.name), asc(campaignCharacter.id));
  return {
    canChooseTarget: true,
    options: rows.map((row) => ({
      characterId: row.characterId,
      name: row.name,
      isNpc: row.isNpc,
      npcKind: row.npcKind === "creature" ? "creature" : "race",
    })),
  };
}

async function activeEncounterCharacters(tx: ActiveHealthTransaction, characterIds: number[], lock: boolean) {
  const query = tx.select({ characterId: campaignSessionEncounterParticipant.characterId, status: campaignSessionEncounter.status, encounterType: campaignSessionEncounter.encounterType })
    .from(campaignSessionEncounterParticipant).innerJoin(campaignSessionEncounter, eq(campaignSessionEncounter.id, campaignSessionEncounterParticipant.encounterId))
    .where(inArray(campaignSessionEncounterParticipant.characterId, characterIds)).orderBy(asc(campaignSessionEncounter.id));
  const rows = await (lock ? query.for("share", { of: campaignSessionEncounter }) : query);
  return new Set(rows.filter(row => row.status === "active" && row.encounterType === "combat").map(row => row.characterId));
}

/** Companion targeting is a narrow, out-of-combat permission over the existing NPC. */
async function authorizeCompanionItemTarget(tx: ActiveHealthTransaction, request: ItemUseRequest, userId: string, lock: boolean) {
  if (request.targetCharacterId === null || request.targetCharacterId === request.sourceCharacterId) return;
  const source = await loadAccessEntity(tx, request.sourceCharacterId, userId, false);
  const target = await loadAccessEntity(tx, request.targetCharacterId, userId, false);
  const roles = (await tx.select({ role: userRole.role }).from(userRole).where(eq(userRole.userId, userId))).map(row => row.role);
  if (!canExecuteItemUse({ userId, roles }, source, target)) throw new Error("You do not have permission to use this Item with that source and target.");
  if (roles.includes("god") && source.campaignOwnerUserId === userId) return;
  // Encounter locks precede Campaign/Character locks; ownership operations also serialize on the Campaign.
  if ((await activeEncounterCharacters(tx, [source.characterId, target.characterId], lock)).size) {
    throw new Error("Companion Item use is available outside active encounters. Encounter use is a later pass.");
  }
  const access = await authorizeOwnedCreatureInTransaction(tx, source.characterId, target.characterId, userId, lock);
  if (!access.canChange) throw new Error("Restore the Campaign, Character, and Creature before using Items on this companion.");
}

export async function prepareCharacterItemUse(
  input: ItemUseRequest,
): Promise<ItemUsePreparation> {
  const request = validateRequest(input);
  const session = await requireSession();
  return db.transaction((tx) => prepareCharacterItemUseInTransaction(
    tx,
    request,
    session.user.id,
  ));
}

async function assertStandalonePlayerItemTiming(
  tx: ActiveHealthTransaction,
  characterId: number,
  actingUserId: string,
) {
  await assertNoActiveCombatCharacters(tx, [characterId]);
  const roles = await tx.select({ role: userRole.role }).from(userRole).where(eq(userRole.userId, actingUserId));
  if (roles.some(({ role }) => role === "god")) return null;
  const context = await resolveActivePlayerEncounterInTransaction(tx, characterId, actingUserId);
  if (!context) return null;
  const [initiative] = await tx.select({ status: campaignSessionEncounterInitiative.status })
    .from(campaignSessionEncounterInitiative)
    .where(eq(campaignSessionEncounterInitiative.encounterId, context.encounterId))
    .limit(1);
  if (initiative?.status === "active") {
    throw new Error("G.O.D. TIMING RULING REQUIRED: this Item has no universal Initiative Cost and cannot be used directly during active Initiative.");
  }
  return context;
}

/** Caller-owned preview boundary used by Tabletop Operations. */
export async function prepareCharacterItemUseInTransaction(
  tx: ActiveHealthTransaction,
  input: ItemUseRequest,
  actingUserId: string,
): Promise<ItemUsePreparation> {
  const request = validateRequest(input);
  await assertStandalonePlayerItemTiming(tx, request.sourceCharacterId, actingUserId);
  await assertFormEquipmentUseInTransaction(tx, request.sourceCharacterId, request.formEquipmentReason ? { userId: actingUserId, reason: request.formEquipmentReason } : null);
  await authorizeCompanionItemTarget(tx, request, actingUserId, false);
  const roles = await tx
    .select({ role: userRole.role })
    .from(userRole)
    .where(eq(userRole.userId, actingUserId));
  const source = await loadAccessEntity(tx, request.sourceCharacterId, actingUserId, false);
  const targets = await listTargetOptions(
    tx,
    source,
    actingUserId,
    roles.map(({ role }) => role),
  );
  const loaded = await loadUse(tx, request, actingUserId, false);
  return { plan: loaded.plan, targetOptions: targets.options, canChooseTarget: targets.canChooseTarget };
}

/** Executes one Item use inside a transaction owned by the caller. */
export async function executeCharacterItemUseInCallerTransaction(
  tx: ActiveHealthTransaction,
  input: ItemUseRequest,
  actingUserId: string,
  onPersistedEffect?: PersistedMechanicalEffectObserver,
  verifyPlan?: (plan: ItemUsePreparation["plan"]) => void | Promise<void>,
): Promise<ItemUseExecutionResult> {
  const request = validateRequest(input);
  const liveContext = await assertStandalonePlayerItemTiming(tx, request.sourceCharacterId, actingUserId);
  if (request.targetCharacterId !== null) await assertNoActiveCombatCharacters(tx, [request.targetCharacterId]);
  await authorizeCompanionItemTarget(tx, request, actingUserId, true);
  let loaded: LoadedUse | null = null;
  const result = await executeItemUseInTransaction(async (execute) => execute({
    loadAndPlan: async () => {
      await lockEquipmentStateCharacterInTransaction(tx, request.sourceCharacterId);
      await assertFormEquipmentUseInTransaction(tx, request.sourceCharacterId, request.formEquipmentReason ? { userId: actingUserId, reason: request.formEquipmentReason } : null);
      await lockActiveItemRootInTransaction(tx, request.itemId);
      loaded = await loadUse(tx, request, actingUserId, true);
      await verifyPlan?.(loaded.plan);
      return loaded.plan;
    },
    consumeResource: async (resource) => {
      if (resource.kind === "stack") {
        if (resource.useMode === "unlimited") return;
        await assertConsumableHasInactiveQuantityInTransaction(tx, {
          characterId: request.sourceCharacterId,
          itemId: request.itemId,
          ownedQuantity: resource.before,
          consumeQuantity: resource.before - resource.after,
        });
        if (resource.after === 0) {
          const deleted = await tx.delete(campaignCharacterItem).where(and(
            eq(campaignCharacterItem.characterId, request.sourceCharacterId),
            eq(campaignCharacterItem.itemId, request.itemId),
          )).returning({ itemId: campaignCharacterItem.itemId });
          if (!deleted.length) throw new Error("The owned Item stack changed before use could resolve.");
          await reconcileItemPassiveEffectsInTransaction(tx, request.sourceCharacterId, [request.itemId]);
          return;
        }
        const updated = await tx.update(campaignCharacterItem).set({ quantity: resource.after }).where(and(
          eq(campaignCharacterItem.characterId, request.sourceCharacterId),
          eq(campaignCharacterItem.itemId, request.itemId),
        )).returning({ itemId: campaignCharacterItem.itemId });
        if (!updated.length) throw new Error("The owned Item stack changed before use could resolve.");
        await reconcileItemPassiveEffectsInTransaction(tx, request.sourceCharacterId, [request.itemId]);
        return;
      }
      const spent = await spendItemChargesInTransaction(tx, {
        characterId: request.sourceCharacterId,
        itemId: request.itemId,
        instanceId: resource.instanceId,
      });
      if (spent.currentCharges !== resource.after) {
        throw new Error("The authoritative Charge spend no longer matches the planned Item use.");
      }
    },
    applyAutomaticEffect: async (effect) => {
      const context = loaded;
      if (!context) throw new Error("The planned Item effect lost its authoritative target state.");
      const persisted = await persistPlannedMechanicalEffectInTransaction(tx, {
        plan: effect.plan,
        targetCharacterId: context.plan.target.characterId,
        sourceEffectKey: String(effect.effectId),
        targetAnatomy: context.targetAnatomy,
      });
      if (persisted && onPersistedEffect) await onPersistedEffect(persisted);
    },
  }));
  if (liveContext) {
    await publishTabletopInvalidationInTransaction(tx, {
      campaignId: liveContext.campaignId,
      sessionId: liveContext.sessionId,
      sceneId: liveContext.sceneId,
      encounterId: liveContext.encounterId,
      characterIds: [],
      category: "character-state",
    });
  }
  return result;
}

export async function executeCharacterItemUse(
  input: ItemUseRequest,
): Promise<ItemUseExecutionResult> {
  const request = validateRequest(input);
  const session = await requireSession();
  const result = await db.transaction(async tx=>{
    const {assertFormOrdinaryActionAllowedInTransaction}=await import('@/features/forms/form-lifecycle-service');
    await assertFormOrdinaryActionAllowedInTransaction(tx,request.sourceCharacterId);
    const result=await executeCharacterItemUseInCallerTransaction(tx,request,session.user.id);
    const {reconcileFormLifecycleInTransaction}=await import('@/features/forms/form-runtime-service');
    await reconcileFormLifecycleInTransaction(tx,{characterIds:[request.sourceCharacterId,result.target.characterId],cause:'Completed sheet Item effects'});
    return result;
  });

  revalidatePath(`/realms/characters/${request.sourceCharacterId}`);
  revalidatePath(`/heavens/characters/${request.sourceCharacterId}`);
  revalidatePath(`/heavens/npcs/${request.sourceCharacterId}`);
  if (request.targetCharacterId !== null && request.targetCharacterId !== request.sourceCharacterId) {
    revalidatePath(`/realms/characters/${request.targetCharacterId}`);
    revalidatePath(`/heavens/characters/${request.targetCharacterId}`);
    revalidatePath(`/heavens/npcs/${request.targetCharacterId}`);
  }
  return result;
}
