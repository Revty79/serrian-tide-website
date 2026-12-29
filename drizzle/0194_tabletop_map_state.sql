CREATE TABLE "tabletop_map_state" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"session_id" integer,
	"subject" text NOT NULL,
	"revision" integer NOT NULL,
	"details" jsonb NOT NULL,
	CONSTRAINT "map_state_valid" CHECK ("tabletop_map_state"."revision">0 and length("tabletop_map_state"."subject") between 1 and 200 and jsonb_typeof("tabletop_map_state"."details")='object'
    and (("tabletop_map_state"."session_id" is null and "tabletop_map_state"."subject" like 'publication:%') or
      ("tabletop_map_state"."session_id" is not null and "tabletop_map_state"."subject" like 'scene:%')))
);
--> statement-breakpoint
ALTER TABLE "tabletop_map_state" ADD CONSTRAINT "tabletop_map_state_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_map_state" ADD CONSTRAINT "tabletop_map_state_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_map_state" ADD CONSTRAINT "map_state_session_fk" FOREIGN KEY ("session_id","campaign_id") REFERENCES "public"."campaign_session"("id","campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "map_state_subject" ON "tabletop_map_state" USING btree ("campaign_id","subject");--> statement-breakpoint
CREATE INDEX "map_state_session" ON "tabletop_map_state" USING btree ("session_id","actor");
