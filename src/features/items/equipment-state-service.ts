import {itemArmorLayer} from "@/db/game-ruling-schema";
import {checkWornLayers} from "./armor-layers";
import type { LiveStamp } from "@/features/tabletop-multiplayer/model";
import { assertFormEquipmentUseInTransaction } from '@/features/forms/form-capability-service';
import { effectiveAttributeInTransaction } from '@/features/forms/effective-form-service';
import { assertCharacterCombatWritableInTransaction } from "@/features/tabletop-operations/combat-freeze-service";
import { equipmentWindow } from "@/features/tabletop-multiplayer/intent";
import { publishCharacterStateInvalidationInTransaction } from "@/features/tabletop-operations/tabletop-live-events";
import "server-only";
import { armorCoverageDraftKey } from "./armor-coverage";

import { and, asc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { userRole } from "@/db/authorization-schema";
import { campaign, campaignPlayer } from "@/db/campaign-schema";
import {
  armorLocation,
  armorLocationReference,
  armorProfile,
  item,
  itemPassiveEffect,
  itemPower,
  itemPowerEffect,
  weaponFiringMode,
  weaponProfile,
} from "@/db/item-schema";
import {
  campaignCharacter,
  campaignCharacterAttribute,
  campaignCharacterActiveCondition,
  campaignCharacterActiveModifier,
  campaignCharacterItem,
  campaignCharacterItemEquipmentState,
  campaignCharacterItemInstance,
} from "@/db/realm-schema";
import {
  endModifierInTransaction,
  readActiveEffectsInTransaction,
  resolveConditionInTransaction,
  type ActiveEffectsTransaction,
} from "@/features/active-state/active-effects-service";
import type { ActiveEffectsView } from "@/features/active-state/active-effects";
import {
  canMutateActiveHealth,
  canReadActiveState,
} from "@/features/active-state/authorization";
import { persistPlannedMechanicalEffectInTransaction } from "@/features/active-state/mechanical-effect-service";
import {
  getCharacterWeaponDamage,
  getCharacterWeaponDamageAttributeKeys,
  getCharacterWeaponDamageSummary,
  type CharacterWeaponDamageInput,
} from "@/features/characters/character-sheet-rules";
import {
  CHARACTER_ATTRIBUTE_KEYS,
  type CharacterAttributeKey,
} from "@/features/characters/models";
import { decodeMechanicalEffect, planMechanicalEffect } from "@/features/mechanical-effects";
import { requireSession } from "@/lib/server-access";
import { lockActiveItemRootInTransaction } from "./active-item-root-service";
import { validateContainmentOwnershipMutationInTransaction } from "./containment-ownership-service";
import { assertInstanceCanBeWornInTransaction, assertStackCanBeWornInTransaction } from "./inventory-physical-service";
import { assertExactInventoryAvailable, assertLooseStackAvailable, readInventoryAccessInTransaction } from "./inventory-access-service";
import { resolveInventoryAvailability, type InventoryAccessGraph } from "./inventory-access";
import { resolveFirearmFiringMode } from "./firearm-timing";

import {
  ACTIVE_EQUIPMENT_STATES,
  EQUIPMENT_STATES,
  getActiveStackQuantity,
  getInactiveStackQuantity,
  passiveLifecycleLabel,
  passiveSourceEffectKey,
  passiveSourceEffectKeyForOwner,
  shouldPassiveEffectBeActive,
  stateSatisfiesEquipmentRequirement,
  validatePassiveItemEffect,
  type ActiveEquipmentState,
  type ActiveManualPassiveEffect,
  type CharacterEquipmentStateView,
  type EquipmentState,
  type ItemPassiveEffectDefinition,
  type PassiveRequiredEquipmentState,
} from "./equipment-state";

export type EquipmentStateTransaction = ActiveEffectsTransaction;

export type SetStackEquipmentStateCommand = {
  characterId: number;
  itemId: number;
  state: ActiveEquipmentState;
  quantity: number;
  includeEffectHistory?: boolean;
  formEquipmentReason?: string;
};

export type SetInstanceEquipmentStateCommand = {
  characterId: number;
  instanceId: number;
  state: EquipmentState;
  includeEffectHistory?: boolean;
  formEquipmentReason?: string;
};

export type EquipmentStateMutationResult = {
  equipmentState: CharacterEquipmentStateView;
  activeEffects: ActiveEffectsView;
};

type OwnedEquipmentSnapshot = {
  stacks: Array<{
    itemId: number;
    itemName: string;
    equipmentGroup: string;
    ownedQuantity: number;
  }>;
  instances: Array<{
    isMagazine?: boolean;
    instanceId: number;
    itemId: number;
    itemName: string;
    equipmentGroup: string;
    currentCharges: number;
    state: EquipmentState;
  }>;
  activeStackQuantities: Map<number, Partial<Record<ActiveEquipmentState, number>>>;
};

type LoadedPassiveEffect = ItemPassiveEffectDefinition & {
  id: number;
  itemId: number;
  itemName: string;
  sortOrder: number;
  sourceKind: "legacy" | "power";
  powerId: number | null;
  ownerKey?: string;
};

function positiveId(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${label} must reference a saved record.`);
  return value;
}

export function requireEquipmentState(value: string): EquipmentState {
  if (!EQUIPMENT_STATES.includes(value as EquipmentState)) throw new Error("Equipment State must be Inactive, Equipped, Worn, or Wielded.");
  return value as EquipmentState;
}

export async function lockEquipmentStateCharacterInTransaction(tx: EquipmentStateTransaction, characterId: number): Promise<void> {
  positiveId(characterId, "Equipment State Character");
  const rows = await tx.select({ id: campaignCharacter.id }).from(campaignCharacter)
    .where(eq(campaignCharacter.id, characterId)).limit(1).for("update");
  if (!rows.length) throw new Error("Character not found for Equipment State.");
}

async function loadOwnedEquipmentInTransaction(
  tx: EquipmentStateTransaction,
  characterId: number,
): Promise<OwnedEquipmentSnapshot> {
  const stacks = await tx.select({
      itemId: campaignCharacterItem.itemId,
      itemName: item.name,
      equipmentGroup: item.equipmentGroup,
      ownedQuantity: campaignCharacterItem.quantity,
    }).from(campaignCharacterItem)
      .innerJoin(item, eq(item.id, campaignCharacterItem.itemId))
      .where(and(eq(campaignCharacterItem.characterId, characterId), eq(item.catalogScope, "equipment")))
      .orderBy(asc(item.name), asc(item.id));
  const stateRows = await tx.select({
      itemId: campaignCharacterItemEquipmentState.itemId,
      state: campaignCharacterItemEquipmentState.state,
      quantity: campaignCharacterItemEquipmentState.quantity,
    }).from(campaignCharacterItemEquipmentState)
      .where(eq(campaignCharacterItemEquipmentState.characterId, characterId))
      .orderBy(asc(campaignCharacterItemEquipmentState.itemId), asc(campaignCharacterItemEquipmentState.state));
  const instances = await tx.select({
      instanceId: campaignCharacterItemInstance.id,
      itemId: campaignCharacterItemInstance.itemId,
      itemName: item.name,
      equipmentGroup: item.equipmentGroup,
      currentCharges: campaignCharacterItemInstance.currentCharges,
      isMagazine: sql<boolean>`exists(select 1 from magazine_profiles where magazine_profiles.item_id = ${item.id})`,
      state: campaignCharacterItemInstance.equipmentState,
    }).from(campaignCharacterItemInstance)
      .innerJoin(item, eq(item.id, campaignCharacterItemInstance.itemId))
      .where(and(
        eq(campaignCharacterItemInstance.characterId, characterId),
        isNull(campaignCharacterItemInstance.retiredAt),
        eq(item.catalogScope, "equipment"),
      ))
      .orderBy(asc(item.name), asc(campaignCharacterItemInstance.id));
  const activeStackQuantities = new Map<number, Partial<Record<ActiveEquipmentState, number>>>();
  for (const row of stateRows) {
    if (!ACTIVE_EQUIPMENT_STATES.includes(row.state as ActiveEquipmentState)) {
      throw new Error("Persisted stack Equipment State is invalid.");
    }
    const states = activeStackQuantities.get(row.itemId) ?? {};
    states[row.state as ActiveEquipmentState] = row.quantity;
    activeStackQuantities.set(row.itemId, states);
  }
  return {
    stacks: stacks.map((row) => ({
      ...row,
      equipmentGroup: row.equipmentGroup ?? "general",
    })),
    instances: instances.map((row) => ({
      ...row,
      equipmentGroup: row.equipmentGroup ?? "general",
      state: requireEquipmentState(row.state),
    })),
    activeStackQuantities,
  };
}

/** Read only physically available choices already activated by Equipment State. */
export async function readEquippedVisualItemsInTransaction(tx: EquipmentStateTransaction, characterId: number) {
  const owned = await loadOwnedEquipmentInTransaction(tx, characterId);
  const items = new Map<number, { itemId: number; itemName: string; states: ActiveEquipmentState[] }>();
  function add(itemId: number, itemName: string, state: ActiveEquipmentState) {
    const existing = items.get(itemId);
    if (!existing) items.set(itemId, { itemId, itemName, states: [state] });
    else if (!existing.states.includes(state)) existing.states.push(state);
  }
  const stacks = owned.stacks.filter(({ itemId }) => getActiveStackQuantity(owned.activeStackQuantities.get(itemId) ?? {}) > 0);
  if (stacks.length === 0 && owned.instances.every(({ state }) => state === "inactive")) return [];
  const inventory = await readInventoryAccessInTransaction(tx, characterId);
  const availableStacks = new Set(inventory.stacks.filter(row => row.looseQuantity > 0).map(row => row.itemId));
  for (const { itemId, itemName } of stacks) {
    if (!availableStacks.has(itemId)) continue;
    const active = owned.activeStackQuantities.get(itemId)!;
    for (const state of ACTIVE_EQUIPMENT_STATES) if ((active[state] ?? 0) > 0) add(itemId, itemName, state);
  }
  for (const { itemId, itemName, instanceId, state } of owned.instances) {
    if (state !== "inactive" && resolveInventoryAvailability(inventory, { instanceId }).usable) add(itemId, itemName, state);
  }
  return [...items.values()];
}

async function loadPassiveEffectsInTransaction(
  tx: EquipmentStateTransaction,
  itemIds: readonly number[],
): Promise<LoadedPassiveEffect[]> {
  if (!itemIds.length) return [];
  const rows = await tx.select({
    id: itemPassiveEffect.id,
    itemId: itemPassiveEffect.itemId,
    itemName: item.name,
    catalogScope: item.catalogScope,
    requiredEquipmentState: itemPassiveEffect.requiredEquipmentState,
    schemaVersion: itemPassiveEffect.schemaVersion,
    effectJson: itemPassiveEffect.effectJson,
    sortOrder: itemPassiveEffect.sortOrder,
  }).from(itemPassiveEffect)
    .innerJoin(item, eq(item.id, itemPassiveEffect.itemId))
    .where(inArray(itemPassiveEffect.itemId, [...itemIds]))
    .orderBy(asc(itemPassiveEffect.itemId), asc(itemPassiveEffect.sortOrder), asc(itemPassiveEffect.id));
  const loaded: LoadedPassiveEffect[] = rows.map((row) => {
    if (row.catalogScope !== "equipment") throw new Error(`Inventory Item ${row.itemName} cannot define active Equipment passives.`);
    const definition = validatePassiveItemEffect({
      id: row.id,
      requiredEquipmentState: row.requiredEquipmentState as PassiveRequiredEquipmentState,
      effect: decodeMechanicalEffect({ schemaVersion: row.schemaVersion, effectJson: row.effectJson }),
    });
    return { ...definition, id: row.id, itemId: row.itemId, itemName: row.itemName, sortOrder: row.sortOrder,
      sourceKind: "legacy" as const, powerId: null };
  });
  const powerRows = await tx.select({
    id: itemPowerEffect.id,
    powerId: itemPower.id,
    itemId: item.id,
    itemName: item.name,
    catalogScope: item.catalogScope,
    requiredEquipmentState: itemPower.requiredEquipmentState,
    schemaVersion: itemPowerEffect.schemaVersion,
    effectJson: itemPowerEffect.effectJson,
    sortOrder: itemPowerEffect.sortOrder,
  }).from(itemPowerEffect)
    .innerJoin(itemPower, eq(itemPower.id, itemPowerEffect.itemPowerId))
    .innerJoin(item, eq(item.id, itemPower.itemId))
    .where(and(inArray(itemPower.itemId, [...itemIds]), eq(itemPower.trigger, "passive")))
    .orderBy(asc(itemPower.itemId), asc(itemPower.sortOrder), asc(itemPowerEffect.sortOrder), asc(itemPowerEffect.id));
  for (const row of powerRows) {
    if (row.catalogScope !== "equipment") throw new Error(`Inventory Item ${row.itemName} cannot define active Equipment passives.`);
    const definition = validatePassiveItemEffect({
      id: row.id,
      requiredEquipmentState: row.requiredEquipmentState as PassiveRequiredEquipmentState,
      effect: decodeMechanicalEffect({ schemaVersion: row.schemaVersion, effectJson: row.effectJson }),
    });
    loaded.push({ ...definition, id: row.id, itemId: row.itemId, itemName: row.itemName, sortOrder: row.sortOrder,
      sourceKind: "power", powerId: row.powerId });
  }
  return loaded;
}

function eligiblePassiveOwnerKeys(
  snapshot: OwnedEquipmentSnapshot,
  inventoryAccess: InventoryAccessGraph,
  itemId: number,
  requiredEquipmentState: PassiveRequiredEquipmentState,
): string[] {
  // Passives require carried custody and Equipment State, independently of
  // closure/access and the Loose requirement for operational Armor/Weapons.
  const instances = snapshot.instances.filter((instance) => instance.itemId === itemId
    && resolveInventoryAvailability(inventoryAccess, { instanceId: instance.instanceId }).custody === "carried"
    && stateSatisfiesEquipmentRequirement(instance.state, requiredEquipmentState));
  const stack = inventoryAccess.stacks.find(row => row.itemId === itemId);
  const carriedContained = stack?.allocations.reduce((total, row) => total + (
    resolveInventoryAvailability(inventoryAccess, { itemId, containerInstanceId: row.containerInstanceId }).custody === "carried"
      ? row.quantity : 0
  ), 0) ?? 0;
  const activeStackQuantities = snapshot.activeStackQuantities.get(itemId) ?? {};
  const stackActive = (stack?.looseQuantity ?? 0) + carriedContained > 0
    && getActiveStackQuantity(activeStackQuantities) > 0
    && shouldPassiveEffectBeActive({
      requiredEquipmentState,
      activeStackQuantities,
      instanceStates: [],
    });
  return [
    ...(stackActive ? ["stack"] : []),
    ...instances.map(instance => `instance:${instance.instanceId}`),
  ];
}

export async function readCharacterEquipmentStateInTransaction(
  tx: EquipmentStateTransaction,
  characterId: number,
): Promise<CharacterEquipmentStateView> {
  positiveId(characterId, "Equipment State Character");
  const snapshot = await loadOwnedEquipmentInTransaction(tx, characterId);
  const inventoryAccess = await readInventoryAccessInTransaction(tx, characterId);
  const operational = (entry: { instanceId: number | null; itemId: number }) => entry.instanceId !== null
    ? resolveInventoryAvailability(inventoryAccess, { instanceId: entry.instanceId }).usable
    : (inventoryAccess.stacks.find(row => row.itemId === entry.itemId)?.looseQuantity ?? 0) > 0;
  const itemIds = [...new Set([
    ...snapshot.stacks.map(({ itemId }) => itemId),
    ...snapshot.instances.map(({ itemId }) => itemId),
  ])];
  const activeItemIds = itemIds.filter((itemId) => (
    getActiveStackQuantity(snapshot.activeStackQuantities.get(itemId) ?? {}) > 0
    || snapshot.instances.some((entry) => entry.itemId === itemId && entry.state !== "inactive")
  ));
  const passives = await loadPassiveEffectsInTransaction(tx, activeItemIds);
  const armorRows = activeItemIds.length ? await tx.select().from(armorProfile).where(inArray(armorProfile.itemId, activeItemIds)) : [];
  const weaponRows = activeItemIds.length ? await tx.select().from(weaponProfile).where(inArray(weaponProfile.itemId, activeItemIds)) : [];
  const weaponProfileIds = weaponRows.map(({ id }) => id);
  const firingModeRows = weaponProfileIds.length ? await tx.select().from(weaponFiringMode)
    .where(inArray(weaponFiringMode.weaponProfileId, weaponProfileIds))
    .orderBy(asc(weaponFiringMode.weaponProfileId), asc(weaponFiringMode.sortOrder), asc(weaponFiringMode.id)) : [];
  const ammunitionItemIds = [...new Set(weaponRows.flatMap((profile) => (
    profile.ammunitionItemId === null ? [] : [profile.ammunitionItemId]
  )))];
  const ammunitionRows = ammunitionItemIds.length ? await tx.select({
    itemId: item.id,
    itemName: item.name,
    damage: weaponProfile.damage,
    damageType: weaponProfile.damageType,
    cyclingInitiativeModifier: weaponProfile.ammunitionCyclingInitiativeModifier,
    recoilResetInitiativeModifier: weaponProfile.ammunitionRecoilResetInitiativeModifier,
  }).from(item)
    .leftJoin(weaponProfile, eq(weaponProfile.itemId, item.id))
    .where(inArray(item.id, ammunitionItemIds)) : [];
  const attributeRows = await tx.select({
    attributeKey: campaignCharacterAttribute.attributeKey,
    value: campaignCharacterAttribute.value,
  }).from(campaignCharacterAttribute)
    .where(eq(campaignCharacterAttribute.characterId, characterId));
  const locationRows = activeItemIds.length ? await tx.select({ itemId: armorLocation.itemId, locationCode: armorLocation.locationCode, label: armorLocationReference.locationName }).from(armorLocation)
    .leftJoin(armorLocationReference, eq(armorLocationReference.locationCode, armorLocation.locationCode))
    .where(inArray(armorLocation.itemId, activeItemIds)).orderBy(asc(armorLocation.itemId), asc(armorLocation.sortOrder)) : [];
  const layers = activeItemIds.length ? await tx.select().from(itemArmorLayer).where(inArray(itemArmorLayer.itemId,activeItemIds)) : [];
  const layerByItem = new Map(layers.map(row=>[row.itemId,row.layer]));
  const armorByItem = new Map(armorRows.map((row) => [row.itemId, row]));
  const weaponByItem = new Map(weaponRows.map((row) => [row.itemId, row]));
  const ammunitionByItem = new Map(ammunitionRows.map((row) => [row.itemId, row]));
  const firingModesByProfile = new Map<number, typeof firingModeRows>();
  for (const mode of firingModeRows) firingModesByProfile.set(mode.weaponProfileId, [...(firingModesByProfile.get(mode.weaponProfileId) ?? []), mode]);
  const attributes = Object.fromEntries(CHARACTER_ATTRIBUTE_KEYS.map((key) => [key, 0])) as Record<CharacterAttributeKey, number>;
  const presentAttributeKeys = new Set<CharacterAttributeKey>();
  for (const row of attributeRows) {
    if (CHARACTER_ATTRIBUTE_KEYS.includes(row.attributeKey as CharacterAttributeKey)) {
      const key = row.attributeKey as CharacterAttributeKey;
      attributes[key] = await effectiveAttributeInTransaction(tx, characterId, key, row.value);
      presentAttributeKeys.add(key);
    }
  }
  const weaponRuntimeFields = (profile: (typeof weaponRows)[number]) => {
    const ammunition = profile.ammunitionItemId === null ? null : ammunitionByItem.get(profile.ammunitionItemId) ?? null;
    const timingFields = {
      rangeMode: profile.rangeMode as CharacterWeaponDamageInput["rangeMode"],
      distanceUnit: profile.distanceUnit,
      ammunitionTiming: ammunition ? {
        itemId: ammunition.itemId,
        itemName: ammunition.itemName,
        cyclingInitiativeModifier: ammunition.cyclingInitiativeModifier ?? 0,
        recoilResetInitiativeModifier: ammunition.recoilResetInitiativeModifier ?? 0,
      } : null,
      firingModes: (firingModesByProfile.get(profile.id) ?? []).map((mode) => resolveFirearmFiringMode({
        id: mode.id,
        name: mode.name,
        sortOrder: mode.sortOrder,
        baseCyclingInitiativeCost: mode.baseCyclingInitiativeCost,
        baseRecoilResetInitiativeCost: mode.baseRecoilResetInitiativeCost,
        deliveryCadence: mode.deliveryCadence as "per-trigger" | "sustained-per-initiative" | null,
        roundsPerCadence: mode.roundsPerCadence,
        mechanicsReviewRequired: mode.mechanicsReviewRequired,
      }, ammunition?.cyclingInitiativeModifier ?? 0, ammunition?.recoilResetInitiativeModifier ?? 0)),
    };
    const damageInput: CharacterWeaponDamageInput = {
      rangeMode: profile.rangeMode as CharacterWeaponDamageInput["rangeMode"],
      reachDistance: profile.reachDistance,
      shortRangeDistance: profile.shortRangeDistance,
      mediumRangeDistance: profile.mediumRangeDistance,
      longRangeDistance: profile.longRangeDistance,
      damageSource: profile.damageSource,
      damage: profile.damage,
      damageType: profile.damageType,
      ammunitionItemId: profile.ammunitionItemId,
      ammunitionItemName: ammunition?.itemName ?? null,
      ammunitionDamage: ammunition?.damage ?? null,
      ammunitionDamageType: ammunition?.damageType ?? null,
      weaponType: profile.weaponType,
      rangeText: profile.rangeText,
      reachText: profile.reachText,
    };
    const resolved = getCharacterWeaponDamage(damageInput);
    const requiredAttributes = getCharacterWeaponDamageAttributeKeys(damageInput);
    if (!requiredAttributes.every((key) => presentAttributeKeys.has(key))) {
      return {
        damage: resolved.damage ?? "",
        damageType: resolved.damageType ?? "",
        authoredDamage: "",
        authoredDamageModifier: "required Character Attribute unavailable",
        authoredDamageSourceName: resolved.sourceName,
        ...timingFields,
      };
    }
    const summary = getCharacterWeaponDamageSummary(damageInput, attributes);
    return {
      damage: resolved.damage ?? "",
      damageType: resolved.damageType ?? "",
      authoredDamage: summary.totalDamage === "\u2014" ? "" : summary.totalDamage,
      authoredDamageModifier: summary.modifier,
      authoredDamageSourceName: resolved.sourceName,
      ...timingFields,
    };
  };
  const locationsByItem = new Map<number, string[]>();
  for (const row of locationRows) locationsByItem.set(row.itemId, [...(locationsByItem.get(row.itemId) ?? []), armorCoverageDraftKey(row.locationCode, row.label)]);

  const activeManualPassives: ActiveManualPassiveEffect[] = passives.flatMap((entry) => (
    entry.effect.kind === "manual"
      && eligiblePassiveOwnerKeys(snapshot, inventoryAccess, entry.itemId, entry.requiredEquipmentState).length > 0
      ? [{
          passiveEffectId: entry.id,
          itemId: entry.itemId,
          itemName: entry.itemName,
          requiredEquipmentState: entry.requiredEquipmentState,
          lifecycleLabel: passiveLifecycleLabel(entry.requiredEquipmentState),
          title: entry.effect.title,
          description: entry.effect.description,
        }]
      : []
  ));

  const wornArmor = [
    ...snapshot.stacks.flatMap((entry) => {
      const activeQuantity = snapshot.activeStackQuantities.get(entry.itemId)?.worn ?? 0;
      const profile = armorByItem.get(entry.itemId);
      return activeQuantity > 0 && profile ? [{
        ownershipKey: `stack:${entry.itemId}`,
        instanceId: null,
        itemId: entry.itemId,
        itemName: entry.itemName,
        activeQuantity,
        baseSoak: profile.baseSoak,
        coverage: profile.coverage,
        coveredLocationKeys: locationsByItem.get(entry.itemId) ?? [],
        layer: layerByItem.get(entry.itemId),
        armorType: profile.armorType,
        rulesText: profile.rulesText,
      }] : [];
    }),
    ...snapshot.instances.flatMap((entry) => {
      const profile = entry.state === "worn" ? armorByItem.get(entry.itemId) : null;
      return profile ? [{
        ownershipKey: `instance:${entry.instanceId}`,
        instanceId: entry.instanceId,
        itemId: entry.itemId,
        itemName: `${entry.itemName} · Copy #${entry.instanceId}`,
        activeQuantity: 1,
        baseSoak: profile.baseSoak,
        coverage: profile.coverage,
        coveredLocationKeys: locationsByItem.get(entry.itemId) ?? [],
        layer: layerByItem.get(entry.itemId),
        armorType: profile.armorType,
        rulesText: profile.rulesText,
      }] : [];
    }),
  ];
  const wieldedWeapons = [
    ...snapshot.stacks.flatMap((entry) => {
      const activeQuantity = snapshot.activeStackQuantities.get(entry.itemId)?.wielded ?? 0;
      const profile = weaponByItem.get(entry.itemId);
      return activeQuantity > 0 && profile ? [{
        ownershipKey: `stack:${entry.itemId}`,
        instanceId: null,
        itemId: entry.itemId,
        itemName: entry.itemName,
        activeQuantity,
        weaponType: profile.weaponType,
        handedness: profile.handedness,
        ...weaponRuntimeFields(profile),
        initiativeCost: profile.initiativeCost,
        range: profile.rangeText,
        reach: profile.reachText,
        rulesText: profile.rulesText,
      }] : [];
    }),
    ...snapshot.instances.flatMap((entry) => {
      const profile = entry.state === "wielded" ? weaponByItem.get(entry.itemId) : null;
      return profile ? [{
        ownershipKey: `instance:${entry.instanceId}`,
        instanceId: entry.instanceId,
        itemId: entry.itemId,
        itemName: `${entry.itemName} · Copy #${entry.instanceId}`,
        activeQuantity: 1,
        weaponType: profile.weaponType,
        handedness: profile.handedness,
        ...weaponRuntimeFields(profile),
        initiativeCost: profile.initiativeCost,
        range: profile.rangeText,
        reach: profile.reachText,
        rulesText: profile.rulesText,
      }] : [];
    }),
  ];
  return {
    characterId,
    stacks: snapshot.stacks.map((entry) => {
      const active = snapshot.activeStackQuantities.get(entry.itemId) ?? {};
      const activeQuantity = getActiveStackQuantity(active);
      return {
        ...entry,
        equippedQuantity: active.equipped ?? 0,
        wornQuantity: active.worn ?? 0,
        wieldedQuantity: active.wielded ?? 0,
        inactiveQuantity: getInactiveStackQuantity(entry.ownedQuantity, activeQuantity),
      };
    }),
    instances: snapshot.instances,
    wornArmor: wornArmor.filter(operational),
    wieldedWeapons: wieldedWeapons.filter(operational),
    activeManualPassives,
  };
}

