import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";
import type { EquipmentSpriteAppearance, IllustrationOnly, RaceSpriteFoundation, SpriteAppearanceSet } from "@/features/appearances/sprite-appearance";
import { artworkCollectionAsset } from "./artwork-library-schema";
import { user } from "./auth-schema";
import { creature } from "./creature-schema";
import { item } from "./item-schema";
import { race } from "./race-schema";
import { campaignCharacter } from "./realm-schema";
import { atlasAssetVersion } from "./world-asset-schema";

export const spriteBundledAsset = pgTable("sprite_bundled_asset", {
  assetId: text("asset_id").notNull(),
  version: integer("version").notNull(),
  collectionId: text("collection_id").notNull(),
  collectionVersion: integer("collection_version").notNull(),
  sha256: text("sha256").notNull(),
  bytes: integer("bytes").notNull(),
}, table => [
  primaryKey({ name: "sprite_bundled_asset_pkey", columns: [table.assetId, table.version] }),
  check("sprite_bundle_valid", sql`${table.version} > 0 AND ${table.collectionVersion} > 0 AND ${table.sha256} ~ '^[0-9a-f]{64}$' AND ${table.bytes} BETWEEN 12 AND 8388608`),
]);

export const spriteAppearanceTarget = pgTable("sprite_appearance_target", {
  id: text("id").primaryKey(),
  raceId: integer("race_id"),
  characterId: integer("character_id"),
  creatureId: integer("creature_id"),
  itemId: integer("item_id"),
  revision: integer("revision").notNull(),
}, table => [
  unique("sprite_target_race_uq").on(table.raceId),
  unique("sprite_target_character_uq").on(table.characterId),
  unique("sprite_target_creature_uq").on(table.creatureId),
  unique("sprite_target_item_uq").on(table.itemId),
  foreignKey({ name: "sprite_appearance_target_race_id_fkey", columns: [table.raceId], foreignColumns: [race.id] }).onDelete("cascade"),
  foreignKey({ name: "sprite_appearance_target_character_id_fkey", columns: [table.characterId], foreignColumns: [campaignCharacter.id] }).onDelete("cascade"),
  foreignKey({ name: "sprite_appearance_target_creature_id_fkey", columns: [table.creatureId], foreignColumns: [creature.id] }).onDelete("cascade"),
  foreignKey({ name: "sprite_appearance_target_item_id_fkey", columns: [table.itemId], foreignColumns: [item.id] }).onDelete("cascade"),
  check("sprite_target_valid", sql`num_nonnulls(${table.raceId}, ${table.characterId}, ${table.creatureId}, ${table.itemId}) = 1 AND ${table.revision} > 0`),
]);

export const spriteAppearanceVersion = pgTable("sprite_appearance_version", {
  targetId: text("target_id").notNull(),
  revision: integer("revision").notNull(),
  document: jsonb("document").$type<SpriteAppearanceSet | RaceSpriteFoundation | EquipmentSpriteAppearance | IllustrationOnly | null>(),
  authorId: text("author_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, table => [
  primaryKey({ name: "sprite_appearance_version_pkey", columns: [table.targetId, table.revision] }),
  foreignKey({ name: "sprite_appearance_version_target_id_fkey", columns: [table.targetId], foreignColumns: [spriteAppearanceTarget.id] }).onDelete("cascade"),
  foreignKey({ name: "sprite_appearance_version_author_id_fkey", columns: [table.authorId], foreignColumns: [user.id] }).onDelete("set null"),
  check("sprite_version_valid", sql`${table.revision} > 0 AND (${table.document} IS NULL OR (jsonb_typeof(${table.document}) = 'object' AND ${table.document}->>'version' IS NOT DISTINCT FROM '1' AND octet_length(${table.document}::text) <= 65536))`),
]);

export const spriteAppearancePin = pgTable("sprite_appearance_pin", {
  targetId: text("target_id").notNull(),
  revision: integer("revision").notNull(),
  collectionId: text("collection_id").notNull(),
  collectionVersion: integer("collection_version").notNull(),
  assetId: text("asset_id").notNull(),
  assetVersion: integer("asset_version").notNull(),
  libraryAssetId: text("library_asset_id"),
  bundledAssetId: text("bundled_asset_id"),
}, table => [
  primaryKey({ name: "sprite_appearance_pin_pkey", columns: [table.targetId, table.revision, table.collectionId, table.collectionVersion, table.assetId, table.assetVersion] }),
  foreignKey({ name: "sprite_pin_appearance_fk", columns: [table.targetId, table.revision], foreignColumns: [spriteAppearanceVersion.targetId, spriteAppearanceVersion.revision] }).onDelete("cascade"),
  foreignKey({ name: "sprite_pin_collection_fk", columns: [table.collectionId, table.collectionVersion, table.libraryAssetId], foreignColumns: [artworkCollectionAsset.collectionId, artworkCollectionAsset.collectionVersion, artworkCollectionAsset.assetId] }).onDelete("restrict"),
  foreignKey({ name: "sprite_pin_version_fk", columns: [table.libraryAssetId, table.assetVersion], foreignColumns: [atlasAssetVersion.assetId, atlasAssetVersion.version] }).onDelete("restrict"),
  foreignKey({ name: "sprite_pin_bundled_fk", columns: [table.bundledAssetId, table.assetVersion], foreignColumns: [spriteBundledAsset.assetId, spriteBundledAsset.version] }).onDelete("restrict"),
  check("sprite_pin_storage_valid", sql`num_nonnulls(${table.libraryAssetId}, ${table.bundledAssetId}) = 1 AND coalesce(${table.libraryAssetId}, ${table.bundledAssetId}) = ${table.assetId}`),
  index("sprite_pin_asset_idx").on(table.assetId, table.assetVersion),
]);
