import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { artworkPackageV3, packageSprite, type PackageAsset } from "../src/features/map-rendering/artwork-package";
import { spriteDirections, standardSpriteClips, standardSpriteColumns, type SpriteArtwork } from "../src/features/appearances/sprite-artwork";
import { preparePixelImage } from "../src/features/worlds/artwork-storage";
import { writeArtworkZip } from "../src/features/worlds/artwork-zip";
import { additionalBodyParts, draconicScaleParts, humanAppearanceParts } from "./sprite-movement-parts";

const root = "data/sprites/movement-v1";
const publicPath = "public/sprites/movement-v1";
const pixels = 64;
const columns = standardSpriteColumns;
const rows = spriteDirections.length;
const width = columns * pixels;
const height = rows * pixels;
const background = "#00000000";
const rgba = { channels: 4 as const, background };
const digest = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");

function stableId(name: string) {
  const hash = digest(`serrian-tide:official:movement-v1:${name}`);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

type Bounds = { left: number; top: number; width: number; height: number };
type Figure = {
  key: string;
  name: string;
  family: string;
  locomotion: SpriteArtwork["locomotion"];
  profile: "grounded" | "lateral" | "airborne";
  drawingHeight: number;
  tags: string[];
  kind?: "body";
  creatureType?: string;
};

const figures: Figure[] = [
  { key: "warden", name: "Feminine, athletic", family: "humanoid", locomotion: "walk", profile: "grounded", drawingHeight: 45, tags: ["body", "feminine", "athletic"], kind: "body" },
  { key: "male-guard", name: "Masculine, broad", family: "humanoid", locomotion: "walk", profile: "grounded", drawingHeight: 45, tags: ["body", "masculine", "broad"], kind: "body" },
  { key: "elf-woman", name: "Elf • feminine, willowy", family: "elflike", locomotion: "walk", profile: "grounded", drawingHeight: 47, tags: ["body", "feminine", "willowy"], kind: "body" },
  { key: "elf-man", name: "Elf • masculine, slender", family: "elflike", locomotion: "walk", profile: "grounded", drawingHeight: 47, tags: ["body", "masculine", "slender"], kind: "body" },
  { key: "dwarf-man", name: "Dwarf • masculine, broad", family: "stocky", locomotion: "walk", profile: "grounded", drawingHeight: 37, tags: ["body", "masculine", "stocky"], kind: "body" },
  { key: "dwarf-woman", name: "Dwarf • feminine, sturdy", family: "stocky", locomotion: "walk", profile: "grounded", drawingHeight: 36, tags: ["body", "feminine", "stocky"], kind: "body" },
  { key: "draconic-woman", name: "Draconic • feminine, athletic", family: "draconic", locomotion: "walk", profile: "grounded", drawingHeight: 46, tags: ["body", "feminine", "athletic"], kind: "body" },
  { key: "draconic-man", name: "Draconic • masculine, muscular", family: "draconic", locomotion: "walk", profile: "grounded", drawingHeight: 47, tags: ["body", "masculine", "muscular"], kind: "body" },
  { key: "faerai-woman", name: "Féarai • feminine, delicate", family: "winged-elf", locomotion: "fly", profile: "airborne", drawingHeight: 31, tags: ["body", "feminine", "winged"], kind: "body" },
  { key: "faerai-man", name: "Féarai • masculine, light", family: "winged-elf", locomotion: "fly", profile: "airborne", drawingHeight: 32, tags: ["body", "masculine", "winged"], kind: "body" },
  { key: "gnome-man", name: "Gnome • masculine, slender", family: "gnome", locomotion: "walk", profile: "grounded", drawingHeight: 32, tags: ["body", "masculine", "slender"], kind: "body" },
  { key: "gnome-woman", name: "Gnome • feminine, sturdy", family: "gnome", locomotion: "walk", profile: "grounded", drawingHeight: 32, tags: ["body", "feminine", "sturdy"], kind: "body" },
  { key: "goblin-woman", name: "Goblin • feminine, agile", family: "goblin", locomotion: "walk", profile: "grounded", drawingHeight: 31, tags: ["body", "feminine", "slender"], kind: "body" },
  { key: "goblin-man", name: "Goblin • masculine, agile", family: "goblin", locomotion: "walk", profile: "grounded", drawingHeight: 31, tags: ["body", "masculine", "slender"], kind: "body" },
  { key: "smallfolk-woman", name: "Smallfolk • feminine, compact", family: "smallfolk", locomotion: "walk", profile: "grounded", drawingHeight: 33, tags: ["body", "feminine", "compact"], kind: "body" },
  { key: "smallfolk-man", name: "Smallfolk • masculine, compact", family: "smallfolk", locomotion: "walk", profile: "grounded", drawingHeight: 33, tags: ["body", "masculine", "compact"], kind: "body" },
  { key: "orc-woman", name: "Orc • feminine, powerful", family: "orcish", locomotion: "walk", profile: "grounded", drawingHeight: 46, tags: ["body", "feminine", "muscular"], kind: "body" },
  { key: "orc-man", name: "Orc • masculine, broad", family: "orcish", locomotion: "walk", profile: "grounded", drawingHeight: 47, tags: ["body", "masculine", "muscular"], kind: "body" },
  { key: "half-elf-woman", name: "Half-Elf • feminine, athletic", family: "half-elven", locomotion: "walk", profile: "grounded", drawingHeight: 45, tags: ["body", "feminine", "athletic"], kind: "body" },
  { key: "half-elf-man", name: "Half-Elf • masculine, broad", family: "half-elven", locomotion: "walk", profile: "grounded", drawingHeight: 45, tags: ["body", "masculine", "broad"], kind: "body" },
  { key: "half-orc-woman", name: "Half-Orc • feminine, sturdy", family: "half-orcish", locomotion: "walk", profile: "grounded", drawingHeight: 45, tags: ["body", "feminine", "sturdy"], kind: "body" },
  { key: "half-orc-man", name: "Half-Orc • masculine, broad", family: "half-orcish", locomotion: "walk", profile: "grounded", drawingHeight: 46, tags: ["body", "masculine", "broad"], kind: "body" },
  { key: "wolf", name: "Grey wolf", family: "quadruped", locomotion: "quadruped", profile: "lateral", drawingHeight: 35, tags: ["animal", "wolf"], creatureType: "Animal" },
  { key: "smolderbat", name: "Smolderbat", family: "flying", locomotion: "fly", profile: "airborne", drawingHeight: 38, tags: ["bat", "cave"], creatureType: "Fantastic beast" },
  { key: "rattlesnake", name: "Rattlesnake", family: "serpentine", locomotion: "slither", profile: "lateral", drawingHeight: 24, tags: ["animal", "snake"], creatureType: "Animal" },
  { key: "cairncoil-pangolin", name: "Cairncoil", family: "quadruped", locomotion: "quadruped", profile: "lateral", drawingHeight: 30, tags: ["pangolin", "stone"], creatureType: "Fantastic beast" },
  { key: "tapestrix", name: "Tapestrix", family: "arachnid", locomotion: "crawl", profile: "lateral", drawingHeight: 33, tags: ["spider", "arachnid"], creatureType: "Fantastic arthropod" },
  { key: "primate", name: "Amber knucklewalker", family: "primate", locomotion: "primate", profile: "grounded", drawingHeight: 39, tags: ["animal", "primate"] },
  { key: "floating-spirit", name: "Cinderlight wisp", family: "floating", locomotion: "float", profile: "airborne", drawingHeight: 35, tags: ["spirit", "floating"] },
  { key: "cat-form", name: "Feline animal form", family: "quadruped", locomotion: "quadruped", profile: "lateral", drawingHeight: 35, tags: ["animal", "feline", "form"] },
  { key: "bear-form", name: "Black bear", family: "quadruped", locomotion: "quadruped", profile: "lateral", drawingHeight: 40, tags: ["animal", "ursine", "form"], creatureType: "Animal" },
  { key: "fox-form", name: "Fox form", family: "quadruped", locomotion: "quadruped", profile: "lateral", drawingHeight: 30, tags: ["animal", "vulpine", "form"] },
  { key: "feline-hybrid", name: "Feline hybrid form", family: "bestial", locomotion: "walk", profile: "grounded", drawingHeight: 44, tags: ["feline", "form"] },
  { key: "lupine-hybrid", name: "Lupine hybrid form", family: "bestial", locomotion: "walk", profile: "grounded", drawingHeight: 45, tags: ["lupine", "form"] },
  { key: "ursine-hybrid", name: "Ursine hybrid form", family: "bestial", locomotion: "walk", profile: "grounded", drawingHeight: 46, tags: ["ursine", "form"] },
  { key: "vulpine-hybrid", name: "Vulpine hybrid form", family: "bestial", locomotion: "walk", profile: "grounded", drawingHeight: 43, tags: ["vulpine", "form"] },
  { key: "feline-beast-upright", name: "Feline beast form", family: "beast-form", locomotion: "walk", profile: "grounded", drawingHeight: 53, tags: ["feline", "form", "beast"] },
  { key: "lupine-beast-upright", name: "Lupine beast form", family: "beast-form", locomotion: "walk", profile: "grounded", drawingHeight: 53, tags: ["lupine", "form", "beast"] },
  { key: "ursine-beast-upright", name: "Ursine beast form", family: "beast-form", locomotion: "walk", profile: "grounded", drawingHeight: 54, tags: ["ursine", "form", "beast"] },
  { key: "vulpine-beast-upright", name: "Vulpine beast form", family: "beast-form", locomotion: "walk", profile: "grounded", drawingHeight: 54, tags: ["vulpine", "form", "beast"] },
];

const masterColumnGuides: Readonly<Record<string, readonly (readonly number[])[]>> = {
  "bear-form": [
    [0, 272, 524, 773, 1021, 1272, 1536],
    [0, 258, 513, 764, 1017, 1269, 1536],
    [0, 268, 524, 772, 1031, 1280, 1536],
    [0, 276, 526, 774, 1025, 1273, 1536],
  ],
};

/** Locate intentional whitespace between tightly cropped figures in the retained master. */
function spans(samples: number[], count: number): [number, number][] {
  const occupied = samples.flatMap((n, index) => n >= 3 ? [index] : []);
  if (occupied.length === 0) throw new Error("The master contains no visible poses.");
  const breaks = occupied.slice(1).map((x, index) => ({ x, prior: occupied[index] }))
    .filter(({ x, prior }) => x - prior > 2).sort((a, b) => (b.x - b.prior) - (a.x - a.prior));
  if (breaks.length < count - 1) throw new Error(`The master must have ${count} visibly separated poses or rows.`);
  const internal = breaks.slice(0, count - 1).sort((a, b) => a.x - b.x);
  const start = [occupied[0], ...internal.map(value => value.x)];
  const end = [...internal.map(value => value.prior), occupied.at(-1)!];
  return start.map((value, index) => [value, end[index] + 1]);
}

async function cutPoses(source: Buffer, guide?: readonly (readonly number[])[]) {
  const { info, data } = await sharp(source).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const sourceWidth = info.width;
  const horizontal = Array<number>(info.height).fill(0);
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 152) data.fill(0, index, index + 4);
    else {
      data[index + 3] = 255;
      horizontal[Math.floor(index / 4 / sourceWidth)]++;
    }
  }
  const image = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  return spans(horizontal, rows).flatMap(([from, to], row) => {
    const vertical = Array<number>(sourceWidth).fill(0);
    for (let y = from; y < to; y++) for (let x = 0; x < sourceWidth; x++) if (data[(y * sourceWidth + x) * 4 + 3]) vertical[x]++;
    const boundsForRow = guide ? guide[row].slice(0, -1).map((left, index) => [left, guide[row][index + 1]]) : spans(vertical, columns);
    return boundsForRow.map(([left, right]) => {
      let top = to;
      let bottom = from;
      let visibleLeft = right;
      let visibleRight = left;
      let focusTotal = 0, focusX = 0, focusY = 0;
      for (let y = from; y < to; y++) for (let x = left; x < right; x++) {
        if (!data[(y * sourceWidth + x) * 4 + 3]) continue;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        visibleLeft = Math.min(visibleLeft, x);
        visibleRight = Math.max(visibleRight, x);
        focusTotal++;
        focusX += x;
        focusY += y;
      }
      if (!focusTotal) throw new Error("An authored pose is blank.");
      const bounds: Bounds = { left: visibleLeft, top, width: visibleRight - visibleLeft + 1, height: bottom - top + 1 };
      return { bounds, image, focusX: focusX / focusTotal, focusY: focusY / focusTotal };
    });
  });
}

