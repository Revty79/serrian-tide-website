import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { campaign } from "./campaign-schema";
import { campaignSession, campaignSessionScene } from "./tabletop-operations-schema";
import { campaignCharacter } from "./realm-schema";

const scope = () => ({
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaign.id, {onDelete:"cascade"}),
  actor: text("actor").notNull().references(() => user.id, {onDelete:"restrict"}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const campaignInvitation = pgTable("campaign_invitation", {
  ...scope(),
  recipient: text("recipient").notNull().references(() => user.id, {onDelete:"cascade"}),
  status: text("status").notNull().default("pending"),
  revision: integer("revision").notNull().default(1),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, t => [
  uniqueIndex("campaign_pending_invitation").on(t.campaignId,t.recipient).where(sql`${t.status}='pending'`),
  index("campaign_invitation_recipient").on(t.recipient,t.status),
  check("campaign_invitation_valid",sql`${t.status} in ('pending','accepted','declined','revoked') and ${t.revision}>0`),
]);

// A command receipt is never used as evidence of authority.
export const tabletopReceipt = pgTable("tabletop_receipt", {
  ...scope(),
  request: uuid("request").notNull(),
  fingerprint: text("fingerprint").notNull(),
  result: jsonb("result").notNull(),
}, t => [uniqueIndex("tabletop_receipt_once").on(t.actor,t.request)]);

export const tabletopPreparation = pgTable("tabletop_preparation", {
  ...scope(),
  sessionId: integer("session_id"),
  sceneId: integer("scene_id"),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  details: jsonb("details").notNull().default({}),
  artwork: text("artwork"),
  audience: jsonb("audience").notNull().default([]),
  revision: integer("revision").notNull().default(1),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, t => [
  foreignKey({name:"prep_session_fk",columns:[t.sessionId,t.campaignId],foreignColumns:[campaignSession.id,campaignSession.campaignId]}).onDelete("cascade"),
  foreignKey({name:"prep_scene_fk",columns:[t.sceneId,t.sessionId,t.campaignId],foreignColumns:[campaignSessionScene.id,campaignSessionScene.sessionId,campaignSessionScene.campaignId]}).onDelete("restrict"),
  index("prep_session_idx").on(t.campaignId,t.sessionId,t.kind),
  uniqueIndex("prep_opening_scene").on(t.sessionId).where(sql`${t.kind}='opening'`),
  check("prep_valid",sql`${t.kind} in ('opening','handout','note','reward','group','reinforcement') and (${t.sessionId} is not null or (${t.kind}='note' and ${t.sceneId} is null)) and (${t.kind}<>'opening' or ${t.sceneId} is not null) and ${t.revision}>0 and length(${t.title}) between 1 and 150 and length(${t.body})<=12000 and length(${t.instructions})<=4000 and jsonb_typeof(${t.audience})='array' and (${t.kind}='handout' or (${t.artwork} is null and ${t.audience}='[]'::jsonb)) and length(${t.artwork})<=1200000`),
]);

// Dedicated message extension. It cannot be enumerated by the Campaign room or DM APIs.
export const sessionChatMessage = pgTable("session_chat_message", {
  ...scope(),
  sessionId: integer("session_id").notNull(),
  sceneId: integer("scene_id").notNull(),
  characterId: integer("character_id").references(() => campaignCharacter.id),
  authorName: text("author_name").notNull(),
  speaker: text("speaker").notNull(),
  kind: text("kind").notNull(),
  content: text("content").notNull(),
  audience: jsonb("audience").notNull(),
}, t => [
  foreignKey({name:"session_chat_parent_fk",columns:[t.sceneId,t.sessionId,t.campaignId],foreignColumns:[campaignSessionScene.id,campaignSessionScene.sessionId,campaignSessionScene.campaignId]}).onDelete("restrict"),
  index("session_chat_history").on(t.sessionId,t.id),
  index("session_chat_rate").on(t.actor,t.createdAt),
  check("session_chat_valid",sql`${t.kind} in ('player','npc','narration','god') and length(${t.content}) between 1 and 1000 and jsonb_typeof(${t.audience})='array'`),
]);

export const tabletopMoment = pgTable("tabletop_moment",{
  ...scope(),
  sessionId: integer("session_id").notNull(),
  characterId: integer("character_id"),
  category: text("category").notNull(),
  caption: text("caption").notNull(),
  anchor: text("anchor"),
  body: text("body").notNull().default(""),
}, t => [
  foreignKey({name:"moment_session_fk",columns:[t.sessionId,t.campaignId],foreignColumns:[campaignSession.id,campaignSession.campaignId]}).onDelete("cascade"),
  index("moment_history").on(t.sessionId,t.createdAt),
  check("moment_valid",sql`length(${t.caption}) between 1 and 200 and length(${t.body})<=4000`),
]);

export const tabletopAwardSupplement = pgTable("tabletop_award_supplement",{
  ...scope(),
  sessionId: integer("session_id").notNull(),
  characterId: integer("character_id").notNull().references(() => campaignCharacter.id),
  reason: text("reason").notNull(),
  experience: integer("experience").notNull(),
  fame: integer("fame").notNull(),
  quintessence: integer("quintessence").notNull(),
  fingerprint: text("fingerprint").notNull(),
}, t => [
  foreignKey({name:"supplement_session_fk",columns:[t.sessionId,t.campaignId],foreignColumns:[campaignSession.id,campaignSession.campaignId]}).onDelete("restrict"),
  uniqueIndex("supplement_once").on(t.sessionId,t.characterId,t.fingerprint),
  check("supplement_valid",sql`length(${t.reason}) between 1 and 1000 and ${t.experience}>=0 and ${t.fame}>=0 and ${t.quintessence}>=0 and greatest(${t.experience},${t.fame},${t.quintessence})>0`),
]);

// Append under the parent Session lock. Each channel has a separate revision,
// so no private activity changes the version seen by an unrelated audience.
export const tabletopLiveDecision = pgTable("tabletop_live_decision", {
  ...scope(),
  sessionId: integer("session_id").notNull(),
  kind: text("kind").notNull(),
  subject: text("subject").notNull(),
  revision: integer("revision").notNull(),
  details: jsonb("details").notNull(),
}, t => [
  foreignKey({name:"live_decision_session_fk",columns:[t.sessionId,t.campaignId],foreignColumns:[campaignSession.id,campaignSession.campaignId]}).onDelete("cascade"),
  uniqueIndex("live_decision_revision").on(t.sessionId,t.kind,t.subject,t.revision),
  index("live_decision_actor").on(t.sessionId,t.actor,t.kind),
  check("live_decision_valid",sql`${t.kind} in ('pause','physical','submission','review','audience') and ${t.revision}>0
    and length(${t.subject}) between 1 and 200 and jsonb_typeof(${t.details})='object'`),
]);

// Campaign publications persist across Sessions. Scene and position records
// belong to a specific Session. Never store an editor document or image bytes.
export const tabletopMapState = pgTable("tabletop_map_state", {
  ...scope(),
  sessionId: integer("session_id"),
  subject: text("subject").notNull(),
  revision: integer("revision").notNull(),
  details: jsonb("details").notNull(),
}, t => [
  foreignKey({name:"map_state_session_fk",columns:[t.sessionId,t.campaignId],foreignColumns:[campaignSession.id,campaignSession.campaignId]}).onDelete("cascade"),
  uniqueIndex("map_state_subject").on(t.campaignId,t.subject),
  index("map_state_session").on(t.sessionId,t.actor),
  check("map_state_valid",sql`${t.revision}>0 and length(${t.subject}) between 1 and 200 and jsonb_typeof(${t.details})='object'
    and ((${t.sessionId} is null and ${t.subject} like 'publication:%') or
      (${t.sessionId} is not null and ${t.subject} like 'scene:%'))`),
]);
