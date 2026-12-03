-- Major Pass 3A: additive overview index and family-aware logical bounds.
-- No historical migration, map document, revision, body or ledger is rewritten.
CREATE TABLE world_pixel_chunk_overview (
 hash text PRIMARY KEY REFERENCES world_pixel_chunk(hash) ON DELETE RESTRICT,
 visual_hash text NOT NULL CHECK(visual_hash ~ '^[a-f0-9]{64}$'),
 summary jsonb NOT NULL CHECK(jsonb_typeof(summary)='object' AND (summary->>'coverage')::numeric BETWEEN 0 AND 1 AND octet_length(summary::text)<=1024)
);
--> statement-breakpoint
CREATE FUNCTION world_pixel_canonical_visual_json(v jsonb) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE result text;
BEGIN
 CASE jsonb_typeof(v)
 WHEN 'object' THEN SELECT '{'||COALESCE(string_agg(to_jsonb(key)::text||':'||world_pixel_canonical_visual_json(value),',' ORDER BY key COLLATE "C"),'')||'}' INTO result FROM jsonb_each(v);
 WHEN 'array' THEN SELECT '['||COALESCE(string_agg(world_pixel_canonical_visual_json(value),',' ORDER BY n),'')||']' INTO result FROM jsonb_array_elements(v) WITH ORDINALITY AS e(value,n);
 ELSE result:=v::text;
 END CASE;
 RETURN result;
END $$;
CREATE FUNCTION world_pixel_visual_hash(b jsonb) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT encode(sha256(convert_to(world_pixel_canonical_visual_json(jsonb_build_object('version',1,'runs',b->'runs','mechanics','{}'::jsonb)),'UTF8')),'hex');
$$;
CREATE FUNCTION world_pixel_chunk_summary(b jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT jsonb_build_object('tile',COALESCE((SELECT r->2 FROM jsonb_array_elements(b->'runs') WITH ORDINALITY AS x(r,n) ORDER BY (r->>1)::integer DESC,n LIMIT 1),'null'::jsonb),'coverage',COALESCE((SELECT sum((r->>1)::integer)::numeric/1024 FROM jsonb_array_elements(b->'runs') r),0),'artwork',COALESCE((SELECT jsonb_agg(id ORDER BY id) FROM (SELECT DISTINCT r->2->>'artwork' id FROM jsonb_array_elements(b->'runs') r) a),'[]'::jsonb));
$$;
INSERT INTO world_pixel_chunk_overview(hash,visual_hash,summary) SELECT hash,world_pixel_visual_hash(body),world_pixel_chunk_summary(body) FROM world_pixel_chunk;
--> statement-breakpoint
CREATE FUNCTION world_pixel_chunk_index_overview() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO world_pixel_chunk_overview(hash,visual_hash,summary) VALUES(NEW.hash,world_pixel_visual_hash(NEW.body),world_pixel_chunk_summary(NEW.body)); RETURN NEW; END $$;
CREATE TRIGGER world_pixel_chunk_index_overview AFTER INSERT ON world_pixel_chunk FOR EACH ROW EXECUTE FUNCTION world_pixel_chunk_index_overview();
CREATE TRIGGER world_pixel_chunk_overview_immutable BEFORE UPDATE OR DELETE ON world_pixel_chunk_overview FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION world_pixel_map_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d jsonb; c record; a jsonb; w integer; h integer;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Archive maps; retain their identity, relationships and history'; END IF;
 IF TG_OP='UPDATE' AND ((NEW.id,NEW.world_id,NEW.creator_id,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.world_id,OLD.creator_id,OLD.created_at) OR NEW.revision<>OLD.revision+1) THEN RAISE EXCEPTION 'Retain map ownership and advance exactly one revision'; END IF;
 d:=NEW.document; w:=(d->>'width')::integer; h:=(d->>'height')::integer;
 IF d->>'version' IS DISTINCT FROM '1' OR w IS NULL OR h IS NULL OR w NOT BETWEEN 1 AND 32768 OR h NOT BETWEEN 1 AND 16384 OR d->>'family' NOT IN ('world','continental','regional','settlement','building','interior','underground','mobile','local','tactical') OR d->>'family' IS NULL OR d->>'artworkPixels' NOT IN ('32','64','128') OR d->>'artworkPixels' IS NULL OR jsonb_typeof(d->'layers') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'layers') NOT BETWEEN 1 AND 8 OR jsonb_typeof(d->'objects') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'objects')>4096 OR jsonb_typeof(d->'artwork') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'artwork') NOT BETWEEN 1 AND 16 OR jsonb_typeof(d->'chunks') IS DISTINCT FROM 'object' OR octet_length(d::text)>4194304 THEN RAISE EXCEPTION 'Map exceeds the reviewed document limits'; END IF;
 IF (d->>'family' IN ('building','interior','mobile','tactical') AND (w>1024 OR h>1024)) OR (d->>'family'='underground' AND (w>4096 OR h>4096)) OR (d->>'family' IN ('regional','settlement','local') AND (w>8192 OR h>8192)) OR (d->>'family'='continental' AND (w>16384 OR h>16384)) THEN RAISE EXCEPTION 'Map exceeds its family dimensions'; END IF;
 IF d ? 'wrapEastWest' AND (jsonb_typeof(d->'wrapEastWest') IS DISTINCT FROM 'boolean' OR (d->>'wrapEastWest'='true' AND d->>'family'<>'world')) THEN RAISE EXCEPTION 'East west wrapping requires a world map'; END IF;
 IF d->>'family'='tactical' AND (d->'calibration') IS DISTINCT FROM '{"unit":"ft","x":3,"y":3}'::jsonb THEN RAISE EXCEPTION 'Tactical cells are exactly three feet square'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(d->'chunks'))>8192 THEN RAISE EXCEPTION 'Map chunk budget exceeded'; END IF;
 FOR c IN SELECT key,value FROM jsonb_each_text(d->'chunks') LOOP
  IF c.key !~ '^[a-f0-9-]{36}:(0|[1-9][0-9]{0,3}):(0|[1-9][0-9]{0,3})$' OR split_part(c.key,':',2)::integer*32>=w OR split_part(c.key,':',3)::integer*32>=h OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d->'layers') l WHERE l->>'id'=split_part(c.key,':',1)) OR NOT EXISTS(SELECT 1 FROM world_pixel_chunk b WHERE b.hash=c.value) THEN RAISE EXCEPTION 'Map chunk requires a real immutable body inside its layer and bounds'; END IF;
 END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(d->'artwork') LOOP
  IF a->>'id'<>'starter' AND NOT EXISTS(SELECT 1 FROM atlas_asset_version v WHERE v.asset_id=a->>'id' AND v.version=(a->>'version')::integer) THEN RAISE EXCEPTION 'Map artwork requires a real pinned asset version'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
