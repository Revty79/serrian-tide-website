import {sql} from "drizzle-orm";
import {check,foreignKey,index,integer,pgTable,primaryKey,text,timestamp} from "drizzle-orm/pg-core";
import {worldCampaignContinuity} from "./world-continuity-schema";
import {worldCampaignContext} from "./world-campaign-schema";
import {world} from "./world-schema";
import {town,townPlace} from "./town-schema";
import {shop,shopOffering} from "./shop-schema";
import {campaignCharacter} from "./realm-schema";
import {user} from "./auth-schema";
/** Stable, retained associations to the existing runtime, never a new runtime. */
export const worldGameplayMapping=pgTable("world_gameplay_mapping",{
 contextId:text("context_id").notNull().references(()=>worldCampaignContinuity.contextId,{onDelete:"restrict"}),campaignId:integer("campaign_id").notNull(),worldId:text("world_id").notNull().references(()=>world.id,{onDelete:"restrict"}),family:text("family").notNull(),definitionId:text("definition_id").notNull(),definitionHash:text("definition_hash").notNull(),actorId:text("actor_id").notNull().references(()=>user.id,{onDelete:"restrict"}),
 townId:integer("town_id"),shopId:integer("shop_id"),placeId:integer("place_id").references(()=>townPlace.id,{onDelete:"restrict"}),npcId:integer("npc_id"),offeringId:integer("offering_id").references(()=>shopOffering.id,{onDelete:"restrict"}),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[primaryKey({columns:[t.contextId,t.family,t.definitionId]}),foreignKey({columns:[t.contextId,t.campaignId],foreignColumns:[worldCampaignContext.id,worldCampaignContext.campaignId]}).onDelete("restrict"),foreignKey({columns:[t.townId,t.campaignId],foreignColumns:[town.id,town.campaignId]}).onDelete("restrict"),foreignKey({columns:[t.shopId,t.campaignId],foreignColumns:[shop.id,shop.campaignId]}).onDelete("restrict"),foreignKey({columns:[t.npcId,t.campaignId],foreignColumns:[campaignCharacter.id,campaignCharacter.campaignId]}).onDelete("restrict"),index("world_gameplay_mapping_world_idx").on(t.worldId,t.family),check("world_gameplay_mapping_target",sql`num_nonnulls(${t.townId},${t.shopId},${t.placeId},${t.npcId},${t.offeringId})=1 and ((${t.family}='town' and ${t.townId} is not null) or (${t.family}='shop' and ${t.shopId} is not null) or (${t.family}='place' and ${t.placeId} is not null) or (${t.family}='npc' and ${t.npcId} is not null) or (${t.family}='offering' and ${t.offeringId} is not null)) and ${t.definitionHash} ~ '^[a-f0-9]{64}$'`)]);
