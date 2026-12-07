import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { atlasPixelArtwork } from "@/db/world-pixel-map-schema";
import { WorldError } from "@/features/worlds/world-errors";
import { packageSprite } from "@/features/map-rendering/artwork-package";
import { artworkLibraryAvailable, collectionAccess } from "@/features/worlds/artwork-library-service";
import { assetRightsId, assertSourceUse } from "@/features/worlds/source-rights-store";
import { currentWorldUsageActor } from "@/features/worlds/world-usage-service";
import type { WorldConnection } from "@/features/worlds/world-access-service";
import { spriteArtwork, type SpriteComponent } from "./sprite-artwork";
import { type ResolvedSpriteArtwork, type SpriteReference } from "./sprite-appearance";
import { bundledSpriteAsset, bundledSpriteReference, installedBundledSprites, reservedSpriteArtworkId } from "./bundled-sprite-artwork";

/** Retained asset metadata still needs source rights. The caller must first prove the exact entity pin. */
export async function resolveSpriteArtwork(tx: WorldConnection, userId: string, ref: SpriteReference, purpose: "assign" | "saved-view" | "retained-equipment") {
  if (reservedSpriteArtworkId(ref.assetId) || reservedSpriteArtworkId(ref.collectionId)) {
    const asset = bundledSpriteAsset(ref);
    if (!asset || !(await installedBundledSprites(tx)).some(installed => installed.id === asset.id)) throw new WorldError("This built-in sprite requires the matching reviewed website release.", 409);
    return { ref, name: asset.name, sprite: asset.sprite, width: asset.width, height: asset.height, slicing: asset.slicing, frames: asset.frames } satisfies ResolvedSpriteArtwork;
  }
  if (purpose !== "saved-view") {
    const { collection, saved, canUse, retiredSpriteIds } = await collectionAccess(tx, userId, ref.collectionId, ref.collectionVersion, true, purpose === "assign");
    if (purpose === "assign" && collection.archived || !canUse || saved.manifest.version !== 3 || !saved.manifest.assets.some(asset => asset.id === ref.assetId && asset.version === ref.assetVersion)) {
      throw new WorldError("This exact sprite version is unavailable for new appearances.", 404);
    }
    if (purpose === "assign" && retiredSpriteIds.includes(ref.assetId)) {
      throw new WorldError("This sprite has been retired. Choose another sprite.",404);
    }
  }
  const [row] = await tx.select({ manifest: atlasPixelArtwork.manifest }).from(atlasPixelArtwork).where(and(eq(atlasPixelArtwork.assetId, ref.assetId), eq(atlasPixelArtwork.version, ref.assetVersion)));
  const parsed = packageSprite.safeParse(row?.manifest);
  if (!parsed.success) throw new WorldError("This artwork version is unavailable as a sprite.", 404);
  const asset = parsed.data;
  const source = await assetRightsId(tx, ref.assetId, ref.assetVersion);
  await assertSourceUse(tx, source, purpose === "saved-view" ? ["display"] : ["display", "modify"]);
  return { ref, name: asset.name, sprite: asset.sprite, width: asset.width, height: asset.height, slicing: asset.slicing, frames: asset.frames } satisfies ResolvedSpriteArtwork;
}

export async function readAssignableSprite(userId: string, ref: SpriteReference) {
  await currentWorldUsageActor(db, userId);
  return { ...await resolveSpriteArtwork(db, userId, ref, "assign"), canUse: true };
}

