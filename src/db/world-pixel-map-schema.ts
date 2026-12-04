import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { world, worldTimeline, worldEra, worldEntry } from "./world-schema";
import { user } from "./auth-schema";
import { worldGeography } from "./world-atlas-schema";
import { atlasAssetVersion } from "./world-asset-schema";
import {worldSettlementProfile} from "./world-town-schema";
import {worldTownPlace,worldShop,worldShopLocation} from "./world-town-commerce-schema";
import {artworkCollectionVersion} from "./artwork-library-schema";
import type { MapDocument, MapChunk } from "@/features/map-rendering/map-document";
export const worldPixelChunk = pgTable("world_pixel_chunk", { hash: text("hash").primaryKey(), body: jsonb("body").$type<MapChunk>().notNull(), createdAt: timestamp("created_at").notNull().defaultNow() }, t => [check("world_pixel_chunk_hash_check", sql`${t.hash} ~ '^[a-f0-9]{64}$'`)]);
export const worldPixelChunkOverview=pgTable("world_pixel_chunk_overview",{
 hash:text("hash").primaryKey(),visualHash:text("visual_hash").notNull(),summary:jsonb("summary").$type<import("@/features/map-rendering/map-overview").MapChunkOverview>().notNull(),
},t=>[
 foreignKey({name:"world_pixel_chunk_overview_hash_fkey",columns:[t.hash],foreignColumns:[worldPixelChunk.hash]}).onDelete("restrict"),
 check("world_pixel_chunk_overview_visual_hash_check",sql`${t.visualHash} ~ '^[a-f0-9]{64}$'`),
 check("world_pixel_chunk_overview_summary_check",sql`jsonb_typeof(${t.summary})='object' AND (${t.summary}->>'coverage')::numeric BETWEEN 0 AND 1 AND octet_length(${t.summary}::text)<=1024`),
]);
/** Only current independently owned map heads enter source snapshots. Immutable
 * chunk bodies are content addressed, and history is never copied wholesale. */
