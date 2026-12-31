import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaign, campaignPlayer } from "@/db/campaign-schema";
import { race, raceForm } from "@/db/race-schema";
import { creature, creatureForm } from "@/db/creature-schema";
import { item } from "@/db/item-schema";
import { atlasPixelArtwork, worldPixelAssetUse, worldPixelMap } from "@/db/world-pixel-map-schema";
import { world } from "@/db/world-schema";
import { campaignCharacter, campaignCharacterProfile, campaignCreatureNpcProfile, campaignInventoryItem } from "@/db/realm-schema";
import { spriteAppearancePin, spriteAppearanceTarget, spriteAppearanceVersion } from "@/db/sprite-appearance-schema";
import { resolveManagedCharacterAccess } from "@/features/authorization/managed-character-capability";
import { canEditSharedLibraryRoot } from "@/features/authorization/shared-library-access";
import { catalogReadWhere } from "@/features/catalog-visibility/catalog-access";
import { parseCreatureNpcSnapshot } from "@/features/creatures/creature-npc-constructor-service";
import { stateSatisfiesEquipmentRequirement } from "@/features/items/equipment-state";
import { readEquippedVisualItemsInTransaction } from "@/features/items/equipment-state-service";
import { currentWorldUsageActor } from "@/features/worlds/world-usage-service";
import { WorldError } from "@/features/worlds/world-errors";
import { worldContentHash } from "@/features/worlds/world-continuity-codec";
import { collectionAccess, readPixelArtworkObject } from "@/features/worlds/artwork-library-service";
import { illustrationDimensions, packageAsset } from "@/features/map-rendering/artwork-package";
import { assetRightsId, assertSourceUse } from "@/features/worlds/source-rights-store";
import type { WorldConnection, WorldTransaction } from "@/features/worlds/world-access-service";
import { reviewedRaceFormFamilies, reviewedRaceScalePalette, reviewedRaceSpriteFoundation, type AppearanceTarget } from "./appearance-target";
import { resolveSpriteArtwork } from "./sprite-library-service";
import { bundledSpriteAsset, bundledSpriteReference, installedBundledSprites, readBundledSpriteImage } from "./bundled-sprite-artwork";
import { equipmentSpriteAppearance, illustrationOnly, raceSpriteFoundation, raceStartingSprite, resolveSpriteComposition, spriteAppearanceReferences, spriteAppearanceSet, spriteFrame, spriteReferenceKey, type EquipmentSpriteAppearance, type IllustrationOnly, type RaceSpriteFoundation, type SpriteAppearance, type SpriteAppearanceSet, type SpriteReference, type ResolvedSpriteArtwork } from "./sprite-appearance";
import { spriteRegistration } from "./sprite-artwork";
import { visibleSpriteBounds } from "./sprite-visible-bounds";
import officialDefaults from "../../../data/sprites/movement-v1/official-defaults.json";

function notAvailable(): never { throw new WorldError("This appearance is unavailable to your account.", 404); }

function targetColumn(kind: AppearanceTarget["kind"]) {
  switch (kind) {
    case "race": return spriteAppearanceTarget.raceId;
    case "creature": return spriteAppearanceTarget.creatureId;
    case "character": return spriteAppearanceTarget.characterId;
    case "item": return spriteAppearanceTarget.itemId;
  }
}

export async function spriteAppearanceAvailable(tx: WorldConnection = db) {
  return !!(await tx.execute<{ ready: boolean }>(sql`select to_regclass('public.sprite_appearance_pin') is not null and to_regprocedure('public.valid_sprite_collection_manifest(jsonb)') is not null ready`)).rows[0]?.ready;
}

async function equipmentSpritesAvailable(tx: WorldConnection = db) {
  return !!(await tx.execute<{ ready: boolean }>(sql`
    select exists(select 1 from pg_attribute where attrelid=to_regclass('public.sprite_appearance_target')
      and attname='item_id' and not attisdropped) ready
  `)).rows[0]?.ready;
}

type TargetAccess = { canEdit: boolean; canPublish: boolean; isPlayerCharacter?: boolean; raceId?: number | null; creatureId?: number | null; size?: string; equipment?: boolean };

