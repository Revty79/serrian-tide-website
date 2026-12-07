import "server-only";

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { inArray, sql } from "drizzle-orm";
import { spriteBundledAsset } from "@/db/sprite-appearance-schema";
import { artworkPackageV3 } from "@/features/map-rendering/artwork-package";
import { WorldError } from "@/features/worlds/world-errors";
import type { WorldConnection } from "@/features/worlds/world-access-service";
import starterManifest from "../../../data/sprites/starter-v1/manifest.json";
import movementManifest from "../../../data/sprites/movement-v1/manifest.json";
import movementParts from "../../../data/sprites/movement-v1/components.json";
import movementWardrobe from "../../../data/sprites/movement-v1/wardrobe.json";
import compactWardrobe from "../../../data/sprites/movement-v1/compact-wardrobe.json";
import type { SpriteReference } from "./sprite-appearance";

const editions = [
  { directory: "starter-v1", ...artworkPackageV3.parse(starterManifest) },
  { directory: "movement-v1", ...artworkPackageV3.parse(movementManifest) },
  { directory: "movement-v1", ...artworkPackageV3.parse(movementParts) },
  { directory: "movement-v1", ...artworkPackageV3.parse(movementWardrobe) },
  { directory: "movement-v1", ...artworkPackageV3.parse(compactWardrobe) },
];
type BundledAsset = (typeof editions)[number]["assets"][number];
const byId = new Map(editions.flatMap(edition => edition.assets.map(asset => [asset.id, { asset, edition }] as const)));
const collectionIds = editions.map(edition => edition.collection.id);
export const bundledSpriteAssets = editions.flatMap(edition => edition.assets);

export function reservedSpriteArtworkId(id: string) { return byId.has(id) || collectionIds.includes(id); }

export function bundledSpriteReference(asset: BundledAsset): SpriteReference {
  const { edition } = byId.get(asset.id)!;
  return { collectionId: edition.collection.id, collectionVersion: edition.collection.version, assetId: asset.id, assetVersion: asset.version };
}

export function bundledSpriteAsset(ref: SpriteReference) {
  const item = byId.get(ref.assetId);
  if (!item) return undefined;
  const { asset, edition } = item;
  if (ref.collectionId !== edition.collection.id || ref.collectionVersion !== edition.collection.version) return undefined;
  return asset.version === ref.assetVersion ? asset : undefined;
}

export function bundledSpriteImage(asset: BundledAsset) {
  return `/sprites/${byId.get(asset.id)!.edition.directory}/${asset.id}-v${asset.version}-render.png`;
}

export function bundledSpriteCollection(asset: BundledAsset) {
  return byId.get(asset.id)!.edition.collection;
}

export async function installedBundledSprites(tx: WorldConnection) {
  if (!(await tx.execute<{ available: boolean }>(sql`select to_regclass('public.sprite_bundled_asset') is not null available`)).rows[0]?.available) return [];
  const rows = await tx.select().from(spriteBundledAsset).where(inArray(spriteBundledAsset.collectionId, collectionIds));
  const byVersion = new Map(rows.map(row => [`${row.assetId}:${row.version}`, row]));
  return bundledSpriteAssets.filter(asset => {
    const installed = byVersion.get(`${asset.id}:${asset.version}`);
    const { collectionId, collectionVersion } = bundledSpriteReference(asset);
    return asset.render && installed?.collectionId === collectionId && installed.collectionVersion === collectionVersion
      && installed.sha256 === asset.render.sha256 && installed.bytes === asset.render.bytes;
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