export type PassiveReconciliationResult = {
  created: string[];
  ended: string[];
  resolved: string[];
  activeManualPassives: ActiveManualPassiveEffect[];
};

export async function reconcileItemPassiveEffectsInTransaction(
  tx: EquipmentStateTransaction,
  characterId: number,
  itemIds?: readonly number[],
): Promise<PassiveReconciliationResult> {
  await lockEquipmentStateCharacterInTransaction(tx, characterId);
  const snapshot = await loadOwnedEquipmentInTransaction(tx, characterId);
  const conditions = await tx.select().from(campaignCharacterActiveCondition).where(and(
      eq(campaignCharacterActiveCondition.characterId, characterId),
      eq(campaignCharacterActiveCondition.sourceKind, "item"),
      or(like(campaignCharacterActiveCondition.sourceEffectKey, "passive:%"), like(campaignCharacterActiveCondition.sourceEffectKey, "power:%"), like(campaignCharacterActiveCondition.sourceEffectKey, "instance:%")),
      isNull(campaignCharacterActiveCondition.resolvedAt),
    )).orderBy(asc(campaignCharacterActiveCondition.createdAt), asc(campaignCharacterActiveCondition.id));
  const modifiers = await tx.select().from(campaignCharacterActiveModifier).where(and(
      eq(campaignCharacterActiveModifier.characterId, characterId),
      eq(campaignCharacterActiveModifier.sourceKind, "item"),
      or(like(campaignCharacterActiveModifier.sourceEffectKey, "passive:%"), like(campaignCharacterActiveModifier.sourceEffectKey, "power:%"), like(campaignCharacterActiveModifier.sourceEffectKey, "instance:%")),
      isNull(campaignCharacterActiveModifier.endedAt),
    )).orderBy(asc(campaignCharacterActiveModifier.createdAt), asc(campaignCharacterActiveModifier.id));
  const requestedIds = itemIds ? new Set(itemIds.map((id) => positiveId(id, "Passive Item"))) : null;
  const ownedIds = [
    ...snapshot.stacks.map(({ itemId }) => itemId),
    ...snapshot.instances.map(({ itemId }) => itemId),
  ];
  const existingIds = [...conditions, ...modifiers].flatMap(({ sourceId }) => {
    const id = String(sourceId).startsWith("instance:") ? null : Number(sourceId);
    return id !== null && Number.isSafeInteger(id) && id > 0 ? [id] : [];
  });
  const reconciliationIds = [...new Set(requestedIds ? [...requestedIds] : [...ownedIds, ...existingIds])];
  const passives = await loadPassiveEffectsInTransaction(tx, reconciliationIds);
  const accessGraph = await readInventoryAccessInTransaction(tx, characterId);
  const desired = passives.flatMap(entry => (
    eligiblePassiveOwnerKeys(snapshot, accessGraph, entry.itemId, entry.requiredEquipmentState)
      .map(ownerKey => ({ ...entry, ownerKey }))
  ));
  const sourceEffectKey = (entry: LoadedPassiveEffect): string => {
    const base = entry.sourceKind === "legacy" ? passiveSourceEffectKey(entry.id) : `power:${entry.powerId}:effect:${entry.id}`;
    return passiveSourceEffectKeyForOwner(base, entry.ownerKey ?? "stack");
  };
  const desiredByKey = new Map(desired.map((entry) => [`${entry.itemId}:${sourceEffectKey(entry)}`, entry]));
  const persistedItemId = (sourceId: string): number | null => {
    const itemId = Number(sourceId);
    return Number.isSafeInteger(itemId) && itemId > 0 ? itemId : null;
  };
  const keptConditions = new Set<string>();
  const keptModifiers = new Set<string>();
  const result: PassiveReconciliationResult = { created: [], ended: [], resolved: [], activeManualPassives: [] };

  for (const condition of conditions) {
    const itemId = persistedItemId(condition.sourceId);
    if (itemId === null || requestedIds && !requestedIds.has(itemId)) continue;
    const key = `${itemId}:${condition.sourceEffectKey}`;
    const target = desiredByKey.get(key);
    if (target?.effect.kind === "condition.apply" && !keptConditions.has(key)) {
      keptConditions.add(key);
      continue;
    }
    await resolveConditionInTransaction(tx, characterId, condition.id, "Passive Item equipment requirement is no longer satisfied.");
    result.resolved.push(key);
  }
  for (const modifier of modifiers) {
    const itemId = persistedItemId(modifier.sourceId);
    if (itemId === null || requestedIds && !requestedIds.has(itemId)) continue;
    const key = `${itemId}:${modifier.sourceEffectKey}`;
    const target = desiredByKey.get(key);
    if (target?.effect.kind === "modifier.apply" && !keptModifiers.has(key)) {
      keptModifiers.add(key);
      continue;
    }
    await endModifierInTransaction(tx, characterId, modifier.id, "Passive Item equipment requirement is no longer satisfied.");
    result.ended.push(key);
  }

  for (const entry of desired) {
    const effectKey = sourceEffectKey(entry);
    const key = `${entry.itemId}:${effectKey}`;
    if (entry.effect.kind === "manual") {
      result.activeManualPassives.push({
        passiveEffectId: entry.id,
        itemId: entry.itemId,
        itemName: entry.itemName,
        requiredEquipmentState: entry.requiredEquipmentState,
        lifecycleLabel: passiveLifecycleLabel(entry.requiredEquipmentState),
        title: entry.effect.title,
        description: entry.effect.description,
      });
      continue;
    }
    if (entry.effect.kind !== "condition.apply" && entry.effect.kind !== "modifier.apply") continue;
    const alreadyActive = entry.effect.kind === "condition.apply" ? keptConditions.has(key) : keptModifiers.has(key);
    if (alreadyActive) continue;
    await lockActiveItemRootInTransaction(tx, entry.itemId);
    const plan = planMechanicalEffect({
      effect: entry.effect,
      source: { kind: "item", id: entry.itemId, name: entry.itemName },
      application: { targetCharacterId: characterId },
    });
    await persistPlannedMechanicalEffectInTransaction(tx, {
      plan,
      targetCharacterId: characterId,
      sourceEffectKey: effectKey,
    });
    result.created.push(key);
  }
  return result;
}