async function targetAccess(tx: WorldConnection, userId: string, subject: AppearanceTarget): Promise<TargetAccess> {
  const actor = await currentWorldUsageActor(tx, userId);
  if (subject.kind === "character") {
    const [row] = await tx.select({
      raceId: campaignCharacterProfile.raceId, isNpc: campaignCharacter.isNpc, archivedAt: campaignCharacter.archivedAt,
      playerUserId: campaignCharacter.playerUserId, campaignOwner: campaign.createdByUserId, membership: campaignPlayer.userId,
      creatureId: campaignCreatureNpcProfile.creatureId,
    }).from(campaignCharacter).innerJoin(campaign, eq(campaign.id, campaignCharacter.campaignId))
      .leftJoin(campaignCharacterProfile, eq(campaignCharacterProfile.characterId, campaignCharacter.id))
      .leftJoin(campaignPlayer, and(eq(campaignPlayer.campaignId, campaign.id), eq(campaignPlayer.userId, userId)))
      .leftJoin(campaignCreatureNpcProfile, eq(campaignCreatureNpcProfile.characterId, campaignCharacter.id))
      .where(eq(campaignCharacter.id, subject.id));
    if (!row) notAvailable();
    const manager = resolveManagedCharacterAccess({ actorUserId: userId, roles: actor.roles, campaignOwnerUserId: row.campaignOwner }).canManageRecord;
    const owner = !row.isNpc && !row.archivedAt && row.membership === userId && row.playerUserId === userId && actor.roles.includes("player");
    if (!manager && !owner) notAvailable();
    return { canEdit: !row.archivedAt && (owner || manager), canPublish: actor.roles.includes("admin"), isPlayerCharacter: !row.isNpc, raceId: row.raceId, creatureId: row.creatureId };
  }
  if (!actor.canCreate) notAvailable();
  const table = subject.kind === "race" ? race : subject.kind === "creature" ? creature : item;
  const [row] = await tx.select({ createdByUserId: table.createdByUserId, isSystemCanon: table.isSystemCanon, sourceSystem: table.sourceSystem, archivedAt: table.archivedAt, size: table.size })
    .from(table).where(and(eq(table.id, subject.id), catalogReadWhere(table, actor)));
  if (!row) notAvailable();
  // Appearance revisions are independent of the master record's protected rules.
  const canEdit = !row.archivedAt && (actor.roles.includes("admin") || canEditSharedLibraryRoot(actor, row));
  const equipment = subject.kind === "item" && !!(await tx.select({ id: item.id }).from(item).where(and(eq(item.id, subject.id), eq(item.catalogScope, "equipment")))).length;
  return { canEdit, canPublish:actor.roles.includes("admin"), size: row.size, equipment };
}

async function resolveIllustration(tx: WorldConnection, userId: string, subject: AppearanceTarget, ref: SpriteReference, purpose: "assign" | "view" | "retain") {
  if (purpose !== "retain") {
    const { collection, saved, canUse } = await collectionAccess(tx, userId, ref.collectionId, ref.collectionVersion, purpose === "assign", purpose === "assign");
    if (purpose === "assign" && (collection.archived || !canUse)) notAvailable();
    if (purpose === "assign" && (await tx.execute(sql`select 1 from atlas_asset where id=${ref.assetId} and archived`)).rows.length) notAvailable();
    if (!saved.manifest.assets.some(asset => asset.id === ref.assetId && asset.version === ref.assetVersion && asset.illustration === subject.kind)) notAvailable();
  }
  const [row] = await tx.select({ manifest: atlasPixelArtwork.manifest }).from(atlasPixelArtwork)
    .where(and(eq(atlasPixelArtwork.assetId, ref.assetId), eq(atlasPixelArtwork.version, ref.assetVersion)));
  const asset = packageAsset.safeParse(row?.manifest);
  if (!asset.success || asset.data.illustration !== subject.kind) throw new WorldError("Choose an image uploaded for this type of record.", 409);
  await assertSourceUse(tx, await assetRightsId(tx, ref.assetId, ref.assetVersion), purpose === "assign" ? ["display", "modify"] : ["display"]);
  return { ref, name: asset.data.name, ...illustrationDimensions(asset.data.width, asset.data.height) };
}

/** Buying or carrying an item does not grant access to an artist's private file. */
export async function itemIllustrations(userId: string, ids: readonly number[], campaignId?: number) {
  const actor = await currentWorldUsageActor(db,userId);
  if (!ids.length || !await equipmentSpritesAvailable()) return [];
  const access = campaignId ? (await db.select({ owner:campaign.createdByUserId, player:campaignPlayer.userId }).from(campaign)
    .leftJoin(campaignPlayer,and(eq(campaignPlayer.campaignId,campaign.id),eq(campaignPlayer.userId,userId))).where(eq(campaign.id,campaignId)))[0] : undefined;
  const campaignItems = access && (access.owner === userId || access.player === userId || actor.roles.includes("admin"))
    ? db.select({id:campaignInventoryItem.itemId}).from(campaignInventoryItem).where(eq(campaignInventoryItem.campaignId,campaignId!)) : null;
  const visibility = catalogReadWhere(item,actor);
  const records = await db.select({ target:item.id, document:spriteAppearanceVersion.document })
    .from(item).innerJoin(spriteAppearanceTarget,eq(spriteAppearanceTarget.itemId,item.id))
    .innerJoin(spriteAppearanceVersion,and(eq(spriteAppearanceVersion.targetId,spriteAppearanceTarget.id),eq(spriteAppearanceVersion.revision,spriteAppearanceTarget.revision)))
    .where(and(inArray(item.id,ids),sql`${spriteAppearanceVersion.document}->'illustration' is not null`,
      visibility && campaignItems ? sql`(${visibility} or ${item.id} in (${campaignItems}))` : visibility));
  const images = await Promise.all(records.map(async record=>{
    const ref=record.document?.illustration;
    if(!ref)return null;
    try {
      return { id:record.target,...await resolveIllustration(db,userId,{kind:"item",id:record.target},ref,"view") };
    } catch (error) {
      if(error instanceof WorldError&&[404,409].includes(error.status))return null;
      throw error;
    }
  }));
  await currentWorldUsageActor(db,userId);
  return images.filter(image=>image!==null);
}

