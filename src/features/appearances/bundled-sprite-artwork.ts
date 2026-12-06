import "server-only";

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { spriteBundledAsset } from "@/db/sprite-appearance-schema";
import { artworkPackageV3 } from "@/features/map-rendering/artwork-package";
import { WorldError } from "@/features/worlds/world-errors";
import type { WorldConnection } from "@/features/worlds/world-access-service";
import manifest from "../../../data/sprites/starter-v1/manifest.json";
import type { SpriteReference } from "./sprite-appearance";

const edition = artworkPackageV3.parse(manifest);
const prefix = "/sprites/starter-v1/";
const byId = new Map(edition.assets.map(asset => [asset.id, asset]));
export const bundledSpriteCollection = edition.collection;
export const bundledSpriteAssets = edition.assets;

export function reservedSpriteArtworkId(id: string) { return byId.has(id) || id === bundledSpriteCollection.id; }

export function bundledSpriteReference(asset: typeof edition.assets[number]): SpriteReference {
  return { collectionId: edition.collection.id, collectionVersion: edition.collection.version, assetId: asset.id, assetVersion: asset.version };
}

export function bundledSpriteAsset(ref: SpriteReference) {
  if (ref.collectionId !== edition.collection.id || ref.collectionVersion !== edition.collection.version) return undefined;
  const asset = byId.get(ref.assetId);
  return asset?.version === ref.assetVersion ? asset : undefined;
}

export function bundledSpriteImage(asset: typeof edition.assets[number]) {
  return `${prefix}${asset.id}-v${asset.version}-render.png`;
}

export async function installedBundledSprites(tx: WorldConnection) {
  if (!(await tx.execute<{ available: boolean }>(sql`select to_regclass('public.sprite_bundled_asset') is not null available`)).rows[0]?.available) return [];
  const rows = await tx.select().from(spriteBundledAsset).where(and(eq(spriteBundledAsset.collectionId, edition.collection.id), eq(spriteBundledAsset.collectionVersion, edition.collection.version)));
  const byVersion = new Map(rows.map(row => [`${row.assetId}:${row.version}`, row]));
  return edition.assets.filter(asset => {
    const installed = byVersion.get(`${asset.id}:${asset.version}`);
    return asset.render && installed?.sha256 === asset.render.sha256 && installed.bytes === asset.render.bytes;
  });
}

export async function readBundledSpriteImage(ref: SpriteReference) {
  const asset = bundledSpriteAsset(ref);
  if (!asset?.render) throw new WorldError("This built-in sprite version is unavailable.", 404);
  // Only sealed public assets have a path here. Private sheets use the artwork store.
  if (asset.render.path !== `images/${asset.id}-v${asset.version}-render.png`) throw new WorldError("The installed sprite file does not match its registered identity.", 503);
  const bytes = await readFile(path.join(process.cwd(), "public", bundledSpriteImage(asset).slice(1)));
  if (bytes.length !== asset.render.bytes || createHash("sha256").update(bytes).digest("hex") !== asset.render.sha256) {
    throw new WorldError("The built-in sprite did not match the installed artwork version.", 503);
  }
  return bytes;
}
