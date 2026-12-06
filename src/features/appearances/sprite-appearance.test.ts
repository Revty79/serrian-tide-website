import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../../../data/sprites/starter-v1/manifest.json";
import { artworkPackage, artworkPackageV3 } from "../map-rendering/artwork-package";
import { resolveSpriteComposition, spriteAppearanceSet, spriteFrame, spriteReferenceKey, type ResolvedSpriteArtwork } from "./sprite-appearance";
import { reviewedRaceSpriteFoundation } from "./appearance-target";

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
  assert.equal(reviewedRaceSpriteFoundation("Féarai Elf", "serrian-tide-race-sheet"), null);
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
