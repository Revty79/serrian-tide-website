import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import figureManifest from "../data/sprites/movement-v1/manifest.json";
import layerManifest from "../data/sprites/movement-v1/components.json";
import wardrobeManifest from "../data/sprites/movement-v1/wardrobe.json";
import { artworkPackageV3, packageSprite } from "../src/features/map-rendering/artwork-package";
import { spriteImageIssue } from "../src/features/appearances/sprite-image-validation";
import { spriteWorkshopExamples } from "../src/features/appearances/sprite-workshop-examples";
import { writeArtworkZip } from "../src/features/worlds/artwork-zip";

const output = "public/sprites/workshop";
const digest = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
function newId(name: string) {
  const hash = digest(`serrian-tide:sprite-workshop:v1:${name}`);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

type Source = {
  key: string;
  name: string;
  tint?: readonly [number, number, number];
  beard?: true;
};

const examples: Record<typeof spriteWorkshopExamples[number][0], readonly Source[]> = {
  "body-foundations": [
    { key: "male-guard", name: "Workshop body • masculine, broad" },
    { key: "warden", name: "Workshop body • feminine, athletic" },
  ],
  hairstyles: [{ key: "male-guard-copper-topknot", name: "Workshop ash topknot", tint: [112, 151, 165] }],
  "facial-hair": [{ key: "male-guard", name: "Workshop silver beard", beard: true }],
  coloration: [{ key: "male-guard-warm-complexion", name: "Workshop copper complexion" }],
  clothing: [{ key: "male-guard-earth-tunic", name: "Workshop harbor jacket", tint: [82, 153, 168] }],
  accessories: [{ key: "elf-woman-copper-circlet", name: "Workshop copper circlet" }],
  equipment: [{ key: "male-guard-shield", name: "Workshop harbor shield", tint: [82, 151, 145] }],
  creature: [{ key: "wolf", name: "Workshop woodland wolf", tint: [173, 146, 114] }],
  "npc-preset": [{ key: "male-guard-preset", name: "Workshop harbor sentry" }],
  "alternate-form": [{ key: "fox-form", name: "Workshop red fox form" }],
};

async function tintImage(image: Buffer, tint: readonly [number, number, number]) {
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let p = 0; p < data.length; p += 4) {
    if (!data[p + 3]) continue;
    const intensity = (data[p] * .25 + data[p + 1] * .5 + data[p + 2] * .25) / 128;
    for (let channel = 0; channel < 3; channel++) data[p + channel] = Math.min(255, Math.round(tint[channel] * intensity));
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

async function silverBeard() {
  const width = 384, height = 256;
  const sheet = Buffer.alloc(width * height * 4);
  // Centers of the chin and upper beard on the broad body, for each pose.
  const anchors = [
    [[32, 22], [33, 21], [32, 21], [32, 21], [33, 21], [32, 22]],
    [[27, 22], [26, 22], [26, 23], [27, 22], [27, 23], [27, 22]],
    [[35, 22], [36, 22], [36, 22], [35, 22], [36, 22], [35, 22]],
  ];
  const front = ["..+++..", ".+###+.", "+#@###+", ".##@##.", "..#+#..", "...+..."];
  const profile = ["..++..", ".+#@+.", "+###+.", ".#@#..", "..#+.."];
  const colors = { "+": [54, 48, 47], "#": [129, 130, 141], "@": [186, 189, 195] };
  for (const [row, poses] of anchors.entries()) {
    for (const [column, [x, y]] of poses.entries()) {
      const shape = row === 0 ? front : profile;
      for (const [dy, stroke] of shape.entries()) {
        for (const [dx, color] of Array.from(stroke).entries()) {
          if (color === ".") continue;
          const px = column * 64 + x + (row === 2 ? 3 - dx : dx - 3);
          const py = row * 64 + y + dy;
          sheet.set([...colors[color as keyof typeof colors], 255], (py * width + px) * 4);
        }
      }
    }
  }
  return sharp(sheet, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

async function main() {
  await mkdir(output, { recursive: true });
  const assets = [...figureManifest.assets, ...layerManifest.assets, ...wardrobeManifest.assets];
  for (const [key, label, description] of spriteWorkshopExamples) {
    const files = new Map<string, Buffer>();
    const collectionAssets = [];
    for (const example of examples[key]) {
      const source = packageSprite.parse(assets.find(asset => asset.file.path === `images/${example.key}.png`));
      const { render, ...asset } = source;
      const original = await readFile(path.join("public/sprites/movement-v1", path.basename(render!.path)));
      const image = example.beard ? await silverBeard() : example.tint ? await tintImage(original, example.tint) : original;
      const file = { path: `images/${example.beard ? "silver-beard" : example.key}.png`, sha256: digest(image), bytes: image.length };
      const sprite = example.beard ? { ...asset.sprite, kind: "layer" as const, component: "facial-hair" as const, hiddenFacings: ["north" as const] } : asset.sprite;
      const entry = packageSprite.parse({
        ...asset, id: newId(`${key}/${example.key}`), name: example.name, file, sprite,
        tags: [...asset.tags, "sprite workshop", key],
        license: {
          ...asset.license,
          source: `${asset.license.source} ${example.beard || example.tint ? "Workshop variant in scripts/build-sprite-workshop-examples.ts." : "Copied with a distinct workshop identity for import practice."}`,
        },
      });
      const issue = spriteImageIssue(entry.sprite, entry, await sharp(image).ensureAlpha().raw().toBuffer());
      if (issue) throw Error(`${example.name}: ${issue}`);
      files.set(file.path, image);
      collectionAssets.push(entry);
    }
    const manifest = artworkPackageV3.parse({
      format: "serrian-artwork-package", version: 3,
      collection: { id: newId(key), version: 1, name: `Sprite workshop • ${label}`, description,
        genres: ["fantasy"], tags: ["sprite workshop", key] },
      assets: collectionAssets, dependencies: [],
    });
    files.set("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n"));
    await writeFile(path.join(output, `${key}.zip`), writeArtworkZip(files));
  }
}

void main().catch(error => { console.error(error); process.exitCode = 1; });
