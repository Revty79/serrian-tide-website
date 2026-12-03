CREATE TABLE "artwork_collection" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"official" boolean NOT NULL,
	"revision" integer NOT NULL,
	"head_version" integer NOT NULL,
	"published_version" integer,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "artwork_collection_versions" CHECK ("artwork_collection"."revision">0 and "artwork_collection"."head_version">0 and ("artwork_collection"."published_version" is null or "artwork_collection"."published_version" between 1 and "artwork_collection"."head_version"))
);

--> statement-breakpoint
CREATE TABLE "artwork_collection_asset" (
	"collection_id" text NOT NULL,
	"collection_version" integer NOT NULL,
	"asset_id" text NOT NULL,
	"asset_version" integer NOT NULL,
	CONSTRAINT "artwork_collection_asset_collection_id_collection_version_asset_id_pk" PRIMARY KEY("collection_id","collection_version","asset_id")
);

--> statement-breakpoint
CREATE TABLE "artwork_collection_version" (
	"collection_id" text NOT NULL,
	"version" integer NOT NULL,
	"author_id" text NOT NULL,
	"manifest" jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "artwork_collection_version_collection_id_version_pk" PRIMARY KEY("collection_id","version"),
	CONSTRAINT "artwork_collection_version_bounds" CHECK ("artwork_collection_version"."version">0 and "artwork_collection_version"."content_hash" ~ '^[a-f0-9]{64}$' and octet_length("artwork_collection_version"."manifest"::text)<=2097152)
);

--> statement-breakpoint
CREATE TABLE "artwork_grant" (
	"collection_id" text NOT NULL,
	"version" integer NOT NULL,
	"recipient_id" text NOT NULL,
	"issuer_id" text NOT NULL,
	"revision" integer NOT NULL,
	"access" text NOT NULL,
	CONSTRAINT "artwork_grant_collection_id_version_recipient_id_pk" PRIMARY KEY("collection_id","version","recipient_id"),
	CONSTRAINT "artwork_grant_access" CHECK ("artwork_grant"."revision">0 and "artwork_grant"."access" in ('view','use','revoked'))
);

--> statement-breakpoint
CREATE TABLE "artwork_license_review" (
	"asset_id" text NOT NULL,
	"version" integer NOT NULL,
	"source_id" text NOT NULL,
	"review_revision" integer NOT NULL,
	"original_hash" text NOT NULL,
	"license" jsonb NOT NULL,
	CONSTRAINT "artwork_license_review_asset_id_version_review_revision_pk" PRIMARY KEY("asset_id","version","review_revision"),
	CONSTRAINT "artwork_license_review_hash" CHECK ("artwork_license_review"."original_hash" ~ '^[a-f0-9]{64}$')
);

--> statement-breakpoint
CREATE TABLE "artwork_operation" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"input_hash" text NOT NULL,
	"reserved_bytes" integer DEFAULT 0 NOT NULL,
	"stage" jsonb,
	"result" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "artwork_operation_bounds" CHECK ("artwork_operation"."input_hash" ~ '^[a-f0-9]{64}$' and "artwork_operation"."reserved_bytes" between 0 and 268435456 and ("artwork_operation"."stage" is null or octet_length("artwork_operation"."stage"::text)<=4194304))
);

--> statement-breakpoint
CREATE TABLE "artwork_publication" (
	"collection_id" text NOT NULL,
	"version" integer NOT NULL,
	"request_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "artwork_publication_collection_id_version_pk" PRIMARY KEY("collection_id","version")
);

