CREATE TABLE "world_continuity_unit" (
	"context_id" text NOT NULL,
	"unit_key" text NOT NULL,
	"release_id" text NOT NULL,
	"source_hash" text NOT NULL,
	"local_hash" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_continuity_unit_context_id_unit_key_pk" PRIMARY KEY("context_id","unit_key"),
	CONSTRAINT "world_continuity_unit_source_hash" CHECK ("world_continuity_unit"."source_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "world_continuity_unit" ADD CONSTRAINT "world_continuity_unit_context_id_world_campaign_continuity_context_id_fk" FOREIGN KEY ("context_id") REFERENCES "public"."world_campaign_continuity"("context_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_unit" ADD CONSTRAINT "world_continuity_unit_release_id_world_source_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."world_source_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_unit" ADD CONSTRAINT "world_continuity_unit_local_hash_world_source_blob_hash_fk" FOREIGN KEY ("local_hash") REFERENCES "public"."world_source_blob"("hash") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "world_continuity_unit_release" ON "world_continuity_unit" USING btree ("context_id","release_id");
--> statement-breakpoint
CREATE FUNCTION world_continuity_unit_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Retain accepted unit checkpoints and their import history'; END IF;
 IF TG_OP='UPDATE' AND (NEW.context_id,NEW.unit_key) IS DISTINCT FROM (OLD.context_id,OLD.unit_key) THEN RAISE EXCEPTION 'Retain accepted unit identity'; END IF;
 IF NOT EXISTS(SELECT 1 FROM world_campaign_continuity x JOIN world_campaign_context c ON c.id=x.context_id JOIN world_source_release r ON r.world_id=c.world_id AND r.timeline_id=c.timeline_id WHERE x.context_id=NEW.context_id AND r.id=NEW.release_id AND EXISTS(SELECT 1 FROM world_source_record s WHERE s.release_id=r.id AND s.unit_key=NEW.unit_key)) THEN RAISE EXCEPTION 'Accepted source unit must belong to this continuity source'; END IF;
 IF NOT EXISTS(SELECT 1 FROM world_source_blob b WHERE b.hash=NEW.local_hash AND jsonb_typeof(b.payload->'rows')='object') THEN RAISE EXCEPTION 'Accepted unit requires a reproducible local comparison'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER world_continuity_unit_identity BEFORE INSERT OR UPDATE OR DELETE ON world_continuity_unit FOR EACH ROW EXECUTE FUNCTION world_continuity_unit_guard();
