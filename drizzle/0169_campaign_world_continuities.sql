CREATE TABLE "world_campaign_continuity" (
	"context_id" text PRIMARY KEY NOT NULL,
	"world_id" text NOT NULL,
	"release_id" text NOT NULL,
	"classification" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"divergence_year" text,
	"divergence_event" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_campaign_continuity_world_id_unique" UNIQUE("world_id"),
	CONSTRAINT "world_continuity_classification" CHECK ("world_campaign_continuity"."classification" in ('primary','alternate-timeline','alternate-reality','independent')),
	CONSTRAINT "world_continuity_valid" CHECK ("world_campaign_continuity"."revision">0 and length(trim("world_campaign_continuity"."name")) between 1 and 160 and length("world_campaign_continuity"."description")<=4000)
);
--> statement-breakpoint
CREATE TABLE "world_continuity_operation" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"campaign_id" integer NOT NULL,
	"context_id" text NOT NULL,
	"request_id" text NOT NULL,
	"input_hash" text NOT NULL,
	"action" text NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_continuity_request" UNIQUE("actor_id","request_id"),
	CONSTRAINT "world_continuity_operation_hash" CHECK ("world_continuity_operation"."input_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "world_continuity_preview" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"campaign_id" integer,
	"release_id" text NOT NULL,
	"input_hash" text NOT NULL,
	"config" jsonb NOT NULL,
	"entitlement" jsonb NOT NULL,
	"summary" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_continuity_preview_hash" CHECK ("world_continuity_preview"."input_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "world_continuity_record" (
	"context_id" text NOT NULL,
	"source_key" text NOT NULL,
	"table_name" text NOT NULL,
	"unit_key" text NOT NULL,
	"local_key" jsonb NOT NULL,
	"release_id" text NOT NULL,
	"source_hash" text NOT NULL,
	"local_hash" text NOT NULL,
	CONSTRAINT "world_continuity_record_context_id_source_key_pk" PRIMARY KEY("context_id","source_key")
);
--> statement-breakpoint
CREATE TABLE "world_source_blob" (
	"hash" text PRIMARY KEY NOT NULL,
	"payload" jsonb NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_source_blob_hash" CHECK ("world_source_blob"."hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "world_source_blob_bytes" CHECK ("world_source_blob"."bytes" between 2 and 33554432)
);
--> statement-breakpoint
CREATE TABLE "world_source_record" (
	"release_id" text NOT NULL,
	"key" text NOT NULL,
	"table_name" text NOT NULL,
	"unit_key" text NOT NULL,
	"family" text NOT NULL,
	"source_key" jsonb NOT NULL,
	"hash" text NOT NULL,
	"dependencies" jsonb NOT NULL,
	"reference_only" boolean DEFAULT false NOT NULL,
	CONSTRAINT "world_source_record_release_id_key_pk" PRIMARY KEY("release_id","key")
);
--> statement-breakpoint
CREATE TABLE "world_source_release" (
	"id" text PRIMARY KEY NOT NULL,
	"world_id" text NOT NULL,
	"timeline_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"request_id" text NOT NULL,
	"input_hash" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"timeline_name" text NOT NULL,
	"scope" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"content_hash" text NOT NULL,
	"record_count" integer NOT NULL,
	"bytes" integer NOT NULL,
	"counts" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_source_request" UNIQUE("actor_id","request_id"),
	CONSTRAINT "world_source_identity" UNIQUE("world_id","id"),
	CONSTRAINT "world_source_scope" CHECK ("world_source_release"."scope" in ('ordinary','protected')),
	CONSTRAINT "world_source_hashes" CHECK ("world_source_release"."content_hash" ~ '^[a-f0-9]{64}$' and "world_source_release"."input_hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "world_source_limits" CHECK ("world_source_release"."record_count" between 0 and 20000 and "world_source_release"."bytes" between 0 and 33554432)
);
--> statement-breakpoint
ALTER TABLE "world_campaign_continuity" ADD CONSTRAINT "world_campaign_continuity_context_id_world_campaign_context_id_fk" FOREIGN KEY ("context_id") REFERENCES "public"."world_campaign_context"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_campaign_continuity" ADD CONSTRAINT "world_campaign_continuity_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_campaign_continuity" ADD CONSTRAINT "world_campaign_continuity_release_id_world_source_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."world_source_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_operation" ADD CONSTRAINT "world_continuity_operation_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_operation" ADD CONSTRAINT "world_continuity_operation_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_operation" ADD CONSTRAINT "world_continuity_operation_context_id_world_campaign_context_id_fk" FOREIGN KEY ("context_id") REFERENCES "public"."world_campaign_context"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_preview" ADD CONSTRAINT "world_continuity_preview_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_preview" ADD CONSTRAINT "world_continuity_preview_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_preview" ADD CONSTRAINT "world_continuity_preview_release_id_world_source_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."world_source_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_record" ADD CONSTRAINT "world_continuity_record_context_id_world_campaign_continuity_context_id_fk" FOREIGN KEY ("context_id") REFERENCES "public"."world_campaign_continuity"("context_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_record" ADD CONSTRAINT "world_continuity_record_release_id_world_source_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."world_source_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_continuity_record" ADD CONSTRAINT "world_continuity_record_source_hash_world_source_blob_hash_fk" FOREIGN KEY ("source_hash") REFERENCES "public"."world_source_blob"("hash") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_source_record" ADD CONSTRAINT "world_source_record_release_id_world_source_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."world_source_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_source_record" ADD CONSTRAINT "world_source_record_hash_world_source_blob_hash_fk" FOREIGN KEY ("hash") REFERENCES "public"."world_source_blob"("hash") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_source_release" ADD CONSTRAINT "world_source_release_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_source_release" ADD CONSTRAINT "world_source_release_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_source_release" ADD CONSTRAINT "world_source_release_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_source_release" ADD CONSTRAINT "world_source_timeline_fk" FOREIGN KEY ("timeline_id","world_id") REFERENCES "public"."world_timeline"("id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "world_continuity_audit" ON "world_continuity_operation" USING btree ("context_id","created_at","id");--> statement-breakpoint
CREATE INDEX "world_continuity_preview_actor" ON "world_continuity_preview" USING btree ("actor_id","created_at");--> statement-breakpoint
CREATE INDEX "world_continuity_units" ON "world_continuity_record" USING btree ("context_id","unit_key");--> statement-breakpoint
CREATE INDEX "world_source_units" ON "world_source_record" USING btree ("release_id","unit_key","key");--> statement-breakpoint
CREATE INDEX "world_source_discovery" ON "world_source_release" USING btree ("world_id","timeline_id","published","scope","created_at","id");
--> statement-breakpoint
CREATE FUNCTION world_source_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Source baselines, previews and continuity operation receipts are append-only; preserve the accepted history.';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER world_source_blob_immutable BEFORE UPDATE OR DELETE ON world_source_blob FOR EACH ROW EXECUTE FUNCTION world_source_immutable();
--> statement-breakpoint
CREATE TRIGGER world_source_release_immutable BEFORE UPDATE OR DELETE ON world_source_release FOR EACH ROW EXECUTE FUNCTION world_source_immutable();
--> statement-breakpoint
CREATE TRIGGER world_source_record_immutable BEFORE UPDATE OR DELETE ON world_source_record FOR EACH ROW EXECUTE FUNCTION world_source_immutable();
--> statement-breakpoint
CREATE TRIGGER world_continuity_preview_immutable BEFORE UPDATE OR DELETE ON world_continuity_preview FOR EACH ROW EXECUTE FUNCTION world_source_immutable();
--> statement-breakpoint
CREATE TRIGGER world_continuity_operation_immutable BEFORE UPDATE OR DELETE ON world_continuity_operation FOR EACH ROW EXECUTE FUNCTION world_source_immutable();
--> statement-breakpoint
CREATE FUNCTION world_campaign_context_available(target_context_id text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT exists(
   select 1 from world_campaign_context c join campaign p on p.id=c.campaign_id
   join world w on w.id=c.world_id join world_timeline t on t.id=c.timeline_id and t.world_id=w.id
   left join world_campaign_continuity x on x.context_id=c.id left join world local_world on local_world.id=x.world_id
   where c.id=$1 and c.removed_at is null and p.archived_at is null and p.created_by_user_id=c.creator_id
     and ((x.context_id is null and w.owner_id=c.creator_id and w.archived_at is null and t.archived_at is null)
       or (x.context_id is not null and local_world.owner_id=c.creator_id and local_world.archived_at is null))
 );
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION world_campaign_context_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Remove associations without deleting retained context history'; END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.id<>OLD.id OR NEW.world_id<>OLD.world_id OR NEW.campaign_id<>OLD.campaign_id OR NEW.timeline_id<>OLD.timeline_id OR NEW.creator_id<>OLD.creator_id OR NEW.created_at<>OLD.created_at THEN RAISE EXCEPTION 'Association identity is immutable'; END IF;
    IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Association revision must advance exactly once'; END IF;
    IF OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL AND EXISTS(select 1 from world_campaign_home where context_id=OLD.id) THEN RAISE EXCEPTION 'Explicitly clear or replace the home before removing its association'; END IF;
  END IF;
  IF TG_OP='INSERT' THEN
    IF NOT EXISTS(
      select 1 from world w join campaign c on c.id=NEW.campaign_id join world_timeline t on t.id=NEW.timeline_id and t.world_id=w.id
      where w.id=NEW.world_id and c.created_by_user_id=NEW.creator_id and w.archived_at is null and c.archived_at is null and t.archived_at is null
        and exists(select 1 from user_role ur where ur.user_id=NEW.creator_id and ur.role in ('god','admin'))
        and (w.owner_id=NEW.creator_id or coalesce((select (a.after_state->>'isCanon')::boolean from world_access_audit a where a.world_id=w.id and a.action='world-canon' and a.outcome='accepted' order by (a.after_state->>'revision')::integer desc limit 1),false)
          or exists(select 1 from world_usage_grant g where g.world_id=w.id and g.recipient_id=NEW.creator_id and g.state='active'))
    ) THEN RAISE EXCEPTION 'An active owned Campaign, same-World timeline and independent World usage entitlement are required'; END IF;
  ELSIF OLD.removed_at IS NOT NULL AND NEW.removed_at IS NULL THEN
    IF EXISTS(select 1 from world_campaign_continuity where context_id=NEW.id) THEN
      IF NOT EXISTS(select 1 from campaign c join world_campaign_continuity x on x.context_id=NEW.id join world w on w.id=x.world_id where c.id=NEW.campaign_id and c.created_by_user_id=NEW.creator_id and c.archived_at is null and w.owner_id=NEW.creator_id and w.archived_at is null) THEN RAISE EXCEPTION 'Restore the owned Campaign and its independent World before restoring this context'; END IF;
    ELSE
      IF NOT EXISTS(select 1 from world w join campaign c on c.id=NEW.campaign_id join world_timeline t on t.id=NEW.timeline_id and t.world_id=w.id where w.id=NEW.world_id and w.owner_id=NEW.creator_id and c.created_by_user_id=NEW.creator_id and w.archived_at is null and c.archived_at is null and t.archived_at is null) THEN RAISE EXCEPTION 'An active same-owner legacy context is required'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION world_campaign_pointer_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE context_row world_campaign_context;
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Clear authoring designations without deleting their revision history'; END IF;
  IF TG_OP='UPDATE' AND NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Context designation revision must advance exactly once'; END IF;
  IF TG_OP='UPDATE' THEN
    IF TG_TABLE_NAME='world_campaign_home' THEN
      IF NEW.campaign_id<>OLD.campaign_id THEN RAISE EXCEPTION 'Home Campaign identity is immutable'; END IF;
    ELSE
      IF NEW.user_id<>OLD.user_id THEN RAISE EXCEPTION 'Authoring creator identity is immutable'; END IF;
    END IF;
  END IF;
  IF NEW.context_id IS NOT NULL THEN
    SELECT * INTO context_row FROM world_campaign_context WHERE id=NEW.context_id;
    IF NOT FOUND OR context_row.removed_at IS NOT NULL THEN RAISE EXCEPTION 'Choose an available association'; END IF;
    IF TG_TABLE_NAME='world_campaign_home' THEN
      IF context_row.campaign_id<>NEW.campaign_id THEN RAISE EXCEPTION 'Home must belong to this Campaign'; END IF;
    ELSE
      IF context_row.creator_id<>NEW.user_id THEN RAISE EXCEPTION 'Authoring selection must belong to this creator'; END IF;
    END IF;
    IF NOT world_campaign_context_available(NEW.context_id) THEN RAISE EXCEPTION 'Choose an active authorized context'; END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION world_continuity_initialization_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS(
    select 1 from world_campaign_continuity x join world_source_release r on r.id=x.release_id join world w on w.id=NEW.world_id
    join world local_world on local_world.id=x.world_id join campaign c on c.id=NEW.campaign_id
    where x.context_id=NEW.id and r.world_id=NEW.world_id and r.timeline_id=NEW.timeline_id
      and x.world_id<>NEW.world_id and local_world.owner_id=NEW.creator_id and c.created_by_user_id=NEW.creator_id
      and (w.owner_id=NEW.creator_id or r.published and (
        r.scope='ordinary' and coalesce((select (a.after_state->>'isCanon')::boolean from world_access_audit a where a.world_id=w.id and a.action='world-canon' and a.outcome='accepted' order by (a.after_state->>'revision')::integer desc limit 1),false)
        or exists(select 1 from world_usage_grant g where g.world_id=w.id and g.recipient_id=NEW.creator_id and g.state='active' and (r.scope='ordinary' or g.protected_content) and (g.release_ids='[]'::jsonb or g.release_ids ? r.id))))
      and not exists(select 1 from world_source_record sr where sr.release_id=r.id and not exists(select 1 from world_continuity_record cr where cr.context_id=x.context_id and cr.release_id=r.id and cr.source_key=sr.key and cr.source_hash=sr.hash))
  ) THEN RAISE EXCEPTION 'A complete, entitled, independently initialized World is required; bare associations cannot bypass inheritance'; END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER world_continuity_initialization_complete AFTER INSERT ON world_campaign_context DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION world_continuity_initialization_guard();
--> statement-breakpoint
ALTER TABLE world_continuity_record ADD CONSTRAINT world_continuity_record_local_hash_world_source_blob_hash_fk FOREIGN KEY(local_hash) REFERENCES world_source_blob(hash) ON DELETE RESTRICT;