export async function visibleArtworkAssignments(userId:string,ref:SpriteReference) {
  await currentWorldUsageActor(db,userId);
  const { saved } = await collectionAccess(db,userId,ref.collectionId,ref.collectionVersion);
  if(!saved.manifest.assets.some(asset=>asset.id===ref.assetId&&asset.version===ref.assetVersion))notAvailable();
  const [entities,maps]=await Promise.all([
    db.select({raceId:race.id,raceName:race.name,creatureId:creature.id,creatureName:creature.canonicalName,
      itemId:item.id,itemName:item.name,characterId:campaignCharacter.id,characterName:campaignCharacter.name,npc:campaignCharacter.isNpc})
      .from(spriteAppearancePin).innerJoin(spriteAppearanceTarget,and(eq(spriteAppearanceTarget.id,spriteAppearancePin.targetId),eq(spriteAppearanceTarget.revision,spriteAppearancePin.revision)))
      .leftJoin(race,eq(race.id,spriteAppearanceTarget.raceId)).leftJoin(creature,eq(creature.id,spriteAppearanceTarget.creatureId))
      .leftJoin(item,eq(item.id,spriteAppearanceTarget.itemId)).leftJoin(campaignCharacter,eq(campaignCharacter.id,spriteAppearanceTarget.characterId))
      .where(and(eq(spriteAppearancePin.collectionId,ref.collectionId),eq(spriteAppearancePin.collectionVersion,ref.collectionVersion),
        eq(spriteAppearancePin.assetId,ref.assetId),eq(spriteAppearancePin.assetVersion,ref.assetVersion))).limit(32),
    db.select({name:worldPixelMap.name,id:worldPixelMap.id,worldId:worldPixelMap.worldId}).from(worldPixelAssetUse)
      .innerJoin(worldPixelMap,and(eq(worldPixelMap.id,worldPixelAssetUse.mapId),eq(worldPixelMap.revision,worldPixelAssetUse.revision)))
      .innerJoin(world,and(eq(world.id,worldPixelMap.worldId),eq(world.ownerId,userId)))
      .where(and(eq(worldPixelAssetUse.assetId,ref.assetId),eq(worldPixelAssetUse.assetVersion,ref.assetVersion),sql`${worldPixelMap.archivedAt} is null`)).limit(32),
  ]);
  const results=await Promise.all(entities.map(async row=>{
    const target:AppearanceTarget|null = row.raceId ? {kind:"race",id:row.raceId} : row.creatureId ? {kind:"creature",id:row.creatureId}
      : row.itemId ? {kind:"item",id:row.itemId} : row.characterId ? {kind:"character",id:row.characterId} : null;
    if(!target)return null;
    try{await targetAccess(db,userId,target);}catch(error){if(error instanceof WorldError&&error.status===404)return null;throw error;}
    return {kind:row.npc?"NPC":target.kind==="character"?"Character":target.kind==="race"?"Race":target.kind==="creature"?"Creature":"Item",
      name:row.raceName??row.creatureName??row.itemName??row.characterName??""};
  }));
  await collectionAccess(db,userId,ref.collectionId,ref.collectionVersion);
  return [...results.filter(entry=>entry!==null),...maps.map(map=>({name:map.name,kind:"Atlas map",
    href:`/worlds/${map.worldId}?tab=atlas&pixelMap=${map.id}`}))];
}

async function characterEquipmentArtwork(userId: string, characterId: number, base: ResolvedSpriteArtwork) {
  return db.transaction(tx => equippedLayers(tx, userId, characterId, base));
}

async function equippedLayers(tx: WorldTransaction, userId: string, characterId: number, base: ResolvedSpriteArtwork) {
  const active = await readEquippedVisualItemsInTransaction(tx, characterId);
  if (!active.length) return [];
  const stored = await tx.select({ itemId: spriteAppearanceTarget.itemId, document: spriteAppearanceVersion.document })
    .from(spriteAppearanceTarget).innerJoin(spriteAppearanceVersion, and(
      eq(spriteAppearanceVersion.targetId, spriteAppearanceTarget.id), eq(spriteAppearanceVersion.revision, spriteAppearanceTarget.revision),
    )).where(inArray(spriteAppearanceTarget.itemId, active.map(entry => entry.itemId)));
  const definitions = new Map(stored.map(row => [row.itemId, equipmentSpriteAppearance.safeParse(row.document).data?.variants ?? []]));
  const registration = spriteRegistration(base.sprite, base);
  const occupied = new Set<string>();
  const result: { itemId: number; name: string; artwork: ResolvedSpriteArtwork[] }[] = [];
  for (const { itemId, itemName, states } of active) {
    const visible: ResolvedSpriteArtwork[] = [];
    for (const ref of definitions.get(itemId) ?? []) {
      try {
        const asset = await resolveSpriteArtwork(tx, userId, ref, "retained-equipment");
        const equipment = asset.sprite.kind === "layer" ? asset.sprite.equipment : undefined;
        if (!equipment || occupied.has(equipment.slot) || !states.some(state => stateSatisfiesEquipmentRequirement(state, equipment.state))
          || spriteRegistration(asset.sprite, asset) !== registration) continue;
        occupied.add(equipment.slot);
        visible.push(asset);
      } catch (error) {
        if (!(error instanceof WorldError) || ![404, 409].includes(error.status)) throw error;
      }
    }
    result.push({ itemId, name: itemName, artwork: visible });
  }
  return result;
}

