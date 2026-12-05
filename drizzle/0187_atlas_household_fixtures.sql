-- Register the immutable household fixture sheet used by the built-in Atlas chooser.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM atlas_asset WHERE id = 'fc02fccc-7839-45ac-a5e1-f8f99517d993') THEN
  RAISE EXCEPTION 'A private artwork ID conflicts with the reviewed household fixture artwork';
 END IF;
END $$;
--> statement-breakpoint
INSERT INTO atlas_pixel_bundled_artwork(asset_id,version,columns,rows,images) VALUES
 ('fc02fccc-7839-45ac-a5e1-f8f99517d993', 1, 4, 4, '{"32":{"sha256":"c71bceff0bc0c4e96383dfeeabfb88815ae1113c02a84d7b546f20500da78f18","bytes":34362},"64":{"sha256":"22bb4c40e132ccf8cb22b25a2dbaf1b30ca26012eb221ef977a9f3821e29c558","bytes":120793},"128":{"sha256":"18e39d5edb9888a327ab4dd4600e6c35b4fd8a914c623da5a85c1ef14cbd4af2","bytes":436491}}');