export async function validateEquipmentOwnershipMutationInTransaction(
  tx: EquipmentStateTransaction,
  input: {
    characterId: number;
    nextStackQuantities: readonly { itemId: number; quantity: number }[];
    removedInstanceIds: readonly number[];
  },
): Promise<void> {
  await assertCharacterCombatWritableInTransaction(tx, input.characterId);
  await lockEquipmentStateCharacterInTransaction(tx, input.characterId);
  const nextQuantities = new Map(input.nextStackQuantities.map(({ itemId, quantity }) => [itemId, quantity]));
  await validateContainmentOwnershipMutationInTransaction(tx, input);
  const stateRows = await tx.select({ itemId: campaignCharacterItemEquipmentState.itemId, quantity: campaignCharacterItemEquipmentState.quantity })
    .from(campaignCharacterItemEquipmentState)
    .where(eq(campaignCharacterItemEquipmentState.characterId, input.characterId));
  const activeByItem = new Map<number, number>();
  for (const row of stateRows) activeByItem.set(row.itemId, (activeByItem.get(row.itemId) ?? 0) + row.quantity);
  for (const [itemId, activeQuantity] of activeByItem) {
    if (activeQuantity > (nextQuantities.get(itemId) ?? 0)) {
      throw new Error("Reduce or remove active Equipment State before reducing that Item's owned quantity.");
    }
  }
  if (input.removedInstanceIds.length) {
    const rows = await tx.select({ id: campaignCharacterItemInstance.id, state: campaignCharacterItemInstance.equipmentState, loadedRounds: campaignCharacterItemInstance.loadedRounds })
      .from(campaignCharacterItemInstance)
      .where(and(
        eq(campaignCharacterItemInstance.characterId, input.characterId),
        inArray(campaignCharacterItemInstance.id, [...input.removedInstanceIds]),
        isNull(campaignCharacterItemInstance.retiredAt),
      )).for("update");
    if (rows.some((row) => row.loadedRounds > 0)) throw new Error("Empty the magazine before removing its owned copy.");
    if (rows.some(({ state }) => state !== "inactive")) {
      throw new Error("Set an owned Item copy to Inactive before removing it.");
    }
  }
}

