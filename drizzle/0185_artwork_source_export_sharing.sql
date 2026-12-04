ALTER TABLE "artwork_grant" DROP CONSTRAINT "artwork_grant_access";--> statement-breakpoint
ALTER TABLE "artwork_grant" ADD CONSTRAINT "artwork_grant_access" CHECK ("artwork_grant"."revision">0 and "artwork_grant"."access" in ('view','use','use-and-export','revoked'));
--> statement-breakpoint
-- Register the additive Pass 5 artwork versions. Earlier versions stay byte exact.
INSERT INTO atlas_pixel_bundled_artwork(asset_id,version,columns,rows,images) VALUES
 ('8998cf56-74db-4266-aebc-19ca25789ac0', 1, 4, 4, '{"32":{"sha256":"c16860e1ad1793837a2f376e3bce8fe20da0b31f99c92fe186c37bf7e8b7faf8","bytes":19679},"64":{"sha256":"942e0d36062ce164abae11cd39b16c6241d2c4bdeed3b1995f2e5ee9ffa9153a","bytes":68846},"128":{"sha256":"8abb5dcf97c7f0ad330296ee77cfd51a07c88472a443f36814a6baa50973f066","bytes":254222}}'),
 ('91836573-6a4e-4913-ac5b-ac864631b20b', 1, 4, 4, '{"32":{"sha256":"9825e1cf90bec408336580b9e038dd4950944000c14c3f20115cce8a25d98f85","bytes":2566},"64":{"sha256":"8c795116f55aeeed30fbdf7d926633eeef0e75a69b6cfa81487a7403ee3a67b3","bytes":10298},"128":{"sha256":"072c7bd14cb7dbc87733cc1902286b065da0ec97a3c23da346303d8a07cfbdc4","bytes":18541}}'),
 ('1cc3a4c7-08f5-43de-a9e9-9fab71b80eea', 1, 4, 4, '{"32":{"sha256":"c2f62910a8e9dffb4dc6dd92c038b447211cc17166a792b1549c423b9462362e","bytes":26571},"64":{"sha256":"7637789d90fd61440092c014f37abad6064bb13667a078d106a04195f7f166c4","bytes":94059},"128":{"sha256":"19cedbeae491d323962c2f44d310a674afcf44bda5b306d128f1cad5e7d38ea8","bytes":349134}}'),
 ('b807c39c-5a68-492a-ade0-c8097a27c1fc', 1, 4, 4, '{"32":{"sha256":"10a497e14c37179c8af89dfa781b87183c3f83f30ff2b560cda0861e23d56fe4","bytes":879},"64":{"sha256":"fb107ad5423ccfda43122cf04fbb72a3a289c0486259f14e4d229403efefbe50","bytes":2597},"128":{"sha256":"fdeed30c81449e6578aff0c59e36d7aef0693b6612d371c96457a99d7b397a6d","bytes":5143}}');
--> statement-breakpoint
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM atlas_asset a JOIN atlas_pixel_bundled_artwork b ON b.asset_id=a.id) THEN
  RAISE EXCEPTION 'A private artwork ID conflicts with the reviewed built-in namespace';
 END IF;
END $$;
