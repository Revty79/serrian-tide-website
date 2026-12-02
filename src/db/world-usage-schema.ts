import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { world } from "./world-schema";

/** Campaign usage is deliberately independent of World collaboration. */
export const worldUsageGrant = pgTable("world_usage_grant", {
  id: text("id").primaryKey(),
  worldId: text("world_id").notNull().references(() => world.id, { onDelete: "restrict" }),
  recipientId: text("recipient_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  issuerId: text("issuer_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  source: text("source").notNull().default("manual-owner"),
  // Empty means every deliberately published release, never unpublished drafts.
  releaseIds: jsonb("release_ids").$type<string[]>().notNull().default([]),
  protectedContent: boolean("protected_content").notNull().default(false),
  state: text("state").notNull().default("active"),
  revision: integer("revision").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  unique("world_usage_recipient").on(t.worldId, t.recipientId),
  unique("world_usage_identity").on(t.worldId, t.id),
  foreignKey({ columns: [t.worldId, t.issuerId], foreignColumns: [world.id, world.ownerId], name: "world_usage_owner_fk" }).onDelete("restrict"),
  index("world_usage_inbox").on(t.recipientId, t.state, t.worldId),
  check("world_usage_source", sql`${t.source}='manual-owner'`),
  check("world_usage_state", sql`${t.state} in ('active','revoked')`),
  check("world_usage_revision", sql`${t.revision}>0`),
  check("world_usage_distinct", sql`${t.recipientId}<>${t.issuerId}`),
  check("world_usage_releases", sql`jsonb_typeof(${t.releaseIds})='array' and jsonb_array_length(${t.releaseIds})<=200`),
]);

export const worldUsageChange = pgTable("world_usage_change", {
  id: text("id").primaryKey(),
  worldId: text("world_id").notNull().references(() => world.id, { onDelete: "restrict" }),
  grantId: text("grant_id").notNull(),
  actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  requestId: text("request_id").notNull(), inputHash: text("input_hash").notNull(),
  note: text("note").notNull(),
  before: jsonb("before_state").$type<unknown>(),
  after: jsonb("after_state").$type<unknown>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.worldId, t.grantId], foreignColumns: [worldUsageGrant.worldId, worldUsageGrant.id], name: "world_usage_change_grant_fk" }).onDelete("restrict"),
  unique("world_usage_request").on(t.worldId, t.actorId, t.requestId),
  index("world_usage_history").on(t.worldId, t.createdAt, t.id),
  check("world_usage_hash", sql`${t.inputHash} ~ '^[a-f0-9]{64}$'`),
  check("world_usage_note", sql`length(${t.note}) between 1 and 2000`),
]);