export async function reconcileEquipmentAfterOwnershipMutationInTransaction(
  tx: EquipmentStateTransaction,
  characterId: number,
): Promise<void> {
  await lockEquipmentStateCharacterInTransaction(tx, characterId);
  const stateRows = await tx.select({ itemId: campaignCharacterItemEquipmentState.itemId }).from(campaignCharacterItemEquipmentState)
    .where(eq(campaignCharacterItemEquipmentState.characterId, characterId));
  const ownershipRows = await tx.select({ itemId: campaignCharacterItem.itemId }).from(campaignCharacterItem)
    .where(eq(campaignCharacterItem.characterId, characterId));
  const owned = new Set(ownershipRows.map(({ itemId }) => itemId));
  const orphanIds = [...new Set(stateRows.map(({ itemId }) => itemId).filter((itemId) => !owned.has(itemId)))];
  if (orphanIds.length) {
    await tx.delete(campaignCharacterItemEquipmentState).where(and(
      eq(campaignCharacterItemEquipmentState.characterId, characterId),
      inArray(campaignCharacterItemEquipmentState.itemId, orphanIds),
    ));
  }
  await reconcileItemPassiveEffectsInTransaction(tx, characterId);
}

export async function assertConsumableHasInactiveQuantityInTransaction(
  tx: EquipmentStateTransaction,
  input: { characterId: number; itemId: number; ownedQuantity: number; consumeQuantity: number },
): Promise<void> {
  await lockEquipmentStateCharacterInTransaction(tx, input.characterId);
  const rows = await tx.select({ quantity: campaignCharacterItemEquipmentState.quantity })
    .from(campaignCharacterItemEquipmentState)
    .where(and(
      eq(campaignCharacterItemEquipmentState.characterId, input.characterId),
      eq(campaignCharacterItemEquipmentState.itemId, input.itemId),
    ));
  await assertLooseStackAvailable(tx, input.characterId, input.itemId, input.consumeQuantity);
  const activeQuantity = rows.reduce((total, row) => total + row.quantity, 0);
  if (input.ownedQuantity - input.consumeQuantity < activeQuantity) {
    throw new Error("This Item use would consume an active equipped copy. Set enough copies to Inactive first.");
  }
}