async function posedFrames(figure: Figure, bytes: Buffer) {
  const cutouts = await cutPoses(bytes, masterColumnGuides[figure.key]);
  const factor = Math.min(figure.drawingHeight / Math.max(...cutouts.map(({ bounds }) => bounds.height)), (pixels - 14) / Math.max(...cutouts.map(({ bounds }) => bounds.width)));
  return Promise.all(cutouts.map(async ({ image, bounds, focusX, focusY }) => {
    const w = Math.max(1, Math.round(bounds.width * factor));
    const h = Math.max(1, Math.round(bounds.height * factor));
    const left = Math.max(1, Math.min(pixels - w - 1, Math.round(pixels / 2 - (focusX - bounds.left) * factor)));
    const top = figure.profile === "airborne"
      ? Math.max(1, Math.min(pixels - h - 1, Math.round(32 - (focusY - bounds.top) * factor)))
      : 56 - h;
    const input = await sharp(image).extract(bounds).resize(w, h, { fit: "fill", kernel: "nearest" }).png().toBuffer();
    return sharp({ create: { ...rgba, width: pixels, height: pixels } }).composite([{ input, left, top }]).png().toBuffer();
  }));
}

async function createSheet(frames: readonly Buffer[]) {
  return sharp({ create: { ...rgba, width, height } }).composite(frames.map((input, i) => ({
    input, left: (i % columns) * pixels, top: Math.floor(i / columns) * pixels,
  }))).png({ compressionLevel: 9 }).toBuffer();
}

