import sharp from "sharp";
import { spriteDirections, type SpriteArtwork } from "../src/features/appearances/sprite-artwork";

type Point = readonly [number, number];
type Grip = readonly [right: Point, left: Point];
type Layer = Extract<SpriteArtwork, { kind: "layer" }>;
const pixels = 64;
const transparentFrame = () => Buffer.alloc(pixels * pixels * 4);
const rgb = (hex: string) => Buffer.from(hex, "hex");
function colorPixel(frame: Buffer, x: number, y: number, hex: string) {
  if (x < 0 || y < 0 || x >= pixels || y >= pixels) return;
  const index = (y * pixels + x) * 4;
  rgb(hex).copy(frame, index);
  frame[index + 3] = 255;
}

function line(frame: Buffer, from: Point, to: Point, color: string) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let i = 0; i <= steps; i++) colorPixel(frame, Math.round(from[0] + dx * i / steps), Math.round(from[1] + dy * i / steps), color);
}

function shield(frame: Buffer, [x, y]: Point, side: number) {
  const offset = x + side * 2;
  const widths = [5, 7, 8, 8, 8, 7, 7, 6, 5, 4, 3, 1];
  for (const [row, span] of widths.entries()) {
    const left = offset - Math.floor(span / 2);
    line(frame, [left, y + row - 5], [left + span, y + row - 5], "262329");
    if (span > 3) line(frame, [left + 1, y + row - 5], [left + span - 1, y + row - 5], row < 4 ? "b79a65" : "796043");
    if (span > 5 && row > 0) line(frame, [left + 2, y + row - 5], [left + span - 2, y + row - 5], row > 5 ? "304156" : "526e81");
  }
  line(frame, [offset, y - 2], [offset, y + 3], "a9b5a6");
  colorPixel(frame, offset - side, y, "d9d4b0");
}

function weapon(frame: Buffer, [x, y]: Point, side: number, axe: boolean) {
  const blade: Point = [x + side * (axe ? 6 : 9), y - (axe ? 12 : 17)];
  line(frame, [x - side, y + 2], blade, "232429");
  line(frame, [x - side, y + 2], [x + side, y - 2], "67503b");
  line(frame, [x + side, y - 3], blade, axe ? "936647" : "b6c9cc");
  if (axe) {
    const [bx, by] = blade;
    for (let row = 0; row < 6; row++) {
      const length = row === 0 || row === 5 ? 2 : 4;
      line(frame, [bx, by + row - 2], [bx + side * length, by + row - 2], "283237");
      line(frame, [bx + side, by + row - 2], [bx + side * (length - 1), by + row - 2], row < 3 ? "a9c4c5" : "697f8a");
    }
  } else {
    line(frame, [x + side * 2, y - 3], [blade[0] + side, blade[1]], "687782");
    line(frame, [x - side * 2, y - 4], [x + side * 3, y - 1], "aa8450");
    colorPixel(frame, blade[0], blade[1] + 1, "e2dfd1");
  }
}

// Frame-local centers measured on the original normalized figures. Order is
// right hand then left hand, six poses per direction, S/W/E/N.
const warden: Grip[] = [
  [[24,39],[40,38]], [[24,34],[42,35]], [[26,36],[39,36]], [[22,35],[40,37]], [[27,37],[39,36]], [[24,39],[40,39]],
  [[33,36],[32,40]], [[40,39],[23,36]], [[36,38],[27,35]], [[40,40],[24,36]], [[39,37],[24,34]], [[33,36],[32,40]],
  [[33,40],[33,36]], [[24,37],[42,34]], [[35,36],[30,35]], [[25,38],[39,35]], [[25,37],[38,33]], [[33,39],[33,35]],
  [[40,39],[25,39]], [[42,34],[23,38]], [[39,35],[26,39]], [[40,37],[23,37]], [[40,34],[26,37]], [[40,39],[25,39]],
];
const guard: Grip[] = [
  [[23,40],[42,39]], [[25,36],[42,34]], [[25,35],[42,34]], [[22,36],[40,36]], [[26,36],[42,32]], [[23,39],[42,38]],
  [[31,38],[32,40]], [[42,39],[21,35]], [[39,34],[25,40]], [[39,40],[22,32]], [[42,39],[25,34]], [[32,38],[32,40]],
  [[31,39],[33,38]], [[40,37],[25,36]], [[25,38],[37,33]], [[26,40],[39,34]], [[37,37],[26,37]], [[32,40],[33,38]],
  [[42,38],[22,38]], [[42,31],[22,37]], [[42,34],[22,38]], [[42,36],[22,31]], [[42,32],[22,37]], [[43,38],[22,38]],
];