type Access = { tx: EquipmentStateTransaction };
async function withEquipmentAccess<T>(
  characterId: number,
  access: "read" | "mutate",
  operation: (authorized: Access) => Promise<T>,
  stamp?: LiveStamp,
): Promise<T> {
  const session = await requireSession();
  return db.transaction(async (tx) => {
    const roles = await tx.select({ role: userRole.role }).from(userRole).where(eq(userRole.userId, session.user.id));
    const entities = await tx.select({ playerUserId: campaignCharacter.playerUserId, isNpc: campaignCharacter.isNpc, owner: campaign.createdByUserId, member: campaignPlayer.userId })
        .from(campaignCharacter).innerJoin(campaign, eq(campaign.id, campaignCharacter.campaignId))
        .leftJoin(campaignPlayer, and(eq(campaignPlayer.campaignId, campaignCharacter.campaignId), eq(campaignPlayer.userId, session.user.id)))
        .where(eq(campaignCharacter.id, characterId)).limit(1);
    const entity = entities[0];
    if (!entity) throw new Error("Character not found.");
    const roleNames = roles.map(({ role }) => role);
    const subject = { userId: session.user.id, roles: roleNames };
    const accessEntity = {
      playerUserId: entity.playerUserId,
      campaignOwnerUserId: entity.owner,
      isNpc: entity.isNpc,
      isCampaignMember: entity.member === session.user.id,
    };
    const authorized = access === "read"
      ? canReadActiveState(subject, accessEntity)
      : canMutateActiveHealth(subject, accessEntity);
    if (!authorized) throw new Error(`You do not have permission to ${access === "read" ? "view" : "manage"} this entity's Equipment State.`);
    if (access === "mutate") await equipmentWindow(tx,characterId,stamp);
    const result = await operation({ tx });
    if (access === "mutate") await publishCharacterStateInvalidationInTransaction(tx, characterId);
    return result;
  });
}