async function makeAsset(key: string, source: string, name: string, sprite: SpriteArtwork, tags: string[], frames: readonly Buffer[]) {
  const sheet = await createSheet(frames);
  const base: PackageAsset = {
    id: stableId(key), version: 1, name, kind: "object-sheet", genres: ["fantasy"], tags, sprite, width, height,
    file: { path: `images/${key}.png`, bytes: sheet.length, sha256: digest(sheet) },
    slicing: { columns, rows, width: pixels, height: pixels, framePixels: pixels, spacing: 0, margin: 0 },
    frames: Array.from({ length: columns * rows }, (_, index) => ({
      index, name: `${spriteDirections[Math.floor(index / columns)]} pose ${index % columns + 1}`,
      category: "Sprites", subcategory: "Directional movement", tags: [], anchor: [.5, .875], footprint: [1, 1],
    })),
    families: ["mobile", "tactical"], animations: [], autotiles: [],
    license: {
      name: "Serrian Tide project artwork permission", creator: "Serrian Tide", copyright: "Serrian Tide project artwork",
      source: `Original ImageGen master and processing in ${root}/source/${source}.png.`,
      url: "https://github.com/Revty79/serrian-tide-website", cost: "no-cost",
      credits: "Serrian Tide project artwork. Original ImageGen master with retained frame registration and processing.",
      terms: "Approved for display, editing, player use and portable export within Serrian Tide projects, including the standalone RPG Creator. Preserve this source and credit when sharing.",
      display: true, modify: true, recipients: true, export: true,
    },
  };
  packageSprite.parse(base);
  const verified = await preparePixelImage(base, sheet).catch(error => {
    throw new Error(`Review the normalized poses for ${name}.`, { cause: error });
  });
  const runtime = verified.objects.find(object => object.type === "pixel")!.data;
  return { asset: packageSprite.parse({ ...base, render: verified.render }), sheet, runtime };
}

