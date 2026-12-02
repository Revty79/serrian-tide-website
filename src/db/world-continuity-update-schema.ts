import {sql} from "drizzle-orm";
import {check,index,pgTable,primaryKey,text,timestamp} from "drizzle-orm/pg-core";
import {worldCampaignContinuity,worldSourceBlob,worldSourceRelease} from "./world-continuity-schema";
/** Accepted logical-unit checkpoints. Decisions and before/after lineage remain
 * in the existing append-only continuity operation ledger. */
export const worldContinuityUnit=pgTable("world_continuity_unit",{
 contextId:text("context_id").notNull().references(()=>worldCampaignContinuity.contextId,{onDelete:"restrict"}),
 unitKey:text("unit_key").notNull(),
 releaseId:text("release_id").notNull().references(()=>worldSourceRelease.id,{onDelete:"restrict"}),
 sourceHash:text("source_hash").notNull(),
 localHash:text("local_hash").notNull().references(()=>worldSourceBlob.hash,{onDelete:"restrict"}),
 updatedAt:timestamp("updated_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[primaryKey({columns:[t.contextId,t.unitKey]}),index("world_continuity_unit_release").on(t.contextId,t.releaseId),check("world_continuity_unit_source_hash",sql`${t.sourceHash} ~ '^[a-f0-9]{64}$'`)]);
