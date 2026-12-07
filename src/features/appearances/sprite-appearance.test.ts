import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../../../data/sprites/starter-v1/manifest.json";
import movementManifest from "../../../data/sprites/movement-v1/manifest.json";
import movementParts from "../../../data/sprites/movement-v1/components.json";
import movementWardrobe from "../../../data/sprites/movement-v1/wardrobe.json";
import compactWardrobe from "../../../data/sprites/movement-v1/compact-wardrobe.json";
import { artworkPackage, artworkPackageV3, packageSprite } from "../map-rendering/artwork-package";
import { resolveSpriteComposition, spriteAppearanceSet, spriteFrame, spriteReferenceKey, type ResolvedSpriteArtwork } from "./sprite-appearance";
import { reviewedRaceSpriteFoundation } from "./appearance-target";
import { allSpriteDirections, spriteArtwork, spriteClip, spriteLayersForDirection, spriteRegistration, standardSpriteClips } from "./sprite-artwork";
import { spriteImageIssue } from "./sprite-image-validation";

const starter = artworkPackageV3.parse(manifest);
const assets = new Map<string, ResolvedSpriteArtwork>();
for (const asset of starter.assets) {
  const ref = { collectionId: starter.collection.id, collectionVersion: starter.collection.version, assetId: asset.id, assetVersion: asset.version };
  assets.set(spriteReferenceKey(ref), { ...asset, ref });
}
const find = (name: string) => [...assets.values()].find(asset => asset.name === name)!;

test("starter art keeps modular parts registered, ordered, and distinct from race and mechanical data", () => {
  const human = find("Copper complexion"), tunic = find("Blue road tunic"), hair = find("Copper swept hair");
  const layers = resolveSpriteComposition({ kind: "modular", body: human.ref, components: [hair.ref, tunic.ref] }, assets);
  assert.deepEqual(layers.map(asset => asset.name), [human.name, tunic.name, hair.name]);
  const draconic = find("Bronze draconic wayfarer");
  assert.throws(() => resolveSpriteComposition({ kind: "modular", body: draconic.ref, components: [hair.ref] }, assets), /alignment/);
  assert.throws(() => resolveSpriteComposition({ kind: "modular", body: human.ref, components: [tunic.ref, find("Olive bomber jacket").ref] }, assets), /one permitted/);
  assert.throws(() => resolveSpriteComposition({ kind: "complete", artwork: human.ref }, assets), /complete sprite/);
  assert.equal(reviewedRaceSpriteFoundation("Naga Orang", "serrian-tide-race-sheet")?.bodyFamily, "draconic");
  assert.equal(reviewedRaceSpriteFoundation("Naga Orang", null, true)?.bodyFamily, "draconic");
  assert.equal(reviewedRaceSpriteFoundation("Naga Orang", "creator-source"), null);
  assert.equal(reviewedRaceSpriteFoundation("Féarai Elf", "serrian-tide-race-sheet")?.bodyFamily, "winged-elf");
});

const animated = artworkPackageV3.parse(movementManifest);
const parts = artworkPackageV3.parse(movementParts);

test("a facial-hair layer can intentionally disappear from behind without accepting broken poses", () => {
  const body = animated.assets.find(asset => asset.file.path === "images/male-guard.png")!;
  const beard = {
    ...body, sprite: spriteArtwork.parse({ ...body.sprite, kind: "layer", component: "facial-hair", hiddenFacings: ["north"] }),
  };
  assert.equal(spriteRegistration(beard.sprite, beard), spriteRegistration(body.sprite, body));
  assert.deepEqual(spriteLayersForDirection([body, beard], "north"), [body]);
  assert.deepEqual(spriteLayersForDirection([body, beard], "south"), [body, beard]);
  assert.equal(spriteArtwork.safeParse({ ...beard.sprite, hiddenFacings: ["south", "west", "east", "north"] }).success, false);
  const rgba = Buffer.alloc(beard.width * beard.height * 4);
  const firstPixel = (frame: number) => (Math.floor(frame / 6) * 64 * beard.width + (frame % 6) * 64) * 4 + 3;
  for (let frame = 0; frame < 18; frame++) rgba[firstPixel(frame)] = 255;
  assert.equal(spriteImageIssue(beard.sprite, beard, rgba), undefined);
  rgba[firstPixel(18)] = 255;
  assert.match(spriteImageIssue(beard.sprite, beard, rgba) ?? "", /fully transparent/);
  rgba[firstPixel(3)] = 0;
  assert.match(spriteImageIssue(beard.sprite, beard, rgba) ?? "", /needs visible artwork/);
});

