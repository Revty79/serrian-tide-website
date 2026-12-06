-- Admit complete sprite packages to the existing immutable artwork collection guards.
CREATE FUNCTION valid_sprite_collection_manifest(manifest jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT CASE WHEN jsonb_typeof(manifest->'assets')='array' THEN
   jsonb_array_length(manifest->'assets') BETWEEN 1 AND 64
   AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(manifest->'assets') asset
                  WHERE jsonb_typeof(asset->'sprite') IS DISTINCT FROM 'object')
 ELSE false END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION check_artwork_collection_heads() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c artwork_collection; m jsonb;
BEGIN
 SELECT * INTO c FROM artwork_collection WHERE id=NEW.id;
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=c.id AND version=c.head_version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR coalesce((m->>'version')::integer,0) NOT IN (1,2,3) OR m->'collection'->>'id' IS DISTINCT FROM c.id OR (m->'collection'->>'version')::integer IS DISTINCT FROM c.head_version OR jsonb_array_length(m->'assets') NOT BETWEEN (CASE WHEN m->>'version'='2' THEN 0 ELSE 1 END) AND 64 OR m->>'version'='2' AND (jsonb_typeof(m->'constructions') IS DISTINCT FROM 'array' OR jsonb_array_length(m->'constructions') NOT BETWEEN 1 AND 32) OR m->>'version'='3' AND NOT valid_sprite_collection_manifest(m) THEN RAISE EXCEPTION 'Artwork head requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=c.id AND collection_version=c.head_version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=c.id AND u.collection_version=c.head_version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Artwork collection membership must match every exact asset version'; END IF;
 IF c.published_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM artwork_publication WHERE collection_id=c.id AND version=c.published_version) THEN RAISE EXCEPTION 'Publication requires an exact immutable receipt'; END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION check_artwork_collection_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m jsonb;
BEGIN
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=NEW.collection_id AND version=NEW.version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR coalesce((m->>'version')::integer,0) NOT IN (1,2,3) OR m->'collection'->>'id' IS DISTINCT FROM NEW.collection_id OR (m->'collection'->>'version')::integer IS DISTINCT FROM NEW.version OR jsonb_array_length(m->'assets') NOT BETWEEN (CASE WHEN m->>'version'='2' THEN 0 ELSE 1 END) AND 64 OR m->>'version'='2' AND (jsonb_typeof(m->'constructions') IS DISTINCT FROM 'array' OR jsonb_array_length(m->'constructions') NOT BETWEEN 1 AND 32) OR m->>'version'='3' AND NOT valid_sprite_collection_manifest(m) THEN RAISE EXCEPTION 'Every artwork version requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=NEW.collection_id AND collection_version=NEW.version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=NEW.collection_id AND u.collection_version=NEW.version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Every artwork version requires exact complete asset membership'; END IF;
 RETURN NULL;
END $$;