--> statement-breakpoint
ALTER TABLE "artwork_collection" ADD CONSTRAINT "artwork_collection_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_collection_asset" ADD CONSTRAINT "artwork_collection_asset_collection_id_collection_version_artwork_collection_version_collection_id_version_fk" FOREIGN KEY ("collection_id","collection_version") REFERENCES "public"."artwork_collection_version"("collection_id","version") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_collection_asset" ADD CONSTRAINT "artwork_collection_asset_asset_id_asset_version_atlas_asset_version_asset_id_version_fk" FOREIGN KEY ("asset_id","asset_version") REFERENCES "public"."atlas_asset_version"("asset_id","version") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_collection_version" ADD CONSTRAINT "artwork_collection_version_collection_id_artwork_collection_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."artwork_collection"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_collection_version" ADD CONSTRAINT "artwork_collection_version_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_grant" ADD CONSTRAINT "artwork_grant_recipient_id_user_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_grant" ADD CONSTRAINT "artwork_grant_issuer_id_user_id_fk" FOREIGN KEY ("issuer_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_grant" ADD CONSTRAINT "artwork_grant_collection_id_version_artwork_collection_version_collection_id_version_fk" FOREIGN KEY ("collection_id","version") REFERENCES "public"."artwork_collection_version"("collection_id","version") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_license_review" ADD CONSTRAINT "artwork_license_review_asset_id_version_atlas_asset_version_asset_id_version_fk" FOREIGN KEY ("asset_id","version") REFERENCES "public"."atlas_asset_version"("asset_id","version") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_license_review" ADD CONSTRAINT "artwork_license_review_source_id_review_revision_atlas_source_review_source_id_revision_fk" FOREIGN KEY ("source_id","review_revision") REFERENCES "public"."atlas_source_review"("source_id","revision") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_operation" ADD CONSTRAINT "artwork_operation_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "artwork_publication" ADD CONSTRAINT "artwork_publication_collection_id_version_artwork_collection_version_collection_id_version_fk" FOREIGN KEY ("collection_id","version") REFERENCES "public"."artwork_collection_version"("collection_id","version") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "artwork_collection_owner_idx" ON "artwork_collection" USING btree ("owner_id");
--> statement-breakpoint
CREATE INDEX "artwork_collection_asset_version_idx" ON "artwork_collection_asset" USING btree ("asset_id","asset_version");
--> statement-breakpoint
CREATE INDEX "artwork_operation_actor_idx" ON "artwork_operation" USING btree ("actor_id");

--> statement-breakpoint
CREATE FUNCTION guard_artwork_library_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Artwork collection history, membership, publication and license receipts are immutable'; END $$;
CREATE TRIGGER artwork_collection_version_immutable BEFORE UPDATE OR DELETE ON artwork_collection_version FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
CREATE TRIGGER artwork_collection_asset_immutable BEFORE UPDATE OR DELETE ON artwork_collection_asset FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
CREATE TRIGGER artwork_publication_immutable BEFORE UPDATE OR DELETE ON artwork_publication FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
CREATE TRIGGER artwork_license_review_immutable BEFORE UPDATE OR DELETE ON artwork_license_review FOR EACH ROW EXECUTE FUNCTION guard_artwork_library_immutable();
--> statement-breakpoint
CREATE FUNCTION guard_artwork_collection_head() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Archive artwork collections; preserve historical versions'; END IF;
 IF ROW(NEW.id,NEW.owner_id,NEW.official,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.official,OLD.created_at) OR NEW.revision<>OLD.revision+1 OR NEW.head_version<OLD.head_version THEN RAISE EXCEPTION 'Artwork identity is immutable and revisions advance exactly once'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER artwork_collection_head_guard BEFORE UPDATE OR DELETE ON artwork_collection FOR EACH ROW EXECUTE FUNCTION guard_artwork_collection_head();
CREATE FUNCTION check_artwork_collection_heads() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c artwork_collection; m jsonb;
BEGIN
 SELECT * INTO c FROM artwork_collection WHERE id=NEW.id;
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=c.id AND version=c.head_version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR (m->>'version')::integer IS DISTINCT FROM 1 OR m->'collection'->>'id' IS DISTINCT FROM c.id OR (m->'collection'->>'version')::integer IS DISTINCT FROM c.head_version OR jsonb_array_length(m->'assets') NOT BETWEEN 1 AND 64 THEN RAISE EXCEPTION 'Artwork head requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=c.id AND collection_version=c.head_version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=c.id AND u.collection_version=c.head_version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Artwork collection membership must match every exact asset version'; END IF;
 IF c.published_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM artwork_publication WHERE collection_id=c.id AND version=c.published_version) THEN RAISE EXCEPTION 'Publication requires an exact immutable receipt'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER artwork_collection_complete AFTER INSERT OR UPDATE ON artwork_collection DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_artwork_collection_heads();
CREATE FUNCTION check_artwork_collection_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m jsonb;
BEGIN
 SELECT manifest INTO m FROM artwork_collection_version WHERE collection_id=NEW.collection_id AND version=NEW.version;
 IF m IS NULL OR m->>'format' IS DISTINCT FROM 'serrian-artwork-package' OR (m->>'version')::integer IS DISTINCT FROM 1 OR m->'collection'->>'id' IS DISTINCT FROM NEW.collection_id OR (m->'collection'->>'version')::integer IS DISTINCT FROM NEW.version OR jsonb_array_length(m->'assets') NOT BETWEEN 1 AND 64 THEN RAISE EXCEPTION 'Every artwork version requires its complete immutable package manifest'; END IF;
 IF (SELECT count(*) FROM artwork_collection_asset WHERE collection_id=NEW.collection_id AND collection_version=NEW.version)<>jsonb_array_length(m->'assets') OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'assets') a LEFT JOIN artwork_collection_asset u ON u.collection_id=NEW.collection_id AND u.collection_version=NEW.version AND u.asset_id=a->>'id' AND u.asset_version=(a->>'version')::integer LEFT JOIN atlas_pixel_artwork p ON p.asset_id=u.asset_id AND p.version=u.asset_version WHERE p.asset_id IS NULL OR p.manifest<>a) THEN RAISE EXCEPTION 'Every artwork version requires exact complete asset membership'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER artwork_version_complete AFTER INSERT ON artwork_collection_version DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_artwork_collection_version();
--> statement-breakpoint
CREATE FUNCTION guard_artwork_operation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Artwork operation receipts are retained'; END IF;
 IF ROW(NEW.id,NEW.actor_id,NEW.input_hash,NEW.reserved_bytes,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.actor_id,OLD.input_hash,OLD.reserved_bytes,OLD.created_at) OR OLD.result IS NOT NULL OR NOT ((OLD.stage IS NULL AND NEW.stage IS NOT NULL AND NEW.result IS NULL) OR (NEW.stage IS NOT DISTINCT FROM OLD.stage AND NEW.result IS NOT NULL)) THEN RAISE EXCEPTION 'Artwork requests retain their exact original details and finish once'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER artwork_operation_guard BEFORE UPDATE OR DELETE ON artwork_operation FOR EACH ROW EXECUTE FUNCTION guard_artwork_operation();
