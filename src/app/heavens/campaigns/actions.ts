"use server";
import {campaignFatePolicy} from "@/db/game-ruling-schema";
import {fatePolicy} from "@/features/characters/fate-rules";
import { assertNewCatalogReferences } from "@/features/catalog-visibility/catalog-access";
import { loadCampaignCatalogReferences, loadCampaignItemChoices } from "@/features/catalog-visibility/campaign-catalog-service";
import type { CampaignSkillExclusion } from "@/features/campaigns/campaign-skill-access";
import type { RecursiveSkillLibrary } from "@/features/skills/recursive-skill-library";
import { getCampaignSkillConflicts, readCampaignSkillExclusions, saveCampaignSkillExclusionsInTransaction, type CampaignSkillConflict } from "@/features/campaigns/campaign-skill-access-service";
import type { CampaignRaceEntry } from "@/features/campaigns/campaign-race-tree";

import {
  and,
  asc,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  sql,
} from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { userRole } from "@/db/authorization-schema";
import {
  campaign,
  campaignAllowedSystem,
  campaignDerivedCurrency,
  campaignPlayer,
  campaignSystem,
  type CampaignSystem,
} from "@/db/campaign-schema";
import { campaignAllowedDerivedAbility } from "@/db/derived-ability-schema";
import { item, itemTagCatalog } from "@/db/item-schema";
import { race } from "@/db/race-schema";
import {
  createCampaignInventoryPersistence,
  restoreCampaignInventoryPersistence,
  type CampaignInventoryPoolItem,
} from "@/features/campaigns/campaign-inventory";
import {
  buildCampaignPlayerCandidates,
} from "@/features/campaigns/campaign-membership";
import {
  buildCampaignAccessDesignation,
  sortCampaignsByAccess,
  type CampaignAccessDesignation,
} from "@/features/campaigns/campaign-access-designation";
import { getEffectiveCampaignSystems } from "@/features/campaigns/campaign-systems";
import { reconcileCharacterDerivedAbilityPassivesInTransaction } from "@/features/derived-abilities/character-derived-ability-service";
import { publishLiveSessionRevocationInTransaction } from "@/features/authorization/live-session-revocation";
import { synchronizeCampaignGeneralChatRoomInTransaction } from "@/features/chat/chat-service";
import { invite } from "@/features/tabletop-session/membership";
import { authorize } from "@/features/tabletop-session/authority";
import { publishChatDirectoryInvalidationInTransaction } from "@/features/chat/chat-live-events";
import {
  campaignAllowedRace,
  campaignCharacter,
  campaignCharacterProfile,
  campaignInventoryItem,
  campaignInventoryTag,
  campaignRace,
} from "@/db/realm-schema";
import { shop, shopOffering } from "@/db/shop-schema";
import {readCreatureSelection,saveCreatureSelection,creatureSummary,type CreatureSelection,type CreatureCatalog} from "@/features/campaigns/campaign-creature-service";
import { requireGodOrAdminAccessContext } from "@/lib/server-access";

export type CampaignAdminSummary = CampaignAccessDesignation & {
  id: number;
  name: string;
  overview: string;
  currencySystem: "Credits" | "Derived Currency";
  updatedAt: string;
  playerCount: number;
  characterCount: number;
  npcCount: number;
  archivedAt: string | null;
};

export type CampaignLibraryFilters = {
  archived?: boolean;
};

export type CampaignAdminDraft = {
  id: number;
  name: string;
  overview: string;
  attributePoints: number;
  skillPoints: number;
  maxStartingSkill: number;
  pointsToUnlockNextTier: number;
  maxPointsInSkill: number;
  startingCreditAmount: number;
  currencySystem: "Credits" | "Derived Currency";
  fatePointMethod: "Assigned" | "Rolled";
  assignedFatePoints: number | null;
  fatePolicy?: string | null;
  allowedSystems: CampaignSystem[];
  skillExclusions: CampaignSkillExclusion[];
  skillConflicts: CampaignSkillConflict[];
  derivedCurrencies: Array<{
    id?: number;
    name: string;
    description: string;
    creditsPerUnit: number;
  }>;
  creatureSelection: CreatureSelection|null;
  campaignRaceIds: number[];
  allowedRaceIds: number[];
  inventoryTagIds: number[];
  inventoryItemIds: number[];
};

