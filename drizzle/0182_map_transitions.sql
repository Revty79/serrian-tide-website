-- Entrances have independent history. Cycles in travel do not affect map hierarchy.
CREATE TABLE world_pixel_transition (
 id text PRIMARY KEY,
 world_id text NOT NULL CONSTRAINT world_pixel_transition_world_id_world_id_fk REFERENCES world(id) ON DELETE RESTRICT,
 source_map_id text NOT NULL, target_map_id text NOT NULL,
 source_x integer NOT NULL, source_y integer NOT NULL,
 target_x integer NOT NULL, target_y integer NOT NULL,
 name text NOT NULL, classification text NOT NULL,
 reciprocal boolean NOT NULL, protected boolean NOT NULL,
 creator_id text NOT NULL CONSTRAINT world_pixel_transition_creator_id_user_id_fk REFERENCES "user"(id) ON DELETE RESTRICT,
 author_id text NOT NULL CONSTRAINT world_pixel_transition_author_id_user_id_fk REFERENCES "user"(id) ON DELETE RESTRICT,
 revision integer NOT NULL, archived_at timestamp,
 created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now(),
 CONSTRAINT world_pixel_transition_source_fk FOREIGN KEY(source_map_id,world_id) REFERENCES world_pixel_map(id,world_id) ON DELETE RESTRICT,
 CONSTRAINT world_pixel_transition_target_fk FOREIGN KEY(target_map_id,world_id) REFERENCES world_pixel_map(id,world_id) ON DELETE RESTRICT,
 CONSTRAINT world_pixel_transition_details_check CHECK(
  id ~ '^[a-f0-9-]{36}$' AND revision>0 AND length(btrim(name)) BETWEEN 1 AND 160
   AND length(btrim(classification)) BETWEEN 1 AND 80
   AND source_x>=0 AND source_y>=0 AND target_x>=0 AND target_y>=0
   AND (source_map_id<>target_map_id OR source_x<>target_x OR source_y<>target_y)
 )
);
CREATE INDEX world_pixel_transition_source_idx ON world_pixel_transition(world_id,source_map_id) WHERE archived_at IS NULL;
CREATE INDEX world_pixel_transition_target_idx ON world_pixel_transition(world_id,target_map_id) WHERE archived_at IS NULL;

CREATE TABLE world_pixel_transition_version (
 transition_id text NOT NULL CONSTRAINT world_pixel_transition_version_parent_fk REFERENCES world_pixel_transition(id) ON DELETE RESTRICT,
 revision integer NOT NULL, snapshot jsonb NOT NULL,
 created_at timestamp NOT NULL DEFAULT now(),
 PRIMARY KEY(transition_id,revision)
);
CREATE TRIGGER world_pixel_transition_history_immutable BEFORE UPDATE OR DELETE ON world_pixel_transition_version FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();
CREATE TRIGGER world_pixel_transition_no_delete BEFORE DELETE ON world_pixel_transition FOR EACH ROW EXECUTE FUNCTION world_pixel_immutable();

CREATE FUNCTION world_pixel_transition_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE endpoint record; used_count int;
BEGIN
 PERFORM 1 FROM world WHERE id=NEW.world_id FOR UPDATE;
 IF TG_OP='UPDATE' THEN
  IF NEW.id<>OLD.id OR NEW.world_id<>OLD.world_id OR NEW.creator_id<>OLD.creator_id OR NEW.created_at<>OLD.created_at
   OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Transition identity and history must advance exactly once'; END IF;
 END IF;
 IF NEW.archived_at IS NOT NULL THEN RETURN NEW; END IF;
 FOR endpoint IN SELECT * FROM (VALUES (NEW.source_map_id,NEW.source_x,NEW.source_y),(NEW.target_map_id,NEW.target_x,NEW.target_y)) v(map_id,x,y) LOOP
  IF NOT EXISTS(SELECT 1 FROM world_pixel_map m WHERE m.id=endpoint.map_id AND m.world_id=NEW.world_id AND m.archived_at IS NULL
   AND endpoint.x<(m.document->>'width')::int AND endpoint.y<(m.document->>'height')::int) THEN
   RAISE EXCEPTION 'Transition endpoints must be inside active maps in the same World';
  END IF;
  SELECT count(*) INTO used_count FROM (SELECT 1 FROM world_pixel_transition t WHERE t.world_id=NEW.world_id AND t.archived_at IS NULL AND t.id<>NEW.id
   AND (t.source_map_id=endpoint.map_id OR t.target_map_id=endpoint.map_id) LIMIT 256) links;
  IF used_count>=256 THEN RAISE EXCEPTION 'A map can have up to 256 active entrances'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_transition_valid BEFORE INSERT OR UPDATE ON world_pixel_transition FOR EACH ROW EXECUTE FUNCTION world_pixel_transition_guard();
CREATE FUNCTION world_pixel_transition_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO world_pixel_transition_version(transition_id,revision,snapshot) VALUES(NEW.id,NEW.revision,to_jsonb(NEW));
 RETURN NULL;
END $$;
CREATE TRIGGER world_pixel_transition_snapshot AFTER INSERT OR UPDATE ON world_pixel_transition FOR EACH ROW EXECUTE FUNCTION world_pixel_transition_history();

CREATE FUNCTION world_pixel_transition_map_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.document->'width' IS NOT DISTINCT FROM OLD.document->'width'
   AND NEW.document->'height' IS NOT DISTINCT FROM OLD.document->'height'
   AND NEW.archived_at IS NOT DISTINCT FROM OLD.archived_at THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM world_pixel_transition t WHERE t.world_id=NEW.world_id AND t.archived_at IS NULL AND (
  t.source_map_id=NEW.id AND (NEW.archived_at IS NOT NULL OR t.source_x>=(NEW.document->>'width')::int OR t.source_y>=(NEW.document->>'height')::int)
  OR t.target_map_id=NEW.id AND (NEW.archived_at IS NOT NULL OR t.target_x>=(NEW.document->>'width')::int OR t.target_y>=(NEW.document->>'height')::int)
 )) THEN RAISE EXCEPTION 'Move or archive the affected entrances before cropping or archiving this map'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER world_pixel_transition_map_valid BEFORE UPDATE ON world_pixel_map FOR EACH ROW EXECUTE FUNCTION world_pixel_transition_map_guard();
