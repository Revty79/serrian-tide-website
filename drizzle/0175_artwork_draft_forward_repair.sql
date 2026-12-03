-- Forward-only repair for the exact reviewed DEV draft of 0174.
-- Historical SQL and all existing ledger rows remain unchanged.
-- Canonical 0174 installations retain every existing artwork row and guard.
DO $repair$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.artwork_operation'::regclass AND attname='reserved_bytes' AND attnum>0 AND NOT attisdropped) THEN
  IF EXISTS (SELECT 1 FROM artwork_collection UNION ALL SELECT 1 FROM artwork_collection_asset UNION ALL SELECT 1 FROM artwork_collection_version UNION ALL SELECT 1 FROM artwork_grant UNION ALL SELECT 1 FROM artwork_license_review UNION ALL SELECT 1 FROM artwork_operation UNION ALL SELECT 1 FROM artwork_publication) THEN
   RAISE EXCEPTION 'The reviewed initial artwork draft requires empty artwork tables; retain all data for separate review';
  END IF;
  ALTER TABLE artwork_operation ADD COLUMN reserved_bytes integer DEFAULT 0 NOT NULL;
 END IF;
END $repair$;
--> statement-breakpoint
ALTER TABLE artwork_operation DROP CONSTRAINT artwork_operation_bounds;
ALTER TABLE artwork_operation ADD CONSTRAINT artwork_operation_bounds CHECK ("artwork_operation"."input_hash" ~ '^[a-f0-9]{64}$' and "artwork_operation"."reserved_bytes" between 0 and 268435456 and ("artwork_operation"."stage" is null or octet_length("artwork_operation"."stage"::text)<=4194304));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION guard_artwork_library_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Artwork collection history, membership, publication and license receipts are immutable'; END $$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_collection_version'::regclass AND tgname='artwork_collection_version_immutable' AND NOT tgisinternal) THEN
  CREATE TRIGGER artwork_collection_version_immutable BEFORE UPDATE OR DELETE ON artwork_collection_version FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
 END IF;
END $guard$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_collection_asset'::regclass AND tgname='artwork_collection_asset_immutable' AND NOT tgisinternal) THEN
  CREATE TRIGGER artwork_collection_asset_immutable BEFORE UPDATE OR DELETE ON artwork_collection_asset FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
 END IF;
END $guard$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_publication'::regclass AND tgname='artwork_publication_immutable' AND NOT tgisinternal) THEN
  CREATE TRIGGER artwork_publication_immutable BEFORE UPDATE OR DELETE ON artwork_publication FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
 END IF;
END $guard$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_license_review'::regclass AND tgname='artwork_license_review_immutable' AND NOT tgisinternal) THEN
  CREATE TRIGGER artwork_license_review_immutable BEFORE UPDATE OR DELETE ON artwork_license_review FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
 END IF;
END $guard$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION guard_artwork_collection_head() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Archive artwork collections; preserve historical versions'; END IF;
 IF ROW(NEW.id,NEW.owner_id,NEW.official,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.official,OLD.created_at) OR NEW.revision<>OLD.revision+1 OR NEW.head_version<OLD.head_version THEN RAISE EXCEPTION 'Artwork identity is immutable and revisions advance exactly once'; END IF;
 RETURN NEW;
END $$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_collection'::regclass AND tgname='artwork_collection_head_guard' AND NOT tgisinternal) THEN
  CREATE TRIGGER artwork_collection_head_guard BEFORE UPDATE OR DELETE ON artwork_collection FOR EACH ROW EXECUTE FUNCTION guard_artwork_collection_head();
 END IF;
END $guard$;
CREATE OR REPLACE FUNCTION check_artwork_collection_heads() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c artwork_collection; m jsonb;
BEGIN
 SELECT * INTO c FROM artwork_collection WHERE id=NEW.id;
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=c.id AND version=c.head_version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR (m->>'version')::integer IS DISTINCT FROM 1 OR m->'collection'->>'id' IS DISTINCT FROM c.id OR (m->'collection'->>'version')::integer IS DISTINCT FROM c.head_version OR jsonb_array_length(m->'assets') NOT BETWEEN 1 AND 64 THEN RAISE EXCEPTION 'Artwork head requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=c.id AND collection_version=c.head_version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=c.id AND u.collection_version=c.head_version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Artwork collection membership must match every exact asset version'; END IF;
 IF c.published_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM artwork_publication WHERE collection_id=c.id AND version=c.published_version) THEN RAISE EXCEPTION 'Publication requires an exact immutable receipt'; END IF;
 RETURN NULL;
END $$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_collection'::regclass AND tgname='artwork_collection_complete' AND NOT tgisinternal) THEN
  CREATE CONSTRAINT TRIGGER artwork_collection_complete AFTER INSERT OR UPDATE ON artwork_collection DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_artwork_collection_heads();
 END IF;
END $guard$;
CREATE OR REPLACE FUNCTION check_artwork_collection_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m jsonb;
BEGIN
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=NEW.collection_id AND version=NEW.version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR (m->>'version')::integer IS DISTINCT FROM 1 OR m->'collection'->>'id' IS DISTINCT FROM NEW.collection_id OR (m->'collection'->>'version')::integer IS DISTINCT FROM NEW.version OR jsonb_array_length(m->'assets') NOT BETWEEN 1 AND 64 THEN RAISE EXCEPTION 'Every artwork version requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=NEW.collection_id AND collection_version=NEW.version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=NEW.collection_id AND u.collection_version=NEW.version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Every artwork version requires exact complete asset membership'; END IF;
 RETURN NULL;
END $$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_collection_version'::regclass AND tgname='artwork_version_complete' AND NOT tgisinternal) THEN
  CREATE CONSTRAINT TRIGGER artwork_version_complete AFTER INSERT ON artwork_collection_version DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_artwork_collection_version();
 END IF;
END $guard$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION guard_artwork_operation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Artwork operation receipts are retained'; END IF;
 IF ROW(NEW.id,NEW.actor_id,NEW.input_hash,NEW.reserved_bytes,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.actor_id,OLD.input_hash,OLD.reserved_bytes,OLD.created_at) OR OLD.result IS NOT NULL OR NOT ((OLD.stage IS NULL AND NEW.stage IS NOT NULL AND NEW.result IS NULL) OR (NEW.stage IS NOT DISTINCT FROM OLD.stage AND NEW.result IS NOT NULL)) THEN RAISE EXCEPTION 'Artwork requests retain their exact original details and finish once'; END IF;
 RETURN NEW;
END $$;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.artwork_operation'::regclass AND tgname='artwork_operation_guard' AND NOT tgisinternal) THEN
  CREATE TRIGGER artwork_operation_guard BEFORE UPDATE OR DELETE ON artwork_operation FOR EACH ROW EXECUTE FUNCTION guard_artwork_operation();
 END IF;
END $guard$;
