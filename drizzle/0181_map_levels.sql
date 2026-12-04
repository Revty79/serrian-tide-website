-- Floor/deck membership uses independent map revisions and the existing parent link.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM world_pixel_map WHERE document ? 'level') THEN
  RAISE EXCEPTION 'Pre-existing level metadata requires separate review';
 END IF;
END $$;

CREATE UNIQUE INDEX world_pixel_map_level_order_idx ON world_pixel_map
 (world_id,(document->'level'->>'rootId'),((document->'level'->>'order')::integer))
 WHERE archived_at IS NULL AND document ? 'level';

CREATE FUNCTION world_pixel_level_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE detail jsonb; reference_point jsonb; root_id text; member_count int;
BEGIN
 detail := NEW.document->'level';
 IF TG_OP='UPDATE' THEN
  IF detail IS NOT DISTINCT FROM OLD.document->'level'
   AND NEW.document->'parent' IS NOT DISTINCT FROM OLD.document->'parent'
   AND NEW.document->'family' IS NOT DISTINCT FROM OLD.document->'family'
   AND NEW.document->'width' IS NOT DISTINCT FROM OLD.document->'width'
   AND NEW.document->'height' IS NOT DISTINCT FROM OLD.document->'height'
   AND NEW.archived_at IS NOT DISTINCT FROM OLD.archived_at THEN RETURN NEW; END IF;
 END IF;
 IF detail IS NULL THEN
  IF TG_OP='UPDATE' AND OLD.document->'level'->>'rootId'=OLD.id AND EXISTS(
    SELECT 1 FROM world_pixel_map WHERE world_id=NEW.world_id AND archived_at IS NULL AND id<>NEW.id
     AND document ? 'level' AND document->'level'->>'rootId'=NEW.id
  ) THEN RAISE EXCEPTION 'Remove the active level memberships before detaching their structure'; END IF;
  RETURN NEW;
 END IF;

 root_id := detail->>'rootId';
 reference_point := detail->'reference';
 IF NEW.document->>'family' NOT IN ('building','interior','underground','mobile')
  OR jsonb_typeof(detail) IS DISTINCT FROM 'object' OR detail-'rootId'-'order'-'reference' <> '{}'::jsonb
  OR root_id IS NULL OR root_id !~ '^[a-f0-9-]{36}$'
  OR jsonb_typeof(detail->'order') IS DISTINCT FROM 'number' OR detail->>'order' !~ '^-?[0-9]+$'
  OR (detail->>'order')::numeric NOT BETWEEN -10000 AND 10000
  OR jsonb_typeof(reference_point) IS DISTINCT FROM 'object' OR reference_point-'x'-'y'<>'{}'::jsonb
  OR jsonb_typeof(reference_point->'x') IS DISTINCT FROM 'number' OR reference_point->>'x' !~ '^[0-9]+$'
  OR jsonb_typeof(reference_point->'y') IS DISTINCT FROM 'number' OR reference_point->>'y' !~ '^[0-9]+$'
  OR (reference_point->>'x')::numeric >= (NEW.document->>'width')::numeric
  OR (reference_point->>'y')::numeric >= (NEW.document->>'height')::numeric
 THEN RAISE EXCEPTION 'Invalid level order or alignment point'; END IF;

 IF root_id<>NEW.id THEN
  IF NEW.document->'parent'->>'mapId' IS DISTINCT FROM root_id OR NOT EXISTS(
   SELECT 1 FROM world_pixel_map WHERE id=root_id AND world_id=NEW.world_id
    AND (archived_at IS NULL OR NEW.archived_at IS NOT NULL) AND document->'level'->>'rootId'=root_id
  ) THEN RAISE EXCEPTION 'A level needs its original structure in the same World'; END IF;
  IF TG_OP='UPDATE' AND OLD.document->'level'->>'rootId'=OLD.id AND EXISTS(
   SELECT 1 FROM world_pixel_map WHERE world_id=NEW.world_id AND archived_at IS NULL AND id<>NEW.id
    AND document ? 'level' AND document->'level'->>'rootId'=NEW.id
  ) THEN RAISE EXCEPTION 'Remove the active level memberships before relinking their structure'; END IF;
 END IF;
 IF NEW.archived_at IS NULL AND (TG_OP='INSERT' OR OLD.archived_at IS NOT NULL OR OLD.document->'level'->>'rootId' IS DISTINCT FROM root_id) THEN
  SELECT count(*) INTO member_count FROM (SELECT 1 FROM world_pixel_map WHERE world_id=NEW.world_id AND archived_at IS NULL
   AND document ? 'level' AND document->'level'->>'rootId'=root_id AND id<>NEW.id LIMIT 128) levels;
  IF member_count>=128 THEN RAISE EXCEPTION 'A structure can hold up to 128 active levels'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER world_pixel_map_level_valid BEFORE INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_level_guard();
