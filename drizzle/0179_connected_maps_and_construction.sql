-- Major Pass 3E: optional map hierarchy and exact portable construction pins.
-- No existing map/body/history or earlier ledger entry is rewritten.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM world_pixel_map_version WHERE snapshot->'document' ?| ARRAY['parent','constructionSources']) OR EXISTS(SELECT 1 FROM artwork_collection_version WHERE (manifest->>'version')::int<>1) THEN RAISE EXCEPTION 'Unrecognized pre-existing connection or construction drafts require separate data review'; END IF;
END $$;
CREATE TABLE world_pixel_parent_use (
 map_id text NOT NULL, revision integer NOT NULL, world_id text NOT NULL, parent_id text NOT NULL,
 PRIMARY KEY(map_id,revision),
 FOREIGN KEY(map_id,revision) REFERENCES world_pixel_map_version(map_id,revision) ON DELETE RESTRICT,
 FOREIGN KEY(map_id,world_id) REFERENCES world_pixel_map(id,world_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_id,world_id) REFERENCES world_pixel_map(id,world_id) ON DELETE RESTRICT,
 CHECK(map_id<>parent_id)
);
CREATE INDEX world_pixel_parent_use_parent_idx ON world_pixel_parent_use(parent_id,world_id);
CREATE INDEX world_pixel_map_parent_idx ON world_pixel_map(world_id,(document->'parent'->>'mapId')) WHERE archived_at IS NULL;
CREATE TRIGGER world_pixel_parent_use_immutable BEFORE UPDATE OR DELETE ON world_pixel_parent_use FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
CREATE FUNCTION world_pixel_anchor_valid(d jsonb,a jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE b jsonb; x0 numeric; y0 numeric; x1 numeric; y1 numeric; dx numeric; dy numeric; ox numeric; oy numeric; w numeric; h numeric; t int;
BEGIN
 IF jsonb_typeof(a)<>'object' THEN RETURN false; END IF;
 IF a->>'kind' IN ('point','area') THEN
  x0=(a->>'x')::numeric;y0=(a->>'y')::numeric;x1=x0;y1=y0;
  IF a->>'kind'='area' THEN IF (a->>'width')::numeric<=0 OR (a->>'height')::numeric<=0 THEN RETURN false; END IF;x1=x0+(a->>'width')::numeric;y1=y0+(a->>'height')::numeric;END IF;
  IF x0<0 OR x0>=(d->>'width')::numeric OR y0<0 OR y0>=(d->>'height')::numeric THEN RETURN false;END IF;
 ELSIF a->>'kind'='feature' THEN
  SELECT f INTO b FROM jsonb_array_elements(coalesce(d->'geography','[]')) f WHERE f->>'id'=a->>'id';IF b IS NULL THEN RETURN false;END IF;
  IF b ? 'point' THEN x0=(b->'point'->>'x')::numeric;x1=x0;y0=(b->'point'->>'y')::numeric;y1=y0;
  ELSE SELECT min((p->>'x')::numeric),max((p->>'x')::numeric),min((p->>'y')::numeric),max((p->>'y')::numeric) INTO x0,x1,y0,y1 FROM jsonb_array_elements(b->'points') p;
   IF b->>'kind'='route' THEN x0=x0-(b->>'width')::numeric/2;x1=x1+(b->>'width')::numeric/2;y0=y0-(b->>'width')::numeric/2;y1=y1+(b->>'width')::numeric/2;END IF;
  END IF;
 ELSIF a->>'kind'='object' THEN
  SELECT o INTO b FROM jsonb_array_elements(d->'objects') o WHERE o->>'id'=a->>'id';IF b IS NULL THEN RETURN false;END IF;
  w=(b->>'width')::numeric;h=(b->>'height')::numeric;t=(b->>'turn')::int;dx=(.5-(b->>'anchorX')::numeric)*w;dy=(.5-(b->>'anchorY')::numeric)*h;
  ox=CASE t WHEN 1 THEN -dy WHEN 2 THEN -dx WHEN 3 THEN dy ELSE dx END;oy=CASE t WHEN 1 THEN dx WHEN 2 THEN -dy WHEN 3 THEN -dx ELSE dy END;
  IF t%2=1 THEN dx=w;w=h;h=dx;END IF;
  x0=(b->>'x')::numeric+ox-w/2;x1=x0+w;y0=(b->>'y')::numeric+oy-h/2;y1=y0+h;
 ELSE RETURN false;END IF;
 RETURN coalesce(y0>=0 AND y1<=(d->>'height')::numeric AND x1-x0<=(d->>'width')::numeric AND (coalesce((d->>'wrapEastWest')::boolean,false) OR x0>=0 AND x1<=(d->>'width')::numeric),false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END $$;
CREATE FUNCTION world_pixel_connection_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p jsonb; parent_doc jsonb; cursor_id text; seen text[]; depth int:=0; child_count int;
BEGIN
 -- One World row serializes even direct SQL links and concurrent two-map cycles.
 PERFORM 1 FROM world WHERE id=NEW.world_id FOR UPDATE;
 p=NEW.document->'parent';seen=ARRAY[NEW.id];
 IF p IS NOT NULL THEN
  IF jsonb_typeof(p)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(p))<>2 OR p->>'mapId' !~ '^[a-f0-9-]{36}$' THEN RAISE EXCEPTION 'Choose an explicit parent map and anchor';END IF;
  cursor_id=p->>'mapId';
  WHILE cursor_id IS NOT NULL LOOP
   IF cursor_id=ANY(seen) OR depth>=64 THEN RAISE EXCEPTION 'Connected maps must be acyclic and at most 64 parent levels';END IF;
   SELECT document INTO parent_doc FROM world_pixel_map WHERE id=cursor_id AND world_id=NEW.world_id AND archived_at IS NULL;
   IF parent_doc IS NULL THEN RAISE EXCEPTION 'Parent map must be active in this World';END IF;
   IF depth=0 AND NOT world_pixel_anchor_valid(parent_doc,p->'anchor') THEN RAISE EXCEPTION 'Relink the missing or out-of-bounds parent anchor';END IF;
   seen=array_append(seen,cursor_id);cursor_id=parent_doc->'parent'->>'mapId';depth=depth+1;
  END LOOP;
 END IF;
 SELECT count(*) INTO child_count FROM (SELECT 1 FROM world_pixel_map WHERE world_id=NEW.world_id AND document->'parent'->>'mapId'=NEW.id AND archived_at IS NULL LIMIT 4097) q;
 IF child_count>4096 THEN RAISE EXCEPTION 'Active child validation exceeds 4096; relink children before editing';END IF;
 IF child_count>0 AND NEW.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Relink or remove active child links before archiving a parent';END IF;
 IF EXISTS(SELECT 1 FROM world_pixel_map WHERE world_id=NEW.world_id AND document->'parent'->>'mapId'=NEW.id AND archived_at IS NULL AND NOT world_pixel_anchor_valid(NEW.document,document->'parent'->'anchor')) THEN RAISE EXCEPTION 'Relink child maps before removing or cropping their parent anchors';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_connection_guard BEFORE INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_connection_guard();
CREATE FUNCTION world_pixel_parent_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW.document ? 'parent' THEN INSERT INTO world_pixel_parent_use(map_id,revision,world_id,parent_id) VALUES(NEW.id,NEW.revision,NEW.world_id,NEW.document->'parent'->>'mapId');END IF;RETURN NULL;END $$;
CREATE TRIGGER world_pixel_parent_history AFTER INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_parent_history();
CREATE TABLE world_pixel_construction_use (
 map_id text NOT NULL,revision integer NOT NULL,instance_id text NOT NULL,collection_id text NOT NULL,collection_version integer NOT NULL,definition_id text NOT NULL,definition_version integer NOT NULL,kind text NOT NULL CHECK(kind IN ('kit','template')),
 PRIMARY KEY(map_id,revision,instance_id),
 FOREIGN KEY(map_id,revision) REFERENCES world_pixel_map_version(map_id,revision) ON DELETE RESTRICT,
 FOREIGN KEY(collection_id,collection_version) REFERENCES artwork_collection_version(collection_id,version) ON DELETE RESTRICT,
 CHECK(instance_id ~ '^[a-f0-9-]{36}$' AND definition_id ~ '^[a-f0-9-]{36}$' AND definition_version>0)
);
CREATE INDEX world_pixel_construction_use_collection_idx ON world_pixel_construction_use(collection_id,collection_version);
CREATE TRIGGER world_pixel_construction_use_immutable BEFORE UPDATE OR DELETE ON world_pixel_construction_use FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
CREATE FUNCTION world_pixel_construction_pin_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p jsonb; m jsonb; definition jsonb;
BEGIN
 IF NEW.document ? 'constructionSources' THEN
  IF jsonb_typeof(NEW.document->'constructionSources')<>'array' OR jsonb_array_length(NEW.document->'constructionSources')>256 THEN RAISE EXCEPTION 'Construction instances exceed their bound';END IF;
  FOR p IN SELECT value FROM jsonb_array_elements(NEW.document->'constructionSources') LOOP
   SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=p->>'collectionId' AND version=(p->>'collectionVersion')::int;
   SELECT d INTO definition FROM jsonb_array_elements(coalesce(m->'constructions','[]')) d WHERE d->>'id'=p->>'definitionId' AND (d->>'version')::int=(p->>'definitionVersion')::int AND d->>'kind'=p->>'kind';
   IF definition IS NULL OR NOT coalesce((definition->>'display')::boolean,false) OR NOT coalesce((definition->>'modify')::boolean,false) THEN RAISE EXCEPTION 'Construction pins require an exact usable definition';END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(definition->'document'->'artwork') a WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.document->'artwork') pin WHERE pin=a)) THEN RAISE EXCEPTION 'Keep the exact artwork dependencies of placed construction';END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_construction_pin_guard BEFORE INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_construction_pin_guard();
