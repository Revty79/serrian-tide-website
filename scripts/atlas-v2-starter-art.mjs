/** Deterministic slicing/resolution comparison of the original generated sheet.
 * No new pictorial content is synthesized here. Never replace the source file. */
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";

const root = "public/atlas-v2/starter/v1", source = await readFile(`${root}/source-alpha-v2.png`);
const meta = await sharp(source).metadata();
assert(meta.width && meta.height && meta.hasAlpha);
const names = ["grass", "dirt", "sand", "stone", "water", "road-east-west", "road-north-south", "crossroads", "tree", "shrub", "boulder", "well", "cottage", "palisade", "gate", "wood-floor"];
const variants = [];
for (const size of [32, 64, 128]) {
  const cells = [];
  for (let frame = 0; frame < 16; frame++) {
    const x = frame % 4, y = Math.floor(frame / 4);
    const left = Math.round(x * meta.width / 4), top = Math.round(y * meta.height / 4);
    const width = Math.round((x + 1) * meta.width / 4) - left, height = Math.round((y + 1) * meta.height / 4) - top;
    const input = await sharp(source).extract({ left, top, width, height }).resize(size, size, { kernel: "nearest" }).png().toBuffer();
    cells.push({ input, left: x * size, top: y * size });
  }
  const bytes = await sharp({ create: { width: size * 4, height: size * 4, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cells).png().toBuffer();
  await writeFile(`${root}/tiles-${size}.png`, bytes);
  variants.push({ framePixels: size, width: size * 4, height: size * 4, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
}
const { data } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
let transparent = 0; for (let i = 3; i < data.length; i += 4) if (data[i] === 0) transparent++;
assert(transparent > 0, "Object cells must contain actual transparency");
const provenance = {
  version: 1, id: "serrian-village-starter", artworkVersion: 1,
  origin: "Original artwork generated for Serrian Tide using the built-in image_gen tool; no third-party asset pack or RPG Creator input.",
  source: { file: "source-alpha-v2.png", width: meta.width, height: meta.height, bytes: source.length, sha256: createHash("sha256").update(source).digest("hex"), transparentPixels: transparent },
  earlierAttempt: "source-v1.png is retained unchanged. Its alpha channel had no zero-alpha pixels; it failed the object transparency check. A targeted built-in image_gen background-extraction edit produced this source.",
  requestedDescription: "Original top-down 16-bit pixel-art environment sheet, 4 columns by 4 rows, muted natural palette, upper-left light and lower-right shadows. Grass, dirt, sand, stone; blue water, horizontal dirt road in grass, vertical dirt road in grass, crossroads in grass; tree, shrub, boulder, well; red-roof cottage with bottom entrance, palisade, gate, wood floor. Terrain cells opaque and seamless; objects transparent, centered, contained with margin. No text, grid, copyrighted characters, logos or watermark.",
  processing: "Proportional rounded integer source-cell boundaries; nearest-neighbor resize; exact 4-by-4 RGBA packing. Source retained unchanged. Resolution variants share the same art.",
  perspective: "Top-down ground with small front-facing architectural facades", columns: 4, rows: 4,
  frames: names.map((name, frame) => ({ frame, name, category: frame < 8 || frame === 15 ? "terrain" : "object" })),
  variants, acceptance: "Foundation comparison artwork. Final seam, palette and village review belongs to Pass 2E/2F and independent owner review."
};
await writeFile(`${root}/provenance.json`, JSON.stringify(provenance, null, 2) + "\n");
console.log(JSON.stringify({ source: provenance.source, variants }));