export const worldPixelMap = pgTable("world_pixel_map", {
  id: text("id").primaryKey(), worldId: text("world_id").notNull().references(() => world.id, { onDelete: "restrict" }),
  name: text("name").notNull(), description: text("description").notNull(), geographyId: text("geography_id"),
  document: jsonb("document").$type<MapDocument>().notNull(), revision: integer("revision").notNull(), protected: boolean("protected").notNull(),
  creatorId: text("creator_id").notNull().references(() => user.id, { onDelete: "restrict" }), authorId: text("author_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  archivedAt: timestamp("archived_at"), createdAt: timestamp("created_at").notNull().default(sql`now()`), updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, t => [unique("world_pixel_map_id_world_uq").on(t.id, t.worldId), foreignKey({ name: "world_pixel_map_location_fk", columns: [t.geographyId, t.worldId], foreignColumns: [worldGeography.id, worldGeography.worldId] }).onDelete("restrict"), index("world_pixel_map_world_idx").on(t.worldId, t.archivedAt), index("world_pixel_map_geography_idx").on(t.geographyId),index("world_pixel_map_parent_idx").on(t.worldId,sql`(${t.document}->'parent'->>'mapId')`).where(sql`${t.archivedAt} IS NULL`),uniqueIndex("world_pixel_map_level_order_idx").on(t.worldId,sql`(${t.document}->'level'->>'rootId')`,sql`((${t.document}->'level'->>'order')::integer)`).where(sql`${t.archivedAt} IS NULL AND ${t.document} ? 'level'`)]);
export const worldPixelMapVersion = pgTable("world_pixel_map_version", { mapId: text("map_id").notNull().references(() => worldPixelMap.id, { onDelete: "restrict" }), revision: integer("revision").notNull(), authorId: text("author_id").notNull().references(() => user.id, { onDelete: "restrict" }), snapshot: jsonb("snapshot").notNull(), createdAt: timestamp("created_at").notNull().defaultNow() }, t => [primaryKey({ columns: [t.mapId, t.revision] })]);
export const worldPixelAppearance = pgTable("world_pixel_appearance", {
  mapId: text("map_id").primaryKey(), locationId: text("location_id").notNull(), worldId: text("world_id").notNull(),
  timelineId: text("timeline_id").notNull(), eraId: text("era_id"), entryId: text("entry_id"),
}, t => [
  foreignKey({ name: "pixel_appearance_map_fk", columns: [t.mapId, t.worldId], foreignColumns: [worldPixelMap.id, worldPixelMap.worldId] }).onDelete("restrict"),
  foreignKey({ name: "pixel_appearance_location_fk", columns: [t.locationId, t.worldId], foreignColumns: [worldPixelMap.id, worldPixelMap.worldId] }).onDelete("restrict"),
  foreignKey({ name: "pixel_appearance_timeline_fk", columns: [t.timelineId, t.worldId], foreignColumns: [worldTimeline.id, worldTimeline.worldId] }).onDelete("restrict"),
  foreignKey({ name: "pixel_appearance_era_fk", columns: [t.eraId, t.worldId], foreignColumns: [worldEra.id, worldEra.worldId] }).onDelete("restrict"),
  foreignKey({ name: "pixel_appearance_entry_fk", columns: [t.entryId, t.worldId], foreignColumns: [worldEntry.id, worldEntry.worldId] }).onDelete("restrict"),
  unique("pixel_appearance_identity_uq").on(t.mapId, t.locationId, t.worldId, t.timelineId),
  index("pixel_appearance_location_idx").on(t.worldId, t.locationId, t.timelineId),
  check("pixel_appearance_distinct_map", sql`${t.mapId} <> ${t.locationId}`),
  check("pixel_appearance_one_history_record", sql`${t.eraId} IS NULL OR ${t.entryId} IS NULL`),
]);
/** The default is local to a World and timeline. Source imports never select it. */
export const worldPixelAppearanceChoice = pgTable("world_pixel_appearance_choice", {
  locationId: text("location_id").notNull(), worldId: text("world_id").notNull(),
  timelineId: text("timeline_id").notNull(), mapId: text("map_id").notNull(),
}, t => [
  primaryKey({ columns: [t.locationId, t.worldId, t.timelineId] }),
  foreignKey({ name: "pixel_appearance_choice_fk", columns: [t.mapId, t.locationId, t.worldId, t.timelineId], foreignColumns: [worldPixelAppearance.mapId, worldPixelAppearance.locationId, worldPixelAppearance.worldId, worldPixelAppearance.timelineId] }).onDelete("restrict"),
]);
export const worldPixelTransition = pgTable("world_pixel_transition", {
  id: text("id").primaryKey(),
  worldId: text("world_id").notNull().references(() => world.id, { onDelete: "restrict" }),
  sourceMapId: text("source_map_id").notNull(), targetMapId: text("target_map_id").notNull(),
  sourceX: integer("source_x").notNull(), sourceY: integer("source_y").notNull(),
  targetX: integer("target_x").notNull(), targetY: integer("target_y").notNull(),
  name: text("name").notNull(), classification: text("classification").notNull(),
  reciprocal: boolean("reciprocal").notNull(), protected: boolean("protected").notNull(),
  creatorId: text("creator_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  authorId: text("author_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  revision: integer("revision").notNull(), archivedAt: timestamp("archived_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(), updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, t => [
  foreignKey({ name: "world_pixel_transition_source_fk", columns: [t.sourceMapId,t.worldId], foreignColumns: [worldPixelMap.id,worldPixelMap.worldId] }).onDelete("restrict"),
  foreignKey({ name: "world_pixel_transition_target_fk", columns: [t.targetMapId,t.worldId], foreignColumns: [worldPixelMap.id,worldPixelMap.worldId] }).onDelete("restrict"),
  index("world_pixel_transition_source_idx").on(t.worldId,t.sourceMapId).where(sql`${t.archivedAt} IS NULL`),
  index("world_pixel_transition_target_idx").on(t.worldId,t.targetMapId).where(sql`${t.archivedAt} IS NULL`),
  check("world_pixel_transition_details_check",sql`${t.id} ~ '^[a-f0-9-]{36}$' AND ${t.revision}>0 AND length(btrim(${t.name})) BETWEEN 1 AND 160 AND length(btrim(${t.classification})) BETWEEN 1 AND 80 AND ${t.sourceX}>=0 AND ${t.sourceY}>=0 AND ${t.targetX}>=0 AND ${t.targetY}>=0 AND (${t.sourceMapId}<>${t.targetMapId} OR ${t.sourceX}<>${t.targetX} OR ${t.sourceY}<>${t.targetY})`),
]);
export const worldPixelTransitionVersion = pgTable("world_pixel_transition_version", {
  transitionId: text("transition_id").notNull(), revision: integer("revision").notNull(), snapshot: jsonb("snapshot").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, t => [
  primaryKey({ columns: [t.transitionId,t.revision] }),
  foreignKey({ name: "world_pixel_transition_version_parent_fk", columns: [t.transitionId], foreignColumns: [worldPixelTransition.id] }).onDelete("restrict"),
]);
export const worldPixelParentUse=pgTable("world_pixel_parent_use",{mapId:text("map_id").notNull(),revision:integer("revision").notNull(),worldId:text("world_id").notNull(),parentId:text("parent_id").notNull()},t=>[
 primaryKey({columns:[t.mapId,t.revision]}),check("world_pixel_parent_use_check",sql`${t.mapId}<>${t.parentId}`),index("world_pixel_parent_use_parent_idx").on(t.parentId,t.worldId),
 foreignKey({name:"world_pixel_parent_use_map_id_revision_fkey",columns:[t.mapId,t.revision],foreignColumns:[worldPixelMapVersion.mapId,worldPixelMapVersion.revision]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_parent_use_map_id_world_id_fkey",columns:[t.mapId,t.worldId],foreignColumns:[worldPixelMap.id,worldPixelMap.worldId]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_parent_use_parent_id_world_id_fkey",columns:[t.parentId,t.worldId],foreignColumns:[worldPixelMap.id,worldPixelMap.worldId]}).onDelete("restrict"),
]);
export const worldPixelConstructionUse=pgTable("world_pixel_construction_use",{mapId:text("map_id").notNull(),revision:integer("revision").notNull(),instanceId:text("instance_id").notNull(),collectionId:text("collection_id").notNull(),collectionVersion:integer("collection_version").notNull(),definitionId:text("definition_id").notNull(),definitionVersion:integer("definition_version").notNull(),kind:text("kind").notNull()},t=>[
 primaryKey({columns:[t.mapId,t.revision,t.instanceId]}),index("world_pixel_construction_use_collection_idx").on(t.collectionId,t.collectionVersion),
 check("world_pixel_construction_use_kind_check",sql`${t.kind} IN ('kit','template')`),check("world_pixel_construction_use_check",sql`${t.instanceId} ~ '^[a-f0-9-]{36}$' AND ${t.definitionId} ~ '^[a-f0-9-]{36}$' AND ${t.definitionVersion}>0`),
 foreignKey({name:"world_pixel_construction_use_map_id_revision_fkey",columns:[t.mapId,t.revision],foreignColumns:[worldPixelMapVersion.mapId,worldPixelMapVersion.revision]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_construction_use_collection_id_collection_version_fkey",columns:[t.collectionId,t.collectionVersion],foreignColumns:[artworkCollectionVersion.collectionId,artworkCollectionVersion.version]}).onDelete("restrict"),
]);
export const worldPixelStructureUse=pgTable("world_pixel_structure_use",{mapId:text("map_id").notNull(),revision:integer("revision").notNull(),objectId:text("object_id").notNull(),worldId:text("world_id").notNull(),townId:text("town_id"),placeId:text("place_id"),shopId:text("shop_id"),geographyId:text("geography_id"),interiorId:text("interior_id")},t=>[
 primaryKey({columns:[t.mapId,t.revision,t.objectId]}),check("world_pixel_structure_use_object_id_check",sql`${t.objectId} ~ '^[a-f0-9-]{36}$'`),index("world_pixel_structure_use_world_idx").on(t.worldId),
 foreignKey({name:"world_pixel_structure_use_map_id_revision_fkey",columns:[t.mapId,t.revision],foreignColumns:[worldPixelMapVersion.mapId,worldPixelMapVersion.revision]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_structure_use_map_id_world_id_fkey",columns:[t.mapId,t.worldId],foreignColumns:[worldPixelMap.id,worldPixelMap.worldId]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_structure_use_town_id_world_id_fkey",columns:[t.townId,t.worldId],foreignColumns:[worldSettlementProfile.geographyId,worldSettlementProfile.worldId]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_structure_use_place_id_world_id_fkey",columns:[t.placeId,t.worldId],foreignColumns:[worldTownPlace.geographyId,worldTownPlace.worldId]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_structure_use_shop_id_world_id_fkey",columns:[t.shopId,t.worldId],foreignColumns:[worldShop.geographyId,worldShop.worldId]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_structure_use_shop_id_town_id_fkey",columns:[t.shopId,t.townId],foreignColumns:[worldShopLocation.shopId,worldShopLocation.townId]}).onDelete("restrict"),
 foreignKey({name:"world_pixel_structure_use_geography_id_world_id_fkey",columns:[t.geographyId,t.worldId],foreignColumns:[worldGeography.id,worldGeography.worldId]}).onDelete("restrict"),
]);
export const worldPixelMapCheckpoint = pgTable("world_pixel_map_checkpoint", { id: text("id").primaryKey(), mapId: text("map_id").notNull(), revision: integer("revision").notNull(), label: text("label").notNull(), creatorId: text("creator_id").notNull().references(() => user.id, { onDelete: "restrict" }), createdAt: timestamp("created_at").notNull().defaultNow() }, t => [foreignKey({ columns: [t.mapId, t.revision], foreignColumns: [worldPixelMapVersion.mapId, worldPixelMapVersion.revision] }).onDelete("restrict"), index("world_pixel_map_checkpoint_map_idx").on(t.mapId, t.createdAt)]);
export const worldPixelAssetUse = pgTable("world_pixel_asset_use", { mapId: text("map_id").notNull(), revision: integer("revision").notNull(), assetId: text("asset_id").notNull(), assetVersion: integer("asset_version").notNull() }, t => [primaryKey({ columns: [t.mapId, t.revision, t.assetId, t.assetVersion] }), foreignKey({ columns: [t.mapId, t.revision], foreignColumns: [worldPixelMapVersion.mapId, worldPixelMapVersion.revision] }).onDelete("restrict"), foreignKey({ columns: [t.assetId, t.assetVersion], foreignColumns: [atlasAssetVersion.assetId, atlasAssetVersion.version] }).onDelete("restrict"), index("world_pixel_asset_use_asset_idx").on(t.assetId, t.assetVersion)]);
export const atlasPixelArtwork = pgTable("atlas_pixel_artwork", { assetId: text("asset_id").notNull(), version: integer("version").notNull(), framePixels: integer("frame_pixels").notNull(), columns: integer("columns").notNull(), rows: integer("rows").notNull(), manifest: jsonb("manifest").notNull() }, t => [primaryKey({ columns: [t.assetId, t.version] }), foreignKey({ columns: [t.assetId, t.version], foreignColumns: [atlasAssetVersion.assetId, atlasAssetVersion.version] }).onDelete("restrict")]);
export const atlasPixelBundledArtwork=pgTable("atlas_pixel_bundled_artwork",{
 assetId:text("asset_id").notNull(),version:integer("version").notNull(),columns:integer("columns").notNull(),rows:integer("rows").notNull(),images:jsonb("images").notNull(),
},t=>[
 primaryKey({columns:[t.assetId,t.version]}),
 check("atlas_pixel_bundled_artwork_check",sql`${t.assetId} ~ '^[a-f0-9-]{36}$' AND ${t.version}>0 AND ${t.columns} BETWEEN 1 AND 64 AND ${t.rows} BETWEEN 1 AND 64 AND jsonb_typeof(${t.images})='object'`),
]);
