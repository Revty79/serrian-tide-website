import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { campaign } from "./campaign-schema";
import { world, worldTimeline } from "./world-schema";
import { worldCampaignContext } from "./world-campaign-schema";

export const worldSourceBlob = pgTable("world_source_blob", {
  hash: text("hash").primaryKey(), payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  bytes: integer("bytes").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("world_source_blob_hash", sql`${t.hash} ~ '^[a-f0-9]{64}$'`), check("world_source_blob_bytes", sql`${t.bytes} between 2 and 33554432`)]);
export const worldSourceRelease = pgTable("world_source_release", {
  id: text("id").primaryKey(), worldId: text("world_id").notNull().references(() => world.id, { onDelete: "restrict" }),
  timelineId: text("timeline_id").notNull(), ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  requestId: text("request_id").notNull(), inputHash: text("input_hash").notNull(),
  name: text("name").notNull(), description: text("description").notNull(), timelineName: text("timeline_name").notNull(),
  scope: text("scope").notNull(), published: boolean("published").notNull().default(false),
  contentHash: text("content_hash").notNull(), recordCount: integer("record_count").notNull(), bytes: integer("bytes").notNull(),
  counts: jsonb("counts").$type<Record<string, number>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.timelineId, t.worldId], foreignColumns: [worldTimeline.id, worldTimeline.worldId], name: "world_source_timeline_fk" }).onDelete("restrict"),
  unique("world_source_request").on(t.actorId, t.requestId), unique("world_source_identity").on(t.worldId, t.id),
  index("world_source_discovery").on(t.worldId, t.timelineId, t.published, t.scope, t.createdAt, t.id),
  check("world_source_scope", sql`${t.scope} in ('ordinary','protected')`),
  check("world_source_hashes", sql`${t.contentHash} ~ '^[a-f0-9]{64}$' and ${t.inputHash} ~ '^[a-f0-9]{64}$'`),
  check("world_source_limits", sql`${t.recordCount} between 0 and 20000 and ${t.bytes} between 0 and 33554432`),
]);
export const worldSourceRecord = pgTable("world_source_record", {
  releaseId: text("release_id").notNull().references(() => worldSourceRelease.id, { onDelete: "restrict" }),
  key: text("key").notNull(), tableName: text("table_name").notNull(), unitKey: text("unit_key").notNull(), family: text("family").notNull(),
  sourceKey: jsonb("source_key").$type<Record<string, unknown>>().notNull(),
  hash: text("hash").notNull().references(() => worldSourceBlob.hash, { onDelete: "restrict" }),
  dependencies: jsonb("dependencies").$type<string[]>().notNull(), referenceOnly: boolean("reference_only").notNull().default(false),
}, t => [primaryKey({ columns: [t.releaseId, t.key] }), index("world_source_units").on(t.releaseId, t.unitKey, t.key)]);
export const worldCampaignContinuity = pgTable("world_campaign_continuity", {
  contextId: text("context_id").primaryKey().references(() => worldCampaignContext.id, { onDelete: "restrict" }),
  worldId: text("world_id").notNull().unique().references(() => world.id, { onDelete: "restrict" }),
  releaseId: text("release_id").notNull().references(() => worldSourceRelease.id, { onDelete: "restrict" }),
  classification: text("classification").notNull(), name: text("name").notNull(), description: text("description").notNull(),
  divergenceYear: text("divergence_year"), divergenceEvent: text("divergence_event").notNull(),
  revision: integer("revision").notNull().default(1), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("world_continuity_classification", sql`${t.classification} in ('primary','alternate-timeline','alternate-reality','independent')`), check("world_continuity_valid", sql`${t.revision}>0 and length(trim(${t.name})) between 1 and 160 and length(${t.description})<=4000`)]);
/** One stable identity bridge per source table key, retained across imports. */
export const worldContinuityRecord = pgTable("world_continuity_record", {
  contextId: text("context_id").notNull().references(() => worldCampaignContinuity.contextId, { onDelete: "restrict" }),
  sourceKey: text("source_key").notNull(), tableName: text("table_name").notNull(), unitKey: text("unit_key").notNull(),
  localKey: jsonb("local_key").$type<Record<string, unknown>>().notNull(),
  releaseId: text("release_id").notNull().references(() => worldSourceRelease.id, { onDelete: "restrict" }),
  sourceHash: text("source_hash").notNull().references(() => worldSourceBlob.hash, { onDelete: "restrict" }),
  localHash: text("local_hash").notNull().references(()=>worldSourceBlob.hash,{onDelete:"restrict"}),
}, t => [primaryKey({ columns: [t.contextId, t.sourceKey] }), index("world_continuity_units").on(t.contextId, t.unitKey)]);
export const worldContinuityOperation = pgTable("world_continuity_operation", {
  id: text("id").primaryKey(), actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  campaignId: integer("campaign_id").notNull().references(() => campaign.id, { onDelete: "restrict" }),
  contextId: text("context_id").notNull().references(() => worldCampaignContext.id, { onDelete: "restrict" }),
  requestId: text("request_id").notNull(), inputHash: text("input_hash").notNull(), action: text("action").notNull(),
  result: jsonb("result").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [unique("world_continuity_request").on(t.actorId, t.requestId), index("world_continuity_audit").on(t.contextId, t.createdAt, t.id), check("world_continuity_operation_hash", sql`${t.inputHash} ~ '^[a-f0-9]{64}$'`)]);
export const worldContinuityPreview = pgTable("world_continuity_preview", {
  id: text("id").primaryKey(), actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  campaignId: integer("campaign_id").references(() => campaign.id, { onDelete: "restrict" }),
  releaseId: text("release_id").notNull().references(() => worldSourceRelease.id, { onDelete: "restrict" }),
  inputHash: text("input_hash").notNull(), config: jsonb("config").$type<Record<string, unknown>>().notNull(),
  entitlement: jsonb("entitlement").$type<Record<string, unknown>>().notNull(),
  summary: jsonb("summary").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("world_continuity_preview_actor").on(t.actorId, t.createdAt), check("world_continuity_preview_hash", sql`${t.inputHash} ~ '^[a-f0-9]{64}$'`)]);