function withEquipmentReadAccess<T>(characterId: number, operation: (access: Access) => Promise<T>): Promise<T> {
  return withEquipmentAccess(characterId, "read", operation);
}

function withEquipmentMutationAccess(characterId: number, operation: (access: Access) => Promise<EquipmentStateMutationResult>, includeHistory=false, stamp?:LiveStamp): Promise<EquipmentStateMutationResult> {
  return withEquipmentAccess(characterId, "mutate", async access=>{
    await operation(access);
    const {reconcileFormLifecycleInTransaction}=await import('@/features/forms/form-runtime-service');
    await reconcileFormLifecycleInTransaction(access.tx,{characterIds:[characterId],cause:'Equipment state adjustment'});
    return {equipmentState:await readCharacterEquipmentStateInTransaction(access.tx,characterId),activeEffects:await readActiveEffectsInTransaction(access.tx,characterId,includeHistory)};
  },stamp);
}

export function getCharacterEquipmentState(characterId: number): Promise<CharacterEquipmentStateView> {
  return withEquipmentReadAccess(characterId, ({ tx }) => readCharacterEquipmentStateInTransaction(tx, characterId));
}

export type ReadyOwnedWeaponCommand = {
  formEquipmentReason?: string;
  characterId: number;
  itemId: number;
  instanceId: number | null;
  /** Absolute target makes a repeated stack request harmless. */
  wieldedQuantity: number;
};

