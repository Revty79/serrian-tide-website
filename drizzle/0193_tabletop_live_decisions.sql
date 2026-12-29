CREATE TABLE "tabletop_live_decision" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"session_id" integer NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"revision" integer NOT NULL,
	"details" jsonb NOT NULL,
	CONSTRAINT "live_decision_valid" CHECK ("tabletop_live_decision"."kind" in ('pause','physical','submission','review','audience') and "tabletop_live_decision"."revision">0
    and length("tabletop_live_decision"."subject") between 1 and 200 and jsonb_typeof("tabletop_live_decision"."details")='object')
);
--> statement-breakpoint
ALTER TABLE "tabletop_live_decision" ADD CONSTRAINT "tabletop_live_decision_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_live_decision" ADD CONSTRAINT "tabletop_live_decision_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_live_decision" ADD CONSTRAINT "live_decision_session_fk" FOREIGN KEY ("session_id","campaign_id") REFERENCES "public"."campaign_session"("id","campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "live_decision_revision" ON "tabletop_live_decision" USING btree ("session_id","kind","subject","revision");--> statement-breakpoint
CREATE INDEX "live_decision_actor" ON "tabletop_live_decision" USING btree ("session_id","actor","kind");
