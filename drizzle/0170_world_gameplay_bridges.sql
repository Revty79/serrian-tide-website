CREATE TABLE "world_gameplay_mapping" (
	"context_id" text NOT NULL,
	"campaign_id" integer NOT NULL,
	"world_id" text NOT NULL,
	"family" text NOT NULL,
	"definition_id" text NOT NULL,
	"definition_hash" text NOT NULL,
	"actor_id" text NOT NULL,
	"town_id" integer,
	"shop_id" integer,
	"place_id" integer,
	"npc_id" integer,
	"offering_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_gameplay_mapping_context_id_family_definition_id_pk" PRIMARY KEY("context_id","family","definition_id"),
	CONSTRAINT "world_gameplay_mapping_target" CHECK (num_nonnulls("world_gameplay_mapping"."town_id","world_gameplay_mapping"."shop_id","world_gameplay_mapping"."place_id","world_gameplay_mapping"."npc_id","world_gameplay_mapping"."offering_id")=1 and (("world_gameplay_mapping"."family"='town' and "world_gameplay_mapping"."town_id" is not null) or ("world_gameplay_mapping"."family"='shop' and "world_gameplay_mapping"."shop_id" is not null) or ("world_gameplay_mapping"."family"='place' and "world_gameplay_mapping"."place_id" is not null) or ("world_gameplay_mapping"."family"='npc' and "world_gameplay_mapping"."npc_id" is not null) or ("world_gameplay_mapping"."family"='offering' and "world_gameplay_mapping"."offering_id" is not null)) and "world_gameplay_mapping"."definition_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "town_shop_membership" DROP CONSTRAINT "town_shop_membership_shop_uq";--> statement-breakpoint
ALTER TABLE "town_shop_membership" ADD COLUMN "continuity_entrance" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_context_id_world_campaign_continuity_context_id_fk" FOREIGN KEY ("context_id") REFERENCES "public"."world_campaign_continuity"("context_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_place_id_town_place_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."town_place"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_offering_id_shop_offering_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."shop_offering"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_context_id_campaign_id_world_campaign_context_id_campaign_id_fk" FOREIGN KEY ("context_id","campaign_id") REFERENCES "public"."world_campaign_context"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_town_id_campaign_id_town_id_campaign_id_fk" FOREIGN KEY ("town_id","campaign_id") REFERENCES "public"."town"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_shop_id_campaign_id_shop_id_campaign_id_fk" FOREIGN KEY ("shop_id","campaign_id") REFERENCES "public"."shop"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_gameplay_mapping" ADD CONSTRAINT "world_gameplay_mapping_npc_id_campaign_id_campaign_character_id_campaign_id_fk" FOREIGN KEY ("npc_id","campaign_id") REFERENCES "public"."campaign_character"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "world_gameplay_mapping_world_idx" ON "world_gameplay_mapping" USING btree ("world_id","family");--> statement-breakpoint
CREATE UNIQUE INDEX "town_shop_membership_shop_uq" ON "town_shop_membership" USING btree ("shop_id") WHERE not "town_shop_membership"."continuity_entrance";
--> statement-breakpoint
CREATE FUNCTION world_gameplay_mapping_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM world_campaign_continuity x JOIN world_campaign_context c ON c.id=x.context_id JOIN campaign p ON p.id=c.campaign_id JOIN world w ON w.id=x.world_id WHERE x.context_id=NEW.context_id AND x.world_id=NEW.world_id AND c.campaign_id=NEW.campaign_id AND c.removed_at IS NULL AND p.archived_at IS NULL AND w.archived_at IS NULL AND p.created_by_user_id=NEW.actor_id AND w.owner_id=NEW.actor_id AND EXISTS(SELECT 1 FROM user_role r WHERE r.user_id=NEW.actor_id AND r.role IN ('god','admin'))) THEN RAISE EXCEPTION 'Gameplay mapping requires the active owned Campaign continuity'; END IF;
 IF NEW.family='town' AND NOT EXISTS(SELECT 1 FROM world_settlement_profile s JOIN world_geography g ON g.id=s.geography_id WHERE s.world_id=NEW.world_id AND s.geography_id=NEW.definition_id AND g.archived_at IS NULL) THEN RAISE EXCEPTION 'Town definition is outside this continuity'; END IF;
 IF NEW.family='shop' AND NOT EXISTS(SELECT 1 FROM world_shop s JOIN world_geography g ON g.id=s.geography_id WHERE s.world_id=NEW.world_id AND s.geography_id=NEW.definition_id AND g.archived_at IS NULL) THEN RAISE EXCEPTION 'Shop definition is outside this continuity'; END IF;
 IF NEW.family='place' AND (NOT EXISTS(SELECT 1 FROM world_town_place s JOIN world_geography g ON g.id=s.geography_id WHERE s.world_id=NEW.world_id AND s.geography_id=NEW.definition_id AND g.archived_at IS NULL) OR NOT EXISTS(SELECT 1 FROM town_place t WHERE t.id=NEW.place_id AND t.campaign_id=NEW.campaign_id)) THEN RAISE EXCEPTION 'Place mapping is outside this Campaign continuity'; END IF;
 IF NEW.family='offering' AND (NOT EXISTS(SELECT 1 FROM world_shop_offering s WHERE s.world_id=NEW.world_id AND s.id=NEW.definition_id AND s.removed_at IS NULL) OR NOT EXISTS(SELECT 1 FROM shop_offering t WHERE t.id=NEW.offering_id AND t.campaign_id=NEW.campaign_id)) THEN RAISE EXCEPTION 'Offering mapping is outside this Campaign continuity'; END IF;
 IF NEW.family='npc' AND (NOT EXISTS(SELECT 1 FROM world_lore_identity s JOIN world_lore_head h ON h.entity_id=s.id JOIN world_lore_version v ON v.id=h.version_id JOIN world_timeline t ON t.id=h.timeline_id WHERE s.world_id=NEW.world_id AND s.id=NEW.definition_id AND s.family='individual' AND t.is_primary AND h.mode IN ('authored','inherited','interpretation') AND NOT v.archived) OR NOT EXISTS(SELECT 1 FROM campaign_character n WHERE n.id=NEW.npc_id AND n.campaign_id=NEW.campaign_id AND n.is_npc AND n.archived_at IS NULL)) THEN RAISE EXCEPTION 'NPC mapping requires an active Individual and actual Campaign NPC'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER world_gameplay_mapping_authority BEFORE INSERT ON world_gameplay_mapping FOR EACH ROW EXECUTE FUNCTION world_gameplay_mapping_guard();
--> statement-breakpoint
CREATE TRIGGER world_gameplay_mapping_immutable BEFORE UPDATE OR DELETE ON world_gameplay_mapping FOR EACH ROW EXECUTE FUNCTION world_source_immutable();
--> statement-breakpoint
CREATE FUNCTION world_continuity_entrance_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.continuity_entrance THEN
  IF NOT EXISTS(SELECT 1 FROM world_gameplay_mapping m JOIN world_campaign_context c ON c.id=m.context_id JOIN campaign p ON p.id=c.campaign_id WHERE m.family='shop' AND m.shop_id=NEW.shop_id AND m.campaign_id=NEW.campaign_id AND c.removed_at IS NULL AND p.archived_at IS NULL) OR EXISTS(SELECT 1 FROM town_shop_membership e WHERE e.shop_id=NEW.shop_id AND NOT e.continuity_entrance AND e.id<>NEW.id) THEN RAISE EXCEPTION 'Multiple entrances require one explicitly mapped continuity Shop'; END IF;
 ELSIF EXISTS(SELECT 1 FROM town_shop_membership e WHERE e.shop_id=NEW.shop_id AND e.id<>NEW.id AND e.continuity_entrance) THEN RAISE EXCEPTION 'Legacy Shop membership remains exclusive; use reviewed continuity entrances'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER world_continuity_entrance_authority BEFORE INSERT OR UPDATE ON town_shop_membership FOR EACH ROW EXECUTE FUNCTION world_continuity_entrance_guard();
--> statement-breakpoint
CREATE FUNCTION world_continuity_content_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE world_campaign_continuity SET revision=revision+1,name=NEW.name,description=NEW.description WHERE world_id=NEW.id;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER world_continuity_content_changed AFTER UPDATE ON world FOR EACH ROW EXECUTE FUNCTION world_continuity_content_revision();
