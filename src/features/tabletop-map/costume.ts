import "server-only";
import { createHash } from "node:crypto";
import sharp, { type OverlayOptions } from "sharp";
import { liveAppearance } from "@/features/appearances/appearance-service";
import { spriteReferenceKey } from "@/features/appearances/sprite-appearance";
import { bundledSpriteAsset, readBundledSpriteImage } from "@/features/appearances/bundled-sprite-artwork";
import { readPixelArtworkObject } from "@/features/worlds/artwork-library-service";
import { WorldError } from "@/features/worlds/world-errors";
import { ensure, type Tx } from "@/features/tabletop-session/authority";
import type { Spot } from "./model";
import { storyboard } from "./motion-sheet";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// No source URLs, inventory IDs, alternate forms or private sheets leave the
// server. Only sealed public art can be prefetched in all directions.
export async function costume(tx: Tx, id: number, p: Spot, scope: string) {
  try {
    const current = await liveAppearance(tx, p.owner, id);
    if (!current) return null;
    const { revision, layers } = current;
    const bundled = layers.every(layer => !!bundledSpriteAsset(layer.ref));
    const version = hash(layers.map(layer => spriteReferenceKey(layer.ref)));
    const identity = hash([scope,id,revision,version]);
    const key = bundled ? identity : hash([identity,p.facing]);
    return { version, identity, key, bundled, ...storyboard(layers, bundled ? undefined : p.facing) };
  } catch (error) {
    if (error instanceof WorldError && [403,404,409,503].includes(error.status)) return false;
    throw error;
  }
}
type Pose = Exclude<Awaited<ReturnType<typeof costume>>, null | false>;

async function compose({ frames, sheet }: Pose) {
  const { pixels: size, columns } = sheet;
  const sheets = new Map<string, Buffer>();
  const parts: OverlayOptions[] = [];
  const cuts = new Map<string, Buffer>();
  for (const [i, frame] of frames.entries()) {
    for (const { ref, x, y, pixels } of frame) {
      ensure(size === pixels);
      const key = spriteReferenceKey(ref);
      const cut = [key,x,y].join("/");
      let input = cuts.get(cut);
      if (!input) {
        let sheet = sheets.get(key);
        if (!sheet) {
          sheet = await (bundledSpriteAsset(ref) ? readBundledSpriteImage(ref) : readPixelArtworkObject(ref.assetId, ref.assetVersion));
          sheets.set(key,sheet);
        }
        input = await sharp(sheet).extract({left:x,top:y,width:size,height:size}).png().toBuffer();
        cuts.set(cut,input);
      }
      parts.push({input,left:size*(i%columns),top:size*Math.floor(i/columns)});
    }
  }
  return sharp({create:{width:size*columns,height:size*Math.ceil(frames.length/columns),channels:4,background:"#00000000"}})
    .composite(parts).png().toBuffer();
}

// Only immutable built-in layers. Every hit still goes through both read
// transactions. A cache entry never confers a grant or identifies an actor.
const composites = new Map<string, Promise<Buffer>>();
export function renderPose(pose: Pose) {
  if (!pose.bundled) return compose(pose);
  const key = pose.version;
  const hit = composites.get(key);
  if (hit) return hit;
  if (composites.size >= 16) composites.delete(composites.keys().next().value!);
  const result = compose(pose);
  composites.set(key, result);
  const drop = () => { if (composites.get(key) === result) composites.delete(key); };
  void result.then(bytes => { if (bytes.length > 1024*1024) drop(); }, drop);
  return result;
}