CREATE FUNCTION world_pixel_pinned_construction_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p jsonb;
BEGIN FOR p IN SELECT value FROM jsonb_array_elements(coalesce(NEW.document->'constructionSources','[]')) LOOP INSERT INTO world_pixel_construction_use VALUES(NEW.id,NEW.revision,p->>'instanceId',p->>'collectionId',(p->>'collectionVersion')::int,p->>'definitionId',(p->>'definitionVersion')::int,p->>'kind');END LOOP;RETURN NULL;END $$;
CREATE TRIGGER world_pixel_pinned_construction_history AFTER INSERT OR UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_pinned_construction_history();
CREATE FUNCTION artwork_construction_version_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d jsonb; old_definition jsonb;
BEGIN
 IF NEW.manifest->>'version'='2' THEN
  IF jsonb_typeof(NEW.manifest->'constructions') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.manifest->'constructions') NOT BETWEEN 1 AND 32 THEN RAISE EXCEPTION 'A version-two collection needs bounded construction definitions';END IF;
  FOR d IN SELECT value FROM jsonb_array_elements(NEW.manifest->'constructions') LOOP
   IF d->>'id' !~ '^[a-f0-9-]{36}$' OR (d->>'version')::int<1 OR d->>'kind' NOT IN ('kit','template') THEN RAISE EXCEPTION 'Construction identity, version and kind are explicit';END IF;
   SELECT prior INTO old_definition FROM artwork_collection_version v CROSS JOIN LATERAL jsonb_array_elements(coalesce(v.manifest->'constructions','[]')) prior WHERE v.collection_id=NEW.collection_id AND prior->>'id'=d->>'id' ORDER BY (prior->>'version')::int DESC LIMIT 1;
   IF old_definition IS NOT NULL AND ((d->>'version')::int<(old_definition->>'version')::int OR (d->>'version')::int>(old_definition->>'version')::int+1 OR d->>'version'=old_definition->>'version' AND d<>old_definition) THEN RAISE EXCEPTION 'Construction versions are immutable and advance explicitly by one';END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER artwork_construction_version_guard BEFORE INSERT ON artwork_collection_version FOR EACH ROW EXECUTE FUNCTION artwork_construction_version_guard();