export async function readyOwnedWeaponInTransaction(tx: EquipmentStateTransaction, command: ReadyOwnedWeaponCommand, formApproval?: { userId: string; reason: string } | null): Promise<EquipmentStateMutationResult> {
  const { assertOutsideCombatEquipmentHandling } = await import("./magazine-inventory-service");
  await assertOutsideCombatEquipmentHandling(tx, command.characterId);
  await lockEquipmentStateCharacterInTransaction(tx, command.characterId);
  await assertFormEquipmentUseInTransaction(tx, command.characterId, formApproval);
  positiveId(command.itemId, "Weapon");
  const [profile] = await tx.select({ id: weaponProfile.id }).from(weaponProfile)
    .innerJoin(item, eq(item.id, weaponProfile.itemId))
    .where(and(eq(item.id, command.itemId), isNull(item.archivedAt), eq(weaponProfile.profileRecordType, "Weapon")));
  if (!profile) throw new Error("Choose an active owned weapon.");
  const equipment = await readCharacterEquipmentStateInTransaction(tx, command.characterId);
  if (command.instanceId !== null) {
    const owned = equipment.instances.find((entry) => entry.instanceId === command.instanceId && entry.itemId === command.itemId);
    if (!owned) throw new Error("Choose an exact owned weapon copy.");
    return setInstanceEquipmentStateInTransaction(tx, { characterId: command.characterId, instanceId: owned.instanceId, state: "wielded" }, formApproval);
  }
  const owned = equipment.stacks.find((entry) => entry.itemId === command.itemId);
  if (!owned || !Number.isSafeInteger(command.wieldedQuantity) || command.wieldedQuantity < 1
    || command.wieldedQuantity > owned.ownedQuantity
    || ![owned.wieldedQuantity, owned.wieldedQuantity + 1].includes(command.wieldedQuantity)) {
    throw new Error("The weapon quantity changed. Refresh Equipment and choose a weapon again.");
  }
  if (command.wieldedQuantity > owned.wieldedQuantity && owned.inactiveQuantity === 0) {
    const from = owned.equippedQuantity > 0 ? "equipped" : "worn";
    await setStackEquipmentStateInTransaction(tx, { characterId: command.characterId, itemId: command.itemId,
      state: from, quantity: (from === "equipped" ? owned.equippedQuantity : owned.wornQuantity) - 1 }, formApproval);
  }
  return setStackEquipmentStateInTransaction(tx, { characterId: command.characterId, itemId: command.itemId,
    state: "wielded", quantity: command.wieldedQuantity }, formApproval);
}

export async function readyOwnedWeapon(command: ReadyOwnedWeaponCommand, stamp?:LiveStamp) {
  const session = await requireSession();
  return withEquipmentMutationAccess(command.characterId, ({ tx }) => readyOwnedWeaponInTransaction(tx, command, command.formEquipmentReason ? { userId: session.user.id, reason: command.formEquipmentReason } : null),false,stamp);
}

export async function setStackEquipmentStateInTransaction(
  tx: EquipmentStateTransaction,
  command: SetStackEquipmentStateCommand,
  formApproval?: { userId: string; reason: string } | null,
): Promise<EquipmentStateMutationResult> {
  await assertCharacterCombatWritableInTransaction(tx, command.characterId);
  positiveId(command.itemId, "Equipment Item");
  if (!ACTIVE_EQUIPMENT_STATES.includes(command.state)) throw new Error("Stack Equipment State must be Equipped, Worn, or Wielded.");
  if (!Number.isSafeInteger(command.quantity) || command.quantity < 0) throw new Error("Active Equipment quantity must be a whole number zero or greater.");
  await lockEquipmentStateCharacterInTransaction(tx, command.characterId);
  await assertFormEquipmentUseInTransaction(tx, command.characterId, formApproval);
  const ownershipRows = await tx.select({ quantity: campaignCharacterItem.quantity, scope: item.catalogScope })
    .from(campaignCharacterItem).innerJoin(item, eq(item.id, campaignCharacterItem.itemId))
    .where(and(eq(campaignCharacterItem.characterId, command.characterId), eq(campaignCharacterItem.itemId, command.itemId)))
    .limit(1).for("update");
  const ownership = ownershipRows[0];
  if (!ownership) throw new Error("The Character does not own that Item as a stack.");
  if (ownership.scope !== "equipment") throw new Error("Inventory-only Items cannot enter Equipment State.");
  const states = await tx.select({ state: campaignCharacterItemEquipmentState.state, quantity: campaignCharacterItemEquipmentState.quantity })
    .from(campaignCharacterItemEquipmentState)
    .where(and(eq(campaignCharacterItemEquipmentState.characterId, command.characterId), eq(campaignCharacterItemEquipmentState.itemId, command.itemId)));
  const nextActive = states.reduce((total, row) => total + (row.state === command.state ? 0 : row.quantity), 0) + command.quantity;
  getInactiveStackQuantity(ownership.quantity, nextActive);
  const access = await readInventoryAccessInTransaction(tx, command.characterId);
  const stock = access.stacks.find(row => row.itemId === command.itemId);
  const carried = (stock?.looseQuantity ?? 0) + (stock?.allocations ?? []).filter(row => resolveInventoryAvailability(access, { itemId: command.itemId, containerInstanceId: row.containerInstanceId }).custody === "carried").reduce((sum, row) => sum + row.quantity, 0);
  if (nextActive > carried) throw new Error("Unavailable inventory cannot enter an active equipment state.");
  await assertStackCanBeWornInTransaction(tx, command.characterId, command.itemId, command.state, command.quantity, ownership.quantity);
  if (command.quantity === 0) {
    await tx.delete(campaignCharacterItemEquipmentState).where(and(
      eq(campaignCharacterItemEquipmentState.characterId, command.characterId),
      eq(campaignCharacterItemEquipmentState.itemId, command.itemId),
      eq(campaignCharacterItemEquipmentState.state, command.state),
    ));
  } else {
    await tx.insert(campaignCharacterItemEquipmentState).values({
      characterId: command.characterId,
      itemId: command.itemId,
      state: command.state,
      quantity: command.quantity,
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: [campaignCharacterItemEquipmentState.characterId, campaignCharacterItemEquipmentState.itemId, campaignCharacterItemEquipmentState.state],
      set: { quantity: command.quantity, updatedAt: new Date() },
    });
  }
  await reconcileItemPassiveEffectsInTransaction(tx, command.characterId, [command.itemId]);
  const equipmentState = await readCharacterEquipmentStateInTransaction(tx, command.characterId);
  if(command.state==="worn"&&command.quantity>0)checkWornLayers(equipmentState.wornArmor,"stack:"+command.itemId);
  const activeEffects = await readActiveEffectsInTransaction(tx, command.characterId, command.includeEffectHistory ?? false);
  return { equipmentState, activeEffects };
}

