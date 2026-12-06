import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { artworkPackageV3 } from "../src/features/map-rendering/artwork-package";
import { spriteDirections } from "../src/features/appearances/sprite-artwork";

const output = "artifacts/sprite-appearances";
const sheet = "public/atlas-v2/starter/v2/tiles-64.png";
const edition = artworkPackageV3.parse(JSON.parse(readFileSync("data/sprites/starter-v1/manifest.json", "utf8")));
const asset = (name: string) => edition.assets.find(value => value.name === name)!;
const color = "#0a1722";
const background = (width: number, height: number, chroma = color) => ({ width, height, channels: 4 as const, background: chroma });
const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

async function frame(sprite: typeof edition.assets[number], index = 0, size = 128) {
  const source = path.join("public/sprites/starter-v1", path.basename(sprite.render!.path));
  const { columns, framePixels } = sprite.slicing;
  return sharp(source).extract({ left: index % columns * framePixels, top: Math.floor(index / columns) * framePixels, width: framePixels, height: framePixels })
    .resize(size, size, { kernel: "nearest" }).png().toBuffer();
}

function label(text: string, width: number) {
  return Buffer.from(`<svg width="${width}" height="25" xmlns="http://www.w3.org/2000/svg"><text x="${width / 2}" y="18" text-anchor="middle" fill="#e1ebef" font-family="sans-serif" font-size="13">${escape(text)}</text></svg>`);
}

async function terrain(index: number) {
  return sharp(sheet).extract({ left: index % 8 * 64, top: Math.floor(index / 8) * 64, width: 64, height: 64 }).png().toBuffer();
}

async function scene(tile: number, figures: { name: string; x: number; y: number; size: number }[], props: { tile: number; x: number; y: number }[] = []) {
  const floor = await terrain(tile);
  const base = await sharp({ create: background(384, 192) }).composite([{ input: floor, tile: true }]).png().toBuffer();
  const overlays = await Promise.all(props.map(async prop => ({ input: await terrain(prop.tile), left: prop.x, top: prop.y })));
  const characters = await Promise.all(figures.map(async figure => ({ input: await frame(asset(figure.name), 0, figure.size), left: figure.x, top: figure.y })));
  return sharp(base).composite([...overlays, ...characters]).png().toBuffer();
}

async function review() {
  await mkdir(output, { recursive: true });
  const contact = [];
  for (const [index, sprite] of edition.assets.entries()) {
    const x = (index % 6) * 166, y = Math.floor(index / 6) * 138;
    contact.push({ input: await frame(sprite, 0, 112), left: x + 27, top: y });
    contact.push({ input: label(sprite.name, 166), left: x, top: y + 108 });
  }
  await sharp({ create: background(996, 138 * Math.ceil(edition.assets.length / 6)) }).composite(contact).png().toFile(path.join(output, "starter-contact-sheet.png"));

  const assembly = await Promise.all(["Copper complexion", "Blue road tunic", "Copper swept hair", "Close umber beard", "Turquoise clasp"].map(name => frame(asset(name))));
  const composite = await sharp({ create: background(128, 128, "#00000000") }).composite(assembly.map(input => ({ input }))).png().toBuffer();
  const rgba = await sharp(composite).raw().toBuffer();
  assert.equal(rgba[(17 * 128 + 40) * 4 + 3], 0, "A modular component must leave air around the head transparent.");
  assert.equal(rgba[(64 * 128 + 37) * 4 + 3], 0, "A modular component must leave air beside the arms transparent.");
  const enlarged = await sharp(composite).resize(256, 256, { kernel: "nearest" }).png().toBuffer();
  await sharp({ create: background(390, 282) }).composite([{ input: enlarged, left: 0, top: 10 }, { input: composite, left: 255, top: 125 }]).png().toFile(path.join(output, "modular-sprite-proof.png"));

  const samples = await Promise.all([
    scene(0, [{ name:"Bronze draconic wayfarer", x:16,y:37,size:95 }, {name:"Grovehorn",x:117,y:18,size:145},{name:"Wolf",x:267,y:65,size:96}]),
    scene(15, [{name:"Market merchant",x:50,y:56,size:80},{name:"Civic official",x:143,y:72,size:92},{name:"Village gardener",x:245,y:65,size:85}], [{tile:28,x:139,y:0},{tile:29,x:208,y:22},{tile:26,x:22,y:8}]),
    scene(12, [{name:"Station explorer",x:24,y:85,size:88},{name:"Cairncoil",x:135,y:57,size:108},{name:"Smolderbat",x:247,y:6,size:124}], [{tile:31,x:3,y:4},{tile:20,x:273,y:119}]),
  ]);
  await sharp({ create: background(1176, 218) }).composite(samples.flatMap((input, index) => [{ input, left:index * 392, top:0 }, { input:label(["Open terrain","Furnished interior","Underground"][index],384),left:index*392,top:192 }])).png().toFile(path.join(output,"starter-scenes.png"));

  const drake = asset("Bronze draconic wayfarer");
  const directions = await Promise.all(spriteDirections.map(async direction => {
    const clip = drake.sprite.clips.find(value => value.direction === direction && value.motion === "move")!;
    return Promise.all(clip.frames.map(index => frame(drake,index)));
  }));
  const panels = await Promise.all(directions[0].map((_, index) => sharp(directions.map(facing => facing[index]), { join: { across:4, shim:12, background: color } }).png().toBuffer()));
  await sharp(panels, { join: { animated:true } }).gif({ delay:145, loop:0 }).toFile(path.join(output,"draconic-direction-preview.gif"));
  await writeFile(path.join(output,"artwork-review.json"),JSON.stringify({ sheets:edition.assets.length, normalizedCanvas:128, modularTransparency:true, scenes:["terrain","interior","underground"], directions:spriteDirections },null,2)+"\n");
}

void review().catch(error => { console.error(error); process.exitCode = 1; });
