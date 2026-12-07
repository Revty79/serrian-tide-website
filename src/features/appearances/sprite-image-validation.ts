import { createHash } from "node:crypto";
import type { SpriteArtwork, SpriteSheetLayout } from "./sprite-artwork";

/** Compare visible pixels. Invisible RGB values do not make a duplicated pose unique. */
export function spriteImageIssue(sprite: SpriteArtwork, sheet: Pick<SpriteSheetLayout, "slicing">, rgba: Buffer): string | undefined {
  const { columns, framePixels } = sheet.slicing;
  const width = columns * framePixels;
  const used = new Set(sprite.clips.flatMap(clip => clip.frames));
  const blank = new Set(sprite.kind === "layer"
    ? sprite.clips.filter(clip => sprite.hiddenFacings?.includes(clip.direction)).flatMap(clip => clip.frames)
    : []);
  const fingerprints = new Map<number, string>();
  const inspectMovement = !!sprite.movementStandard && sprite.kind !== "layer";
  for (const frame of used) {
    const left = (frame % columns) * framePixels;
    const top = Math.floor(frame / columns) * framePixels;
    let hasSprite = false;
    let hasBackground = false;
    const visible = inspectMovement ? Buffer.alloc(framePixels ** 2 * 4) : undefined;
    for (let y = 0; y < framePixels; y++) {
      for (let x = 0; x < framePixels; x++) {
        const index = ((top + y) * width + left + x) * 4;
        const alpha = rgba[index + 3];
        if (alpha === 0) hasBackground = true;
        else {
          hasSprite = true;
          if (visible) rgba.copy(visible, (y * framePixels + x) * 4, index, index + 4);
        }
      }
      if (!visible && hasSprite && hasBackground) break;
    }
    if (blank.has(frame)) {
      if (hasSprite) return `Sprite frame ${frame + 1} must be fully transparent for the facing you hid.`;
    } else if (!hasSprite || !hasBackground) {
      return `Sprite frame ${frame + 1} needs visible artwork and a transparent background. Check the sheet slicing and animation frames.`;
    }
    if (visible) fingerprints.set(frame, createHash("sha256").update(visible).digest("hex"));
  }
  if (!inspectMovement) return;
  const movementCycles = new Set<string>();
  for (const { direction, motion, frames } of sprite.clips) {
    if (motion !== "move") continue;
    const poses = frames.map(index => fingerprints.get(index));
    if (new Set(poses).size < 3) return `Draw at least three different visible movement poses facing ${direction}.`;
    const sequence = poses.join("|");
    if (movementCycles.has(sequence)) return `The ${direction} movement repeats another direction's entire cycle. Draw this facing separately.`;
    movementCycles.add(sequence);
  }
}