async function main() {
  const groups = [];
  for (const figure of figures) {
    let frames;
    try {
      const source = await readFile(path.join(root, "source", `${figure.key}.png`));
      frames = await posedFrames(figure, source);
    } catch (error) {
      throw new Error(`Check the master for ${figure.name}.`, { cause: error });
    }
    const attributes = {
      bodyFamily: figure.family, alignment: `${figure.key}-cardinal-v1`, locomotion: figure.locomotion,
      visualWidth: figure.profile === "grounded" ? 1 : 1.4, visualHeight: figure.drawingHeight / 32,
      movementStandard: "cardinal-v1" as const, clips: standardSpriteClips("cardinal-v1"),
    };
    const sprite: SpriteArtwork = figure.kind === "body" ? { ...attributes, kind: "body" } : { ...attributes, kind: "complete", creatureType: figure.creatureType };
    groups.push(await makeAsset(figure.key, figure.key, figure.name, sprite, figure.tags, frames));
    if (figure.key === "warden" || figure.key === "male-guard") {
      const name = figure.key === "warden" ? "Caravan warden" : "Station guard";
      groups.push(await makeAsset(`${figure.key}-preset`, figure.key, name, { ...attributes, kind: "complete" }, ["NPC preset", "guard", "traveler"], frames));
      const parts = await humanAppearanceParts(figure.key, frames, attributes);
      for (const part of parts) {
        groups.push(await makeAsset(part.slug, figure.key, part.name, part.sprite, [part.sprite.component, ...(part.sprite.equipment ? ["equipped item"] : [])], part.frames));
      }
    }
    if (figure.key === "draconic-man" || figure.key === "draconic-woman") {
      const parts = await draconicScaleParts(figure.key, frames, attributes);
      for (const part of parts) {
        groups.push(await makeAsset(part.slug, figure.key, part.name, part.sprite, part.sprite.palette ? ["scales", part.sprite.palette] : ["draconic", "equipped item"], part.frames));
      }
    }
    if (figure.kind === "body" && figure.key !== "warden" && figure.key !== "male-guard") {
      const parts = await additionalBodyParts(figure.key, figure.name, frames, attributes);
      for (const part of parts) groups.push(await makeAsset(part.slug, figure.key, part.name, part.sprite, ["wardrobe", part.sprite.component], part.frames));
    }
  }
  await mkdir(publicPath, { recursive: true });
  const smallFamilies = ["stocky", "gnome", "goblin", "smallfolk", "winged-elf"];
  for (const edition of [
    { key: "collection", label: "Directional sprites", filename: "manifest.json", package: "serrian-directional-sprites-v1.zip", filter: (asset: PackageAsset) => asset.sprite?.kind !== "layer" },
    { key: "parts", label: "Directional sprite parts", filename: "components.json", package: "serrian-directional-parts-v1.zip", filter: (asset: PackageAsset) => asset.sprite?.kind === "layer" && !asset.tags.includes("wardrobe") },
    { key: "wardrobe", label: "Directional wardrobes", filename: "wardrobe.json", package: "serrian-directional-wardrobes-v1.zip", filter: (asset: PackageAsset) => asset.tags.includes("wardrobe") && !smallFamilies.includes(asset.sprite!.bodyFamily) },
    { key: "small-wardrobe", label: "Compact directional wardrobes", filename: "compact-wardrobe.json", package: "serrian-compact-wardrobes-v1.zip", filter: (asset: PackageAsset) => asset.tags.includes("wardrobe") && smallFamilies.includes(asset.sprite!.bodyFamily) },
  ]) {
    const selected = groups.filter(({ asset }) => edition.filter(asset));
    const manifest = artworkPackageV3.parse({
      format: "serrian-artwork-package", version: 3, collection: {
        id: stableId(edition.key), version: 1, name: `Serrian Tide ${edition.label}`,
        description: "Original four-direction idle and movement cycles with shared ground anchors.",
        genres: ["fantasy"], tags: ["sprites", "movement"],
      },
      assets: selected.map(({ asset }) => asset), dependencies: [],
    });
    const encoded = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
    const files = new Map<string, Buffer>([["manifest.json", encoded]]);
    for (const { asset, runtime, sheet } of selected) {
      const render = asset.render!;
      files.set(asset.file.path, sheet);
      files.set(render.path, runtime);
      await writeFile(path.join(publicPath, path.basename(render.path)), runtime);
    }
    await writeFile(path.join(root, edition.filename), encoded);
    await writeFile(path.join("public/sprites", edition.package), writeArtworkZip(files));
  }

  // New identities let creators import the worked example alongside the built-in library.
  const exampleAssets = groups.filter(({ asset }) => ["images/warden.png", "images/warden-copper-topknot.png"].includes(asset.file.path));
  const example = artworkPackageV3.parse({
    format: "serrian-artwork-package", version: 3,
    collection: { id: stableId("workshop-example"), version: 1, name: "Directional workshop example",
      description: "A four-direction body and its registered hair layer.", genres: ["fantasy"], tags: ["sprites", "example"] },
    assets: exampleAssets.map(({ asset }) => ({
      ...asset, id: stableId(`workshop-${asset.id}`), name: `Workshop ${asset.name.toLowerCase()}`,
    })), dependencies: [],
  });
  const exampleFiles = new Map<string, Buffer>([["manifest.json", Buffer.from(JSON.stringify(example, null, 2) + "\n")]]);
  for (const { asset, sheet, runtime } of exampleAssets) {
    exampleFiles.set(asset.file.path, sheet);
    exampleFiles.set(asset.render!.path, runtime);
  }
  await writeFile("public/sprites/serrian-movement-workshop-example-v1.zip", writeArtworkZip(exampleFiles));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
