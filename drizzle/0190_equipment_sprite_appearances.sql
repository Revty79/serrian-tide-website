ALTER TABLE "sprite_appearance_target" DROP CONSTRAINT "sprite_target_valid";--> statement-breakpoint
ALTER TABLE "sprite_appearance_target" ADD COLUMN "item_id" integer;--> statement-breakpoint
ALTER TABLE "sprite_appearance_target" ADD CONSTRAINT "sprite_appearance_target_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprite_appearance_target" ADD CONSTRAINT "sprite_target_item_uq" UNIQUE("item_id");--> statement-breakpoint
ALTER TABLE "sprite_appearance_target" ADD CONSTRAINT "sprite_target_valid" CHECK (num_nonnulls("sprite_appearance_target"."race_id", "sprite_appearance_target"."character_id", "sprite_appearance_target"."creature_id", "sprite_appearance_target"."item_id") = 1 AND "sprite_appearance_target"."revision" > 0);
