import "server-only";
import sharp from "sharp";
import type {OverlayOptions} from "sharp";
import { illustrationDimensions, type PackageAsset } from "@/features/map-rendering/artwork-package";
import { spriteImageIssue } from "@/features/appearances/sprite-image-validation";
import { assetDigest, decodeAsset, readAssetObject, stageAssetObjects } from "./atlas-asset-storage";
import type { AssetObject } from "./atlas-assets";
import { WorldError } from "./world-errors";

/** The hosting adapter owns only content-addressed private objects. Database
 * identities and entitlements stay in PostgreSQL. A future object-store adapter
 * must preserve these exact read/put integrity and paired-recovery contracts. */
export interface ArtworkStorage { put(objects: { type: AssetObject["type"]; data: Buffer }[]): Promise<AssetObject[]>; read(object: AssetObject): Promise<Buffer> }
export const persistentArtworkStorage: ArtworkStorage = {
 async put(objects) {
  try { return await stageAssetObjects(objects); }
  catch (error) {
   if(error instanceof WorldError)throw error;
   console.error("Private artwork write failed",{code:(error as NodeJS.ErrnoException)?.code??"integrity"});
   throw new WorldError("Private artwork storage could not save the preview. Keep the original file. Ask an administrator to check storage access, free space and integrity before retrying.",503);
  }
 },
 async read(object) {
  try { return await readAssetObject(object); }
  catch (error) {
   if(error instanceof WorldError)throw error;
   console.error("Private artwork read failed",{code:(error as NodeJS.ErrnoException)?.code??"integrity"});
   throw new WorldError("The private image could not be read. Keep the original file and ask an administrator to verify the paired artwork storage.",503);
  }
 },
};

function pngAnimated(bytes:Buffer){
  if(bytes.length<20||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return true;
  for(let offset=8;offset+12<=bytes.length;){
    const length=bytes.readUInt32BE(offset),end=offset+12+length;
    if(end>bytes.length)return true;
    const type=bytes.toString("ascii",offset+4,offset+8);
    if(type==="acTL"||type==="fcTL"||type==="fdAT")return true;
    if(type==="IEND")return end!==bytes.length;
    offset=end;
  }
  return true;
}

export async function preparePixelImage(asset: PackageAsset, raw: Buffer, suppliedRender?: Buffer) {
  if (raw.length !== asset.file.bytes || assetDigest(raw) !== asset.file.sha256) throw new WorldError("Artwork checksum does not match its manifest.", 400);
  const mime = /\.png$/.test(asset.file.path) ? "image/png" : /\.webp$/.test(asset.file.path) ? "image/webp" : "image/jpeg";
  const decoded = await decodeAsset(raw, mime, asset.file.path.split("/").pop()!);
  if (decoded.width !== asset.width || decoded.height !== asset.height) throw new WorldError("Artwork dimensions do not match the slicing manifest.", 400);
  const metadata = await sharp(raw, { limitInputPixels: 16777216 }).metadata();
  if (!asset.mapImage && (metadata.orientation ?? 1) !== 1) throw new WorldError("Pixel sheets must have ordinary orientation. Export an upright PNG before importing.", 400);
  if (asset.sprite && !metadata.hasAlpha) throw new WorldError("Sprite artwork needs a transparent background. Export a PNG or WebP with transparency.", 400);
  const s = asset.slicing;
  const { width, height } = asset.illustration || asset.mapImage ? illustrationDimensions(asset.width, asset.height) : { width: s.columns * s.framePixels, height: s.rows * s.framePixels };
  let normalized: Buffer;
  if (suppliedRender) {
    if (!asset.render || asset.render.bytes !== suppliedRender.length || asset.render.sha256 !== assetDigest(suppliedRender)) throw new WorldError("Normalized artwork checksum mismatch.", 400);
    const meta = await sharp(suppliedRender, { limitInputPixels: 15728640, failOn: "warning" }).metadata();
    if (meta.format !== "png" || meta.width !== width || meta.height !== height || (meta.pages ?? 1) !== 1 || (meta.orientation ?? 1) !== 1 || pngAnimated(suppliedRender)) throw new WorldError("The portable rendering must be one inert PNG with the exact normalized dimensions.", 400);
    // Decode the entire rendering; preserve validated exported bytes, independent
    // of a different host's encoder version.
    await sharp(suppliedRender, { limitInputPixels: 15728640, failOn: "warning" }).raw().toBuffer(); normalized = suppliedRender;
  } else if (asset.illustration || asset.mapImage) {
    normalized = await sharp(raw, { limitInputPixels: 16777216, failOn: "warning" }).rotate().resize(width, height).toColourspace("srgb").png().toBuffer();
  } else {
    const tiles: OverlayOptions[] = [];
    for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.columns; x++) {
      const input = await sharp(raw, { limitInputPixels: 16777216, failOn: "warning" }).extract({ left: s.margin + x * (s.width + s.spacing), top: s.margin + y * (s.height + s.spacing), width: s.width, height: s.height }).resize(s.framePixels, s.framePixels, { fit: "contain", kernel: "nearest", background: "#00000000" }).png().toBuffer();
      tiles.push({ input, left: x * s.framePixels, top: y * s.framePixels });
    }
    normalized = await sharp({ create: { width, height, channels: 4, background: "#00000000" } }).composite(tiles).png({ compressionLevel: 9, palette: false }).toBuffer();
  }
  if (normalized.length > 8 * 1024 * 1024) throw new WorldError("The normalized sheet exceeds 8 MiB. Split the collection into smaller sheets.", 413);
  if (asset.sprite) {
    const rgba = await sharp(normalized).toColourspace("srgb").ensureAlpha().raw().toBuffer();
    const issue = spriteImageIssue(asset.sprite, asset, rgba);
    if (issue) throw new WorldError(issue, 400);
  }
  const objects:{type:AssetObject["type"];data:Buffer}[]=[{ type: "original", data: raw }, { type: "pixel", data: normalized }];
  return { objects, format: decoded.format, render: { path: `images/${asset.id}-v${asset.version}-render.png`, sha256: assetDigest(normalized), bytes: normalized.length } };
}