const equipmentDesigns = {
  sword: { name: "Iron sword", equipment: { slot: "main-hand", state: "wielded" }, placement: { west: "behind", north: "behind" } },
  axe: { name: "Tempered hand axe", equipment: { slot: "main-hand", state: "wielded" }, placement: { west: "behind", north: "behind" } },
  shield: { name: "Painted field shield", equipment: { slot: "off-hand", state: "wielded" }, placement: { east: "behind", north: "behind" } },
  armor: { name: "Riveted field armor", equipment: { slot: "torso", state: "worn" } },
  helmet: { name: "Riveted field helmet", equipment: { slot: "head", state: "worn", occludes: ["hair", "crest"] } },
} satisfies Record<string, { name: string; equipment: Layer["equipment"]; placement?: Layer["placement"] }>;

function bodyTone([r, g, b]: Buffer, shade: Point): [number, number, number] {
  const [red, blue] = shade;
  const light = r * .25 + g * .55 + b * .2;
  return [Math.min(255, Math.round(light * red)), Math.round(light * .93), Math.min(255, Math.round(light * blue))];
}

function tintPixel(result: Buffer, source: Buffer, index: number, shade: Point) {
  const color = bodyTone(source.subarray(index, index + 3), shade);
  result[index] = color[0];
  result[index + 1] = color[1];
  result[index + 2] = color[2];
  result[index + 3] = source[index + 3];
}

function costume(source: Buffer, wardenProfile: boolean, type: "tunic" | "armor" | "coloration") {
  const result = transparentFrame();
  for (let y = 10; y <= 49; y++) for (let x = 16; x <= 49; x++) {
    const index = (y * pixels + x) * 4;
    if (!source[index + 3]) continue;
    const [r, g, b] = source.subarray(index, index + 3);
    const coolCloth = b > r * 1.08 && b > g;
    const warmCloth = r > b * 1.18 && r > g * 1.22 && r <= 108;
    const exposed = r > 105 && r > g * 1.17 && g > b * 1.13;
    if (type === "coloration") {
      if (exposed && y < 42) tintPixel(result, source, index, wardenProfile ? [1.04, .87] : [1.34, .72]);
      continue;
    }
    if (type === "armor" && (y < 24 || y > 36 || Math.abs(x - 32) > 7)) continue;
    if (y < 23 || !(wardenProfile ? coolCloth : warmCloth)) continue;
    const shade: Point = type === "armor" ? [.93, 1.21] : wardenProfile ? [1.7, .72] : [.83, .76];
    tintPixel(result, source, index, shade);
    if (type === "armor" && (y + 2 * (x % 2)) % 4 === 0) colorPixel(result, x, y, y % 2 === 0 ? "8196a2" : "556672");
  }
  return result;
}

function headTop(source: Buffer) {
  let top = 0;
  while (top < 22 && !source.subarray(top * pixels * 4, (top + 1) * pixels * 4).some((alpha, index) => index % 4 === 3 && alpha)) top++;
  return top;
}

