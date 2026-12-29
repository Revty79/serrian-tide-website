CREATE TABLE "campaign_creature" (
	"campaign_id" integer NOT NULL,
	"creature_id" integer NOT NULL,
	CONSTRAINT "campaign_creature_campaign_id_creature_id_pk" PRIMARY KEY("campaign_id","creature_id")
);
--> statement-breakpoint
CREATE TABLE "campaign_creature_selection" (
	"campaign_id" integer PRIMARY KEY NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "campaign_creature_selection_revision" CHECK ("campaign_creature_selection"."revision" > 0)
);
--> statement-breakpoint
ALTER TABLE "campaign_creature" ADD CONSTRAINT "campaign_creature_selection_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign_creature_selection"("campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_creature" ADD CONSTRAINT "campaign_creature_creature_id_creatures_id_fk" FOREIGN KEY ("creature_id") REFERENCES "public"."creatures"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_creature_selection" ADD CONSTRAINT "campaign_creature_selection_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_creature_definition_idx" ON "campaign_creature" USING btree ("creature_id","campaign_id");
--> statement-breakpoint
-- Freeze each existing Campaign's effective creator catalog, including empty
-- ones. No master definitions, NPCs, participants or old tables are changed.
INSERT INTO campaign_creature_selection (campaign_id)
SELECT id FROM campaign ORDER BY id;
--> statement-breakpoint
INSERT INTO campaign_creature (campaign_id, creature_id)
SELECT a.id,c.id FROM campaign a JOIN creatures c
  ON c.is_system_canon OR c.created_by_user_id = a.created_by_user_id
WHERE c.archived_at IS NULL ORDER BY a.id,c.id;