export async function listSpriteArtwork(userId: string, filter: { family?: string; kind?: "body" | "layer" | "figure" | "complete"; alignment?: string; component?: SpriteComponent; gear?: boolean; uploaded?: boolean; search: string; offset: number }) {
  await currentWorldUsageActor(db, userId);
  if (!await artworkLibraryAvailable()) return { assets: [], hasMore: false };
  const match = filter.search.trim().toLowerCase();
  const kind = filter.kind === "figure" ? ["body", "complete"] : filter.kind ? [filter.kind] : ["body", "layer", "complete"];
  const builtIn = filter.uploaded ? [] : await installedBundledSprites(db);
  const bundled = builtIn.filter(asset => kind.includes(asset.sprite.kind) && (!filter.family || asset.sprite.bodyFamily === filter.family)
    && (!filter.alignment || asset.sprite.alignment === filter.alignment)
    && (!filter.component || asset.sprite.kind === "layer" && asset.sprite.component === filter.component)
    && (filter.gear === undefined || (asset.sprite.kind === "layer" && !!asset.sprite.equipment) === filter.gear)
    && (!match || [asset.name, asset.sprite.bodyFamily, ...asset.tags, ...asset.genres, asset.sprite.kind === "complete" ? asset.sprite.creatureType : ""].join(" ").toLowerCase().includes(match)))
    .sort((a, b) => Number(!!b.sprite.movementStandard) - Number(!!a.sprite.movementStandard) || a.name.localeCompare(b.name));
  const first = bundled.slice(filter.offset, filter.offset + 24).map(asset => ({
    ref: bundledSpriteReference(asset), name: asset.name, canUse: true, sprite: asset.sprite, width: asset.width, height: asset.height, slicing: asset.slicing, frames: asset.frames,
  }));
  const remaining = 24 - first.length;
  const rows = (await db.execute<{ collectionId: string; collectionVersion: number; assetId: string; assetVersion: number; name: string; canUse: boolean }>(sql`
    with visible as (
      select c.id, c.head_version, case when c.owner_id=${userId} then c.head_version when c.official then c.published_version else grants.version end version,
        (c.owner_id=${userId} or c.official or coalesce(grants.access in ('use','use-and-export'),false)) can_use
      from artwork_collection c
      left join lateral (
        select version,access from artwork_grant where collection_id=c.id and recipient_id=${userId} and access<>'revoked'
        order by (access<>'view') desc,version desc limit 1
      ) grants on true
      where not c.archived and (c.owner_id=${userId} or c.official and c.published_version is not null or grants.version is not null)
    )
    select v.id "collectionId",v.version "collectionVersion",a.asset_id "assetId",a.asset_version "assetVersion",p.manifest->>'name' name,v.can_use "canUse"
    from visible v join artwork_collection_version edition on edition.collection_id=v.id and edition.version=v.version
    join artwork_collection_version head on head.collection_id=v.id and head.version=v.head_version
    join artwork_collection_asset a on a.collection_id=v.id and a.collection_version=v.version
    join atlas_pixel_artwork p on p.asset_id=a.asset_id and p.version=a.asset_version
    where edition.manifest->>'version'='3' and p.manifest ? 'sprite'
    and not coalesce(head.manifest->'retiredSpriteIds' ? a.asset_id, false)
    and p.manifest->'sprite'->>'kind' in (${sql.join(kind.map(value => sql`${value}`), sql`, `)})
    and ${filter.family ? sql`p.manifest->'sprite'->>'bodyFamily'=${filter.family}` : sql`true`}
    and ${filter.alignment ? sql`p.manifest->'sprite'->>'alignment'=${filter.alignment}` : sql`true`}
    and ${filter.component ? sql`p.manifest->'sprite'->>'component'=${filter.component}` : sql`true`}
    and ${filter.gear === undefined ? sql`true` : filter.gear ? sql`p.manifest->'sprite' ? 'equipment'` : sql`not (p.manifest->'sprite' ? 'equipment')`}
    and ${match ? sql`position(${match} in lower(concat_ws(' ', p.manifest->>'name', p.manifest->>'tags', p.manifest->>'genres', p.manifest->'sprite'->>'bodyFamily', p.manifest->'sprite'->>'creatureType')))>0` : sql`true`}
    order by lower(p.manifest->>'name'),v.id,a.asset_id limit ${remaining + 1} offset ${Math.max(0, filter.offset - bundled.length)}
  `)).rows;
  const assets = await Promise.all(rows.slice(0,remaining).map(async ({ canUse, name, ...ref }) => {
    try {
      const access = await collectionAccess(db, userId, ref.collectionId, ref.collectionVersion);
      if (access.collection.archived || access.saved.manifest.version !== 3 || access.retiredSpriteIds.includes(ref.assetId)) return null;
      const asset = access.saved.manifest.assets.find(asset => asset.id === ref.assetId && asset.version === ref.assetVersion);
      const sprite = spriteArtwork.safeParse(asset?.sprite);
      if (!asset || !sprite.success) return null;
      const source = await assetRightsId(db, ref.assetId, ref.assetVersion);
      await assertSourceUse(db, source, ["display"]);
      return { ref, name, canUse: canUse && access.canUse, sprite: sprite.data, width: asset.width, height: asset.height, slicing: asset.slicing, frames: asset.frames };
    } catch (error) {
      if (error instanceof WorldError && [404,409].includes(error.status)) return null;
      throw error;
    }
  }));
  await currentWorldUsageActor(db, userId);
  return { assets: [...first, ...assets.filter(asset => asset !== null)], hasMore: bundled.length > filter.offset + 24 || rows.length > remaining };
}
