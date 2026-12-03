-- Major Pass 3B. Additive editable construction and sparse paint overlays.
-- Existing v1 bodies, indexes, map histories and ledger entries stay immutable.
CREATE FUNCTION world_pixel_overlay_valid(b jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE r jsonb; first integer; amount integer; finish integer:=0; selected boolean[]:=array_fill(false,ARRAY[1024]); n integer;
BEGIN
 IF b->>'version' IS DISTINCT FROM '2' OR jsonb_typeof(b->'mask') IS DISTINCT FROM 'array' OR jsonb_array_length(b->'mask')>1024 OR jsonb_typeof(b->'runs') IS DISTINCT FROM 'array' OR jsonb_array_length(b->'runs')>1024 OR jsonb_typeof(b->'mechanics') IS DISTINCT FROM 'object' OR octet_length(b::text)>262144 OR (b-'version'-'mask'-'runs'-'mechanics')<>'{}'::jsonb THEN RETURN false; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(b->'mask') LOOP
  IF jsonb_typeof(r)<>'array' OR jsonb_array_length(r)<>2 OR r->>0 !~ '^[0-9]+$' OR r->>1 !~ '^[0-9]+$' THEN RETURN false; END IF;
  first:=(r->>0)::integer; amount:=(r->>1)::integer;
  IF first<finish OR first<0 OR amount<1 OR first+amount>1024 THEN RETURN false; END IF;
  FOR n IN first+1..first+amount LOOP selected[n]:=true; END LOOP; finish:=first+amount;
 END LOOP;
 finish:=0;
 FOR r IN SELECT value FROM jsonb_array_elements(b->'runs') LOOP
  IF jsonb_typeof(r)<>'array' OR jsonb_array_length(r)<>3 OR r->>0 !~ '^[0-9]+$' OR r->>1 !~ '^[0-9]+$' OR jsonb_typeof(r->2)<>'object' THEN RETURN false; END IF;
  first:=(r->>0)::integer;amount:=(r->>1)::integer;
  IF first<finish OR first<0 OR amount<1 OR first+amount>1024 THEN RETURN false; END IF;
  FOR n IN first+1..first+amount LOOP IF NOT selected[n] THEN RETURN false; END IF; END LOOP;finish:=first+amount;
 END LOOP;
 RETURN true;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;
ALTER TABLE world_pixel_chunk DROP CONSTRAINT world_pixel_chunk_body_check;
ALTER TABLE world_pixel_chunk ADD CONSTRAINT world_pixel_chunk_body_check CHECK(jsonb_typeof(body)='object' AND ((body->>'version'='1' AND jsonb_typeof(body->'runs')='array' AND jsonb_array_length(body->'runs')<=1024 AND octet_length(body::text)<=262144) OR world_pixel_overlay_valid(body)));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION world_pixel_visual_hash(b jsonb) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT encode(sha256(convert_to(world_pixel_canonical_visual_json(CASE WHEN b->>'version'='2' THEN (b-'mechanics')||'{"mechanics":{}}'::jsonb ELSE jsonb_build_object('version',1,'runs',b->'runs','mechanics','{}'::jsonb) END),'UTF8')),'hex');
$$;
CREATE OR REPLACE FUNCTION world_pixel_chunk_summary(b jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT jsonb_build_object('tile',COALESCE((SELECT r->2 FROM jsonb_array_elements(b->'runs') WITH ORDINALITY AS x(r,n) ORDER BY (r->>1)::integer DESC,n LIMIT 1),'null'::jsonb),'coverage',COALESCE((SELECT sum((r->>1)::integer)::numeric/1024 FROM jsonb_array_elements(b->'runs') r),0),'artwork',COALESCE((SELECT jsonb_agg(id ORDER BY id) FROM (SELECT DISTINCT r->2->>'artwork' id FROM jsonb_array_elements(b->'runs') r) a),'[]'::jsonb)) || CASE WHEN b->>'version'='2' THEN jsonb_build_object('version',2,'maskCoverage',COALESCE((SELECT sum((r->>1)::integer)::numeric/1024 FROM jsonb_array_elements(b->'mask') r),0)) ELSE '{}'::jsonb END;
$$;
--> statement-breakpoint
CREATE FUNCTION world_pixel_construction_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d jsonb:=NEW.document; f jsonb; p jsonb; points jsonb; n integer:=0; a jsonb; t jsonb; edge record; area numeric; first_x numeric; first_y numeric; prior_x numeric; prior_y numeric; w numeric:=(d->>'width')::numeric; h numeric:=(d->>'height')::numeric;
BEGIN
 IF d ? 'constructionVersion' AND d->>'constructionVersion' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'Unsupported map construction version'; END IF;
 IF d ? 'geography' THEN
  IF d->>'constructionVersion' IS DISTINCT FROM '2' OR jsonb_typeof(d->'geography') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'geography')>512 THEN RAISE EXCEPTION 'Geographic construction requires its reviewed bounded format'; END IF;
  IF (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(d->'geography'))<>jsonb_array_length(d->'geography') THEN RAISE EXCEPTION 'Geographic feature IDs must be unique'; END IF;
  FOR f IN SELECT value FROM jsonb_array_elements(d->'geography') LOOP
   IF f->>'kind' NOT IN ('terrain','route','boundary','label','marker') OR f->>'kind' IS NULL OR f->>'id' IS NULL OR f->>'id' !~ '^[a-f0-9-]{36}$' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d->'layers') l WHERE l->>'id'=f->>'layer') OR jsonb_typeof(f->'visible') IS DISTINCT FROM 'boolean' OR jsonb_typeof(f->'protected') IS DISTINCT FROM 'boolean' OR length(f->>'name')>160 OR length(f->>'classification')>80 OR (f->>'minZoom')::numeric NOT BETWEEN .00001 AND 8 OR (f->>'maxZoom')::numeric NOT BETWEEN .00001 AND 8 OR (f->>'minZoom')::numeric>(f->>'maxZoom')::numeric THEN RAISE EXCEPTION 'Invalid geographic feature'; END IF;
   IF jsonb_typeof(f->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(f->'classification') IS DISTINCT FROM 'string' OR jsonb_typeof(f->'minZoom') IS DISTINCT FROM 'number' OR jsonb_typeof(f->'maxZoom') IS DISTINCT FROM 'number' OR NOT (f ? 'geographyId') OR (f->>'kind'='label' AND length(trim(f->>'name'))<1) THEN RAISE EXCEPTION 'A geographic feature requires its complete typed fields'; END IF;
   IF f->>'kind' IN ('label','marker') AND ((f->>'size') !~ '^[0-9]+$' OR (f->>'size')::integer NOT BETWEEN 8 AND (CASE WHEN f->>'kind'='label' THEN 48 ELSE 64 END) OR f->>'size' IS NULL) THEN RAISE EXCEPTION 'Invalid geographic symbol size'; END IF;
   IF f->>'kind' IN ('label','boundary') AND (f->>'color' IS NULL OR f->>'color' !~ '^#[a-fA-F0-9]{6}$') THEN RAISE EXCEPTION 'Invalid geographic colour'; END IF;
   IF f->>'kind'='boundary' AND (jsonb_typeof(f->'closed') IS DISTINCT FROM 'boolean' OR jsonb_typeof(f->'width') IS DISTINCT FROM 'number' OR (f->>'width')::numeric NOT BETWEEN 1 AND 12) THEN RAISE EXCEPTION 'Invalid boundary style'; END IF;
   IF f->>'kind'='route' AND (f->>'width' IS NULL OR f->>'width' !~ '^[0-9]+$' OR (f->>'width')::integer NOT BETWEEN 1 AND 256) THEN RAISE EXCEPTION 'Invalid route width'; END IF;
   IF f->>'kind' IN ('terrain','route','marker') THEN
    t:=f->'tile';SELECT value INTO a FROM jsonb_array_elements(d->'artwork') WHERE value->>'id'=t->>'artwork';
    IF a IS NULL OR t->>'frame' IS NULL OR t->>'frame' !~ '^[0-9]+$' OR (t->>'frame')::integer >= (a->>'columns')::integer*(a->>'rows')::integer THEN RAISE EXCEPTION 'Geographic artwork requires exact pinned frames'; END IF;
    IF f ? 'transition' THEN
     IF f->>'kind'='marker' OR jsonb_typeof(f->'transition'->'frames') IS DISTINCT FROM 'array' OR jsonb_array_length(f->'transition'->'frames')<>16 THEN RAISE EXCEPTION 'A terrain transition has sixteen frames'; END IF;
     FOR t IN SELECT value FROM jsonb_array_elements(f->'transition'->'frames') LOOP IF t::text !~ '^[0-9]+$' OR t::text::integer >= (a->>'columns')::integer*(a->>'rows')::integer THEN RAISE EXCEPTION 'Invalid transition frame'; END IF; END LOOP;
    END IF;
   END IF;
   IF f ? 'smooth' AND (f->>'kind'<>'terrain' OR jsonb_typeof(f->'smooth') IS DISTINCT FROM 'boolean') THEN RAISE EXCEPTION 'Only terrain outlines support rounded corners'; END IF;
   IF f->>'geographyId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM world_geography g WHERE g.id=f->>'geographyId' AND g.world_id=NEW.world_id) THEN RAISE EXCEPTION 'Geographic associations must belong to this World'; END IF;
   IF f->>'kind' IN ('label','marker') THEN points:=jsonb_build_array(f->'point'); ELSE points:=f->'points'; END IF;
   IF jsonb_typeof(points) IS DISTINCT FROM 'array' OR jsonb_array_length(points) NOT BETWEEN (CASE WHEN f->>'kind'='terrain' THEN 3 WHEN f->>'kind' IN ('route','boundary') THEN 2 ELSE 1 END) AND (CASE WHEN f->>'kind'='route' THEN 256 WHEN f->>'kind' IN ('label','marker') THEN 1 ELSE 128 END) THEN RAISE EXCEPTION 'Invalid geographic point budget'; END IF;
   IF d->>'wrapEastWest'='true' THEN SELECT min((value->>'x')::numeric) x0,max((value->>'x')::numeric) x1 INTO edge FROM jsonb_array_elements(points);IF edge.x1-edge.x0>w THEN RAISE EXCEPTION 'Wrapped outlines must span at most one world'; END IF; END IF;
   IF f->>'kind'='terrain' THEN
    area:=0;first_x:=(points->0->>'x')::numeric;first_y:=(points->0->>'y')::numeric;prior_x:=first_x;prior_y:=first_y;
    FOR p IN SELECT value FROM jsonb_array_elements(points) LOOP area:=area+prior_x*(p->>'y')::numeric-(p->>'x')::numeric*prior_y;prior_x:=(p->>'x')::numeric;prior_y:=(p->>'y')::numeric; END LOOP;
    area:=area+prior_x*first_y-first_x*prior_y;IF area IS NULL OR abs(area)<.000002 THEN RAISE EXCEPTION 'Terrain outlines require an area'; END IF;
   END IF;
   n:=n+jsonb_array_length(points); IF n>32768 THEN RAISE EXCEPTION 'Geographic vertex budget exceeded'; END IF;
   FOR p IN SELECT value FROM jsonb_array_elements(points) LOOP
    IF jsonb_typeof(p->'x') IS DISTINCT FROM 'number' OR jsonb_typeof(p->'y') IS DISTINCT FROM 'number' OR (p->>'y')::numeric NOT BETWEEN 0 AND h OR (p->>'x')::numeric NOT BETWEEN (CASE WHEN d->>'wrapEastWest'='true' THEN -w ELSE 0 END) AND (CASE WHEN d->>'wrapEastWest'='true' THEN w*2 ELSE w END) THEN RAISE EXCEPTION 'A geographic feature must fit the logical map'; END IF;
   END LOOP;
  END LOOP;
 END IF;
 IF d->>'constructionVersion' IS DISTINCT FROM '2' AND EXISTS(SELECT 1 FROM jsonb_each_text(d->'chunks') r JOIN world_pixel_chunk c ON c.hash=r.value WHERE c.body->>'version'='2') THEN RAISE EXCEPTION 'Overlay bodies require the map construction format'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_map_construction_valid BEFORE INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_construction_guard();