-- Version one remains exact; version two explicitly permits construction-only collections.
CREATE OR REPLACE FUNCTION check_artwork_collection_heads() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c artwork_collection; m jsonb;
BEGIN
 SELECT * INTO c FROM artwork_collection WHERE id=NEW.id;
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=c.id AND version=c.head_version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR coalesce((m->>'version')::integer,0) NOT IN (1,2) OR m->'collection'->>'id' IS DISTINCT FROM c.id OR (m->'collection'->>'version')::integer IS DISTINCT FROM c.head_version OR jsonb_array_length(m->'assets') NOT BETWEEN (CASE WHEN m->>'version'='2' THEN 0 ELSE 1 END) AND 64 OR m->>'version'='2' AND (jsonb_typeof(m->'constructions') IS DISTINCT FROM 'array' OR jsonb_array_length(m->'constructions') NOT BETWEEN 1 AND 32) THEN RAISE EXCEPTION 'Artwork head requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=c.id AND collection_version=c.head_version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=c.id AND u.collection_version=c.head_version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Artwork collection membership must match every exact asset version'; END IF;
 IF c.published_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM artwork_publication WHERE collection_id=c.id AND version=c.published_version) THEN RAISE EXCEPTION 'Publication requires an exact immutable receipt'; END IF;
 RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION check_artwork_collection_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m jsonb;
BEGIN
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=NEW.collection_id AND version=NEW.version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR coalesce((m->>'version')::integer,0) NOT IN (1,2) OR m->'collection'->>'id' IS DISTINCT FROM NEW.collection_id OR (m->'collection'->>'version')::integer IS DISTINCT FROM NEW.version OR jsonb_array_length(m->'assets') NOT BETWEEN (CASE WHEN m->>'version'='2' THEN 0 ELSE 1 END) AND 64 OR m->>'version'='2' AND (jsonb_typeof(m->'constructions') IS DISTINCT FROM 'array' OR jsonb_array_length(m->'constructions') NOT BETWEEN 1 AND 32) THEN RAISE EXCEPTION 'Every artwork version requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=NEW.collection_id AND collection_version=NEW.version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=NEW.collection_id AND u.collection_version=NEW.version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Every artwork version requires exact complete asset membership'; END IF;
 RETURN NULL;
END $$;
