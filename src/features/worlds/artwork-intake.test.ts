import assert from "node:assert/strict";
import test from "node:test";
import { artworkPackage, illustrationDimensions, packageSprite } from "@/features/map-rendering/artwork-package";
import { buildContextArtwork, ownArtworkLicense, recognizedSpriteGrid, suggestedMapGrids, type ArtworkFile } from "./artwork-intake";
import { spriteRegistration } from "@/features/appearances/sprite-artwork";
import { suggestedCreatureArtwork, suggestedEquippedArtwork } from "@/features/appearances/artwork-suggestions";

const collectionId="2519ac1f-3fa8-466d-a0ad-b485b2cb2e8f", assetId="af1d1ff0-f104-4f7a-8252-aeb31d5bc417";
const file = { path:"images/sheet.png", sha256:"a".repeat(64), bytes:1024 };
const source:ArtworkFile = { file,width:384,height:256,hasTransparency:true };
const base = { source,name:"Training body",collectionId,assetId,license:ownArtworkLicense("Fixture artist",false) };

test("simple artwork intake recognizes real grids and keeps ambiguous map layouts visible",()=>{
  assert.equal(recognizedSpriteGrid(384,256)?.standard,"cardinal-v1");
  assert.equal(recognizedSpriteGrid(384,512)?.standard,"eight-direction-v1");
  assert.equal(recognizedSpriteGrid(400,300),null);
  assert.ok(suggestedMapGrids(256,256).some(grid=>grid.columns===4&&grid.rows===4));
  assert.ok(suggestedMapGrids(256,256).some(grid=>grid.columns===8&&grid.rows===8));
  assert.ok(suggestedMapGrids(64,64).some(grid=>grid.columns===1&&grid.rows===1));
});

test("compatible layers copy the body's complete registration without exposing alignment IDs",()=>{
  const {asset} = buildContextArtwork({...base,purpose:{kind:"body",family:"humanoid",presentation:"Masculine",locomotion:"walk"}});
  const body = {...asset,sprite:asset.sprite!,ref:{collectionId,collectionVersion:1,assetId,assetVersion:1}};
  const uploaded=buildContextArtwork({...base,name:"New hair",purpose:{kind:"part",body,component:"hair",hiddenFacings:["north"]}});
  assert.equal(artworkPackage.parse(uploaded.manifest).version,3);
  assert.equal(spriteRegistration(uploaded.asset.sprite!,uploaded.asset),spriteRegistration(body.sprite,body));
  assert.throws(()=>buildContextArtwork({...base,source:{...source,width:385},purpose:{kind:"part",body,component:"hair"}}),/evenly/);
});

test("illustrations have their own purpose, retain aspect ratio and can be exported by their creator",()=>{
  const artwork=buildContextArtwork({...base,source:{...source,width:2048,height:1024,hasTransparency:false},purpose:{kind:"portrait",subject:"creature"}});
  assert.equal(artworkPackage.parse(artwork.manifest).version,1);
  assert.equal(artwork.asset.illustration,"creature");
  assert.equal(packageSprite.safeParse(artwork.asset).success,false);
  assert.deepEqual(illustrationDimensions(2048,1024),{width:768,height:384});
  assert.equal(artwork.asset.license.recipients,false);
  assert.equal(artwork.asset.license.export,true);
});

test("a sprite collection can keep retired choices alongside the exact saved artwork",()=>{
  const {manifest}=buildContextArtwork({...base,purpose:{kind:"body",family:"humanoid",locomotion:"walk"}});
  assert.equal("retiredSpriteIds" in artworkPackage.parse(manifest),false);
  const retired=artworkPackage.parse({...manifest,retiredSpriteIds:[assetId]});
  assert.equal(retired.version,3);
  assert.deepEqual(retired.retiredSpriteIds,[assetId]);
  assert.deepEqual(retired.assets,artworkPackage.parse(manifest).assets);
  assert.equal(artworkPackage.safeParse({...manifest,retiredSpriteIds:[assetId,assetId]}).success,false);
});

test("suggestions follow actual equipment and creature traits",()=>{
  assert.deepEqual(suggestedEquippedArtwork("general","Harbor buckler"),{slot:"off-hand",state:"wielded"});
  assert.deepEqual(suggestedEquippedArtwork("armor","Chain shirt"),{slot:"torso",state:"worn"});
  assert.equal(suggestedEquippedArtwork(null,"Ledger"),undefined);
  assert.equal(suggestedCreatureArtwork("Canine wolf").locomotion,"quadruped");
  assert.equal(suggestedCreatureArtwork("Snake").locomotion,"slither");
  assert.equal(suggestedCreatureArtwork("Unfamiliar anatomy").locomotion,"none");
});
