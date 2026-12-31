CREATE TABLE "campaign_fate_policy" (
	"campaign_id" integer PRIMARY KEY NOT NULL,
	"policy" text NOT NULL,
	CONSTRAINT "campaign_fate_policy_valid" CHECK ("campaign_fate_policy"."policy" in ('full','half-up','half-down'))
);
--> statement-breakpoint
CREATE TABLE "character_fate_roll" (
	"character_id" integer PRIMARY KEY NOT NULL,
	"policy" text NOT NULL,
	"face" integer NOT NULL,
	"award" integer NOT NULL,
	"rolled_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "character_fate_roll_valid" CHECK ("character_fate_roll"."face" between 1 and 10 and
  (("character_fate_roll"."policy" = 'full' and "character_fate_roll"."award" = "character_fate_roll"."face") or
   ("character_fate_roll"."policy" = 'half-up' and "character_fate_roll"."award" = ("character_fate_roll"."face" + 1) / 2) or
   ("character_fate_roll"."policy" = 'half-down' and "character_fate_roll"."award" = "character_fate_roll"."face" / 2)))
);
--> statement-breakpoint
CREATE TABLE "item_armor_layer" (
	"item_id" integer PRIMARY KEY NOT NULL,
	"layer" text NOT NULL,
	CONSTRAINT "item_armor_layer_valid" CHECK (length(btrim("item_armor_layer"."layer")) between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "campaign_fate_policy" ADD CONSTRAINT "campaign_fate_policy_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_fate_roll" ADD CONSTRAINT "character_fate_roll_character_id_campaign_character_profile_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."campaign_character_profile"("character_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_armor_layer" ADD CONSTRAINT "item_armor_layer_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;
