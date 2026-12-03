import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";
import { world } from "./world-schema";
import { user } from "./auth-schema";
import { worldGeography } from "./world-atlas-schema";
import { atlasAssetVersion } from "./world-asset-schema";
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
}, t => [unique("world_pixel_map_id_world_uq").on(t.id, t.worldId), foreignKey({ name: "world_pixel_map_location_fk", columns: [t.geographyId, t.worldId], foreignColumns: [worldGeography.id, worldGeography.worldId] }).onDelete("restrict"), index("world_pixel_map_world_idx").on(t.worldId, t.archivedAt), index("world_pixel_map_geography_idx").on(t.geographyId)]);
export const worldPixelMapVersion = pgTable("world_pixel_map_version", { mapId: text("map_id").notNull().references(() => worldPixelMap.id, { onDelete: "restrict" }), revision: integer("revision").notNull(), authorId: text("author_id").notNull().references(() => user.id, { onDelete: "restrict" }), snapshot: jsonb("snapshot").notNull(), createdAt: timestamp("created_at").notNull().defaultNow() }, t => [primaryKey({ columns: [t.mapId, t.revision] })]);
export const worldPixelMapCheckpoint = pgTable("world_pixel_map_checkpoint", { id: text("id").primaryKey(), mapId: text("map_id").notNull(), revision: integer("revision").notNull(), label: text("label").notNull(), creatorId: text("creator_id").notNull().references(() => user.id, { onDelete: "restrict" }), createdAt: timestamp("created_at").notNull().defaultNow() }, t => [foreignKey({ columns: [t.mapId, t.revision], foreignColumns: [worldPixelMapVersion.mapId, worldPixelMapVersion.revision] }).onDelete("restrict"), index("world_pixel_map_checkpoint_map_idx").on(t.mapId, t.createdAt)]);
export const worldPixelAssetUse = pgTable("world_pixel_asset_use", { mapId: text("map_id").notNull(), revision: integer("revision").notNull(), assetId: text("asset_id").notNull(), assetVersion: integer("asset_version").notNull() }, t => [primaryKey({ columns: [t.mapId, t.revision, t.assetId, t.assetVersion] }), foreignKey({ columns: [t.mapId, t.revision], foreignColumns: [worldPixelMapVersion.mapId, worldPixelMapVersion.revision] }).onDelete("restrict"), foreignKey({ columns: [t.assetId, t.assetVersion], foreignColumns: [atlasAssetVersion.assetId, atlasAssetVersion.version] }).onDelete("restrict"), index("world_pixel_asset_use_asset_idx").on(t.assetId, t.assetVersion)]);
export const atlasPixelArtwork = pgTable("atlas_pixel_artwork", { assetId: text("asset_id").notNull(), version: integer("version").notNull(), framePixels: integer("frame_pixels").notNull(), columns: integer("columns").notNull(), rows: integer("rows").notNull(), manifest: jsonb("manifest").notNull() }, t => [primaryKey({ columns: [t.assetId, t.version] }), foreignKey({ columns: [t.assetId, t.version], foreignColumns: [atlasAssetVersion.assetId, atlasAssetVersion.version] }).onDelete("restrict")]);