export type CampaignReferenceData = {
  skillLibrary: RecursiveSkillLibrary;
  creatures: CreatureCatalog|null;
  races: CampaignRaceEntry[];
  tags: Array<{ id: number; name: string; tagGroup: string; description: string }>;
};

export type CampaignMemberData = {
  players: Array<{
    userId: string;
    username: string;
    displayName: string;
    addedAt: string;
  }>;
  candidates: Array<{
    userId: string;
    username: string;
    displayName: string;
    roles: Array<"admin" | "god" | "player">;
    isMember: boolean;
    isCampaignCreator: boolean;
  }>;
  characters: Array<{
    id: number;
    campaignId: number;
    playerUserId: string;
    playerName: string;
    name: string;
    creationCompletedAt: string | null;
    archivedAt: string | null;
  }>;
  npcs: Array<{
    id: number;
    name: string;
    npcKind: "race" | "creature";
    creationCompletedAt: string | null;
  }>;
};

function clean(value: string | null | undefined) { return value?.trim() ?? ""; }
function required(value: string, label: string) { const result = clean(value); if (!result) throw new Error(`${label} is required.`); return result; }
function nonNegative(value: number, label: string) { if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or greater.`); return value; }

async function requireOwner(campaignId: number) {
  const { session, roles } = await requireGodOrAdminAccessContext();
  const [owned] = await db.select({ id: campaign.id, createdByUserId: campaign.createdByUserId }).from(campaign).where(eq(campaign.id, campaignId)).limit(1);
  if (!owned || (owned.createdByUserId !== session.user.id && !roles.includes("admin"))) {
    throw new Error("Only the Campaign creator or an administrator can manage this Campaign.");
  }
  return session;
}

export async function listCampaignsForGod(
  filters: CampaignLibraryFilters = {},
): Promise<CampaignAdminSummary[]> {
  const { session, roles } = await requireGodOrAdminAccessContext();
  const rows = await db.select({
    id: campaign.id,
    name: campaign.name,
    overview: campaign.overview,
    currencySystem: campaign.currencySystem,
    updatedAt: campaign.updatedAt,
    archivedAt: campaign.archivedAt,
    ownerUserId: campaign.createdByUserId,
    ownerName: user.name,
    ownerUsername: user.username,
    ownerDisplayUsername: user.displayUsername,
  }).from(campaign)
    .innerJoin(user, eq(user.id, campaign.createdByUserId))
    .where(and(
    roles.includes("admin") ? undefined : eq(campaign.createdByUserId, session.user.id),
    filters.archived ? isNotNull(campaign.archivedAt) : isNull(campaign.archivedAt),
  )).orderBy(asc(campaign.name), asc(campaign.id));

  const ids = rows.map(({ id }) => id);
  if (!ids.length) return [];
  const [members, characters] = await Promise.all([
    db.select({ campaignId: campaignPlayer.campaignId }).from(campaignPlayer).where(inArray(campaignPlayer.campaignId, ids)),
    db.select({ campaignId: campaignCharacter.campaignId, isNpc: campaignCharacter.isNpc }).from(campaignCharacter).where(inArray(campaignCharacter.campaignId, ids)),
  ]);
  const playerCount = new Map<number, number>();
  for (const row of members) playerCount.set(row.campaignId, (playerCount.get(row.campaignId) ?? 0) + 1);
  const characterCount = new Map<number, number>();
  const npcCount = new Map<number, number>();
  for (const row of characters) {
    const map = row.isNpc ? npcCount : characterCount;
    map.set(row.campaignId, (map.get(row.campaignId) ?? 0) + 1);
  }
  return sortCampaignsByAccess(rows.map((row) => ({
    id: row.id,
    name: row.name,
    overview: row.overview,
    currencySystem: row.currencySystem,
    updatedAt: row.updatedAt.toISOString(),
    playerCount: playerCount.get(row.id) ?? 0,
    characterCount: characterCount.get(row.id) ?? 0,
    npcCount: npcCount.get(row.id) ?? 0,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    ...buildCampaignAccessDesignation({
      actingUserId: session.user.id,
      ownerUserId: row.ownerUserId,
      ownerName: row.ownerName,
      ownerUsername: row.ownerUsername,
      ownerDisplayUsername: row.ownerDisplayUsername,
    }),
  })));
}

export async function getCampaignAdmin(campaignId: number): Promise<CampaignAdminDraft> {
  await requireOwner(campaignId);
  const [core] = await db.select().from(campaign).where(eq(campaign.id, campaignId)).limit(1);
  if (!core) throw new Error("Campaign not found.");
  const [setting] = await db.select().from(campaignFatePolicy).where(eq(campaignFatePolicy.campaignId,campaignId));
  const [systems, currencies, campaignRaceRows, playableRaceRows, tags, items, legacyDerivedAbilities] = await Promise.all([
    db.select({ system: campaignAllowedSystem.system }).from(campaignAllowedSystem).where(eq(campaignAllowedSystem.campaignId, campaignId)).orderBy(asc(campaignAllowedSystem.sortOrder)),
    db.select().from(campaignDerivedCurrency).where(eq(campaignDerivedCurrency.campaignId, campaignId)).orderBy(asc(campaignDerivedCurrency.sortOrder), asc(campaignDerivedCurrency.id)),
    db.select({ raceId: campaignRace.raceId }).from(campaignRace).where(eq(campaignRace.campaignId, campaignId)).orderBy(asc(campaignRace.sortOrder)),
    db.select({ raceId: campaignAllowedRace.raceId }).from(campaignAllowedRace).where(eq(campaignAllowedRace.campaignId, campaignId)).orderBy(asc(campaignAllowedRace.sortOrder)),
    db.select({ id: campaignInventoryTag.tagId, sortOrder: campaignInventoryTag.sortOrder }).from(campaignInventoryTag).where(eq(campaignInventoryTag.campaignId, campaignId)).orderBy(asc(campaignInventoryTag.sortOrder)),
    db.select({ id: campaignInventoryItem.itemId, sortOrder: campaignInventoryItem.sortOrder }).from(campaignInventoryItem).where(eq(campaignInventoryItem.campaignId, campaignId)).orderBy(asc(campaignInventoryItem.sortOrder)),
    db.select({ id: campaignAllowedDerivedAbility.derivedAbilityId })
      .from(campaignAllowedDerivedAbility)
      .where(eq(campaignAllowedDerivedAbility.campaignId, campaignId))
      .limit(1),
  ]);
  const inventorySelection = restoreCampaignInventoryPersistence(tags, items);
  return {
    skillExclusions: await readCampaignSkillExclusions(db, campaignId),
    skillConflicts: await getCampaignSkillConflicts(campaignId),
    id: core.id,
    name: core.name,
    overview: core.overview,
    attributePoints: core.attributePoints,
    skillPoints: core.skillPoints,
    maxStartingSkill: core.maxStartingSkill,
    pointsToUnlockNextTier: core.pointsToUnlockNextTier,
    maxPointsInSkill: core.maxPointsInSkill,
    startingCreditAmount: core.startingCreditAmount,
    currencySystem: core.currencySystem,
    fatePointMethod: core.fatePointMethod,
    fatePolicy: setting?.policy ?? null,
    assignedFatePoints: core.assignedFatePoints,
    allowedSystems: getEffectiveCampaignSystems(
      systems.map(({ system }) => system),
      {
        hasLegacyDerivedAbilityConfiguration: legacyDerivedAbilities.length > 0,
        legacyDerivedAbilityCompatibilityResolved:
          core.legacyDerivedAbilityCompatibilityResolved,
      },
    ),
    derivedCurrencies: currencies.map(({ id, name, description, creditsPerUnit }) => ({ id, name, description, creditsPerUnit })),
    creatureSelection:await readCreatureSelection(db,campaignId),
    campaignRaceIds: campaignRaceRows.map(({ raceId }) => raceId),
    allowedRaceIds: playableRaceRows.map(({ raceId }) => raceId),
    inventoryTagIds: inventorySelection.tagIds,
    inventoryItemIds: inventorySelection.itemIds,
  };
}

async function campaignDiscoveryCreator(campaignId: number) {
  await requireOwner(campaignId);
  const [owner] = await db.select({ id: campaign.createdByUserId }).from(campaign).where(eq(campaign.id, campaignId));
  return owner.id;
}

export async function getCampaignReferenceData(campaignId: number): Promise<CampaignReferenceData> {
  const {session}=await requireGodOrAdminAccessContext();
  return loadCampaignCatalogReferences(await campaignDiscoveryCreator(campaignId), campaignId, session.user.id);
}

export async function previewCampaignCreature(campaignId:number|null,id:number){
  const {session}=await requireGodOrAdminAccessContext();
  const creator=campaignId===null?session.user.id:await campaignDiscoveryCreator(campaignId);
  return creatureSummary(creator,requirePositiveIdForPreview(id));
}

function requirePositiveIdForPreview(id:number){
  if(!Number.isSafeInteger(id)||id<1)throw new Error("Choose a Creature.");
  return id;
}

export async function getCampaignCreationReferenceData(): Promise<CampaignReferenceData> {
  const { session } = await requireGodOrAdminAccessContext();
  return loadCampaignCatalogReferences(session.user.id);
}

export async function getCampaignInventoryItems(input: { campaignId: number | null; selectedTagIds: number[]; selectedItemIds: number[] }): Promise<CampaignInventoryPoolItem[]> {
  if (input.campaignId !== null && (!Number.isSafeInteger(input.campaignId) || input.campaignId <= 0)) throw new Error("Campaign is invalid.");
  const creatorId = input.campaignId === null ? (await requireGodOrAdminAccessContext()).session.user.id : await campaignDiscoveryCreator(input.campaignId);
  return loadCampaignItemChoices(creatorId, input);
}

export async function getCampaignMembers(
  campaignId: number,
  options: { archivedCharacters?: boolean } = {},
): Promise<CampaignMemberData> {
  const session = await requireOwner(campaignId);
  const [playerRows, identityRoleRows, characterRows, npcRows] = await Promise.all([
    db.select({ userId: user.id, username: user.username, displayName: user.name, addedAt: campaignPlayer.createdAt }).from(campaignPlayer).innerJoin(user, eq(user.id, campaignPlayer.userId)).where(and(eq(campaignPlayer.campaignId, campaignId), eq(campaignPlayer.isNpcController, false))).orderBy(asc(user.username), asc(user.name)),
    db.select({ userId: user.id, username: user.username, displayName: user.name, role: userRole.role }).from(user).leftJoin(userRole, eq(userRole.userId, user.id)).orderBy(asc(user.username), asc(user.name)),
    db.select({ id: campaignCharacter.id, campaignId: campaignCharacter.campaignId, playerUserId: campaignCharacter.playerUserId, playerName: user.username, displayName: user.name, name: campaignCharacter.name, creationCompletedAt: campaignCharacterProfile.creationCompletedAt, archivedAt: campaignCharacter.archivedAt }).from(campaignCharacter).innerJoin(user, eq(user.id, campaignCharacter.playerUserId)).leftJoin(campaignCharacterProfile, eq(campaignCharacterProfile.characterId, campaignCharacter.id)).where(and(eq(campaignCharacter.campaignId, campaignId), eq(campaignCharacter.isNpc, false), options.archivedCharacters ? isNotNull(campaignCharacter.archivedAt) : isNull(campaignCharacter.archivedAt))).orderBy(asc(user.username), asc(campaignCharacter.name)),
    db.select({ id: campaignCharacter.id, name: campaignCharacter.name, npcKind: campaignCharacter.npcKind, creationCompletedAt: campaignCharacterProfile.creationCompletedAt }).from(campaignCharacter).leftJoin(campaignCharacterProfile, eq(campaignCharacterProfile.characterId, campaignCharacter.id)).where(and(eq(campaignCharacter.campaignId, campaignId), eq(campaignCharacter.isNpc, true), isNull(campaignCharacter.archivedAt))).orderBy(asc(campaignCharacter.name)),
  ]);
  const memberIds = new Set(playerRows.map(({ userId }) => userId));
  const candidates = buildCampaignPlayerCandidates(
    identityRoleRows.map((row) => ({
      ...row,
      username: row.username ?? row.displayName,
    })),
    [...memberIds],
    session.user.id,
  );
  return {
    players: playerRows.map((row) => ({ userId: row.userId, username: row.username ?? row.displayName, displayName: row.displayName, addedAt: row.addedAt.toISOString() })),
    candidates,
    characters: characterRows.map((row) => ({ id: row.id, campaignId: row.campaignId, playerUserId: row.playerUserId, playerName: row.playerName ?? row.displayName, name: row.name, creationCompletedAt: row.creationCompletedAt?.toISOString() ?? null, archivedAt: row.archivedAt?.toISOString() ?? null })),
    npcs: npcRows.map((row) => ({ id: row.id, name: row.name, npcKind: row.npcKind === "creature" ? "creature" : "race", creationCompletedAt: row.creationCompletedAt?.toISOString() ?? null })),
  };
}

export async function saveCampaignAdmin(input: CampaignAdminDraft): Promise<CampaignAdminDraft> {
  const session = await requireOwner(input.id);
  const { roles } = await requireGodOrAdminAccessContext();
  const name = required(input.name, "Campaign Name");
  const allowedSystems = [...new Set(input.allowedSystems)];
  for (const system of allowedSystems) {
    if (!campaignSystem.enumValues.includes(system)) throw new Error(`Unsupported Campaign system: ${system}.`);
  }
  const campaignRaceIds = [...new Set(input.campaignRaceIds.filter((id) => Number.isInteger(id) && id > 0))];
  const raceIds = [...new Set(input.allowedRaceIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (raceIds.some((id) => !campaignRaceIds.includes(id))) {
    throw new Error("Playable Races must always be a subset of Campaign Races.");
  }
  const inventorySelection = createCampaignInventoryPersistence(
    input.inventoryTagIds,
    input.inventoryItemIds,
  );
  let assignedFatePoints: number | null = null;
  if (input.fatePointMethod === "Assigned") {
    if (!Number.isInteger(input.assignedFatePoints) || (input.assignedFatePoints ?? -1) < 0) throw new Error("Assigned Fate Points must be a whole number zero or greater.");
    assignedFatePoints = input.assignedFatePoints;
  }
  const currencies = input.currencySystem === "Derived Currency" ? input.derivedCurrencies.map((entry, index) => {
    const currencyName = required(entry.name, `Currency ${index + 1} Name`);
    const description = required(entry.description, `Currency ${index + 1} Description`);
    if (!Number.isFinite(entry.creditsPerUnit) || entry.creditsPerUnit <= 0) throw new Error(`Currency ${index + 1} Credit Value must be greater than zero.`);
    return { ...entry, name: currencyName, description };
  }) : [];
  if (input.currencySystem === "Derived Currency" && !currencies.length) throw new Error("Derived Currency requires at least one currency.");

  const validTags = await (
    inventorySelection.tagIds.length
      ? db.select({ id: itemTagCatalog.id }).from(itemTagCatalog).where(inArray(itemTagCatalog.id, inventorySelection.tagIds))
      : Promise.resolve([])
  );
  if (validTags.length !== inventorySelection.tagIds.length) throw new Error("An Inventory Tag is no longer available.");

  await db.transaction(async (tx) => {
    await saveCreatureSelection(tx,input.id,session.user.id,roles.includes("admin"),input.creatureSelection);
    const existingCampaignRaceRows = await tx.select({ id: campaignRace.raceId })
      .from(campaignRace)
      .where(eq(campaignRace.campaignId, input.id));
    const existingAllowedRaceRows = await tx.select({ id: campaignAllowedRace.raceId })
      .from(campaignAllowedRace)
      .where(eq(campaignAllowedRace.campaignId, input.id));
    await assertNewCatalogReferences(tx, { userId: session.user.id, roles }, "race", campaignRaceIds, existingCampaignRaceRows.map(row => row.id));
    await assertNewCatalogReferences(tx, { userId: session.user.id, roles }, "race", raceIds, existingAllowedRaceRows.map(row => row.id));
    const campaignRaceValidationIds = [...new Set([...existingCampaignRaceRows.map(({ id }) => id), ...campaignRaceIds])];
    const allowedRaceValidationIds = [...new Set([...existingAllowedRaceRows.map(({ id }) => id), ...raceIds])];
    const activeCampaignRaceRows = campaignRaceValidationIds.length
      ? await tx.select({ id: race.id })
          .from(race)
          .where(and(inArray(race.id, campaignRaceValidationIds), isNull(race.archivedAt)))
      : [];
    const activeAllowedRaceRows = allowedRaceValidationIds.length
      ? await tx.select({ id: race.id })
          .from(race)
          .where(and(inArray(race.id, allowedRaceValidationIds), isNull(race.archivedAt)))
      : [];
    const activeCampaignRaceIds = new Set(activeCampaignRaceRows.map(({ id }) => id));
    const activeAllowedRaceIds = new Set(activeAllowedRaceRows.map(({ id }) => id));
    if (campaignRaceIds.some((id) => !activeCampaignRaceIds.has(id) && !existingCampaignRaceRows.some(({ id: existingId }) => existingId === id))) {
      throw new Error("An archived or unavailable Race cannot be newly added to Campaign Races.");
    }
    if (raceIds.some((id) => !activeAllowedRaceIds.has(id) && !existingAllowedRaceRows.some(({ id: existingId }) => existingId === id))) {
      throw new Error("An archived or unavailable Race cannot be newly authorized for Character Creation.");
    }

    const existingItemRows = await tx.select({
      id: campaignInventoryItem.itemId,
      sortOrder: campaignInventoryItem.sortOrder,
    })
      .from(campaignInventoryItem)
      .where(eq(campaignInventoryItem.campaignId, input.id));
    await assertNewCatalogReferences(tx, { userId: session.user.id, roles }, "item", inventorySelection.itemIds, existingItemRows.map(row => row.id));
    const activeItemRows = inventorySelection.itemIds.length
      ? await tx.select({ id: item.id })
          .from(item)
          .where(and(
            inArray(item.id, inventorySelection.itemIds),
            isNull(item.archivedAt),
          ))
      : [];
    const allowedItemIds = new Set([
      ...existingItemRows.map(({ id }) => id),
      ...activeItemRows.map(({ id }) => id),
    ]);
    if (inventorySelection.itemIds.some((id) => !allowedItemIds.has(id))) {
      throw new Error("An archived or unavailable Item cannot be newly authorized for a Campaign.");
    }
    const incomingItemIds = new Set(inventorySelection.itemIds);
    const removedItemIds = existingItemRows
      .map(({ id }) => id)
      .filter((id) => !incomingItemIds.has(id));
    if (removedItemIds.length) {
      const shopDependencies = await tx.select({
        itemName: item.name,
        shopName: shop.name,
      }).from(shopOffering)
        .innerJoin(shop, eq(shop.id, shopOffering.shopId))
        .innerJoin(item, eq(item.id, shopOffering.itemId))
        .where(and(
          eq(shopOffering.campaignId, input.id),
          inArray(shopOffering.itemId, removedItemIds),
          eq(shopOffering.enabled, true),
          isNull(shop.archivedAt),
        ));
      if (shopDependencies.length) {
        const dependency = shopDependencies[0]!;
        throw new Error(
          `${dependency.itemName} cannot be removed from Campaign Inventory while it is enabled in the active Shop ${dependency.shopName}. Disable or remove the Shop offering first.`,
        );
      }
    }

    await tx.update(campaign).set({
      name,
      overview: clean(input.overview),
      attributePoints: nonNegative(input.attributePoints, "Attribute Points"),
      skillPoints: nonNegative(input.skillPoints, "Skill Points"),
      maxStartingSkill: nonNegative(input.maxStartingSkill, "Max Starting Skill"),
      pointsToUnlockNextTier: nonNegative(input.pointsToUnlockNextTier, "Points to Unlock Next Tier"),
      maxPointsInSkill: nonNegative(input.maxPointsInSkill, "Max Points in Skill"),
      startingCreditAmount: nonNegative(input.startingCreditAmount, "Starting Credits"),
      currencySystem: input.currencySystem,
      fatePointMethod: input.fatePointMethod,
      assignedFatePoints,
      legacyDerivedAbilityCompatibilityResolved: true,
      updatedAt: new Date(),
    }).where(eq(campaign.id, input.id));

    if (input.fatePointMethod === "Rolled") {
      const policy = fatePolicy(input.fatePolicy);
      await tx.insert(campaignFatePolicy).values({campaignId:input.id,policy})
        .onConflictDoUpdate({target:campaignFatePolicy.campaignId,set:{policy}});
    }
    await synchronizeCampaignGeneralChatRoomInTransaction(tx, {
      campaignId: input.id,
      campaignName: name,
    });

    await tx.delete(campaignAllowedSystem).where(eq(campaignAllowedSystem.campaignId, input.id));
    await saveCampaignSkillExclusionsInTransaction(tx, input.id, input.skillExclusions);
    if (allowedSystems.length) await tx.insert(campaignAllowedSystem).values(allowedSystems.map((system, sortOrder) => ({ campaignId: input.id, system, sortOrder })));

    const existingCurrencies = await tx.select({ id: campaignDerivedCurrency.id }).from(campaignDerivedCurrency).where(eq(campaignDerivedCurrency.campaignId, input.id));
    const incomingIds = new Set(currencies.map(({ id }) => id).filter((id): id is number => Boolean(id)));
    for (const existing of existingCurrencies) {
      if (!incomingIds.has(existing.id)) {
        const [references] = await tx.select({ value: count() }).from(campaignCharacterProfile)
          .leftJoin(campaignCharacter, eq(campaignCharacter.id, campaignCharacterProfile.characterId))
          .where(eq(campaignCharacter.campaignId, input.id));
        if (Number(references?.value ?? 0) > 0) throw new Error("Derived Currencies cannot be removed after Characters exist. Edit the existing currency instead.");
        await tx.delete(campaignDerivedCurrency).where(eq(campaignDerivedCurrency.id, existing.id));
      }
    }
    for (let sortOrder = 0; sortOrder < currencies.length; sortOrder += 1) {
      const entry = currencies[sortOrder]!;
      if (entry.id) await tx.update(campaignDerivedCurrency).set({ name: entry.name, description: entry.description, creditsPerUnit: entry.creditsPerUnit, sortOrder }).where(and(eq(campaignDerivedCurrency.id, entry.id), eq(campaignDerivedCurrency.campaignId, input.id)));
      else await tx.insert(campaignDerivedCurrency).values({ campaignId: input.id, name: entry.name, description: entry.description, creditsPerUnit: entry.creditsPerUnit, sortOrder });
    }

    await tx.delete(campaignRace).where(eq(campaignRace.campaignId, input.id));
    if (campaignRaceIds.length) {
      await tx.insert(campaignRace).values(campaignRaceIds.map((raceId, sortOrder) => ({ campaignId: input.id, raceId, sortOrder })));
    }
    await tx.delete(campaignAllowedRace).where(eq(campaignAllowedRace.campaignId, input.id));
    if (raceIds.length) await tx.insert(campaignAllowedRace).values(raceIds.map((raceId, sortOrder) => ({ campaignId: input.id, raceId, sortOrder })));
    await tx.delete(campaignInventoryTag).where(eq(campaignInventoryTag.campaignId, input.id));
    if (inventorySelection.tagIds.length) await tx.insert(campaignInventoryTag).values(inventorySelection.tagIds.map((tagId, sortOrder) => ({ campaignId: input.id, tagId, sortOrder })));
    const temporarySortOffset = Math.max(-1, ...existingItemRows.map(({ sortOrder }) => sortOrder))
      + inventorySelection.itemIds.length
      + 1;
    if (existingItemRows.length) {
      await tx.update(campaignInventoryItem)
        .set({ sortOrder: sql`${campaignInventoryItem.sortOrder} + ${temporarySortOffset}` })
        .where(eq(campaignInventoryItem.campaignId, input.id));
    }
    if (removedItemIds.length) {
      await tx.delete(campaignInventoryItem).where(and(
        eq(campaignInventoryItem.campaignId, input.id),
        inArray(campaignInventoryItem.itemId, removedItemIds),
      ));
    }
    for (let sortOrder = 0; sortOrder < inventorySelection.itemIds.length; sortOrder += 1) {
      await tx.insert(campaignInventoryItem).values({
        campaignId: input.id,
        itemId: inventorySelection.itemIds[sortOrder]!,
        sortOrder,
      }).onConflictDoUpdate({
        target: [campaignInventoryItem.campaignId, campaignInventoryItem.itemId],
        set: { sortOrder },
      });
    }
    const affectedCharacters = await tx.select({ id: campaignCharacter.id })
      .from(campaignCharacter)
      .where(eq(campaignCharacter.campaignId, input.id))
      .orderBy(asc(campaignCharacter.id));
    for (const character of affectedCharacters) {
      await reconcileCharacterDerivedAbilityPassivesInTransaction(
        tx,
        character.id,
        session.user.id,
      );
    }
  });

  revalidatePath("/heavens/campaigns");
  revalidatePath("/realms");
  return getCampaignAdmin(input.id);
}

export async function addCampaignPlayer(campaignId: number, userId: string) {
  const session = await requireOwner(campaignId);
  await db.transaction(async tx => {
    const owner = await authorize(tx, {campaign: campaignId,user:session.user.id},"owner",true);
    await invite(tx,owner,{id:userId});
  });
  revalidatePath("/heavens/campaigns");
  revalidatePath("/heavens");
  revalidatePath("/realms");
  return getCampaignMembers(campaignId);
}

export async function removeCampaignPlayer(campaignId: number, userId: string) {
  await requireOwner(campaignId);
  await db.transaction(async (tx) => {
    const [characters] = await tx
      .select({ value: count() })
      .from(campaignCharacter)
      .where(and(
        eq(campaignCharacter.campaignId, campaignId),
        eq(campaignCharacter.playerUserId, userId),
      ));
    if (Number(characters?.value ?? 0) > 0) {
      throw new Error(
        "A Campaign membership cannot be removed while it still controls Characters or NPCs.",
      );
    }
    const removed = await tx.delete(campaignPlayer).where(and(eq(campaignPlayer.campaignId, campaignId), eq(campaignPlayer.userId, userId), eq(campaignPlayer.isNpcController, false))).returning({ userId: campaignPlayer.userId });
    if (removed.length > 0) {
      await publishChatDirectoryInvalidationInTransaction(tx);
      await publishLiveSessionRevocationInTransaction(tx, removed[0]!.userId);
    }
  });
  revalidatePath("/heavens/campaigns");
  revalidatePath("/heavens");
  revalidatePath("/realms");
  return getCampaignMembers(campaignId);
}