// For live play the requesting account and personal sight have already been
// checked on this transaction. Resolve the subject under the owner's rights,
// including physical equipment. Never save a default by opening a map.
export async function liveAppearance(tx: WorldTransaction, owner: string, id: number) {
  const subject = { kind: "character" as const, id };
  const access = await targetAccess(tx, owner, subject);
  if (!access.isPlayerCharacter || !access.canEdit) notAvailable();
  const saved = await storedAppearance(tx, subject);
  const custom = saved?.document && "primary" in saved.document ? saved.document.primary : null;
  const foundation = custom ? undefined : await raceFoundation(tx, access.raceId);
  const primary = custom ?? raceStartingSprite(foundation);
  if (!primary) return null;
  const pins = custom && saved ? await tx.select().from(spriteAppearancePin).where(and(
    eq(spriteAppearancePin.targetId, saved.targetId), eq(spriteAppearancePin.revision, saved.revision),
  )) : [];
  const assets = new Map<string, ResolvedSpriteArtwork>();
  for (const ref of spriteAppearanceReferences(primary)) {
    const key = spriteReferenceKey(ref);
    if (custom && !pins.some(pin => spriteReferenceKey(pin) === key)) notAvailable();
    assets.set(key, await resolveSpriteArtwork(tx, owner, ref, custom ? "saved-view" : "assign"));
  }
  const base = assets.get(spriteReferenceKey(primary.kind === "complete" ? primary.artwork : primary.body))!;
  const layers = resolveSpriteComposition(primary, assets, foundation ?? undefined);
  const equipped = await equippedLayers(tx, owner, id, base);
  layers.push(...equipped.flatMap(item => item.artwork));
  for (const { ref } of layers) {
    if (!bundledSpriteAsset(ref)) await assertSourceUse(tx, await assetRightsId(tx, ref.assetId, ref.assetVersion), ["display", "customer-access"]);
  }
  return { revision: saved?.revision ?? 0, layers };
}

async function storedAppearance(tx: WorldConnection, subject: AppearanceTarget, revision?: number) {
  const [row] = await tx.select({ targetId: spriteAppearanceTarget.id, revision: spriteAppearanceVersion.revision, document: spriteAppearanceVersion.document })
    .from(spriteAppearanceTarget).innerJoin(spriteAppearanceVersion, and(eq(spriteAppearanceVersion.targetId, spriteAppearanceTarget.id),
      revision === undefined ? eq(spriteAppearanceVersion.revision, spriteAppearanceTarget.revision) : eq(spriteAppearanceVersion.revision, revision)))
    .where(eq(targetColumn(subject.kind), subject.id));
  return row;
}

async function raceFoundation(tx: WorldConnection, raceId: number | null | undefined): Promise<RaceSpriteFoundation | null> {
  if (!raceId) return null;
  const record = await storedAppearance(tx, { kind: "race", id: raceId });
  if (record?.document === null) return null;
  if (record?.document && "bodyFamily" in record.document) return raceSpriteFoundation.parse(record.document);
  const [identity] = await tx.select({ name: race.name, sourceSystem: race.sourceSystem, canon: race.isSystemCanon }).from(race).where(eq(race.id, raceId));
  if (!identity) return null;
  const suggestion = reviewedRaceSpriteFoundation(identity.name, identity.sourceSystem, identity.canon);
  if (!suggestion) return null;
  const installed = await installedBundledSprites(tx);
  const compatibleBodies = installed.filter(asset => asset.sprite.kind === "body" && asset.sprite.bodyFamily === suggestion.bodyFamily);
  const base = compatibleBodies.find(asset => asset.sprite.movementStandard) ?? compatibleBodies[0];
  const palette = reviewedRaceScalePalette(identity.name);
  const coloration = base && palette && installed.find(asset => asset.sprite.kind === "layer" && asset.sprite.component === "coloration"
    && asset.sprite.palette === palette && spriteRegistration(asset.sprite, asset) === spriteRegistration(base.sprite, base));
  const forms = await knownForms(tx, { kind: "race", id: raceId });
  return { ...suggestion, defaultBody: base ? bundledSpriteReference(base) : null, ...(coloration ? { defaultComponents: [bundledSpriteReference(coloration)] } : {}), forms: reviewedRaceFormFamilies(forms.map(form => form.key)) };
}

