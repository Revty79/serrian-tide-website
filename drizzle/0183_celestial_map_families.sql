-- Shipped artwork is an immutable public release asset. Private artwork keeps
-- its existing version rows, permissions and per-revision usage references.
CREATE TABLE atlas_pixel_bundled_artwork (
 asset_id text NOT NULL, version integer NOT NULL, columns integer NOT NULL, rows integer NOT NULL, images jsonb NOT NULL,
 PRIMARY KEY(asset_id,version),
 CHECK(asset_id ~ '^[a-f0-9-]{36}$' AND version>0 AND columns BETWEEN 1 AND 64 AND rows BETWEEN 1 AND 64 AND jsonb_typeof(images)='object')
);
INSERT INTO atlas_pixel_bundled_artwork(asset_id,version,columns,rows,images) VALUES
 ('5abca9b0-d59b-4b3a-a4ac-ffc1a9cf7784', 1, 4, 4, '{"32":{"sha256":"ae34d3f00688308776ccfd9cda3c26e223bbbe7824affc8a17283ae866bf9852","bytes":51552},"64":{"sha256":"6ce30a18ced4da931c6c22e99e52b6d5a164036eb7cc5880bc80963384c57820","bytes":197945},"128":{"sha256":"80ac2f976c89c17a8851f6b36190cf2312f2ac5496843ba76b69bd4d5d642cae","bytes":777127}}'::jsonb),
 ('df31e413-7f27-48a1-a794-9c7594ebb744', 1, 4, 4, '{"32":{"sha256":"fa2e367dbb564574293e9dc3be364c69f1bf6ed6840775df20d5989159ef88a4","bytes":34551},"64":{"sha256":"d6193439861c5e36fdeeb0dfd2a25f7b38dedda126393cb8d9819bf783000e29","bytes":133766},"128":{"sha256":"1f418f243f443bc95eed88873c471768b0f3844aab71c629f4f0cd74ef935275","bytes":515449}}'::jsonb),
 ('32bea45d-5bae-4f35-a8f9-b0d21f78f2da', 1, 4, 4, '{"32":{"sha256":"ad2fe690ec7985f0b28cfe4fd5034600f38a3ed46be00b6fc77db64b7c834e83","bytes":30646},"64":{"sha256":"a21898c1529fc5345f7783617e1bd6a9d378d9a5c15a580138130f99c3dc9b9d","bytes":116011},"128":{"sha256":"0d4d6965de489e0ec65ceb3c5c947ebbc83d243d677f789e0519ae3f2317194f","bytes":434623}}'::jsonb),
 ('55f6cb66-8d5e-475d-aeb7-a7435d0d56c7', 1, 4, 4, '{"32":{"sha256":"0852f89e90cf5dab38d5929e10f58b12ce3ab6c873eaf700707a84ceb1652f59","bytes":26670},"64":{"sha256":"e40b5a1322986ff22c59b88347278faffba0e1aaf715e53b7311b9061e9849be","bytes":102164},"128":{"sha256":"221d0b9241510c07db6749a1514640abb23c4c43433bf3c572c0087f009b00f8","bytes":392088}}'::jsonb),
 ('a5780224-15d5-4327-a44c-ee1b13c2ba5c', 1, 5, 3, '{"32":{"sha256":"fda520847c24ae6185dd5d0dad27f9ebc8bfa1ff3fe49f1acc619d1ded14b0ca","bytes":20805},"64":{"sha256":"a64fe100d00a7703692995e34be0a93d5e81b900499ce541c58e7475b61ffb32","bytes":76897},"128":{"sha256":"c5caef1af36bfeb5eaa1d9e41ca180ec8f48b2922bd989aef3c2e4c152a2e347","bytes":287239}}'::jsonb),
 ('2f0ff803-6ef1-479d-aa1d-0c1d4ba67caf', 1, 4, 4, '{"32":{"sha256":"fc94b1d958913a299d8855874df73a1e82d2227f452f2a8da62c4a78585e5da4","bytes":23924},"64":{"sha256":"d24221d6cdf7c82e87f7a4b551007416f67bba589845765fb4bc61f63947e58a","bytes":90088},"128":{"sha256":"34667a4fa966384c2f1f5bdd41a18883714b9fd8922eaaf4d75384b8902443be","bytes":341571}}'::jsonb);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM atlas_asset a JOIN atlas_pixel_bundled_artwork b ON b.asset_id=a.id) THEN
  RAISE EXCEPTION 'A private artwork ID conflicts with the reviewed built-in namespace';
 END IF;
END $$;
CREATE TRIGGER atlas_pixel_bundled_artwork_immutable BEFORE UPDATE OR DELETE ON atlas_pixel_bundled_artwork FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();

