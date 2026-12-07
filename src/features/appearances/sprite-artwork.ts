import { z } from "zod";

export const spriteDirections = ["south", "west", "east", "north"] as const;
export const allSpriteDirections = [...spriteDirections, "southwest", "southeast", "northwest", "northeast"] as const;
export const spriteMotions = ["idle", "move"] as const;
export const spriteLocomotion = ["walk", "slither", "primate", "crawl", "fly", "float", "quadruped", "none"] as const;
export const spriteMovementStandards = ["cardinal-v1", "eight-direction-v1"] as const;
export const spriteLayerOrder = ["behind", "coloration", "markings", "tail", "wings", "ears", "clothing", "armor", "hair", "facial-hair", "horns", "crest", "accessory", "equipment"] as const;
export const spriteEquipmentSlots = ["head", "torso", "legs", "feet", "hands", "arms", "waist", "back", "main-hand", "off-hand"] as const;
export const spriteBodyFamily = z.string().min(1).max(48).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, "Use a stable body family name with letters, numbers and dashes.");
export const spriteDisplayName = z.string().trim().min(1).max(100).regex(/^[^\u0000-\u001f]*$/);
const clip = z.strictObject({
  direction: z.enum(allSpriteDirections),
  motion: z.enum(spriteMotions),
  frames: z.array(z.number().int().min(0).max(63)).min(1).max(16),
  milliseconds: z.number().int().min(80).max(5000),
});

const shared = {
  bodyFamily: spriteBodyFamily,
  alignment: spriteBodyFamily,
  locomotion: z.enum(spriteLocomotion),
  visualWidth: z.number().positive().max(16),
  visualHeight: z.number().positive().max(16),
  clips: z.array(clip).min(1).max(16),
  movementStandard: z.enum(spriteMovementStandards).optional(),
  palette: spriteDisplayName.optional(),
};

const layerPlacement = z.partialRecord(z.enum(allSpriteDirections), z.enum(["behind", "in-front"]));
const equipmentLayer = z.strictObject({
  slot: z.enum(spriteEquipmentSlots),
  state: z.enum(["equipped", "worn", "wielded"]),
  occludes: z.array(z.enum(["hair", "facial-hair", "crest", "ears", "clothing"])).max(5).optional(),
});

export const spriteArtwork = z.discriminatedUnion("kind", [
  z.strictObject({ ...shared, kind: z.literal("body") }),
  z.strictObject({ ...shared, kind: z.literal("layer"), component: z.enum(spriteLayerOrder), placement: layerPlacement.optional(), equipment: equipmentLayer.optional(),
    hiddenFacings: z.array(z.enum(allSpriteDirections)).max(7).optional() }),
  z.strictObject({ ...shared, kind: z.literal("complete"), creatureType: spriteDisplayName.optional() }),
]).superRefine((sprite, context) => {
  const clipKeys = new Set(sprite.clips.map(({ direction, motion }) => `${direction}:${motion}`));
  const add = (message: string) => context.addIssue({ code: "custom", message, path: ["clips"] });
  if (clipKeys.size !== sprite.clips.length) add("Give each direction and motion only one frame sequence.");
  if (!clipKeys.has("south:idle")) add("A sprite needs at least one south-facing idle frame.");
  if (sprite.clips.some(sequence => sequence.motion === "move" && (!clipKeys.has(`${sequence.direction}:idle`) || sprite.locomotion === "none"))) {
    add("A movement sequence needs an idle pose in the same direction and a locomotion type.");
  }
  if (sprite.movementStandard) {
    const expected = standardSpriteClips(sprite.movementStandard);
    const matches = expected.every(({ direction, motion, frames }) => {
      const actual = exactSpriteClip(sprite, direction, motion)?.frames;
      return actual?.length === frames.length && frames.every((frame, i) => actual[i] === frame);
    });
    if (!matches || expected.length !== sprite.clips.length) add("Use the standard idle and movement frames for each direction in the sheet.");
    if (sprite.locomotion === "none") add("Choose the movement style that fits this body.");
  }
  if (sprite.kind === "layer" && sprite.equipment && sprite.component !== "equipment") {
    context.addIssue({ code: "custom", message: "An equipped item needs the equipment component category.", path: ["component"] });
  }
  if (sprite.kind === "layer" && sprite.hiddenFacings?.length) {
    const hidden = new Set(sprite.hiddenFacings);
    const visible = sprite.clips.filter(clip => !hidden.has(clip.direction));
    const blankFrames = new Set(sprite.clips.filter(clip => hidden.has(clip.direction)).flatMap(clip => clip.frames));
    if (hidden.size !== sprite.hiddenFacings.length || sprite.hiddenFacings.some(direction => !clipKeys.has(`${direction}:idle`) || sprite.placement?.[direction])
      || !visible.length || visible.some(clip => clip.frames.some(frame => blankFrames.has(frame)))) {
      context.addIssue({ code: "custom", message: "Hide only existing facings with their own blank frames, and leave at least one visible facing.", path: ["hiddenFacings"] });
    }
  }
});

