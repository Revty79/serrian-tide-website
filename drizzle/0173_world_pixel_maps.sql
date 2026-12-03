CREATE TABLE world_pixel_chunk (
 hash text PRIMARY KEY CHECK(hash ~ '^[a-f0-9]{64}$'),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND body->>'version'='1' AND jsonb_typeof(body->'runs')='array' AND jsonb_array_length(body->'runs')<=1024 AND octet_length(body::text)<=262144),
 created_at timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE world_pixel_map (
 id text PRIMARY KEY,
 world_id text NOT NULL CONSTRAINT world_pixel_map_world_id_world_id_fk REFERENCES world(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
 description text NOT NULL CHECK(length(description)<=12000),
 geography_id text,
 document jsonb NOT NULL,
 revision integer NOT NULL CHECK(revision>0),
 protected boolean NOT NULL,
 creator_id text NOT NULL CONSTRAINT world_pixel_map_creator_id_user_id_fk REFERENCES "user"(id) ON DELETE RESTRICT,
 author_id text NOT NULL CONSTRAINT world_pixel_map_author_id_user_id_fk REFERENCES "user"(id) ON DELETE RESTRICT,
 archived_at timestamp,
 created_at timestamp NOT NULL DEFAULT now(),
 updated_at timestamp NOT NULL DEFAULT now(),
 CONSTRAINT world_pixel_map_id_world_uq UNIQUE(id,world_id),
 CONSTRAINT world_pixel_map_location_fk FOREIGN KEY(geography_id,world_id) REFERENCES world_geography(id,world_id) ON DELETE RESTRICT
);
CREATE INDEX world_pixel_map_world_idx ON world_pixel_map(world_id,archived_at);
CREATE INDEX world_pixel_map_geography_idx ON world_pixel_map(geography_id);
--> statement-breakpoint
CREATE TABLE world_pixel_map_version (
 map_id text NOT NULL CONSTRAINT world_pixel_map_version_map_id_world_pixel_map_id_fk REFERENCES world_pixel_map(id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK(revision>0),
 author_id text NOT NULL CONSTRAINT world_pixel_map_version_author_id_user_id_fk REFERENCES "user"(id) ON DELETE RESTRICT,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 created_at timestamp NOT NULL DEFAULT now(),
 PRIMARY KEY(map_id,revision)
);
CREATE TABLE world_pixel_map_checkpoint (
 id text PRIMARY KEY,
 map_id text NOT NULL,
 revision integer NOT NULL,
 label text NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 160),
 creator_id text NOT NULL CONSTRAINT world_pixel_map_checkpoint_creator_id_user_id_fk REFERENCES "user"(id) ON DELETE RESTRICT,
 created_at timestamp NOT NULL DEFAULT now(),
 FOREIGN KEY(map_id,revision) REFERENCES world_pixel_map_version(map_id,revision) ON DELETE RESTRICT
);
CREATE INDEX world_pixel_map_checkpoint_map_idx ON world_pixel_map_checkpoint(map_id,created_at);
CREATE TABLE world_pixel_asset_use (
 map_id text NOT NULL,
 revision integer NOT NULL,
 asset_id text NOT NULL,
 asset_version integer NOT NULL,
 PRIMARY KEY(map_id,revision,asset_id,asset_version),
 FOREIGN KEY(map_id,revision) REFERENCES world_pixel_map_version(map_id,revision) ON DELETE RESTRICT,
 FOREIGN KEY(asset_id,asset_version) REFERENCES atlas_asset_version(asset_id,version) ON DELETE RESTRICT
);
CREATE INDEX world_pixel_asset_use_asset_idx ON world_pixel_asset_use(asset_id,asset_version);
CREATE TABLE atlas_pixel_artwork (
 asset_id text NOT NULL,
 version integer NOT NULL,
 frame_pixels integer NOT NULL CHECK(frame_pixels IN (32,64,128)),
 columns integer NOT NULL CHECK(columns BETWEEN 1 AND 64),
 rows integer NOT NULL CHECK(rows BETWEEN 1 AND 64),
 manifest jsonb NOT NULL CHECK(jsonb_typeof(manifest)='object' AND octet_length(manifest::text)<=262144),
 PRIMARY KEY(asset_id,version),
 FOREIGN KEY(asset_id,version) REFERENCES atlas_asset_version(asset_id,version) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE FUNCTION world_pixel_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Retain immutable map chunks, versions, checkpoints and artwork pins'; END $$;
CREATE TRIGGER world_pixel_chunk_immutable BEFORE UPDATE OR DELETE ON world_pixel_chunk FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
CREATE TRIGGER world_pixel_version_immutable BEFORE UPDATE OR DELETE ON world_pixel_map_version FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
CREATE TRIGGER world_pixel_checkpoint_immutable BEFORE UPDATE OR DELETE ON world_pixel_map_checkpoint FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
CREATE TRIGGER world_pixel_asset_use_immutable BEFORE UPDATE OR DELETE ON world_pixel_asset_use FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
CREATE TRIGGER atlas_pixel_artwork_immutable BEFORE UPDATE OR DELETE ON atlas_pixel_artwork FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
--> statement-breakpoint
CREATE FUNCTION world_pixel_map_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d jsonb; c record; a jsonb; w integer; h integer;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Archive maps; retain their identity, relationships and history'; END IF;
 IF TG_OP='UPDATE' AND ((NEW.id,NEW.world_id,NEW.creator_id,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.world_id,OLD.creator_id,OLD.created_at) OR NEW.revision<>OLD.revision+1) THEN RAISE EXCEPTION 'Retain map ownership and advance exactly one revision'; END IF;
 d:=NEW.document; w:=(d->>'width')::integer; h:=(d->>'height')::integer;
 IF d->>'version' IS DISTINCT FROM '1' OR w IS NULL OR h IS NULL OR w NOT BETWEEN 1 AND 1024 OR h NOT BETWEEN 1 AND 1024 OR d->>'family' NOT IN ('world','regional','settlement','building','interior','underground','mobile','local','tactical') OR d->>'family' IS NULL OR d->>'artworkPixels' NOT IN ('32','64','128') OR d->>'artworkPixels' IS NULL OR jsonb_typeof(d->'layers') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'layers') NOT BETWEEN 1 AND 8 OR jsonb_typeof(d->'objects') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'objects')>4096 OR jsonb_typeof(d->'artwork') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'artwork') NOT BETWEEN 1 AND 16 OR jsonb_typeof(d->'chunks') IS DISTINCT FROM 'object' OR octet_length(d::text)>4194304 THEN RAISE EXCEPTION 'Map exceeds the reviewed document limits'; END IF;
 IF d->>'family'='tactical' AND (d->'calibration') IS DISTINCT FROM '{"unit":"ft","x":3,"y":3}'::jsonb THEN RAISE EXCEPTION 'Tactical cells are exactly three feet square'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(d->'chunks'))>8192 THEN RAISE EXCEPTION 'Map chunk budget exceeded'; END IF;
 FOR c IN SELECT key,value FROM jsonb_each_text(d->'chunks') LOOP
  IF c.key !~ '^[a-f0-9-]{36}:[0-9]{1,2}:[0-9]{1,2}$' OR split_part(c.key,':',2)::integer*32>=w OR split_part(c.key,':',3)::integer*32>=h OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d->'layers') l WHERE l->>'id'=split_part(c.key,':',1)) OR NOT EXISTS(SELECT 1 FROM world_pixel_chunk b WHERE b.hash=c.value) THEN RAISE EXCEPTION 'Map chunk requires a real immutable body inside its layer and bounds'; END IF;
 END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(d->'artwork') LOOP
  IF a->>'id'<>'starter' AND NOT EXISTS(SELECT 1 FROM atlas_asset_version v WHERE v.asset_id=a->>'id' AND v.version=(a->>'version')::integer) THEN RAISE EXCEPTION 'Map artwork requires a real pinned asset version'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_map_valid BEFORE INSERT OR UPDATE OR DELETE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_map_guard();
--> statement-breakpoint
CREATE FUNCTION world_pixel_map_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO world_pixel_map_version(map_id,revision,author_id,snapshot) VALUES(NEW.id,NEW.revision,NEW.author_id,to_jsonb(NEW));
 INSERT INTO world_pixel_asset_use(map_id,revision,asset_id,asset_version) SELECT NEW.id,NEW.revision,a->>'id',(a->>'version')::integer FROM jsonb_array_elements(NEW.document->'artwork') a WHERE a->>'id'<>'starter';
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_map_history AFTER INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_map_history();