-- Celestial representations share the reviewed sparse map schema and retain their own calibration.
CREATE FUNCTION world_pixel_celestial_scale_valid(scale jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
 IF scale = 'null'::jsonb THEN RETURN true; END IF;
 IF jsonb_typeof(scale) IS DISTINCT FROM 'object' OR scale-'unit'-'x'-'y' <> '{}'::jsonb
   OR jsonb_typeof(scale->'x') IS DISTINCT FROM 'number' OR jsonb_typeof(scale->'y') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
 RETURN coalesce(scale->>'unit' IN ('au','ly') AND (scale->>'x')::numeric>0 AND (scale->>'y')::numeric>0
  AND (scale->>'x')::numeric<=1000000000 AND (scale->>'y')::numeric<=1000000000,false);
END $$;

CREATE OR REPLACE FUNCTION world_pixel_map_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d jsonb; c record; a jsonb; w integer; h integer;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Archive maps; retain their identity, relationships and history'; END IF;
 IF TG_OP='UPDATE' AND ((NEW.id,NEW.world_id,NEW.creator_id,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.world_id,OLD.creator_id,OLD.created_at) OR NEW.revision<>OLD.revision+1) THEN RAISE EXCEPTION 'Retain map ownership and advance exactly one revision'; END IF;
 d:=NEW.document; w:=(d->>'width')::integer; h:=(d->>'height')::integer;
 IF d->>'version' IS DISTINCT FROM '1' OR w IS NULL OR h IS NULL OR w NOT BETWEEN 1 AND 32768 OR h NOT BETWEEN 1 AND 16384 OR d->>'family' NOT IN ('world','continental','regional','settlement','building','interior','underground','mobile','local','tactical','galaxy','star-system','constellation','sky-chart') OR d->>'family' IS NULL OR d->>'artworkPixels' NOT IN ('32','64','128') OR d->>'artworkPixels' IS NULL OR jsonb_typeof(d->'layers') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'layers') NOT BETWEEN 1 AND 8 OR jsonb_typeof(d->'objects') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'objects')>4096 OR jsonb_typeof(d->'artwork') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'artwork') NOT BETWEEN 1 AND 16 OR jsonb_typeof(d->'chunks') IS DISTINCT FROM 'object' OR octet_length(d::text)>4194304 THEN RAISE EXCEPTION 'Map exceeds the reviewed document limits'; END IF;
 IF (d->>'family' IN ('building','interior','mobile','tactical','constellation','sky-chart') AND (w>1024 OR h>1024)) OR (d->>'family' IN ('galaxy','star-system') AND (w>2048 OR h>2048)) OR (d->>'family'='underground' AND (w>4096 OR h>4096)) OR (d->>'family' IN ('regional','settlement','local') AND (w>8192 OR h>8192)) OR (d->>'family'='continental' AND (w>16384 OR h>16384)) THEN RAISE EXCEPTION 'Map exceeds its family dimensions'; END IF;
 IF d ? 'wrapEastWest' AND (jsonb_typeof(d->'wrapEastWest') IS DISTINCT FROM 'boolean' OR (d->>'wrapEastWest'='true' AND d->>'family'<>'world')) THEN RAISE EXCEPTION 'East west wrapping requires a world map'; END IF;
 IF d->>'family' IN ('galaxy','star-system','constellation','sky-chart') AND NOT world_pixel_celestial_scale_valid(d->'calibration') THEN RAISE EXCEPTION 'Celestial scale must be illustrative, astronomical units or light-years'; END IF;
 IF d->>'family'='tactical' AND (d->'calibration') IS DISTINCT FROM '{"unit":"ft","x":3,"y":3}'::jsonb THEN RAISE EXCEPTION 'Tactical cells are exactly three feet square'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(d->'chunks'))>8192 THEN RAISE EXCEPTION 'Map chunk budget exceeded'; END IF;
 FOR c IN SELECT key,value FROM jsonb_each_text(d->'chunks') LOOP
  IF c.key !~ '^[a-f0-9-]{36}:(0|[1-9][0-9]{0,3}):(0|[1-9][0-9]{0,3})$' OR split_part(c.key,':',2)::integer*32>=w OR split_part(c.key,':',3)::integer*32>=h OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d->'layers') l WHERE l->>'id'=split_part(c.key,':',1)) OR NOT EXISTS(SELECT 1 FROM world_pixel_chunk b WHERE b.hash=c.value) THEN RAISE EXCEPTION 'Map chunk requires a real immutable body inside its layer and bounds'; END IF;
 END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(d->'artwork') LOOP
  IF EXISTS(SELECT 1 FROM atlas_pixel_bundled_artwork b WHERE b.asset_id=a->>'id') THEN
   IF NOT EXISTS(SELECT 1 FROM atlas_pixel_bundled_artwork b WHERE b.asset_id=a->>'id' AND b.version=(a->>'version')::int
     AND b.columns=(a->>'columns')::int AND b.rows=(a->>'rows')::int AND b.images ? (a->>'framePixels')) THEN
    RAISE EXCEPTION 'Map artwork requires the exact bundled artwork release';
   END IF;
  ELSIF a->>'id'<>'starter' AND NOT EXISTS(SELECT 1 FROM atlas_asset_version v WHERE v.asset_id=a->>'id' AND v.version=(a->>'version')::integer) THEN
   RAISE EXCEPTION 'Map artwork requires a real pinned asset version';
  END IF;
 END LOOP;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION world_pixel_map_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO world_pixel_map_version(map_id,revision,author_id,snapshot) VALUES(NEW.id,NEW.revision,NEW.author_id,to_jsonb(NEW));
 INSERT INTO world_pixel_asset_use(map_id,revision,asset_id,asset_version)
  SELECT NEW.id,NEW.revision,a->>'id',(a->>'version')::integer FROM jsonb_array_elements(NEW.document->'artwork') a
  WHERE a->>'id'<>'starter' AND NOT EXISTS(SELECT 1 FROM atlas_pixel_bundled_artwork b WHERE b.asset_id=a->>'id' AND b.version=(a->>'version')::int);
 RETURN NEW;
END $$;