export type SpriteArtwork = z.infer<typeof spriteArtwork>;
export type SpriteDirection = typeof allSpriteDirections[number];
export type SpriteMotion = typeof spriteMotions[number];
export type SpriteComponent = typeof spriteLayerOrder[number];
export type SpriteMovementStandard = typeof spriteMovementStandards[number];

export const standardSpriteColumns = 6;

export function standardSpriteClips(standard: SpriteMovementStandard): SpriteArtwork["clips"] {
  const directions = standard === "cardinal-v1" ? spriteDirections : allSpriteDirections;
  return directions.flatMap((direction, row) => {
    const ready = row * standardSpriteColumns;
    return [
      { direction, motion: "idle", frames: [ready, ready + 5], milliseconds: 480 },
      { direction, motion: "move", frames: [ready, ready + 1, ready + 2, ready, ready + 3, ready + 4], milliseconds: 105 },
    ];
  });
}

export type SpriteSheetLayout = {
  width: number;
  height: number;
  slicing: { columns: number; rows: number; framePixels: number };
  frames: ReadonlyArray<{ index: number; anchor: [number, number] }>;
};

/** Component registration uses the normalized sheet, so master image sizes may differ. */
export function spriteRegistration(sprite: SpriteArtwork, sheet: SpriteSheetLayout) {
  const anchors = [...sheet.frames].sort((a, b) => a.index - b.index).map(frame => frame.anchor);
  const clips = [...sprite.clips].sort((a, b) => a.direction.localeCompare(b.direction) || a.motion.localeCompare(b.motion));
  return JSON.stringify([
    sprite.bodyFamily, sprite.alignment, sprite.locomotion, sprite.movementStandard, sprite.visualWidth, sprite.visualHeight,
    sheet.slicing.rows, sheet.slicing.columns, sheet.slicing.framePixels, anchors,
    clips.map(({ direction, motion, frames, milliseconds }) => [direction, motion, frames, milliseconds]),
  ]);
}

export function exactSpriteClip(sprite: SpriteArtwork, direction: SpriteDirection, motion: SpriteMotion) {
  return sprite.clips.find(clip => clip.direction === direction && clip.motion === motion);
}

const adjacentCardinal: Partial<Record<SpriteDirection, SpriteDirection>> = {
  southwest: "south", southeast: "south", northwest: "north", northeast: "north",
};

export function spriteClip(sprite: SpriteArtwork, direction: SpriteDirection, motion: SpriteMotion) {
  const face = adjacentCardinal[direction] ?? direction;
  return exactSpriteClip(sprite, direction, motion)
    ?? exactSpriteClip(sprite, direction, "idle")
    ?? exactSpriteClip(sprite, face, motion)
    ?? exactSpriteClip(sprite, face, "idle")
    ?? exactSpriteClip(sprite, "south", "idle")!;
}

export function spriteAnimationLabel(sprite: SpriteArtwork) {
  if (sprite.movementStandard === "eight-direction-v1") return "Eight-direction movement";
  if (sprite.movementStandard) return "Four-direction movement";
  return sprite.clips.length > 1 || sprite.clips[0].frames.length > 1 ? "Limited animation" : "Still image";
}

/** Normal cosmetic order is pre-resolved. Registered equipment follows the same poses. */
export function spriteLayersForDirection<Layer extends { sprite: SpriteArtwork }>(layers: readonly Layer[], direction: SpriteDirection): Layer[] {
  const behind: Layer[] = [];
  const normal: Layer[] = [];
  const foreground: Layer[] = [];
  const visible = layers.filter(({ sprite }) => sprite.kind !== "layer" || !sprite.hiddenFacings?.includes(spriteClip(sprite, direction, "idle").direction));
  const occluded = new Set<SpriteComponent>(visible.flatMap(({ sprite }) => sprite.kind === "layer" ? sprite.equipment?.occludes ?? [] : []));
  for (const layer of visible) {
    const { sprite } = layer;
    if (sprite.kind === "layer") {
      if (!sprite.equipment && occluded.has(sprite.component)) continue;
      const placement = sprite.placement?.[direction] ?? sprite.placement?.[adjacentCardinal[direction] ?? direction];
      if (placement === "behind") { behind.push(layer); continue; }
      if (placement === "in-front") { foreground.push(layer); continue; }
    }
    normal.push(layer);
  }
  return [...behind, ...normal, ...foreground];
}