export async function setStackEquipmentState(command: SetStackEquipmentStateCommand, stamp?:LiveStamp): Promise<EquipmentStateMutationResult> {
  const session = await requireSession();
  return withEquipmentMutationAccess(command.characterId, ({ tx }) => setStackEquipmentStateInTransaction(tx, command, command.formEquipmentReason ? { userId: session.user.id, reason: command.formEquipmentReason } : null),command.includeEffectHistory,stamp);
}

/** The sheet's state selector composes the existing quantity operations atomically. */
export async function setStackEquipmentRole(command: {
  characterId: number;
  itemId: number;
  state: EquipmentState;
  quantity: number;
  expectedQuantities: { inactive: number; equipped: number; worn: number; wielded: number };
  includeEffectHistory?: boolean;
  formEquipmentReason?: string;
}): Promise<EquipmentStateMutationResult> {
  const session = await requireSession();
  const formApproval = command.formEquipmentReason ? { userId: session.user.id, reason: command.formEquipmentReason } : null;
  return withEquipmentMutationAccess(command.characterId, async ({ tx }) => {
    const target = requireEquipmentState(command.state);
    await assertCharacterCombatWritableInTransaction(tx, command.characterId);
    await lockEquipmentStateCharacterInTransaction(tx, command.characterId);
    await assertFormEquipmentUseInTransaction(tx, command.characterId, formApproval);
    const current = await readCharacterEquipmentStateInTransaction(tx, command.characterId);
    const owned = current.stacks.find(({ itemId }) => itemId === command.itemId);
    if (!owned) throw new Error("Choose an owned Equipment item.");
    if (!Number.isSafeInteger(command.quantity) || command.quantity < 0 || command.quantity > owned.ownedQuantity) {
      throw new Error("Choose a whole equipment quantity between zero and the number owned.");
    }
    const quantities = { inactive: owned.inactiveQuantity, equipped: owned.equippedQuantity, worn: owned.wornQuantity, wielded: owned.wieldedQuantity };
    if (EQUIPMENT_STATES.some((state) => quantities[state] !== command.expectedQuantities?.[state])) {
      throw new Error("Equipment changed after the sheet loaded. Reload before changing its state.");
    }
    if (owned.equipmentGroup === "weapon" && target === "wielded") {
      const { assertOutsideCombatEquipmentHandling } = await import("./magazine-inventory-service");
      await assertOutsideCombatEquipmentHandling(tx, command.characterId);
    }
    for (const state of ACTIVE_EQUIPMENT_STATES) {
      if (state !== target && quantities[state] > 0) await setStackEquipmentStateInTransaction(tx, { ...command, state, quantity: 0 }, formApproval);
    }
    if (target !== "inactive") return setStackEquipmentStateInTransaction(tx, { ...command, state: target, quantity: command.quantity }, formApproval);
    return {
      equipmentState: await readCharacterEquipmentStateInTransaction(tx, command.characterId),
      activeEffects: await readActiveEffectsInTransaction(tx, command.characterId, command.includeEffectHistory ?? false),
    };
  },command.includeEffectHistory);
}

export async function setInstanceEquipmentStateInTransaction(
  tx: EquipmentStateTransaction,
  command: SetInstanceEquipmentStateCommand,
  formApproval?: { userId: string; reason: string } | null,
): Promise<EquipmentStateMutationResult> {
  await assertCharacterCombatWritableInTransaction(tx, command.characterId);
  positiveId(command.instanceId, "Owned Item copy");
  const state = requireEquipmentState(command.state);
  await lockEquipmentStateCharacterInTransaction(tx, command.characterId);
  await assertFormEquipmentUseInTransaction(tx, command.characterId, formApproval);
  const rows = await tx.select({ itemId: campaignCharacterItemInstance.itemId, scope: item.catalogScope })
    .from(campaignCharacterItemInstance).innerJoin(item, eq(item.id, campaignCharacterItemInstance.itemId))
    .where(and(
      eq(campaignCharacterItemInstance.characterId, command.characterId),
      eq(campaignCharacterItemInstance.id, command.instanceId),
      isNull(campaignCharacterItemInstance.retiredAt),
    ))
    .limit(1).for("update");
  const owned = rows[0];
  if (!owned) throw new Error("Owned Item copy was not found.");
  if (owned.scope !== "equipment") throw new Error("Inventory-only Items cannot enter Equipment State.");
  if (state !== "inactive") await assertExactInventoryAvailable(tx, command.characterId, command.instanceId, state !== "equipped");
  await assertInstanceCanBeWornInTransaction(tx, command.instanceId, state);
  await tx.update(campaignCharacterItemInstance).set({ equipmentState: state, updatedAt: new Date() }).where(and(
    eq(campaignCharacterItemInstance.characterId, command.characterId),
    eq(campaignCharacterItemInstance.id, command.instanceId),
  ));
  await reconcileItemPassiveEffectsInTransaction(tx, command.characterId, [owned.itemId]);
  const equipmentState = await readCharacterEquipmentStateInTransaction(tx, command.characterId);
  if(state==="worn")checkWornLayers(equipmentState.wornArmor,"instance:"+command.instanceId);
  const activeEffects = await readActiveEffectsInTransaction(tx, command.characterId, command.includeEffectHistory ?? false);
  return { equipmentState, activeEffects };
}

export async function setInstanceEquipmentState(command: SetInstanceEquipmentStateCommand, stamp?:LiveStamp): Promise<EquipmentStateMutationResult> {
  const session = await requireSession();
  return withEquipmentMutationAccess(command.characterId, ({ tx }) => setInstanceEquipmentStateInTransaction(tx, command, command.formEquipmentReason ? { userId: session.user.id, reason: command.formEquipmentReason } : null),command.includeEffectHistory,stamp);
}
