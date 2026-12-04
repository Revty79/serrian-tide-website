CREATE TABLE "world_pixel_appearance" (
	"map_id" text PRIMARY KEY NOT NULL,
	"location_id" text NOT NULL,
	"world_id" text NOT NULL,
	"timeline_id" text NOT NULL,
	"era_id" text,
	"entry_id" text,
	CONSTRAINT "pixel_appearance_identity_uq" UNIQUE("map_id","location_id","world_id","timeline_id"),
	CONSTRAINT "pixel_appearance_distinct_map" CHECK ("world_pixel_appearance"."map_id" <> "world_pixel_appearance"."location_id"),
	CONSTRAINT "pixel_appearance_one_history_record" CHECK ("world_pixel_appearance"."era_id" IS NULL OR "world_pixel_appearance"."entry_id" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "world_pixel_appearance_choice" (
	"location_id" text NOT NULL,
	"world_id" text NOT NULL,
	"timeline_id" text NOT NULL,
	"map_id" text NOT NULL,
	CONSTRAINT "world_pixel_appearance_choice_location_id_world_id_timeline_id_pk" PRIMARY KEY("location_id","world_id","timeline_id")
);
--> statement-breakpoint
ALTER TABLE "world_pixel_appearance" ADD CONSTRAINT "pixel_appearance_map_fk" FOREIGN KEY ("map_id","world_id") REFERENCES "public"."world_pixel_map"("id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_pixel_appearance" ADD CONSTRAINT "pixel_appearance_location_fk" FOREIGN KEY ("location_id","world_id") REFERENCES "public"."world_pixel_map"("id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_pixel_appearance" ADD CONSTRAINT "pixel_appearance_timeline_fk" FOREIGN KEY ("timeline_id","world_id") REFERENCES "public"."world_timeline"("id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_pixel_appearance" ADD CONSTRAINT "pixel_appearance_era_fk" FOREIGN KEY ("era_id","world_id") REFERENCES "public"."world_historical_era"("id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_pixel_appearance" ADD CONSTRAINT "pixel_appearance_entry_fk" FOREIGN KEY ("entry_id","world_id") REFERENCES "public"."world_historical_entry"("id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_pixel_appearance_choice" ADD CONSTRAINT "pixel_appearance_choice_fk" FOREIGN KEY ("map_id","location_id","world_id","timeline_id") REFERENCES "public"."world_pixel_appearance"("map_id","location_id","world_id","timeline_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pixel_appearance_location_idx" ON "world_pixel_appearance" USING btree ("world_id","location_id","timeline_id");
--> statement-breakpoint
CREATE FUNCTION world_pixel_appearance_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN
  RAISE EXCEPTION 'Retain appearance identities and their timeline associations';
 END IF;
 IF EXISTS(SELECT 1 FROM world_pixel_appearance WHERE map_id=NEW.location_id OR location_id=NEW.map_id)
   OR EXISTS(SELECT 1 FROM world_pixel_map WHERE id=NEW.map_id AND
     (geography_id IS NOT NULL OR document ?| array['parent','level']))
   OR EXISTS(SELECT 1 FROM world_pixel_map WHERE document->'parent'->>'mapId'=NEW.map_id)
   OR EXISTS(SELECT 1 FROM world_pixel_transition WHERE source_map_id=NEW.map_id OR target_map_id=NEW.map_id)
 THEN RAISE EXCEPTION 'Appearances require a stable location and share its relationships'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER world_pixel_appearance_valid BEFORE INSERT OR UPDATE OR DELETE ON world_pixel_appearance
 FOR EACH ROW EXECUTE FUNCTION world_pixel_appearance_guard();
--> statement-breakpoint
CREATE FUNCTION world_pixel_appearance_links_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='world_pixel_map' THEN
  IF (NEW.geography_id IS NOT NULL OR NEW.document ?| array['parent','level'])
   AND EXISTS(SELECT 1 FROM world_pixel_appearance WHERE map_id=NEW.id)
  THEN RAISE EXCEPTION 'Edit shared relationships on the stable map location'; END IF;
  IF NEW.document ? 'parent' AND EXISTS(
   SELECT 1 FROM world_pixel_appearance WHERE map_id=NEW.document->'parent'->>'mapId'
  ) THEN RAISE EXCEPTION 'Connected maps require a stable parent location'; END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM world_pixel_appearance WHERE map_id IN (NEW.source_map_id,NEW.target_map_id))
  THEN RAISE EXCEPTION 'Entrances require stable map locations'; END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER world_pixel_map_appearance_links BEFORE INSERT OR UPDATE ON world_pixel_map
 FOR EACH ROW EXECUTE FUNCTION world_pixel_appearance_links_guard();
--> statement-breakpoint
CREATE TRIGGER world_pixel_transition_appearance_links BEFORE INSERT OR UPDATE ON world_pixel_transition
 FOR EACH ROW EXECUTE FUNCTION world_pixel_appearance_links_guard();