/** The Character reader already authorizes access to its exact saved or offered race. */
export async function readAuthorizedRaceSpriteFoundation(raceId: number) {
  return await spriteAppearanceAvailable() ? raceFoundation(db, raceId) : null;
}

export async function readAuthorizedCharacterAppearance(characterId: number) {
  if (!await spriteAppearanceAvailable()) return undefined;
  const record = await storedAppearance(db, { kind: "character", id: characterId });
  if (!record) return undefined;
  return { revision: record.revision, document: spriteAppearanceSet.nullable().parse(record.document) };
}

/** Called from the existing Character save transaction after locking its profile. */
export async function saveRaceStartingAppearance(tx: WorldTransaction, userId: string, characterId: number, raceId: number) {
  if (!await spriteAppearanceAvailable(tx) || !await equipmentSpritesAvailable(tx)) return;
  const subject = { kind: "character", id: characterId } as const;
  if (await storedAppearance(tx, subject)) return;
  const primary = raceStartingSprite(await raceFoundation(tx, raceId));
  if (!primary) return;
  try {
    await Promise.all(spriteAppearanceReferences(primary).map(ref => resolveSpriteArtwork(tx, userId, ref, "assign")));
  } catch (error) {
    if (error instanceof WorldError && [404, 409].includes(error.status)) return;
    throw error;
  }
  await saveAppearance(tx, userId, subject, 0, { version: 1, primary, forms: [] });
}

async function knownForms(tx: WorldConnection, subject: AppearanceTarget, raceId?: number | null) {
  if (subject.kind === "creature") return tx.select({ key: creatureForm.key, name: creatureForm.name }).from(creatureForm).where(eq(creatureForm.creatureId, subject.id));
  const origin = subject.kind === "race" ? subject.id : raceId;
  if (origin) return tx.select({ key: raceForm.key, name: raceForm.name }).from(raceForm).where(eq(raceForm.raceId, origin));
  if (subject.kind !== "character") return [];
  const [npc] = await tx.select({ snapshot: campaignCreatureNpcProfile.currentSnapshotJson, hpAdjustment: campaignCreatureNpcProfile.hpAdjustment })
    .from(campaignCreatureNpcProfile).where(eq(campaignCreatureNpcProfile.characterId, subject.id));
  if (!npc) return [];
  return parseCreatureNpcSnapshot(npc.snapshot, "Creature forms", npc.hpAdjustment).forms?.map(form => ({ key: form.key, name: form.name })) ?? [];
}

async function authorizedCreatureDefault(userId: string, creatureId: number | null | undefined): Promise<{ primary: SpriteAppearance; assets: ResolvedSpriteArtwork[] } | null> {
  if (!creatureId) return null;
  const source = await storedAppearance(db, { kind: "creature", id: creatureId });
  const parsed = spriteAppearanceSet.safeParse(source?.document);
  const primary = parsed.success ? parsed.data.primary : null;
  if (!primary) return null;
  try {
    const assets = await Promise.all(spriteAppearanceReferences(primary).map(ref => resolveSpriteArtwork(db, userId, ref, "assign")));
    return { primary, assets };
  } catch (error) {
    if (error instanceof WorldError && [404,409].includes(error.status)) return null;
    throw error;
  }
}

