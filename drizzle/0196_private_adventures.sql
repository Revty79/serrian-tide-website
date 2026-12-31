CREATE TABLE "tabletop_adventure" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"revision" integer NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"title" text NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "adventure_valid" CHECK ("tabletop_adventure"."revision">0 and length("tabletop_adventure"."title") between 1 and 150)
);
--> statement-breakpoint
CREATE TABLE "tabletop_adventure_instance" (
	"request" uuid PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"session_id" integer NOT NULL,
	"adventure" uuid NOT NULL,
	"revision" integer NOT NULL,
	"playthrough" integer NOT NULL,
	"manifest" jsonb NOT NULL,
	"facts" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tabletop_adventure_instance_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "adventure_instance_valid" CHECK ("tabletop_adventure_instance"."playthrough">0 and "tabletop_adventure_instance"."version">0 and jsonb_typeof("tabletop_adventure_instance"."manifest")='object' and jsonb_typeof("tabletop_adventure_instance"."facts")='array')
);
--> statement-breakpoint
CREATE TABLE "tabletop_adventure_revision" (
	"adventure" uuid NOT NULL,
	"revision" integer NOT NULL,
	"document" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tabletop_adventure_revision_adventure_revision_pk" PRIMARY KEY("adventure","revision"),
	CONSTRAINT "adventure_revision_valid" CHECK ("tabletop_adventure_revision"."revision">0 and jsonb_typeof("tabletop_adventure_revision"."document")='object')
);
--> statement-breakpoint
ALTER TABLE "tabletop_adventure" ADD CONSTRAINT "tabletop_adventure_owner_user_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_adventure_instance" ADD CONSTRAINT "adventure_source_fk" FOREIGN KEY ("adventure","revision") REFERENCES "public"."tabletop_adventure_revision"("adventure","revision") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_adventure_instance" ADD CONSTRAINT "adventure_session_fk" FOREIGN KEY ("session_id","campaign_id") REFERENCES "public"."campaign_session"("id","campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_adventure_revision" ADD CONSTRAINT "tabletop_adventure_revision_adventure_tabletop_adventure_id_fk" FOREIGN KEY ("adventure") REFERENCES "public"."tabletop_adventure"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adventure_library" ON "tabletop_adventure" USING btree ("owner","archived","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "adventure_playthrough" ON "tabletop_adventure_instance" USING btree ("campaign_id","adventure","playthrough");
--> statement-breakpoint
CREATE FUNCTION preserve_adventure_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Adventure revisions are immutable';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER adventure_revision_immutable BEFORE UPDATE OR DELETE ON tabletop_adventure_revision
FOR EACH ROW EXECUTE FUNCTION preserve_adventure_revision();
