import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { atlasAssetVersion } from "./world-asset-schema";
import { atlasSourceReview } from "./world-source-rights-schema";
import type { ArtworkPackage, ArtworkLicense } from "@/features/map-rendering/artwork-package";
import type { AssetObject } from "@/features/worlds/atlas-assets";

export type ArtworkStage = { manifest: ArtworkPackage; files: Record<string, AssetObject>; importOriginal: boolean; official: boolean };
export const artworkCollection = pgTable("artwork_collection", {
  id: text("id").primaryKey(), ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "restrict" }), official: boolean("official").notNull(), revision: integer("revision").notNull(), headVersion: integer("head_version").notNull(), publishedVersion: integer("published_version"), archived: boolean("archived").notNull().default(false), createdAt: timestamp("created_at").notNull().defaultNow(),
}, t => [index("artwork_collection_owner_idx").on(t.ownerId), check("artwork_collection_versions", sql`${t.revision}>0 and ${t.headVersion}>0 and (${t.publishedVersion} is null or ${t.publishedVersion} between 1 and ${t.headVersion})`)]);
export const artworkCollectionVersion = pgTable("artwork_collection_version", {
  collectionId: text("collection_id").notNull().references(() => artworkCollection.id, { onDelete: "restrict" }), version: integer("version").notNull(), authorId: text("author_id").notNull().references(() => user.id, { onDelete: "restrict" }), manifest: jsonb("manifest").$type<ArtworkPackage>().notNull(), contentHash: text("content_hash").notNull(), createdAt: timestamp("created_at").notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.collectionId, t.version] }), check("artwork_collection_version_bounds", sql`${t.version}>0 and ${t.contentHash} ~ '^[a-f0-9]{64}$' and octet_length(${t.manifest}::text)<=2097152`)]);
export const artworkCollectionAsset = pgTable("artwork_collection_asset", { collectionId:text("collection_id").notNull(),collectionVersion:integer("collection_version").notNull(),assetId:text("asset_id").notNull(),assetVersion:integer("asset_version").notNull() },t=>[primaryKey({columns:[t.collectionId,t.collectionVersion,t.assetId]}),foreignKey({columns:[t.collectionId,t.collectionVersion],foreignColumns:[artworkCollectionVersion.collectionId,artworkCollectionVersion.version]}).onDelete("restrict"),foreignKey({columns:[t.assetId,t.assetVersion],foreignColumns:[atlasAssetVersion.assetId,atlasAssetVersion.version]}).onDelete("restrict"),index("artwork_collection_asset_version_idx").on(t.assetId,t.assetVersion)]);
export const artworkPublication=pgTable("artwork_publication",{collectionId:text("collection_id").notNull(),version:integer("version").notNull(),requestId:text("request_id").notNull(),createdAt:timestamp("created_at").notNull().defaultNow()},t=>[primaryKey({columns:[t.collectionId,t.version]}),foreignKey({columns:[t.collectionId,t.version],foreignColumns:[artworkCollectionVersion.collectionId,artworkCollectionVersion.version]}).onDelete("restrict")]);
/** Independent recipient grants; publication alone never grants premium rights.
 * A grant is for one immutable version, not every future creator upload. */
export const artworkGrant = pgTable("artwork_grant", {
  collectionId: text("collection_id").notNull(), version: integer("version").notNull(), recipientId: text("recipient_id").notNull().references(() => user.id, { onDelete: "restrict" }), issuerId: text("issuer_id").notNull().references(() => user.id, { onDelete: "restrict" }), revision: integer("revision").notNull(), access: text("access").$type<"view" | "use" | "use-and-export" | "revoked">().notNull(),
}, t => [primaryKey({ columns: [t.collectionId, t.version, t.recipientId] }), foreignKey({ columns: [t.collectionId, t.version], foreignColumns: [artworkCollectionVersion.collectionId, artworkCollectionVersion.version] }).onDelete("restrict"), check("artwork_grant_access", sql`${t.revision}>0 and ${t.access} in ('view','use','use-and-export','revoked')`)]);
export const artworkOperation = pgTable("artwork_operation", {
  id: text("id").primaryKey(), actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }), inputHash: text("input_hash").notNull(), reservedBytes:integer("reserved_bytes").notNull().default(0),stage: jsonb("stage").$type<ArtworkStage>(), result: jsonb("result"), createdAt: timestamp("created_at").notNull().defaultNow(),
}, t => [index("artwork_operation_actor_idx").on(t.actorId), check("artwork_operation_bounds", sql`${t.inputHash} ~ '^[a-f0-9]{64}$' and ${t.reservedBytes} between 0 and 268435456 and (${t.stage} is null or octet_length(${t.stage}::text)<=4194304)`)]);
/** Only exact image-version reviews can use the licensed-artwork policy. The
 * linked central review remains the revocation/hold authority. */
export const artworkLicenseReview = pgTable("artwork_license_review", {
  assetId: text("asset_id").notNull(), version: integer("version").notNull(), sourceId: text("source_id").notNull(), reviewRevision: integer("review_revision").notNull(), originalHash: text("original_hash").notNull(), license: jsonb("license").$type<ArtworkLicense>().notNull(),
}, t => [primaryKey({ columns: [t.assetId, t.version, t.reviewRevision] }), foreignKey({ columns: [t.assetId, t.version], foreignColumns: [atlasAssetVersion.assetId, atlasAssetVersion.version] }).onDelete("restrict"), foreignKey({ columns: [t.sourceId, t.reviewRevision], foreignColumns: [atlasSourceReview.sourceId, atlasSourceReview.revision] }).onDelete("restrict"), check("artwork_license_review_hash", sql`${t.originalHash} ~ '^[a-f0-9]{64}$'`)]);
