import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { artworkPackageV3, type ArtworkLicense, type PackageAsset } from "../src/features/map-rendering/artwork-package";
import { type SpriteArtwork, spriteDirections } from "../src/features/appearances/sprite-artwork";
import { preparePixelImage } from "../src/features/worlds/artwork-storage";
import { writeArtworkZip } from "../src/features/worlds/artwork-zip";

const root = "data/sprites/starter-v1";
const output = "public/sprites";
const pixels = 128;
const transparent = "#00000000";
const box = { width: pixels, height: pixels, channels: 4 as const, background: transparent };
const digest = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
function uuid(name: string) {
  const hash = digest(`serrian-tide:official:sprites:starter-v1:${name}`);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

const licenseFor = (source: string): ArtworkLicense => ({
  creator: "Serrian Tide", copyright: "Serrian Tide project artwork", name: "Serrian Tide project artwork permission",
  url: "https://github.com/Revty79/serrian-tide-website", source: `Original ImageGen master and prompt retained in ${root}/source/${source}.`,
  cost: "no-cost", credits: "Original Serrian Tide production artwork. ImageGen master, transparent frames and portable metadata retained.",
  terms: "Approved for display, editing, player use and portable export within Serrian Tide projects. Reusable by the Serrian Tide project in other Serrian Tide products, including the standalone RPG Creator. The source and credit travel with an exported package.",
  display: true, modify: true, recipients: true, export: true,
});

type Bounds = { left: number; top: number; width: number; height: number };
async function trim(buffer: Buffer, region: Bounds) {
  const extracted = await sharp(buffer).extract(region).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = region.width, top = region.height, right = -1, bottom = -1;
  for (let y = 0; y < region.height; y++) {
    for (let x = 0; x < region.width; x++) {
      if (extracted.data[(y * region.width + x) * 4 + 3] < 96) continue;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) throw new Error("A sprite master cell contains no visible artwork.");
  const width = right - left + 1, height = bottom - top + 1;
  const image = await sharp(buffer).extract({ left: region.left + left, top: region.top + top, width, height }).png().toBuffer();
  return { image, width, height };
}

async function sourceCells(name: string, columns: number, rows: number) {
  const input = await readFile(path.join(root, "source", `${name}.png`));
  const info = await sharp(input).metadata();
  if (!info.hasAlpha) throw new Error(`The ${name} master does not retain transparency.`);
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const left = Math.floor(x * info.width / columns), top = Math.floor(y * info.height / rows);
    cells.push(await trim(input, { left, top, width: Math.floor((x + 1) * info.width / columns) - left, height: Math.floor((y + 1) * info.height / rows) - top }));
  }
  return cells;
}

type Cutout = Awaited<ReturnType<typeof trim>>;
async function place(cutout: Cutout, { width, height, bottom, center = 64, resize = false }: { width: number; height: number; bottom: number; center?: number; resize?: boolean }) {
  const factor = Math.min(width / cutout.width, height / cutout.height);
  const w = resize ? width : Math.max(1, Math.round(cutout.width * factor));
  const h = resize ? height : Math.max(1, Math.round(cutout.height * factor));
  const input = await sharp(cutout.image).resize(w, h, { fit: "fill", kernel: "nearest" }).png().toBuffer();
  return sharp({ create: box }).composite([{ input, left: Math.round(center - w / 2), top: bottom - h }]).png({ compressionLevel: 9 }).toBuffer();
}

function still(bodyFamily: string, alignment: string, visualWidth: number, visualHeight: number) {
  return { bodyFamily, alignment, visualWidth, visualHeight, locomotion: "none" as const, clips: [{ direction: "south" as const, motion: "idle" as const, frames: [0], milliseconds: 180 }] };
}

function walk(bodyFamily: string, alignment: string): SpriteArtwork {
  return { ...still(bodyFamily, alignment, 1.2, 1.45), kind: "body", locomotion: "walk", clips: spriteDirections.flatMap((direction, row) => {
    const neutral = row * 3;
    return [
      { direction, motion: "idle", frames: [neutral], milliseconds: 180 },
      { direction, motion: "move", frames: [neutral + 1, neutral, neutral + 2, neutral], milliseconds: 145 },
    ];
  }) };
}

async function pack(name: string, slug: string, source: string, metadata: SpriteArtwork, sheet: Buffer, columns: number, rows: number, genres: string[]) {
  const base: PackageAsset = {
    id: uuid(slug), version: 1, kind: "object-sheet", name, genres, tags: [metadata.bodyFamily, metadata.palette ?? "original"], sprite: metadata,
    file: { path: `images/${slug}.png`, bytes: sheet.length, sha256: digest(sheet) }, width: pixels * columns, height: pixels * rows,
    slicing: { columns, rows, width: pixels, height: pixels, framePixels: pixels, margin: 0, spacing: 0 },
    frames: Array.from({ length: columns * rows }, (_, index) => ({ index, name: `${name}, pose ${index + 1}`, category: "Sprites", subcategory: "Starter appearances", tags: [], anchor: [.5, .875], footprint: [1, 1] })),
    families: ["tactical"], animations: [], autotiles: [], license: licenseFor(source),
  };
  const verified = await preparePixelImage(base, sheet);
  const runtime = verified.objects.find(object => object.type === "pixel")!.data;
  return { asset: { ...base, render: verified.render }, sheet, runtime, slug };
}

async function main() {
  await mkdir(output, { recursive: true });
  await mkdir(path.join(output, "starter-v1"), { recursive: true });
  await mkdir(path.join(root, "sheets"), { recursive: true });
  const stand = { width: 112, height: 97, bottom: 112 };
  const groups = [];
  const bodies = await sourceCells("body-study", 3, 2);
  const bodyPlans = [
    ["Indigo surveyor", "indigo-surveyor", "humanoid", 97], ["Silverbough wayfinder", "silverbough", "elflike", 100],
    ["Copper forgekeeper", "copper-forgekeeper", "stocky", 81], ["Lynx caravan scout", "lynx-scout", "bestial", 100],
    ["Rivercoil traveler", "rivercoil", "serpentine", 94], ["Amber primate surveyor", "amber-primate", "primate", 84],
  ] as const;
  for (const [index, [name, slug, family, height]] of bodyPlans.entries()) {
    const studio = still(family, `${slug}-v1`, 1.35, height / 65);
    groups.push(await pack(name, slug, "body-study", { ...studio, kind: "complete" }, await place(bodies[index], { ...stand, height }), 1, 1, ["fantasy", "travel"]));
  }
  const draconic = await sourceCells("draconic-walk", 3, 4);
  const frames = await Promise.all(draconic.map(frame => place(frame, stand)));
  const walkingSheet = await sharp({ create: { ...box, width: pixels * 3, height: pixels * 4 } }).composite(frames.map((input, index) => ({ input, left: index % 3 * pixels, top: Math.floor(index / 3) * pixels }))).png().toBuffer();
  groups.push(await pack("Bronze draconic wayfarer", "bronze-draconic-walk", "draconic-walk", walk("draconic", "draconic-traveler-v1"), walkingSheet, 3, 4, ["fantasy"]));

  const creatures = await sourceCells("creature-study", 3, 2);
  const creaturePlans = [
    ["Wolf", "wolf", "quadruped", "Animal", 85, 69, 1.35, 1.1], ["Bandit lookout", "bandit-lookout", "humanoid", "Humanoid", 97, 96, 1, 1.5],
    ["Grovehorn", "grovehorn", "quadruped", "Fantastic beast", 119, 105, 2.5, 2.15], ["Smolderbat", "smolderbat", "flying", "Fantastic beast", 115, 78, 1.95, 1.5],
    ["Cairncoil", "cairncoil", "quadruped", "Fantastic beast", 105, 88, 1.55, 1.2], ["Compasscarab", "compasscarab", "unusual", "Fantastic arthropod", 94, 82, 1.3, 1.1],
  ] as const;
  for (const [index, [name, slug, family, creatureType, width, height, visualWidth, visualHeight]] of creaturePlans.entries()) {
    groups.push(await pack(name, slug, "creature-study", { ...still(family, `${slug}-v1`, visualWidth, visualHeight), kind: "complete", creatureType }, await place(creatures[index], { ...stand, width, height }), 1, 1, ["fantasy", "modern"]));
  }

  const npc = await sourceCells("npc-study", 3, 2);
  const presets = [
    ["Village gardener", "npc-gardener", "fantasy"], ["Market merchant", "npc-merchant", "fantasy"],
    ["Gate guard", "npc-guard", "fantasy"], ["Coastal traveler", "npc-traveler", "modern"],
    ["Station explorer", "npc-explorer", "science-fiction"], ["Civic official", "npc-official", "fantasy"],
  ] as const;
  for (const [index, [name, slug, genre]] of presets.entries()) {
    const group = await pack(name, slug, "npc-study", { ...still("humanoid", `${slug}-v1`, 1.2, 1.5), kind: "complete" }, await place(npc[index], stand), 1, 1, [genre]);
    group.asset.tags.push("NPC preset");
    groups.push(group);
  }

  const modular = await sourceCells("human-components-alpha", 4, 2);
  const human = still("humanoid", "human-studio-front-v1", 1, 1.5);
  const humanParts = [
    { label: "Copper complexion", slug: "human-copper", sprite: { ...human, kind: "body", palette: "Copper" }, dimensions: { width: 46, height: 96, bottom: 112, resize: true }, genres: ["fantasy", "modern", "science-fiction"] },
    { label: "Deep umber complexion", slug: "human-umber", sprite: { ...human, kind: "body", palette: "Deep umber" }, dimensions: { width: 46, height: 96, bottom: 112, resize: true }, genres: ["fantasy", "modern", "science-fiction"] },
    { label: "Blue road tunic", slug: "human-blue-tunic", sprite: { ...human, kind: "layer", component: "clothing" }, dimensions: { width: 49, height: 39, bottom: 81, resize: true }, genres: ["fantasy"] },
    { label: "Olive bomber jacket", slug: "human-bomber", sprite: { ...human, kind: "layer", component: "clothing" }, dimensions: { width: 49, height: 35, bottom: 77, resize: true }, genres: ["modern"] },
    { label: "Ivory expedition armor", slug: "human-expedition-armor", sprite: { ...human, kind: "layer", component: "armor" }, dimensions: { width: 51, height: 35, bottom: 76, resize: true }, genres: ["science-fiction"] },
    { label: "Copper swept hair", slug: "human-swept-hair", sprite: { ...human, kind: "layer", component: "hair", palette: "Copper" }, dimensions: { width: 30, height: 22, bottom: 36, resize: true }, genres: ["fantasy", "modern", "science-fiction"] },
    { label: "Charcoal side braid", slug: "human-side-braid", sprite: { ...human, kind: "layer", component: "hair", palette: "Charcoal" }, dimensions: { width: 38, height: 56, bottom: 68, center: 67, resize: true }, genres: ["fantasy", "modern", "science-fiction"] },
    { label: "Turquoise clasp", slug: "human-turquoise-clasp", sprite: { ...human, kind: "layer", component: "accessory" }, dimensions: { width: 19, height: 23, bottom: 67, center: 65 }, genres: ["fantasy", "science-fiction"] },
  ] satisfies Array<{ label: string; slug: string; sprite: SpriteArtwork; dimensions: Parameters<typeof place>[1]; genres: string[] }>;
  for (const [index, { label, slug, sprite, dimensions, genres }] of humanParts.entries()) {
    groups.push(await pack(label, slug, "human-components-alpha", sprite, await place(modular[index], dimensions), 1, 1, genres));
  }
  const additional = await sourceCells("orcs-and-facial-hair-alpha", 3, 1);
  groups.push(await pack("Orc trail warden", "orc-trail-warden", "orcs-and-facial-hair-alpha", { ...still("orcish", "orc-trail-warden-v1", 1.25, 1.5), kind: "complete" }, await place(additional[0], stand), 1, 1, ["fantasy"]));
  for (const [index, [name, slug, palette]] of [["Close umber beard", "human-umber-beard", "Umber"], ["Copper moustache and beard", "human-copper-beard", "Copper"]].entries()) {
    const sheet = await place(additional[index + 1], { width: 24, height: 11, bottom: 47, resize: true });
    groups.push(await pack(name, slug, "orcs-and-facial-hair-alpha", { ...human, kind: "layer", component: "facial-hair", palette }, sheet, 1, 1, ["fantasy", "modern", "science-fiction"]));
  }

  const manifest = artworkPackageV3.parse({
    format: "serrian-artwork-package", version: 3, collection: { id: uuid("collection"), version: 1, name: "Serrian Tide starter sprites",
      description: "Original character, creature and modular appearance artwork from the Serrian Tide project.", genres: ["fantasy", "modern", "science-fiction"], tags: ["sprites", "starter"] },
    dependencies: [], assets: groups.map(group => group.asset),
  });
  const files = new Map<string, Buffer>();
  files.set("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n"));
  const sheets = groups.map(group => ({ ...group, file: group.asset.file.path.split("/").pop()! }));
  for (const { asset, file, sheet, runtime } of sheets) {
    await writeFile(path.join(root, "sheets", file), sheet);
    files.set(asset.file.path, sheet);
    files.set(asset.render!.path, runtime);
    await writeFile(path.join(output, "starter-v1", path.basename(asset.render!.path)), runtime);
  }
  await writeFile(path.join(root, "manifest.json"), files.get("manifest.json")!);
  await writeFile(path.join(output, "serrian-starter-sprites-v1.zip"), writeArtworkZip(files));
  const exampleGroups = sheets.filter(group => ["human-copper", "human-blue-tunic", "bronze-draconic-walk"].includes(group.slug));
  const example = artworkPackageV3.parse({ ...manifest,
    collection: { ...manifest.collection, id: uuid("workshop-example-collection"), name: "Sprite workshop example" },
    assets: exampleGroups.map(group => ({ ...group.asset, id: uuid(`workshop-example:${group.slug}`) })),
  });
  const exampleFiles = new Map<string, Buffer>([["manifest.json", Buffer.from(JSON.stringify(example, null, 2) + "\n")]]);
  for (const { asset, sheet, runtime } of exampleGroups) {
    exampleFiles.set(asset.file.path, sheet);
    exampleFiles.set(asset.render!.path, runtime);
  }
  await writeFile(path.join(output, "sprite-workshop-example-v1.zip"), writeArtworkZip(exampleFiles));
  console.log(`Prepared and validated ${manifest.assets.length} original sprite sheets.`);
}

void main().catch(error => { console.error(error); process.exitCode = 1; });