function helmet(source: Buffer, facing: typeof spriteDirections[number]) {
  const result = transparentFrame();
  const top = headTop(source);
  const cap = [2, 4, 5, 6, 6, 6, 6, 5, 5, 4, 3];
  const center = facing === "west" ? 31 : 32;
  for (const [row, half] of cap.entries()) {
    const y = top + row - 1;
    line(result, [center - half, y], [center + half, y], "242630");
    line(result, [center - half + 1, y], [center + half - 1, y], row === 1 || row === 6 ? "acb7b1" : row < 5 ? "687a88" : "4c5665");
  }
  line(result, [center - 2, top + 2], [center - 2, top + 5], "9cb3bd");
  if (facing === "south") line(result, [center, top + 7], [center, top + 11], "8d9ea2");
  return result;
}

function topknot(source: Buffer, facing: typeof spriteDirections[number], silver: boolean) {
  const result = transparentFrame();
  const top = headTop(source);
  const x = facing === "west" ? 35 : facing === "east" ? 28 : 32;
  const colors = silver ? ["272a37", "766d79", "c3b7aa"] : ["2d2023", "8e553c", "cc8e64"];
  const spans = [1, 2, 3, 3, 4, 3, 2];
  for (const [row, half] of spans.entries()) {
    const y = top + row - 4;
    line(result, [x - half, y], [x + half, y], colors[0]);
    if (half > 1) line(result, [x - half + 1, y], [x + half - 1, y], colors[row < 3 ? 2 : 1]);
  }
  line(result, [x - 1, top + 2], [x + 2, top + 2], silver ? "527c84" : "975447");
  return result;
}

export async function humanAppearanceParts(key: "warden" | "male-guard", frames: readonly Buffer[], base: Omit<Layer, "kind" | "component">) {
  const wardenProfile = key === "warden";
  const grips = wardenProfile ? warden : guard;
  const sources = await Promise.all(frames.map(frame => sharp(frame).ensureAlpha().raw().toBuffer()));
  const group = Object.entries(equipmentDesigns).map(([slug, definition]) => ({
    slug, name: definition.name, sprite: { ...base, kind: "layer", component: "equipment", equipment: definition.equipment,
      placement: "placement" in definition ? definition.placement : undefined } satisfies Layer,
    raw: sources.map((source, index) => {
      const direction = spriteDirections[Math.floor(index / 6)];
      if (slug === "armor") return costume(source, wardenProfile, "armor");
      if (slug === "helmet") return helmet(source, direction);
      const figure = transparentFrame();
      const [right, left] = grips[index];
      if (slug === "shield") shield(figure, left, direction === "north" || direction === "west" ? -1 : 1);
      else weapon(figure, right, direction === "south" || direction === "west" ? -1 : 1, slug === "axe");
      return figure;
    }),
  }));
  const tint = [
    { slug: "earth-tunic", name: wardenProfile ? "Rust travel coat" : "Moss trail jacket", component: "clothing", type: "tunic" },
    { slug: "warm-complexion", name: wardenProfile ? "Amber complexion" : "Copper complexion", component: "coloration", type: "coloration" },
  ] as const;
  const hairstyles = [
    { slug: "charcoal-topknot", name: "Silver topknot", silver: true },
    { slug: "copper-topknot", name: "Copper topknot", silver: false },
  ].map(style => ({
    slug: style.slug, name: style.name,
    sprite: { ...base, kind: "layer", component: "hair" } satisfies Layer,
    raw: sources.map((source, index) => topknot(source, spriteDirections[Math.floor(index / 6)], style.silver)),
  }));
  return Promise.all([...group, ...hairstyles, ...tint.map(({ slug, name, component, type }) => ({
    slug, name, sprite: { ...base, kind: "layer" as const, component }, raw: sources.map(source => costume(source, wardenProfile, type)),
  }))].map(async ({ slug, name, sprite, raw }) => ({
    slug: `${key}-${slug}`, name: `${name} • ${wardenProfile ? "athletic" : "broad"}`, sprite,
    frames: await Promise.all(raw.map(encodeFrame)),
  })));
}

function encodeFrame(data: Buffer) {
  return sharp(data, { raw: { width: pixels, height: pixels, channels: 4 } }).png().toBuffer();
}

