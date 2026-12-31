import { allSpriteDirections, spriteClip, spriteMotions, type SpriteDirection, type SpriteMotion } from "@/features/appearances/sprite-artwork";
import { spriteFrame, spriteReferenceKey, type ResolvedSpriteArtwork } from "@/features/appearances/sprite-appearance";

export type Track = { milliseconds: number; frames: number[] };
export type MotionSheet = {
  pixels: number; columns: number; anchors: [number, number][];
  clips: Partial<Record<SpriteDirection, Record<SpriteMotion, Track>>>;
};

// The transport indices address only the flattened, displayed frames. A
// repeated pose occupies one rectangle, even if a clip steps through it twice.
export function storyboard(layers: ResolvedSpriteArtwork[], only?: SpriteDirection) {
  const base = layers.find(layer => layer.sprite.kind !== "layer")!;
  const frames: ReturnType<typeof spriteFrame>[] = [];
  const seen = new Map<string, number>();
  const clips: MotionSheet["clips"] = {};
  for (const direction of only ? [only] : allSpriteDirections) {
    const [idle, move] = spriteMotions.map(motion => {
      const clip = spriteClip(base.sprite, direction, motion);
      const sequence = clip.frames.map((_, i) => {
        const pose = spriteFrame(layers, direction, motion, i * clip.milliseconds);
        const key = pose.map(f => spriteReferenceKey(f.ref) + ":" + f.frame).join("/");
        let index = seen.get(key);
        if (index === undefined) {
          index = frames.length;
          frames.push(pose);
          seen.set(key, index);
        }
        return index;
      });
      return { milliseconds: clip.milliseconds, frames: sequence };
    });
    clips[direction] = { idle, move };
  }
  const sheet: MotionSheet = { pixels: base.slicing.framePixels, columns: Math.min(8, frames.length),
    anchors: frames.map(pose => pose[0].anchor), clips };
  return { sheet, frames };
}
