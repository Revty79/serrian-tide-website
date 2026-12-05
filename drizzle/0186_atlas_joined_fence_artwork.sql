-- Add a new immutable built-in collection. Prior artwork versions remain exact.
INSERT INTO atlas_pixel_bundled_artwork(asset_id,version,columns,rows,images) VALUES
 ('a788e131-150e-4b15-ae6b-583b73168d1a', 1, 4, 4, '{"32":{"sha256":"15c176b7d7c7a824922398c5875ed4bbb233147bf5b291938fdf0ef3d1c79d13","bytes":1137},"64":{"sha256":"64a750788fc7fe3a24363d3d8a62098a76ef1d6dc57b4fe552762a6c2b9fea5f","bytes":4207},"128":{"sha256":"1cb21e89632d59deafbd5eef2a932c678712427a3f62fdf46052d0d136b1b6bf","bytes":9645}}');
--> statement-breakpoint
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM atlas_asset WHERE id = 'a788e131-150e-4b15-ae6b-583b73168d1a') THEN
  RAISE EXCEPTION 'A private artwork ID conflicts with the reviewed timber fence artwork';
 END IF;
END $$;
