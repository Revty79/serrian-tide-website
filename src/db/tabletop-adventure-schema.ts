import {sql} from "drizzle-orm";
import {boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid} from "drizzle-orm/pg-core";
import {user} from "./auth-schema";
import {campaignSession} from "./tabletop-operations-schema";

export const adventure = pgTable("tabletop_adventure", {
  id: uuid("id").primaryKey(),
  owner: text("owner").notNull().references(()=>user.id,{onDelete:"restrict"}),
  revision: integer("revision").notNull(),
  archived: boolean("archived").notNull().default(false),
  title: text("title").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, t=>[
  index("adventure_library").on(t.owner,t.archived,t.updatedAt),
  check("adventure_valid",sql`${t.revision}>0 and length(${t.title}) between 1 and 150`),
]);

export const adventureRevision = pgTable("tabletop_adventure_revision", {
  adventure: uuid("adventure").notNull().references(()=>adventure.id,{onDelete:"restrict"}),
  revision: integer("revision").notNull(),
  document: jsonb("document").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, t=>[
  primaryKey({columns:[t.adventure,t.revision]}),
  check("adventure_revision_valid",sql`${t.revision}>0 and jsonb_typeof(${t.document})='object'`),
]);

export const adventureInstance = pgTable("tabletop_adventure_instance", {
  request: uuid("request").primaryKey(),
  campaignId: integer("campaign_id").notNull(),
  sessionId: integer("session_id").notNull().unique(),
  adventure: uuid("adventure").notNull(),
  revision: integer("revision").notNull(),
  playthrough: integer("playthrough").notNull(),
  manifest: jsonb("manifest").notNull(),
  facts: jsonb("facts").notNull(),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, t=>[
  foreignKey({name:"adventure_source_fk",columns:[t.adventure,t.revision],foreignColumns:[adventureRevision.adventure,adventureRevision.revision]}).onDelete("restrict"),
  foreignKey({name:"adventure_session_fk",columns:[t.sessionId,t.campaignId],foreignColumns:[campaignSession.id,campaignSession.campaignId]}).onDelete("cascade"),
  uniqueIndex("adventure_playthrough").on(t.campaignId,t.adventure,t.playthrough),
  check("adventure_instance_valid",sql`${t.playthrough}>0 and ${t.version}>0 and jsonb_typeof(${t.manifest})='object' and jsonb_typeof(${t.facts})='array'`),
]);