const lineageScales = [
  { key: "black", name: "Onyx", color: [75, 73, 86] },
  { key: "blue", name: "Cobalt", color: [77, 141, 212] },
  { key: "brass", name: "Brass", color: [190, 131, 76] },
  { key: "gold", name: "Gold", color: [215, 173, 85] },
  { key: "grey", name: "Gunmetal", color: [128, 140, 150] },
  { key: "red", name: "Crimson", color: [180, 65, 61] },
  { key: "silver", name: "Silver", color: [193, 206, 215] },
] as const;

export async function draconicScaleParts(key: "draconic-man" | "draconic-woman", frames: readonly Buffer[], base: Omit<Layer, "kind" | "component">) {
  const bronzeSource = key === "draconic-man";
  const sources = await Promise.all(frames.map(frame => sharp(frame).ensureAlpha().raw().toBuffer()));
  const scales = await Promise.all(lineageScales.map(async ({ key: lineage, name, color }) => ({
    slug: `${key}-${lineage}-scales`, name: `${name} scales • ${bronzeSource ? "muscular" : "athletic"}`,
    sprite: { ...base, kind: "layer", component: "coloration", palette: name } satisfies Layer,
    frames: await Promise.all(sources.map(source => {
      const result = transparentFrame();
      for (let index = 0; index < source.length; index += 4) {
        if (!source[index + 3]) continue;
        const [r, g, b] = source.subarray(index, index + 3);
        const scale = bronzeSource ? r > 43 && r > g * 1.13 && g > b * 1.08 : b > 30 && b >= g && b >= r * 1.03;
        if (!scale) continue;
        const light = (r * .25 + g * .55 + b * .2) / (bronzeSource ? 110 : 95);
        for (let channel = 0; channel < 3; channel++) result[index + channel] = Math.min(255, Math.round(color[channel] * light));
        result[index + 3] = 255;
      }
      return encodeFrame(result);
    })),
  })));
  const mail = {
    slug: `${key}-mail`, name: `Draconic mail shirt • ${bronzeSource ? "muscular" : "athletic"}`,
    sprite: { ...base, kind: "layer", component: "equipment", equipment: { slot: "torso", state: "worn" } } satisfies Layer,
    frames: await Promise.all(sources.map(source => {
      const result = transparentFrame();
      for (let y = 24; y < 38; y++) for (let x = 24; x < 40; x++) {
        const index = (y * pixels + x) * 4;
        if (!source[index + 3]) continue;
        const [r, g, b] = source.subarray(index, index + 3);
        const tunic = bronzeSource ? b > r && b > g * 1.06 : r > 87 && g > 62 && r > b * 1.55;
        if (!tunic) continue;
        tintPixel(result, source, index, [.93, 1.23]);
        if ((x + y * 2) % 5 === 0) colorPixel(result, x, y, "8196a0");
      }
      return encodeFrame(result);
    })),
  };
  return [...scales, mail];
}

function visibleHeadTop(source: Buffer) {
  for (let y = 4; y <= 38; y++) {
    for (let x = 28; x <= 35; x++) if (source[(y * pixels + x) * 4 + 3]) return y;
  }
  return headTop(source);
}

function headOrnaments(source: Buffer, direction: typeof spriteDirections[number], color: string) {
  const result = transparentFrame();
  const top = visibleHeadTop(source);
  const center = direction === "west" ? 31 : direction === "east" ? 33 : 32;
  const front = direction === "south";
  const width = front || direction === "north" ? 4 : 3;
  line(result, [center - width, top + 4], [center + width, top + 4], "3d302d");
  line(result, [center - width + 1, top + 4], [center + width - 1, top + 4], color);
  colorPixel(result, front ? center : center + 2, top + 5, "e5d4ae");
  return result;
}