test("new official figures and their actual layers register all cardinal poses", () => {
  assert.equal(animated.assets.filter(asset => asset.sprite.kind === "body").length, 22);
  const wardrobe = [movementWardrobe, compactWardrobe].flatMap(manifest => artworkPackageV3.parse(manifest).assets);
  for (const asset of [...animated.assets, ...parts.assets, ...wardrobe]) {
    assert.equal(asset.sprite.movementStandard, "cardinal-v1");
    assert.equal(asset.sprite.clips.length, 8);
    if (asset.sprite.kind === "layer") {
      assert.ok(animated.assets.some(base => base.sprite.kind === "body" && spriteRegistration(base.sprite, base) === spriteRegistration(asset.sprite, asset)), asset.name);
    }
  }
  const missingFacing = structuredClone(animated.assets[0]);
  missingFacing.sprite.clips = missingFacing.sprite.clips.filter(sequence => sequence.direction !== "north");
  assert.equal(packageSprite.safeParse(missingFacing).success, false);
  const driftingAnchor = structuredClone(animated.assets[0]);
  driftingAnchor.frames[5].anchor = [.4, .9];
  assert.equal(packageSprite.safeParse(driftingAnchor).success, false);
  const unregistered = structuredClone(animated.assets[0]);
  unregistered.sprite.clips[1].frames = [0, 3, 0];
  assert.equal(packageSprite.safeParse(unregistered).success, false);
  assert.equal(standardSpriteClips("eight-direction-v1").length, allSpriteDirections.length * 2);
  assert.equal(spriteClip(animated.assets[0].sprite, "northeast", "move").direction, "north");
});

test("a copied still image cannot pass as directional movement", () => {
  const base = animated.assets[0];
  const pixels = base.slicing.framePixels;
  const rgba = Buffer.alloc(base.width * base.height * 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) rgba[((y * pixels + 20) * base.width + x * pixels + 20) * 4 + 3] = 255;
  assert.match(spriteImageIssue(base.sprite, base, rgba) ?? "", /three different visible movement poses/);
});

test("head equipment hides hair and the same equipment changes occlusion by direction", () => {
  const base = animated.assets.find(asset => asset.name === "Feminine, athletic")!;
  const item = (key: string) => parts.assets.find(asset => asset.file.path === `images/warden-${key}.png`)!;
  const helmet = item("helmet"), sword = item("sword"), hair = item("copper-topknot");
  assert.deepEqual(spriteLayersForDirection([base, hair, sword, helmet], "south"), [base, sword, helmet]);
  assert.deepEqual(spriteLayersForDirection([base, hair, sword, helmet], "north"), [sword, base, helmet]);
  assert.deepEqual(spriteLayersForDirection([base, hair], "west"), [base, hair]);
});

test("a frame plan uses exact direction and timing with a static creature fallback", () => {
  const draconic = find("Bronze draconic wayfarer");
  const pose = spriteFrame([draconic], "north", "move", 0)[0];
  assert.deepEqual([pose.frame, pose.x, pose.y, pose.pixels, pose.anchor], [10, 128, 384, 128, [.5, .875]]);
  assert.equal(spriteFrame([draconic], "north", "move", 145)[0].frame, 9);
  const wolf = find("Wolf");
  assert.equal(spriteFrame([wolf], "north", "move", 999)[0].frame, 0);
});

test("sprite packages reject unusable clips, unsupported files, and duplicate form identities", () => {
  const copy = structuredClone(starter);
  copy.assets[0].sprite.clips[0].frames = [63];
  assert.equal(artworkPackage.safeParse(copy).success, false);
  copy.assets[0].sprite.clips[0].frames = [0];
  copy.assets[0].file.path = "images/portrait.jpg";
  assert.equal(artworkPackage.safeParse(copy).success, false);
  const form = { id: "d8b4a2dd-b802-4063-b74d-a5d09bd235e8", name: "Wolf shade", artwork: { kind: "complete", artwork: find("Wolf").ref } };
  assert.equal(spriteAppearanceSet.safeParse({ version: 1, primary: null, forms: [form, form] }).success, false);
  assert.equal(spriteAppearanceSet.safeParse({ version: 1, primary: null, forms: [form], mechanicalSize: "Colossal" }).success, false);
});