export async function readAppearance(userId: string, subject: AppearanceTarget) {
  const access = await targetAccess(db, userId, subject);
  const spriteReady = await spriteAppearanceAvailable();
  const mutationReady = spriteReady && await equipmentSpritesAvailable();
  const ready = spriteReady && (subject.kind !== "item" || mutationReady);
  if (!ready) return { ready, mutationReady, canEdit: false, canPublish:false, revision: 0, document: null, foundation: null, defaultArtwork: null, creatureDefault: null, illustration: null, assets: [], forms: [], equipped: [] };
  const record = await storedAppearance(db, subject);
  const pins = record ? await db.select().from(spriteAppearancePin).where(and(eq(spriteAppearancePin.targetId, record.targetId), eq(spriteAppearancePin.revision, record.revision))) : [];
  const artRef = record?.document?.illustration;
  let illustration: Awaited<ReturnType<typeof resolveIllustration>> | null = null;
  if (artRef && pins.some(pin => spriteReferenceKey(pin) === spriteReferenceKey(artRef))) {
    try { illustration = await resolveIllustration(db, userId, subject, artRef, "view"); }
    catch (error) { if (!(error instanceof WorldError) || ![404,409].includes(error.status)) throw error; }
  }
  const artworks = await Promise.all(pins.filter(pin => !artRef || spriteReferenceKey(pin) !== spriteReferenceKey(artRef)).map(async ({ collectionId, collectionVersion, assetId, assetVersion }) => {
    try { return await resolveSpriteArtwork(db, userId, { collectionId, collectionVersion, assetId, assetVersion }, subject.kind === "item" ? "retained-equipment" : "saved-view"); }
    catch (error) {
      if (error instanceof WorldError && [404,409].includes(error.status)) return null;
      throw error;
    }
  }));
  const foundation = await raceFoundation(db, subject.kind === "race" ? subject.id : access.raceId);
  let defaultArtwork: ResolvedSpriteArtwork | null = null;
  if (foundation?.defaultBody) {
    try { defaultArtwork = await resolveSpriteArtwork(db, userId, foundation.defaultBody, "assign"); }
    catch (error) { if (!(error instanceof WorldError) || ![404,409].includes(error.status)) throw error; }
  }
  const primary = record?.document && "primary" in record.document ? record.document.primary : null;
  const base = primary ? artworks.find(asset => asset && spriteReferenceKey(asset.ref) === spriteReferenceKey(primary.kind === "modular" ? primary.body : primary.artwork)) : null;
  const equipped = subject.kind === "character" && base && mutationReady ? await characterEquipmentArtwork(userId, subject.id, base) : [];
  const known = await knownForms(db, subject, access.raceId);
  const installed = known.length ? await installedBundledSprites(db) : [];
  const formDefaults: Readonly<Record<string, string>> = officialDefaults.raceForms;
  const forms = await Promise.all(known.map(async form => {
    const preference = foundation?.forms.find(option => option.formKey === form.key);
    if (preference?.defaultArtwork !== undefined) {
      let suggested: { ref: SpriteReference; name: string } | null = null;
      if (preference.defaultArtwork) {
        try {
          const asset = await resolveSpriteArtwork(db, userId, preference.defaultArtwork, "assign");
          suggested = { ref: asset.ref, name: asset.name };
        } catch (error) {
          if (!(error instanceof WorldError) || ![404, 409].includes(error.status)) throw error;
        }
      }
      return { ...form, suggested };
    }
    const slug = Object.hasOwn(formDefaults, form.key) ? formDefaults[form.key] : undefined;
    const asset = preference && slug && installed.find(candidate => candidate.file.path === `images/${slug}.png` && candidate.sprite.kind === "complete" && candidate.sprite.bodyFamily === preference.bodyFamily);
    return { ...form, suggested: asset ? { ref: bundledSpriteReference(asset), name: asset.name } : null };
  }));
  await targetAccess(db, userId, subject);
  const document = record?.document;
  const authorizedDocument = !access.canEdit && document && "variants" in document
    ? { ...document, variants: artworks.flatMap(asset => asset ? [asset.ref] : []) }
    : document;
  return {
    ready, mutationReady, canEdit: access.canEdit && mutationReady, canPublish: access.canPublish, revision: record?.revision ?? 0, document: authorizedDocument ?? null,
    isPlayerCharacter: access.isPlayerCharacter ?? false,
    foundation, defaultArtwork, creatureDefault: access.canEdit ? await authorizedCreatureDefault(userId, access.creatureId) : null,
    forms, illustration, assets: artworks.filter(artwork => artwork !== null), equipped,
    mechanicalSize: access.size ?? null,
  };
}