function mantle(source: Buffer, direction: typeof spriteDirections[number], trim: string) {
  const result = transparentFrame();
  const top = visibleHeadTop(source);
  const y0 = top + 10;
  const side = direction === "east" ? 1 : direction === "west" ? -1 : 0;
  const fromBack = direction === "north";
  const deepBlue = trim === "66889d";
  const wool = deepBlue ? [57, 89, 111] : [112, 80, 67];
  const maxDepth = fromBack ? 12 : deepBlue ? 10 : 8;
  for (let localY = 0; localY <= maxDepth; localY++) for (let x = 22; x <= 42; x++) {
    const y = y0 + localY;
    if (y >= pixels) continue;
    const pos = x - 32 - side * 2;
    const shift = fromBack ? 0 : Math.floor(localY / 3) * (side || -1);
    const edge = 5 + Math.min(3, localY) - Math.floor(localY / 4);
    const shoulder = Math.abs(pos - shift);
    const hem = maxDepth - Math.floor(shoulder * (fromBack ? .4 : .7));
    const index = (y * pixels + x) * 4;
    if (!source[index + 3] || shoulder > edge || localY > hem) continue;
    const light = .44 + (source[index] + source[index + 1] * 2 + source[index + 2]) / 610 + (pos % 5 === 0 ? -.13 : 0);
    for (let channel = 0; channel < 3; channel++) result[index + channel] = Math.min(255, Math.round(wool[channel] * light));
    result[index + 3] = 255;
    if (localY === hem && shoulder > 1) colorPixel(result, x, y, trim);
  }
  if (!fromBack && result[((y0 + 3) * pixels + 32 + side) * 4 + 3]) colorPixel(result, 32 + side, y0 + 3, "dbc69d");
  return result;
}

function complexion(source: Buffer, muted: boolean) {
  const result = transparentFrame();
  const top = visibleHeadTop(source);
  for (let y = top + 2; y < Math.min(55, top + 23); y++) for (let x = 18; x <= 45; x++) {
    const index = (y * pixels + x) * 4;
    if (!source[index + 3]) continue;
    const [r, g, b] = source.subarray(index, index + 3);
    if (r < 72 || r < g * 1.06 || g < b * 1.06) continue;
    tintPixel(result, source, index, muted ? [1.14, .96] : [1.28, .69]);
  }
  return result;
}

export async function additionalBodyParts(key: string, label: string, frames: readonly Buffer[], base: Omit<Layer, "kind" | "component">) {
  const sources = await Promise.all(frames.map(frame => sharp(frame).ensureAlpha().raw().toBuffer()));
  const recipes = [
    { slug: "copper-circlet", name: "Copper circlet", component: "accessory", render: headOrnaments, color: "a9724b" },
    { slug: "silver-circlet", name: "Silver circlet", component: "accessory", render: headOrnaments, color: "a9b8c2" },
    { slug: "blue-mantle", name: "Blue mantle", component: "clothing", render: mantle, color: "66889d" },
    { slug: "gold-mantle", name: "Gold-trim mantle", component: "clothing", render: mantle, color: "c6a35b" },
  ] as const;
  const styles: { slug: string; name: string; component: Layer["component"]; images: Buffer[] }[] = recipes.map(recipe => ({
    slug: recipe.slug, name: recipe.name, component: recipe.component,
    images: sources.map((source, index) => recipe.render(source, spriteDirections[Math.floor(index / 6)], recipe.color)),
  }));
  const tint = sources.map(source => complexion(source, base.bodyFamily === "elflike" || base.bodyFamily === "winged-elf"));
  if (base.bodyFamily !== "draconic" && tint.every(frame => frame.some((value, index) => index % 4 === 3 && value))) {
    styles.push({ slug: "warm-surface", name: "Warmer complexion", component: "coloration", images: tint });
  }
  return Promise.all(styles.map(async ({ slug, name, component, images }) => ({
    slug: `${key}-${slug}`, name: `${name} • ${label.split(" • ").at(-1)}`,
    sprite: { ...base, kind: "layer", component } satisfies Layer,
    frames: await Promise.all(images.map(encodeFrame)),
  })));
}
