import { z } from "zod";

export const spriteDirections = ["south", "west", "east", "north"] as const;
export const spriteMotions = ["idle", "move"] as const;
export const spriteLocomotion = ["walk", "slither", "crawl", "fly", "float", "quadruped", "none"] as const;
export const spriteLayerOrder = ["behind", "coloration", "markings", "tail", "wings", "ears", "clothing", "armor", "hair", "facial-hair", "horns", "crest", "accessory", "equipment"] as const;
export const spriteBodyFamily = z.string().min(1).max(48).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, "Use a stable body family name with letters, numbers and dashes.");
export const spriteDisplayName = z.string().trim().min(1).max(100).regex(/^[^\u0000-\u001f]*$/);
const clip = z.strictObject({
  direction: z.enum(spriteDirections),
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
  clips: z.array(clip).min(1).max(8),
  palette: spriteDisplayName.optional(),
};

export const spriteArtwork = z.discriminatedUnion("kind", [
  z.strictObject({ ...shared, kind: z.literal("body") }),
  z.strictObject({ ...shared, kind: z.literal("layer"), component: z.enum(spriteLayerOrder) }),
  z.strictObject({ ...shared, kind: z.literal("complete"), creatureType: spriteDisplayName.optional() }),
]).superRefine((sprite, context) => {
  const clipKeys = new Set(sprite.clips.map(({ direction, motion }) => `${direction}:${motion}`));
  const add = (message: string) => context.addIssue({ code: "custom", message, path: ["clips"] });
  if (clipKeys.size !== sprite.clips.length) add("Give each direction and motion only one frame sequence.");
  if (!clipKeys.has("south:idle")) add("A sprite needs at least one south-facing idle frame.");
  if (sprite.clips.some(sequence => sequence.motion === "move" && (!clipKeys.has(`${sequence.direction}:idle`) || sprite.locomotion === "none"))) {
    add("A movement sequence needs an idle pose in the same direction and a locomotion type.");
  }
});

export type SpriteArtwork = z.infer<typeof spriteArtwork>;
export type SpriteDirection = typeof spriteDirections[number];
export type SpriteMotion = typeof spriteMotions[number];
export type SpriteComponent = typeof spriteLayerOrder[number];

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
    sprite.bodyFamily, sprite.alignment, sprite.locomotion, sprite.visualWidth, sprite.visualHeight,
    sheet.slicing.rows, sheet.slicing.columns, sheet.slicing.framePixels, anchors,
    clips.map(({ direction, motion, frames, milliseconds }) => [direction, motion, frames, milliseconds]),
  ]);
}

export function spriteClip(sprite: SpriteArtwork, direction: SpriteDirection, motion: SpriteMotion) {
  return sprite.clips.find(clip => clip.direction === direction && clip.motion === motion)
    ?? sprite.clips.find(clip => clip.direction === direction && clip.motion === "idle")
    ?? sprite.clips.find(clip => clip.direction === "south" && clip.motion === "idle")!;
}
