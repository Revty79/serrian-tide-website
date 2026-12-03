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
	"stage" jsonb,
	"result" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "artwork_operation_bounds" CHECK ("artwork_operation"."input_hash" ~ '^[a-f0-9]{64}$' and ("artwork_operation"."stage" is null or octet_length("artwork_operation"."stage"::text)<=4194304))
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
