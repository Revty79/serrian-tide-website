-- Major Pass 3D: immutable structure/reference usage alongside map revisions.
-- Old documents, objects, bodies, revisions, artwork and ledger rows stay exact.
DO $$ BEGIN IF EXISTS(SELECT 1 FROM world_pixel_map_version v WHERE v.snapshot->'document' ?| ARRAY['structuresVersion','settlementType'] OR EXISTS(SELECT 1 FROM jsonb_array_elements(v.snapshot->'document'->'objects') o WHERE o ?| ARRAY['structure','placementVersion'])) THEN RAISE EXCEPTION 'Unrecognized pre-existing structure drafts require separate data review; retain all history'; END IF; END $$;
CREATE TABLE world_pixel_structure_use (
 map_id text NOT NULL,
 revision integer NOT NULL,
 object_id text NOT NULL CHECK(object_id ~ '^[a-f0-9-]{36}$'),
 world_id text NOT NULL,
 town_id text,
 place_id text,
 shop_id text,
 geography_id text,
 interior_id text,
 PRIMARY KEY(map_id,revision,object_id),
 FOREIGN KEY(map_id,revision) REFERENCES world_pixel_map_version(map_id,revision) ON DELETE RESTRICT,
 FOREIGN KEY(map_id,world_id) REFERENCES world_pixel_map(id,world_id) ON DELETE RESTRICT,
 FOREIGN KEY(town_id,world_id) REFERENCES world_settlement_profile(geography_id,world_id) ON DELETE RESTRICT,
 FOREIGN KEY(place_id,world_id) REFERENCES world_town_place(geography_id,world_id) ON DELETE RESTRICT,
 FOREIGN KEY(shop_id,world_id) REFERENCES world_shop(geography_id,world_id) ON DELETE RESTRICT,
 FOREIGN KEY(shop_id,town_id) REFERENCES world_shop_location(shop_id,town_id) ON DELETE RESTRICT,
 FOREIGN KEY(geography_id,world_id) REFERENCES world_geography(id,world_id) ON DELETE RESTRICT
);
CREATE INDEX world_pixel_structure_use_world_idx ON world_pixel_structure_use(world_id);
CREATE TRIGGER world_pixel_structure_use_immutable BEFORE UPDATE OR DELETE ON world_pixel_structure_use FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
--> statement-breakpoint
CREATE FUNCTION world_pixel_structures_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d jsonb:=NEW.document; o jsonb; s jsonb;
BEGIN
 IF d ? 'structuresVersion' AND d->>'structuresVersion' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Unsupported structure format'; END IF;
 IF d ? 'settlementType' AND (d->>'family' IS DISTINCT FROM 'settlement' OR d->>'structuresVersion' IS DISTINCT FROM '1' OR jsonb_typeof(d->'settlementType') IS DISTINCT FROM 'string' OR length(d->>'settlementType')>80) THEN RAISE EXCEPTION 'Settlement classification requires the reviewed structure format'; END IF;
 FOR o IN SELECT value FROM jsonb_array_elements(d->'objects') LOOP
  IF o ? 'placementVersion' AND (d->>'structuresVersion' IS DISTINCT FROM '1' OR o->>'placementVersion' IS DISTINCT FROM '2') THEN RAISE EXCEPTION 'Unsupported structure placement geometry'; END IF;
  IF NOT (o ? 'structure') THEN CONTINUE; END IF;
  IF o->>'placementVersion' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'A structure requires its versioned placement geometry'; END IF;
  s:=o->'structure';
  IF d->>'structuresVersion' IS DISTINCT FROM '1' OR jsonb_typeof(s) IS DISTINCT FROM 'object' OR jsonb_typeof(s->'name') IS DISTINCT FROM 'string' OR length(trim(s->>'name')) NOT BETWEEN 1 AND 160 OR jsonb_typeof(s->'classification') IS DISTINCT FROM 'string' OR length(s->>'classification')>80 OR jsonb_typeof(s->'protected') IS DISTINCT FROM 'boolean' OR NOT (s ?& ARRAY['townId','placeId','shopId','geographyId','interior']) THEN RAISE EXCEPTION 'Structures require their complete typed identity and references'; END IF;
  IF s->>'placeId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM world_town_place p WHERE p.world_id=NEW.world_id AND p.geography_id=s->>'placeId' AND (s->>'townId' IS NULL OR p.town_id=s->>'townId')) THEN RAISE EXCEPTION 'The building place must belong to its selected Town and World'; END IF;
  IF s->>'townId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM world_settlement_profile t WHERE t.world_id=NEW.world_id AND t.geography_id=s->>'townId') THEN RAISE EXCEPTION 'The structure Town must belong to this World'; END IF;
  IF s->>'shopId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM world_shop t WHERE t.world_id=NEW.world_id AND t.geography_id=s->>'shopId') THEN RAISE EXCEPTION 'The structure Shop must belong to this World'; END IF;
  IF s->>'shopId' IS NOT NULL AND s->>'townId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM world_shop_location t WHERE t.world_id=NEW.world_id AND t.shop_id=s->>'shopId' AND t.town_id=s->>'townId' AND (s->>'placeId' IS NULL OR t.place_id IS NULL OR t.place_id=s->>'placeId')) THEN RAISE EXCEPTION 'Use an existing Shop location in the selected Town and place'; END IF;
  IF s->>'geographyId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM world_geography t WHERE t.world_id=NEW.world_id AND t.id=s->>'geographyId') THEN RAISE EXCEPTION 'The structure location must belong to this World'; END IF;
  IF s->'interior'<>'null'::jsonb AND (jsonb_typeof(s->'interior') IS DISTINCT FROM 'object' OR s->'interior'->>'id' IS NULL OR s->'interior'->>'id' !~ '^[a-f0-9-]{36}$' OR jsonb_typeof(s->'interior'->'name') IS DISTINCT FROM 'string' OR length(trim(s->'interior'->>'name')) NOT BETWEEN 1 AND 160) THEN RAISE EXCEPTION 'A planned interior requires its own stable identity and label'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_map_structures_valid BEFORE INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_structures_guard();
--> statement-breakpoint
CREATE FUNCTION world_pixel_structures_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO world_pixel_structure_use(map_id,revision,object_id,world_id,town_id,place_id,shop_id,geography_id,interior_id)
 SELECT NEW.id,NEW.revision,o->>'id',NEW.world_id,o->'structure'->>'townId',o->'structure'->>'placeId',o->'structure'->>'shopId',o->'structure'->>'geographyId',o->'structure'->'interior'->>'id' FROM jsonb_array_elements(NEW.document->'objects') o WHERE o ? 'structure';
 RETURN NEW;
END $$;
-- Alphabetical AFTER trigger ordering runs map history before structure usage.
CREATE TRIGGER world_pixel_structure_history AFTER INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_structures_history();
