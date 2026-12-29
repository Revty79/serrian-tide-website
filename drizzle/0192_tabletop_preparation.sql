CREATE TABLE "campaign_invitation" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"recipient" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_invitation_valid" CHECK ("campaign_invitation"."status" in ('pending','accepted','declined','revoked') and "campaign_invitation"."revision">0)
);
--> statement-breakpoint
CREATE TABLE "session_chat_message" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"session_id" integer NOT NULL,
	"scene_id" integer NOT NULL,
	"character_id" integer,
	"author_name" text NOT NULL,
	"speaker" text NOT NULL,
	"kind" text NOT NULL,
	"content" text NOT NULL,
	"audience" jsonb NOT NULL,
	CONSTRAINT "session_chat_valid" CHECK ("session_chat_message"."kind" in ('player','npc','narration','god') and length("session_chat_message"."content") between 1 and 1000 and jsonb_typeof("session_chat_message"."audience")='array')
);
--> statement-breakpoint
CREATE TABLE "tabletop_award_supplement" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"session_id" integer NOT NULL,
	"character_id" integer NOT NULL,
	"reason" text NOT NULL,
	"experience" integer NOT NULL,
	"fame" integer NOT NULL,
	"quintessence" integer NOT NULL,
	"fingerprint" text NOT NULL,
	CONSTRAINT "supplement_valid" CHECK (length("tabletop_award_supplement"."reason") between 1 and 1000 and "tabletop_award_supplement"."experience">=0 and "tabletop_award_supplement"."fame">=0 and "tabletop_award_supplement"."quintessence">=0 and greatest("tabletop_award_supplement"."experience","tabletop_award_supplement"."fame","tabletop_award_supplement"."quintessence")>0)
);
--> statement-breakpoint
CREATE TABLE "tabletop_moment" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"session_id" integer NOT NULL,
	"character_id" integer,
	"category" text NOT NULL,
	"caption" text NOT NULL,
	"anchor" text,
	"body" text DEFAULT '' NOT NULL,
	CONSTRAINT "moment_valid" CHECK (length("tabletop_moment"."caption") between 1 and 200 and length("tabletop_moment"."body")<=4000)
);
--> statement-breakpoint
CREATE TABLE "tabletop_preparation" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"session_id" integer,
	"scene_id" integer,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"artwork" text,
	"audience" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "prep_valid" CHECK ("tabletop_preparation"."kind" in ('opening','handout','note','reward','group','reinforcement') and ("tabletop_preparation"."session_id" is not null or ("tabletop_preparation"."kind"='note' and "tabletop_preparation"."scene_id" is null)) and ("tabletop_preparation"."kind"<>'opening' or "tabletop_preparation"."scene_id" is not null) and "tabletop_preparation"."revision">0 and length("tabletop_preparation"."title") between 1 and 150 and length("tabletop_preparation"."body")<=12000 and length("tabletop_preparation"."instructions")<=4000 and jsonb_typeof("tabletop_preparation"."audience")='array' and ("tabletop_preparation"."kind"='handout' or ("tabletop_preparation"."artwork" is null and "tabletop_preparation"."audience"='[]'::jsonb)) and length("tabletop_preparation"."artwork")<=1200000)
);
--> statement-breakpoint
CREATE TABLE "tabletop_receipt" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"request" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"result" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_invitation" ADD CONSTRAINT "campaign_invitation_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_invitation" ADD CONSTRAINT "campaign_invitation_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_invitation" ADD CONSTRAINT "campaign_invitation_recipient_user_id_fk" FOREIGN KEY ("recipient") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_chat_message" ADD CONSTRAINT "session_chat_message_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_chat_message" ADD CONSTRAINT "session_chat_message_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_chat_message" ADD CONSTRAINT "session_chat_message_character_id_campaign_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."campaign_character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_chat_message" ADD CONSTRAINT "session_chat_parent_fk" FOREIGN KEY ("scene_id","session_id","campaign_id") REFERENCES "public"."campaign_session_scene"("id","session_id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_award_supplement" ADD CONSTRAINT "tabletop_award_supplement_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_award_supplement" ADD CONSTRAINT "tabletop_award_supplement_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_award_supplement" ADD CONSTRAINT "tabletop_award_supplement_character_id_campaign_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."campaign_character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_award_supplement" ADD CONSTRAINT "supplement_session_fk" FOREIGN KEY ("session_id","campaign_id") REFERENCES "public"."campaign_session"("id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_moment" ADD CONSTRAINT "tabletop_moment_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_moment" ADD CONSTRAINT "tabletop_moment_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_moment" ADD CONSTRAINT "moment_session_fk" FOREIGN KEY ("session_id","campaign_id") REFERENCES "public"."campaign_session"("id","campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_preparation" ADD CONSTRAINT "tabletop_preparation_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_preparation" ADD CONSTRAINT "tabletop_preparation_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_preparation" ADD CONSTRAINT "prep_session_fk" FOREIGN KEY ("session_id","campaign_id") REFERENCES "public"."campaign_session"("id","campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_preparation" ADD CONSTRAINT "prep_scene_fk" FOREIGN KEY ("scene_id","session_id","campaign_id") REFERENCES "public"."campaign_session_scene"("id","session_id","campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_receipt" ADD CONSTRAINT "tabletop_receipt_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tabletop_receipt" ADD CONSTRAINT "tabletop_receipt_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_pending_invitation" ON "campaign_invitation" USING btree ("campaign_id","recipient") WHERE "campaign_invitation"."status"='pending';--> statement-breakpoint
CREATE INDEX "campaign_invitation_recipient" ON "campaign_invitation" USING btree ("recipient","status");--> statement-breakpoint
CREATE INDEX "session_chat_history" ON "session_chat_message" USING btree ("session_id","id");--> statement-breakpoint
CREATE INDEX "session_chat_rate" ON "session_chat_message" USING btree ("actor","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "supplement_once" ON "tabletop_award_supplement" USING btree ("session_id","character_id","fingerprint");--> statement-breakpoint
CREATE INDEX "moment_history" ON "tabletop_moment" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "prep_session_idx" ON "tabletop_preparation" USING btree ("campaign_id","session_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "prep_opening_scene" ON "tabletop_preparation" USING btree ("session_id") WHERE "tabletop_preparation"."kind"='opening';--> statement-breakpoint
CREATE UNIQUE INDEX "tabletop_receipt_once" ON "tabletop_receipt" USING btree ("actor","request");