/** Server actions may use this in their existing transaction, after authenticating the actor. */
export async function saveAppearance(tx: WorldTransaction, userId: string, subject: AppearanceTarget, revision: number, input: unknown) {
  if (!await spriteAppearanceAvailable(tx)) throw new WorldError("Sprite appearances need the reviewed website update. Your existing character or creature is still available.", 409);
  if (!await equipmentSpritesAvailable(tx)) throw new WorldError("The database needs migration 0190 for the updated appearance editor.", 409);
  await targetAccess(tx, userId, subject);
  if (subject.kind === "character") {
    await tx.select({ id: campaignCharacter.id }).from(campaignCharacter).where(eq(campaignCharacter.id, subject.id)).for("update");
    await tx.select({ id: campaignCharacterProfile.characterId }).from(campaignCharacterProfile).where(eq(campaignCharacterProfile.characterId, subject.id)).for("update");
  } else {
    const table = subject.kind === "race" ? race : subject.kind === "creature" ? creature : item;
    await tx.select({ id: table.id }).from(table).where(eq(table.id, subject.id)).for("update");
  }
  const access = await targetAccess(tx, userId, subject);
  if (!access.canEdit) throw new WorldError("You do not have permission to change this appearance.", 403);
  const previous = await storedAppearance(tx, subject);
  if ((previous?.revision ?? 0) !== revision) throw new WorldError("The appearance changed in another tab. Reload it before saving again.", 409);
  const priorPins = previous ? await tx.select().from(spriteAppearancePin).where(and(eq(spriteAppearancePin.targetId, previous.targetId), eq(spriteAppearancePin.revision, previous.revision))) : [];
  const retained = new Set(priorPins.map(spriteReferenceKey));
  const artwork = new Map<string, ResolvedSpriteArtwork>();
  async function pin(ref: SpriteReference) {
    const key = spriteReferenceKey(ref);
    if (!artwork.has(key)) artwork.set(key, await resolveSpriteArtwork(tx, userId, ref, retained.has(key) ? "saved-view" : "assign"));
  }
  const forms = new Set((await knownForms(tx, subject, access.raceId)).map(form => form.key));
  let document: SpriteAppearanceSet | RaceSpriteFoundation | EquipmentSpriteAppearance | IllustrationOnly | null = null;
  if (input !== null && subject.kind === "race") {
    const only = illustrationOnly.safeParse(input);
    const existing = previous?.document;
    if (only.success && (!existing || !("bodyFamily" in existing))) {
      document = only.data;
    } else {
      const foundation = raceSpriteFoundation.parse(only.success ? { ...existing, illustration: only.data.illustration } : input);
      if (foundation.forms.some(form => !forms.has(form.formKey))) throw new WorldError("Choose an existing form belonging to this race.", 409);
      if (foundation.defaultBody) {
        await pin(foundation.defaultBody);
        const body = artwork.get(spriteReferenceKey(foundation.defaultBody))!;
        if (body.sprite.kind !== "body" || body.sprite.bodyFamily !== foundation.bodyFamily) throw new WorldError("Choose a default body from the selected body family.", 409);
        for (const ref of foundation.defaultComponents ?? []) await pin(ref);
        try {
          resolveSpriteComposition({ kind: "modular", body: foundation.defaultBody, components: foundation.defaultComponents ?? [] }, artwork, foundation);
        } catch (error) {
          throw new WorldError(error instanceof Error ? error.message : "The default appearance parts are incompatible.", 409);
        }
      }
      for (const form of foundation.forms) {
        if (!form.defaultArtwork) continue;
        await pin(form.defaultArtwork);
        const artworkForForm = artwork.get(spriteReferenceKey(form.defaultArtwork))!;
        if (artworkForForm.sprite.kind !== "complete" || artworkForForm.sprite.bodyFamily !== form.bodyFamily) {
          throw new WorldError("Choose a complete sprite that fits the selected form.", 409);
        }
      }
      for (const ref of foundation.library ?? []) {
        await pin(ref);
        const sprite = artwork.get(spriteReferenceKey(ref))!.sprite;
        if (sprite.kind === "complete" ? !foundation.forms.some(form => form.bodyFamily === sprite.bodyFamily)
          : sprite.bodyFamily !== foundation.bodyFamily || sprite.kind === "layer" && (sprite.equipment || !foundation.optionalComponents.includes(sprite.component))) {
          throw new WorldError("Choose artwork that fits one of this race's bodies or forms.",409);
        }
      }
      document = foundation;
    }
  } else if (input !== null && subject.kind === "item") {
    const equipment = equipmentSpriteAppearance.parse(input);
    if (equipment.variants.length && !access.equipment) throw new WorldError("This inventory item can have an image. Equipment artwork belongs on items that can be worn or wielded.", 409);
    const slots = new Set<string>();
    for (const ref of equipment.variants) {
      await pin(ref);
      const asset = artwork.get(spriteReferenceKey(ref))!;
      if (asset.sprite.kind !== "layer" || !asset.sprite.equipment || !asset.sprite.movementStandard) {
        throw new WorldError("Choose a registered equipment layer with complete movement.", 409);
      }
      const slot = `${spriteRegistration(asset.sprite, asset)}:${asset.sprite.equipment.slot}`;
      if (slots.has(slot)) throw new WorldError("Use one variant per body alignment and equipment slot.", 409);
      slots.add(slot);
    }
    document = equipment;
  } else if (input !== null) {
    const definition = spriteAppearanceSet.parse(input);
    const foundation = await raceFoundation(tx, access.raceId);
    const validate = async (appearance: NonNullable<SpriteAppearanceSet["primary"]>, family: RaceSpriteFoundation | null) => {
      for (const ref of spriteAppearanceReferences(appearance)) await pin(ref);
      try { resolveSpriteComposition(appearance, artwork, family ?? undefined); }
      catch (error) { throw new WorldError(error instanceof Error ? error.message : "This sprite combination is unavailable.", 409); }
    };
    if (definition.primary) {
      if (access.raceId && !foundation) throw new WorldError("This race has no reviewed body family. Ask its creator to set one up before assigning a primary sprite.", 409);
      await validate(definition.primary, foundation);
    }
    for (const form of definition.forms) {
      if (form.formKey && !forms.has(form.formKey)) throw new WorldError("Choose a form belonging to this record.", 409);
      const family = foundation?.forms.find(saved => saved.formKey === form.formKey)?.bodyFamily;
      await validate(form.artwork, family && foundation ? { ...foundation, bodyFamily: family } : null);
    }
    document = definition;
  }
  const priorIllustration = previous?.document?.illustration;
  if (priorIllustration && document?.illustration === undefined) {
    if (document) document = { ...document, illustration: priorIllustration };
    else if (subject.kind === "race") document = { version: 1, illustration: priorIllustration };
    else if (subject.kind === "item") document = { version: 1, variants: [], illustration: priorIllustration };
    else document = { version: 1, primary: null, forms: [], illustration: priorIllustration };
  }
  const ref = document?.illustration;
  const image = ref ? await resolveIllustration(tx, userId, subject, ref, retained.has(spriteReferenceKey(ref)) ? "retain" : "assign") : null;
  if ((previous || subject.kind !== "race") && worldContentHash(previous?.document ?? null) === worldContentHash(document)) return revision;
  if (!(await targetAccess(tx, userId, subject)).canEdit) notAvailable();
  const next = revision + 1, id = previous?.targetId ?? randomUUID();
  if (previous) await tx.update(spriteAppearanceTarget).set({ revision: next }).where(eq(spriteAppearanceTarget.id, id));
  else await tx.insert(spriteAppearanceTarget).values({ id, revision: next, [`${subject.kind}Id`]: subject.id });
  await tx.insert(spriteAppearanceVersion).values({ targetId: id, revision: next, authorId: userId, document });
  const references = [...artwork.values(), ...(image ? [image] : [])];
  if (references.length) await tx.insert(spriteAppearancePin).values(references.map(({ ref }) => {
    const bundled = bundledSpriteAsset(ref);
    return { ...ref, targetId: id, revision: next, libraryAssetId: bundled ? null : ref.assetId, bundledAssetId: bundled ? ref.assetId : null };
  }));
  return next;
}

