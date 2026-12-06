import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import figureManifest from "../data/sprites/movement-v1/manifest.json";
import componentManifest from "../data/sprites/movement-v1/components.json";
import wardrobeManifest from "../data/sprites/movement-v1/wardrobe.json";
import compactWardrobeManifest from "../data/sprites/movement-v1/compact-wardrobe.json";
import { artworkPackageV3 } from "../src/features/map-rendering/artwork-package";
import { spriteClip, spriteDirections, spriteLayersForDirection, type SpriteDirection, type SpriteMotion } from "../src/features/appearances/sprite-artwork";
import { spriteImageIssue } from "../src/features/appearances/sprite-image-validation";

const output = "artifacts/sprite-appearances/corrective-review";
const figures = artworkPackageV3.parse(figureManifest);
const components = [componentManifest, wardrobeManifest, compactWardrobeManifest].flatMap(manifest => artworkPackageV3.parse(manifest).assets);
type Asset = (typeof figures.assets)[number];
const library = new Map([...figures.assets, ...components].map(asset => [path.basename(asset.file.path, ".png"), asset]));
const sheets = new Map<string, Buffer>();
const floorSource = "public/atlas-v2/starter/v2/tiles-64.png";
const environment = [0, 3, 15, 12];
const floorTiles = environment.map(index => sharp(floorSource).extract({ left: index % 8 * 64, top: Math.floor(index / 8) * 64, width: 64, height: 64 }).png().toBuffer());

async function frame(asset: Asset, direction: SpriteDirection, motion: SpriteMotion, step: number, size: number) {
  const { framePixels, columns } = asset.slicing;
  const track = spriteClip(asset.sprite, direction, motion);
  const index = track.frames[step % track.frames.length];
  return sharp(sheets.get(asset.id)!).extract({ left: index % columns * framePixels, top: Math.floor(index / columns) * framePixels, width: framePixels, height: framePixels })
    .resize(size, size, { kernel: "nearest" }).png().toBuffer();
}

async function composite(keys: string[], direction: SpriteDirection, motion: SpriteMotion, step: number, size: number, terrainIndex: number) {
  const ordered = spriteLayersForDirection(keys.map(key => {
    const asset = library.get(key);
    assert.ok(asset, key);
    return asset;
  }), direction);
  const layers = await Promise.all(ordered.map(asset => frame(asset, direction, motion, step, size)));
  const tile = await floorTiles[terrainIndex];
  const ground = size < 64 ? await sharp(tile).resize(size, size, { kernel: "nearest" }).png().toBuffer() : tile;
  return sharp({ create: { width: size, height: size, channels: 4, background: "#34434c" } })
    .composite([{ input: ground, tile: true }, ...layers.map(input => ({ input }))]).png().toBuffer();
}

async function review() {
  await mkdir(output, { recursive: true });
  for (const asset of library.values()) {
    const render = asset.render!;
    const bytes = await readFile(path.join("public/sprites/movement-v1", path.basename(render.path)));
    assert.equal(bytes.length, render.bytes);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), render.sha256);
    const { info, data } = await sharp(bytes).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, asset.slicing.columns * asset.slicing.framePixels);
    assert.equal(info.height, asset.slicing.rows * asset.slicing.framePixels);
    assert.equal(spriteImageIssue(asset.sprite, asset, data), undefined, asset.name);
    sheets.set(asset.id, bytes);
  }
  // All directions are visible at once. Both idle poses precede the six-step loop.
  const showcases = [
    { name: "human-customization", keys: [["warden","warden-earth-tunic","warden-warm-complexion","warden-copper-topknot"],["warden","warden-charcoal-topknot"],["male-guard","male-guard-earth-tunic","male-guard-copper-topknot"],["draconic-woman","draconic-woman-silver-scales","draconic-woman-mail"]] },
    { name: "equipped-characters", keys: [["warden","warden-sword","warden-shield","warden-armor","warden-helmet"],["male-guard","male-guard-axe","male-guard-shield","male-guard-armor","male-guard-helmet"]] },
    { name: "creature-movement", keys: [["wolf"],["rattlesnake"],["smolderbat"],["tapestrix"],["primate"],["floating-spirit"],["cairncoil-pangolin"],["bear-form"]] },
    { name: "alternate-forms", keys: [["wolf"],["lupine-hybrid"],["lupine-beast-upright"],["cat-form"],["feline-hybrid"],["feline-beast-upright"],["fox-form"],["vulpine-hybrid"],["vulpine-beast-upright"],["bear-form"],["ursine-hybrid"],["ursine-beast-upright"]] },
    { name: "playable-bodies", keys: [...library.entries()].filter(([, asset]) => asset.sprite.kind === "body").map(([key]) => [key]) },
    { name: "wardrobe-fits", keys: [...library.entries()].filter(([, asset]) => asset.sprite.kind === "body").map(([key]) => [
      key, ...[`${key}-blue-mantle`, `${key}-copper-circlet`].filter(part => library.has(part)),
    ]) },
  ];
  for (const { name, keys } of showcases) {
    const panels: Buffer[] = [];
    for (const [motion, steps] of [["idle", 2], ["move", 6]] as const) {
      for (let step = 0; step < steps; step++) {
        const tiles = await Promise.all(keys.flatMap((layers, index) => spriteDirections.map(direction => composite(layers, direction, motion, step, 64, index % environment.length))));
        const image = await sharp(tiles, { join: { across: keys.length > 8 ? 12 : 4, shim: 3, background: "#203039" } }).png().toBuffer();
        panels.push(image);
      }
    }
    await sharp(panels, { join: { animated: true } }).gif({ delay: [480, 480, 105, 105, 105, 105, 105, 105], loop: 0 }).toFile(path.join(output, `${name}.gif`));
    await writeFile(path.join(output, `${name}.png`), panels[3]);
  }
  const zoomSamples = await Promise.all([32, 64, 128].map(size => composite(["male-guard","male-guard-sword","male-guard-shield","male-guard-armor","male-guard-helmet"], "south", "move", 3, size, 1)));
  await sharp(zoomSamples, { join: { across: 3, shim: 10, background: "#203039" } }).png().toFile(path.join(output, "gameplay-scales.png"));
  await writeFile(path.join(output, "review.json"), JSON.stringify({ sheets: library.size, nativeScale: 64, sampleScales: [32, 64, 128], originalAtlasFloorFrames: environment, shows: showcases.map(({ name, keys }) => ({ name, keys })) }, null, 2) + "\n");
}

review().catch(error => { console.error(error); process.exitCode = 1; });
