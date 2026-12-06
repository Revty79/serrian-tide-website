CREATE TABLE sprite_bundled_asset (
  asset_id text NOT NULL,
  version integer NOT NULL,
  collection_id text NOT NULL,
  collection_version integer NOT NULL,
  sha256 text NOT NULL,
  bytes integer NOT NULL,
  PRIMARY KEY (asset_id, version),
  CONSTRAINT sprite_bundle_valid CHECK (version > 0 AND collection_version > 0 AND sha256 ~ '^[0-9a-f]{64}$' AND bytes BETWEEN 12 AND 8388608)
);
--> statement-breakpoint
CREATE TABLE sprite_appearance_target (
  id text PRIMARY KEY,
  race_id integer REFERENCES races(id) ON DELETE CASCADE,
  character_id integer REFERENCES campaign_character(id) ON DELETE CASCADE,
  creature_id integer REFERENCES creatures(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  CONSTRAINT sprite_target_race_uq UNIQUE (race_id),
  CONSTRAINT sprite_target_character_uq UNIQUE (character_id),
  CONSTRAINT sprite_target_creature_uq UNIQUE (creature_id),
  CONSTRAINT sprite_target_valid CHECK (num_nonnulls(race_id, character_id, creature_id) = 1 AND revision > 0)
);
--> statement-breakpoint
CREATE TABLE sprite_appearance_version (
  target_id text NOT NULL REFERENCES sprite_appearance_target(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  document jsonb,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (target_id, revision),
  CONSTRAINT sprite_version_valid CHECK (revision > 0 AND (document IS NULL OR (jsonb_typeof(document) = 'object' AND document->>'version' IS NOT DISTINCT FROM '1' AND octet_length(document::text) <= 65536)))
);
--> statement-breakpoint
CREATE TABLE sprite_appearance_pin (
  target_id text NOT NULL,
  revision integer NOT NULL,
  collection_id text NOT NULL,
  collection_version integer NOT NULL,
  asset_id text NOT NULL,
  asset_version integer NOT NULL,
  library_asset_id text,
  bundled_asset_id text,
  PRIMARY KEY (target_id, revision, collection_id, collection_version, asset_id, asset_version),
  CONSTRAINT sprite_pin_appearance_fk FOREIGN KEY (target_id, revision) REFERENCES sprite_appearance_version(target_id, revision) ON DELETE CASCADE,
  CONSTRAINT sprite_pin_collection_fk FOREIGN KEY (collection_id, collection_version, library_asset_id) REFERENCES artwork_collection_asset(collection_id, collection_version, asset_id) ON DELETE RESTRICT,
  CONSTRAINT sprite_pin_version_fk FOREIGN KEY (library_asset_id, asset_version) REFERENCES atlas_asset_version(asset_id, version) ON DELETE RESTRICT,
  CONSTRAINT sprite_pin_bundled_fk FOREIGN KEY (bundled_asset_id, asset_version) REFERENCES sprite_bundled_asset(asset_id, version) ON DELETE RESTRICT,
  CONSTRAINT sprite_pin_storage_valid CHECK (num_nonnulls(library_asset_id, bundled_asset_id) = 1 AND coalesce(library_asset_id, bundled_asset_id) = asset_id)
);
--> statement-breakpoint
CREATE INDEX sprite_pin_asset_idx ON sprite_appearance_pin (asset_id, asset_version);
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM atlas_asset WHERE id IN ('66a86de5-3e79-4b9c-af56-85c97d33eb69', 'bc0959b4-1813-400b-a4a1-1a74122d8c7d', '02de5200-7ec5-4fe0-a27d-85df49cb45f4', 'db684115-eea7-4f09-a68c-e5c1555216ec', '22ed7f9c-62bd-4ee6-afc0-8f222c502548', '75d12510-af48-4303-a474-f18e7624a0d6', '652a309c-b501-4505-a41c-d99bb9eefdfd', '1650f920-5456-4caf-a5a3-2430f1deabe8', 'ddb3815c-5811-46a8-ab2f-69b79d1c4873', '70922d4b-52f8-4d36-adba-2b6108dc0ce5', '7a9d9d35-cbe4-43b9-ae37-b8b02872fa2b', '700aa3c7-2f52-4039-a4e7-7ebdb7a22e1c', 'ac10e981-a0ac-4b2a-a3a8-7196f3617765', '22045367-68da-4adb-ac81-8b1c7e5034a2', 'bd64d531-c170-41c7-a05e-d2d323ca6930', '1c17b9b8-a350-4c7a-a2ea-553968260c91', '30b720ba-4cf8-4baf-a8b9-7307b1e78e20', 'fb8d91f4-9dc3-4d7e-a1ba-3ced6eb63a4f', '9d25e409-b5e6-4ac1-a42d-956b9cace911', '7b372561-2993-4671-a056-27f37197b5d4', '93e420c7-5f38-4a4c-aa66-8e81b3c75a9f', '7396550a-08e4-44aa-ae53-20bc10d860b4', '5aecd64b-3265-406c-a6e0-33f12aaeed90', '69a7fdae-faef-4283-a5e0-cb5f89035040', '5e658bf8-c60a-4c21-aaf9-92d401caba34', 'abe5efcb-ba83-4df6-a244-fba68550b98d', '56446969-ab69-4b39-a2ed-49d8ad2d3afb', '41cd889f-316a-41e3-a076-3c647e673ef8', '608e12cb-3915-4bb9-a922-7ef3f3fab5ae', 'cdceda2b-f125-474c-a974-fbc5eb916c69', 'df95a66c-13e1-4176-a386-155c0263081e')) OR EXISTS (SELECT 1 FROM artwork_collection WHERE id IN ('66a86de5-3e79-4b9c-af56-85c97d33eb69', 'bc0959b4-1813-400b-a4a1-1a74122d8c7d', '02de5200-7ec5-4fe0-a27d-85df49cb45f4', 'db684115-eea7-4f09-a68c-e5c1555216ec', '22ed7f9c-62bd-4ee6-afc0-8f222c502548', '75d12510-af48-4303-a474-f18e7624a0d6', '652a309c-b501-4505-a41c-d99bb9eefdfd', '1650f920-5456-4caf-a5a3-2430f1deabe8', 'ddb3815c-5811-46a8-ab2f-69b79d1c4873', '70922d4b-52f8-4d36-adba-2b6108dc0ce5', '7a9d9d35-cbe4-43b9-ae37-b8b02872fa2b', '700aa3c7-2f52-4039-a4e7-7ebdb7a22e1c', 'ac10e981-a0ac-4b2a-a3a8-7196f3617765', '22045367-68da-4adb-ac81-8b1c7e5034a2', 'bd64d531-c170-41c7-a05e-d2d323ca6930', '1c17b9b8-a350-4c7a-a2ea-553968260c91', '30b720ba-4cf8-4baf-a8b9-7307b1e78e20', 'fb8d91f4-9dc3-4d7e-a1ba-3ced6eb63a4f', '9d25e409-b5e6-4ac1-a42d-956b9cace911', '7b372561-2993-4671-a056-27f37197b5d4', '93e420c7-5f38-4a4c-aa66-8e81b3c75a9f', '7396550a-08e4-44aa-ae53-20bc10d860b4', '5aecd64b-3265-406c-a6e0-33f12aaeed90', '69a7fdae-faef-4283-a5e0-cb5f89035040', '5e658bf8-c60a-4c21-aaf9-92d401caba34', 'abe5efcb-ba83-4df6-a244-fba68550b98d', '56446969-ab69-4b39-a2ed-49d8ad2d3afb', '41cd889f-316a-41e3-a076-3c647e673ef8', '608e12cb-3915-4bb9-a922-7ef3f3fab5ae', 'cdceda2b-f125-474c-a974-fbc5eb916c69', 'df95a66c-13e1-4176-a386-155c0263081e')) THEN
    RAISE EXCEPTION 'A private artwork identity conflicts with the reviewed starter sprites';
  END IF;
END $$;
--> statement-breakpoint
INSERT INTO sprite_bundled_asset(asset_id,version,collection_id,collection_version,sha256,bytes) VALUES
  ('bc0959b4-1813-400b-a4a1-1a74122d8c7d', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '63372c4c6ada3c50b0edaa2fc9cd7ec61bf635ccba1f0bc0b3f46ee34d015067', 10593),
  ('02de5200-7ec5-4fe0-a27d-85df49cb45f4', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '3d63cd33d4413a0f7c75914c55ffdeccc69e565b8be1c525bab528e3034f1a05', 12731),
  ('db684115-eea7-4f09-a68c-e5c1555216ec', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '0246b433ffae50444c0a4bee794e531b62397ed720b7cc0a2d1b5a34961129d0', 11431),
  ('22ed7f9c-62bd-4ee6-afc0-8f222c502548', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '6baa0b9ab4e2939ca6362caef02dacfd45328357b5cbacc6ae946771f05843d9', 11346),
  ('75d12510-af48-4303-a474-f18e7624a0d6', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '87bc89ca57d93574a2c3c041d6b5a45af3710d27890bb29efff3590c4b5fee31', 12253),
  ('652a309c-b501-4505-a41c-d99bb9eefdfd', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '212c536cc85d59fe234c6fcb567f5277112678dd6202345c06fefa7132306e31', 15309),
  ('1650f920-5456-4caf-a5a3-2430f1deabe8', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, 'f543dba860c837221de53b76084bb5a35190c24fa64761e402b6a0494dff8a84', 160616),
  ('ddb3815c-5811-46a8-ab2f-69b79d1c4873', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '818fa37bef419291ebed20d41660aa94864f7f754f40ecf18b040ea0174fca39', 12067),
  ('70922d4b-52f8-4d36-adba-2b6108dc0ce5', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '70c11a41b345e5593493bc5d7b71df48f7ed627a513b3da917c9fcb0031e46bb', 10539),
  ('7a9d9d35-cbe4-43b9-ae37-b8b02872fa2b', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, 'c9adbe54f7fef43248fcdb6ba3657d966ce73fbecc8f053fd0a7bf7d491b5e5b', 27614),
  ('700aa3c7-2f52-4039-a4e7-7ebdb7a22e1c', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '24cf6bfc3908c8da4490445b36ac3d8bc785c9d6744ea7f1db3b18ef82161ebc', 15890),
  ('ac10e981-a0ac-4b2a-a3a8-7196f3617765', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, 'cc6b6f3a873b0d7b1ec983dcb05e3046f1d05b80796157c8f7494e6d9794b033', 22033),
  ('22045367-68da-4adb-ac81-8b1c7e5034a2', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '361bee4da3a3b1d1cbf922447dd818078957d061fd1ea9693f1eb4b6278e8daa', 11869),
  ('bd64d531-c170-41c7-a05e-d2d323ca6930', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '9cba79cc620f03229f585865febb78e0e2266a2826d6f1a852fd836d27eb8983', 11336),
  ('1c17b9b8-a350-4c7a-a2ea-553968260c91', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '41dbdd0a8076417db7f2132b70303cdb9fcbed1a3d2f45cd426bf1078092cf9c', 13339),
  ('30b720ba-4cf8-4baf-a8b9-7307b1e78e20', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '2896a22d0f4107b79ddd9806d0d6038b08cbad16ca4903dbf53559ad999c0395', 11352),
  ('fb8d91f4-9dc3-4d7e-a1ba-3ced6eb63a4f', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '019a3b7a179e5689f564111e7c89e5456e639db5313416e3618096280b664134', 10828),
  ('9d25e409-b5e6-4ac1-a42d-956b9cace911', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '1973f94823942727fefd41667bd7d4811c13c125d6078ea3f2dc2305f82593ff', 10545),
  ('7b372561-2993-4671-a056-27f37197b5d4', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '98cbf8bcb11ce4e031987961038fe28404d35375c1e0ca6a2d02391c94c33a7f', 10543),
  ('93e420c7-5f38-4a4c-aa66-8e81b3c75a9f', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '6ed7b2bc28967cd8592ae11637eb76e3a939f5cbf37d70fe11b96fc04a66d831', 10713),
  ('7396550a-08e4-44aa-ae53-20bc10d860b4', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '115b180d8c545cf01e60cf1c389e42cf545f0d1cfbad55b17b86788e0e74e580', 10416),
  ('5aecd64b-3265-406c-a6e0-33f12aaeed90', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '7b7180e85de3aa43c71ebd620d1308199024a4eb12cea5c9f165382386538ee1', 4869),
  ('69a7fdae-faef-4283-a5e0-cb5f89035040', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '6e6070f6e0b708c7b4101be5a05ced4d77392242fbc997041dab8e478ff817aa', 4638),
  ('5e658bf8-c60a-4c21-aaf9-92d401caba34', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '0ff42247d2c4a2a65ede30c98314514507d04aff800dc993cfac7678c0b47b34', 4366),
  ('abe5efcb-ba83-4df6-a244-fba68550b98d', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, 'abff4cf36e416753a595f2dfd3d40e1d04a3915de76772aea59315b92da89970', 1918),
  ('56446969-ab69-4b39-a2ed-49d8ad2d3afb', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, 'f7b35096eb3c982e2760b2cfb15224a44b442ece9e1cdb4a2afac2aa633ece8f', 3810),
  ('41cd889f-316a-41e3-a076-3c647e673ef8', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '44eaa1c7327c7f19cb69e26f33886ca6a10878f768589ec23024100314c52be5', 816),
  ('608e12cb-3915-4bb9-a922-7ef3f3fab5ae', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, 'f19b214f16f7fd4062678590053c8bc051242468df8d45e8590ba76f3ab25d23', 13415),
  ('cdceda2b-f125-474c-a974-fbc5eb916c69', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, 'f1ef610c2342b12290acca26ed75ba260315c02704b7aeb44fa0234e3ac286ef', 781),
  ('df95a66c-13e1-4176-a386-155c0263081e', 1, '66a86de5-3e79-4b9c-af56-85c97d33eb69', 1, '06848c715bd5606d10c610356f7dda5dd921f42d4bc1020c1f6a7080b4d315a5', 708);
