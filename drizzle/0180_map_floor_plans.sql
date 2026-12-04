-- Structural floor plans extend the existing immutable map document.
CREATE FUNCTION world_pixel_floor_plan_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE feature jsonb; detail jsonb; role_name text;
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.document->'geography' IS NOT DISTINCT FROM OLD.document->'geography'
   AND NEW.document->'family' IS NOT DISTINCT FROM OLD.document->'family' THEN RETURN NEW; END IF;
 END IF;
 FOR feature IN SELECT value FROM jsonb_array_elements(coalesce(NEW.document->'geography','[]'::jsonb)) WHERE value ? 'floorPlan' LOOP
  detail := feature->'floorPlan';
  role_name := detail->>'role';
  IF NEW.document->>'family' NOT IN ('building','interior','underground','mobile','local','tactical','settlement')
   OR jsonb_typeof(detail) IS DISTINCT FROM 'object'
   OR role_name IS NULL OR role_name NOT IN ('room','corridor','wall','door','window','opening','stairs')
   OR (detail-'role'-'description'-'refereeNotes') <> '{}'::jsonb
   OR (detail ? 'description' AND (jsonb_typeof(detail->'description') IS DISTINCT FROM 'string' OR length(detail->>'description') > 2000))
   OR (detail ? 'refereeNotes' AND (jsonb_typeof(detail->'refereeNotes') IS DISTINCT FROM 'string' OR length(detail->>'refereeNotes') > 4000))
   OR feature->>'kind' IS DISTINCT FROM (CASE WHEN role_name IN ('corridor','wall') THEN 'route' ELSE 'terrain' END)
  THEN RAISE EXCEPTION 'Invalid floor plan geometry or metadata'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_map_floor_plan_valid BEFORE INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_floor_plan_guard();
