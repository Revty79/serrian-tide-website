import {sql} from "drizzle-orm";
import {check, integer, pgTable, text, timestamp} from "drizzle-orm/pg-core";
import {campaign} from "./campaign-schema";
import {campaignCharacterProfile} from "./realm-schema";
import {item} from "./item-schema";

// Separate records preserve the historical value and the absence of a decision.
export const campaignFatePolicy = pgTable("campaign_fate_policy", {
  campaignId: integer("campaign_id").primaryKey().references(() => campaign.id, {onDelete:"cascade"}),
  policy: text("policy").notNull(),
}, t => [check("campaign_fate_policy_valid", sql`${t.policy} in ('full','half-up','half-down')`)]);

export const characterFateRoll = pgTable("character_fate_roll", {
  characterId: integer("character_id").primaryKey().references(() => campaignCharacterProfile.characterId, {onDelete:"cascade"}),
  policy: text("policy").notNull(),
  face: integer("face").notNull(),
  award: integer("award").notNull(),
  rolledAt: timestamp("rolled_at").defaultNow().notNull(),
}, t => [check("character_fate_roll_valid", sql`${t.face} between 1 and 10 and
  ((${t.policy} = 'full' and ${t.award} = ${t.face}) or
   (${t.policy} = 'half-up' and ${t.award} = (${t.face} + 1) / 2) or
   (${t.policy} = 'half-down' and ${t.award} = ${t.face} / 2))`)]);

export const itemArmorLayer = pgTable("item_armor_layer", {
  itemId: integer("item_id").primaryKey().references(() => item.id, {onDelete:"cascade"}),
  layer: text("layer").notNull(),
}, t => [check("item_armor_layer_valid", sql`length(btrim(${t.layer})) between 1 and 80`)]);
