CREATE TABLE "world_usage_change" (
	"id" text PRIMARY KEY NOT NULL,
	"world_id" text NOT NULL,
	"grant_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"request_id" text NOT NULL,
	"input_hash" text NOT NULL,
	"note" text NOT NULL,
	"before_state" jsonb,
	"after_state" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_usage_request" UNIQUE("world_id","actor_id","request_id"),
	CONSTRAINT "world_usage_hash" CHECK ("world_usage_change"."input_hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "world_usage_note" CHECK (length("world_usage_change"."note") between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "world_usage_grant" (
	"id" text PRIMARY KEY NOT NULL,
	"world_id" text NOT NULL,
	"recipient_id" text NOT NULL,
	"issuer_id" text NOT NULL,
	"source" text DEFAULT 'manual-owner' NOT NULL,
	"release_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"protected_content" boolean DEFAULT false NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_usage_recipient" UNIQUE("world_id","recipient_id"),
	CONSTRAINT "world_usage_identity" UNIQUE("world_id","id"),
	CONSTRAINT "world_usage_source" CHECK ("world_usage_grant"."source"='manual-owner'),
	CONSTRAINT "world_usage_state" CHECK ("world_usage_grant"."state" in ('active','revoked')),
	CONSTRAINT "world_usage_revision" CHECK ("world_usage_grant"."revision">0),
	CONSTRAINT "world_usage_distinct" CHECK ("world_usage_grant"."recipient_id"<>"world_usage_grant"."issuer_id"),
	CONSTRAINT "world_usage_releases" CHECK (jsonb_typeof("world_usage_grant"."release_ids")='array' and jsonb_array_length("world_usage_grant"."release_ids")<=200)
);
--> statement-breakpoint
ALTER TABLE "world_usage_change" ADD CONSTRAINT "world_usage_change_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_usage_change" ADD CONSTRAINT "world_usage_change_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_usage_change" ADD CONSTRAINT "world_usage_change_grant_fk" FOREIGN KEY ("world_id","grant_id") REFERENCES "public"."world_usage_grant"("world_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_usage_grant" ADD CONSTRAINT "world_usage_grant_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_usage_grant" ADD CONSTRAINT "world_usage_grant_recipient_id_user_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_usage_grant" ADD CONSTRAINT "world_usage_grant_issuer_id_user_id_fk" FOREIGN KEY ("issuer_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_usage_grant" ADD CONSTRAINT "world_usage_owner_fk" FOREIGN KEY ("world_id","issuer_id") REFERENCES "public"."world"("id","owner_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "world_usage_history" ON "world_usage_change" USING btree ("world_id","created_at","id");--> statement-breakpoint
CREATE INDEX "world_usage_inbox" ON "world_usage_grant" USING btree ("recipient_id","state","world_id");
--> statement-breakpoint
CREATE FUNCTION world_usage_audit_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'World usage decisions are append-only; append a new decision instead.';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER world_usage_change_immutable BEFORE UPDATE OR DELETE ON world_usage_change
FOR EACH ROW EXECUTE FUNCTION world_usage_audit_immutable();