export async function readAppearanceImage(userId: string, subject: AppearanceTarget, revision: number, ref: SpriteReference) {
  await targetAccess(db, userId, subject);
  if (!await spriteAppearanceAvailable()) notAvailable();
  if (subject.kind === "item" && !await equipmentSpritesAvailable()) notAvailable();
  const stored = await storedAppearance(db, subject, revision);
  if (!stored) notAvailable();
  const [pin] = await db.select({ targetId: spriteAppearancePin.targetId }).from(spriteAppearancePin).where(and(
    eq(spriteAppearancePin.targetId, stored.targetId), eq(spriteAppearancePin.revision, revision),
    eq(spriteAppearancePin.collectionId, ref.collectionId), eq(spriteAppearancePin.collectionVersion, ref.collectionVersion),
    eq(spriteAppearancePin.assetId, ref.assetId), eq(spriteAppearancePin.assetVersion, ref.assetVersion),
  ));
  if (!pin) notAvailable();
  if (stored.document?.illustration && spriteReferenceKey(stored.document.illustration) === spriteReferenceKey(ref)) {
    await resolveIllustration(db, userId, subject, ref, "view");
    const bytes = await readPixelArtworkObject(ref.assetId, ref.assetVersion);
    await targetAccess(db, userId, subject);
    await resolveIllustration(db, userId, subject, ref, "view");
    return bytes;
  }
  const purpose = subject.kind === "item" ? "retained-equipment" : "saved-view";
  await resolveSpriteArtwork(db, userId, ref, purpose);
  const image = bundledSpriteAsset(ref) ? await readBundledSpriteImage(ref) : await readPixelArtworkObject(ref.assetId, ref.assetVersion);
  await targetAccess(db, userId, subject);
  await resolveSpriteArtwork(db, userId, ref, purpose);
  return image;
}

/** The print renderer receives one composed idle pose, separate from source sheet export. */
export async function readPrintableSprite(userId: string, characterId: number) {
  const subject = { kind: "character" as const, id: characterId };
  const record = await readAppearance(userId, subject);
  const document = record.document;
  if (!document || !("primary" in document) || !document.primary) return null;
  try {
    const layers = resolveSpriteComposition(document.primary, new Map(record.assets.map(asset => [spriteReferenceKey(asset.ref), asset])));
    const equipped = new Set(record.equipped.flatMap(item => item.artwork.map(asset => spriteReferenceKey(asset.ref))));
    const frames = spriteFrame([...layers, ...record.equipped.flatMap(item => item.artwork)], "south", "idle", 0);
    const pixels = frames[0].pixels;
    const images = await Promise.all(frames.map(async frame => {
      const equipment = equipped.has(spriteReferenceKey(frame.ref));
      const bundled = bundledSpriteAsset(frame.ref);
      try {
        if (!bundled) await assertSourceUse(db, await assetRightsId(db, frame.ref.assetId, frame.ref.assetVersion), ["print"]);
        if (equipment) await resolveSpriteArtwork(db, userId, frame.ref, "retained-equipment");
        const sheet = equipment
          ? await (bundled ? readBundledSpriteImage(frame.ref) : readPixelArtworkObject(frame.ref.assetId, frame.ref.assetVersion))
          : await readAppearanceImage(userId, subject, record.revision, frame.ref);
        return { input: await sharp(sheet).extract({ left: frame.x, top: frame.y, width: pixels, height: pixels }).png().toBuffer() };
      } catch (error) {
        if (equipment && error instanceof WorldError && [404, 409, 503].includes(error.status)) return null;
        throw error;
      }
    }));
    const pose = await sharp({ create: { width: pixels, height: pixels, channels: 4, background: "#00000000" } })
      .composite(images.filter(image => image !== null)).raw().toBuffer();
    const bounds=visibleSpriteBounds(pose,pixels,1,[0]);
    if (!bounds) return null;
    const {left,top,right,bottom}=bounds;
    return await sharp(pose, { raw: { width: pixels, height: pixels, channels: 4 } })
      .extract({ left, top, width: right-left, height:bottom-top }).png().toBuffer();
  } catch (error) {
    if (!(error instanceof WorldError) || [404,409,503].includes(error.status)) return null;
    throw error;
  }
}
