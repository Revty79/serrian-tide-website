import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { worldPixelMap } from "@/db/world-pixel-map-schema";
import { worldGeography } from "@/db/world-atlas-schema";
import { worldCreationOperation } from "@/db/world-town-commerce-schema";
import {pixelMapCommand} from "@/features/map-rendering/map-commands";
import { MAP_LIMITS, mapDocument, mapChunk, validTile, type MapDocument, type MapChunk } from "@/features/map-rendering/map-document";
import { worldReadAccess, worldWriteTransaction } from "./world-service";
import { worldOrdinaryContent, type WorldTransaction } from "./world-access-service";
import { worldContentHash } from "./world-continuity-codec";
import { WorldError } from "./world-errors";
import { assertSourceUse, assetRightsId } from "./source-rights-store";
import {pixelArtworkEntitled} from "./artwork-library-service";

const id = z.string().uuid(), rev = z.number().int().positive();
export {pixelMapCommand} from "@/features/map-rendering/map-commands";
function unavailable(): never { throw new WorldError("This map is unavailable in the selected World.", 404); }
export async function pixelMapAvailable() { return !!(await db.execute<{ ready: boolean }>(sql`select to_regclass('public.world_pixel_map') is not null ready`)).rows[0].ready; }
export async function listPixelMaps(userId: string, worldId: string, archived = false, offset = 0, forceOrdinary = false) {
  await worldReadAccess(userId, worldId, false, "atlas"); z.number().int().min(0).max(100000).parse(offset);
  if (!await pixelMapAvailable()) return { ready: false, records: [], hasMore: false };
  const records = (await db.execute<{ id: string; name: string; description: string; revision: number; family: string; width: number; height: number; geographyId: string | null; protected: boolean }>(sql`select id,name,description,revision,document->>'family' family,(document->>'width')::int width,(document->>'height')::int height,geography_id "geographyId",protected from world_pixel_map where world_id=${worldId} and (archived_at is not null)=${archived} ${worldOrdinaryContent(worldId,forceOrdinary) ? sql`and not protected` : sql``} order by name,id limit 51 offset ${offset}`)).rows;
  return { ready: true, records: records.slice(0, 50), hasMore: records.length > 50 };
}
async function readBodies(tx: Pick<WorldTransaction, "execute">, document: MapDocument) {
  const hashes = [...new Set(Object.values(document.chunks))];
  const size = (await tx.execute<{ bytes: string; n: number }>(sql`select coalesce(sum(octet_length(body::text)),0)::text bytes,count(*)::int n from world_pixel_chunk where hash=any(${sql.param(hashes)}::text[])`)).rows[0];
  if (size.n !== hashes.length) throw new WorldError("A pinned map chunk is missing. Preserve the map and its recovery backup.", 409);
  if (Number(size.bytes) > 32 * 1024 * 1024) throw new WorldError("This map exceeds the 32 MiB hydrated editor allowance. Its saved history is retained.", 413);
  return Object.fromEntries((await tx.execute<{ hash: string; body: MapChunk }>(sql`select hash,body from world_pixel_chunk where hash=any(${sql.param(hashes)}::text[])`)).rows.map(row => { const body = mapChunk.parse(row.body); if (worldContentHash(body) !== row.hash) throw new WorldError("An immutable map chunk failed its checksum. Preserve recovery evidence.", 409); return [row.hash, body]; }));
}
export async function getPixelMap(userId: string, worldId: string, mapId: string, revision?: number, forceOrdinary = false) {
  await worldReadAccess(userId, worldId, false, "atlas"); id.parse(mapId);
  const [current] = await db.select().from(worldPixelMap).where(and(eq(worldPixelMap.id, mapId), eq(worldPixelMap.worldId, worldId))); if (!current || worldOrdinaryContent(worldId, forceOrdinary) && current.protected) unavailable();
  let row = current;
  if (revision !== undefined) { rev.parse(revision); if (worldOrdinaryContent(worldId, forceOrdinary)) unavailable(); const found = (await db.execute<{ snapshot: Record<string, unknown> }>(sql`select snapshot from world_pixel_map_version where map_id=${mapId} and revision=${revision}`)).rows[0]; if (!found) unavailable(); row = { ...current, document: found.snapshot.document as MapDocument, revision, name: String(found.snapshot.name), description: String(found.snapshot.description), geographyId: found.snapshot.geography_id as string | null }; }
  let document = mapDocument.parse(row.document); let bodies = await readBodies(db, document);
  // Ordinary readers receive only visible visual content. Mechanical/private
  // annotations and historical/hidden layers never cross this read boundary.
  if (worldOrdinaryContent(worldId, forceOrdinary)) {
    const layers = document.layers.filter(l => l.visible), layerIds = new Set(layers.map(l => l.id));
    const chunks = Object.fromEntries(Object.entries(document.chunks).filter(([key]) => layerIds.has(key.split(":")[0])));
    const safeBodies: Record<string, MapChunk> = {}; const safeChunks: Record<string, string> = {};
    for (const [key, hash] of Object.entries(chunks)) { const body = { ...bodies[hash], mechanics: {} }; const safeHash = worldContentHash(body); safeBodies[safeHash] = body; safeChunks[key] = safeHash; }
    const objects = document.objects.filter(o => layerIds.has(o.layer)).map(o => ({ ...o, mechanics: {} }));
    const used = new Set([...Object.values(safeBodies).flatMap(b => b.runs.map(r => r[2].artwork)), ...objects.map(o => o.tile.artwork)]);
    document = { ...document, layers: layers.length ? layers.map(l => ({ ...l, locked: true })) : [{ id: current.document.layers[0].id, name: "Visible map", visible: true, locked: true, opacity: 1 }], chunks: safeChunks, objects, artwork: document.artwork.filter(a => used.has(a.id) || a.id === "starter") }; bodies = safeBodies;
  }
  return { id: row.id, worldId, name: row.name, description: row.description, geographyId: row.geographyId, revision: row.revision, archived: !!current.archivedAt, protected: current.protected, creatorId: current.creatorId, authorId: current.authorId, document, bodies };
}
/** Artwork delivery must not hydrate every map body for each texture/metadata
 * request. Ordinary readers still need one checksum-verified visible use. */
export async function pixelMapArtworkPinned(userId:string,worldId:string,mapId:string,assetId:string,version:number,revision?:number,forceOrdinary=false){
  await worldReadAccess(userId,worldId,false,"atlas");id.parse(mapId);id.parse(assetId);rev.parse(version);
  const [current]=await db.select().from(worldPixelMap).where(and(eq(worldPixelMap.id,mapId),eq(worldPixelMap.worldId,worldId)));
  const ordinary=worldOrdinaryContent(worldId,forceOrdinary);
  if(!current||ordinary&&current.protected)unavailable();
  let document=current.document;
  if(revision!==undefined){rev.parse(revision);if(ordinary)unavailable();const saved=(await db.execute<{document:MapDocument}>(sql`select snapshot->'document' document from world_pixel_map_version where map_id=${mapId} and revision=${revision}`)).rows[0];if(!saved)unavailable();document=saved.document;}
  const parsed=mapDocument.parse(document);
  if(!parsed.artwork.some(a=>a.id===assetId&&a.version===version))return false;
  if(!ordinary)return true;
  const visible=new Set(parsed.layers.filter(l=>l.visible).map(l=>l.id));
  if(parsed.objects.some(o=>visible.has(o.layer)&&o.tile.artwork===assetId))return true;
  const hashes=[...new Set(Object.entries(parsed.chunks).filter(([key])=>visible.has(key.split(":")[0])).map(([,hash])=>hash))];
  const row=(await db.execute<{hash:string;body:MapChunk}>(sql`select c.hash,c.body from world_pixel_chunk c where c.hash=any(${sql.param(hashes)}::text[]) and exists(select 1 from jsonb_array_elements(c.body->'runs') r where r->2->>'artwork'=${assetId}) limit 1`)).rows[0];
  if(!row)return false;
  if(worldContentHash(mapChunk.parse(row.body))!==row.hash)throw new WorldError("An immutable visible map chunk failed its checksum. Preserve recovery evidence.",409);
  return true;
}
async function validateBodies(tx: WorldTransaction, userId: string, document: MapDocument, bodies: Record<string, MapChunk>, previous?: MapDocument,retainedMapId?:string) {
  if (Buffer.byteLength(JSON.stringify({ document, bodies })) > MAP_LIMITS.requestBytes) throw new WorldError("Save exceeds the 8 MiB request allowance. Your draft is retained.", 413);
  const old = new Set(Object.values(previous?.chunks ?? {})), wanted = new Set(Object.values(document.chunks));
  if (Object.keys(bodies).some(hash => !wanted.has(hash))) throw new WorldError("Only chunks referenced by this save may be submitted.", 400);
  for (const hash of wanted) if (!old.has(hash) && !bodies[hash]) throw new WorldError("A new chunk must include its exact body; another map's hash does not grant access.", 400);
  for (const [hash, body] of Object.entries(bodies)) { if (worldContentHash(body) !== hash || body.runs.some(run => !validTile(document, run[2]))) throw new WorldError("Chunk checksum or pinned artwork is invalid.", 400); await tx.execute(sql`insert into world_pixel_chunk(hash,body) values(${hash},${JSON.stringify(body)}::jsonb) on conflict(hash) do nothing`); }
  // Revalidate retained chunks against changed artwork manifests too.
  const complete = await readBodies(tx, document);
  for (const [key, hash] of Object.entries(document.chunks)) { const [, cx, cy] = key.split(":").map((part, i) => i ? Number(part) : part); const body = complete[hash]; for (const [start, count, tile] of body.runs) { if (!validTile(document, tile)) throw new WorldError("A retained tile requires its original pinned artwork manifest.", 400); for (let n = start; n < start + count; n++) if (Number(cx) * 32 + n % 32 >= document.width || Number(cy) * 32 + Math.floor(n / 32) >= document.height) throw new WorldError("Resize must explicitly crop tiles beyond the new bounds.", 400); } }
  for (const art of document.artwork.filter(a => a.id !== "starter")) {
    const asset = (await tx.execute<{ owner_id: string; archived: boolean; width: number; height: number; frame_pixels: number; columns: number; rows: number }>(sql`select a.owner_id,a.archived,v.width,v.height,p.frame_pixels,p.columns,p.rows from atlas_asset a join atlas_asset_version v on v.asset_id=a.id and v.version=${art.version} join atlas_pixel_artwork p on p.asset_id=v.asset_id and p.version=v.version where a.id=${art.id} for share of a`)).rows[0];
    const retained=!!previous?.artwork.some(a=>a.id===art.id&&a.version===art.version)||!!retainedMapId&&!!(await tx.execute(sql`select 1 from world_pixel_asset_use where map_id=${retainedMapId} and asset_id=${art.id} and asset_version=${art.version} limit 1`)).rows.length;
    if (!asset || asset.archived&&!retained || asset.frame_pixels !== art.framePixels || asset.columns !== art.columns || asset.rows !== art.rows) throw new WorldError("Artwork version or slicing manifest is unavailable.", 409);
    // Owned originals and independently reviewed imported rights use the same
    // existing source-rights authority. Viewing a library is never sufficient.
    if (asset.owner_id !== userId && !retained && !await pixelArtworkEntitled(tx,userId,art.id,art.version)) throw new WorldError("Add artwork only from your authorized import library.", 403);
    await assertSourceUse(tx, await assetRightsId(tx, art.id, art.version), ["display", "editable-data"]);
  }
}
export async function changePixelMap(userId: string, worldId: string, input: unknown) {
  const c = pixelMapCommand.parse(input), inputHash = worldContentHash(c);
  return worldWriteTransaction(userId, worldId, async tx => {
    if (worldOrdinaryContent(worldId)) throw new WorldError("Full map editing requires protected-content editing access. This visual preview is read-only.", 403);
    const [retry] = await tx.select().from(worldCreationOperation).where(eq(worldCreationOperation.requestId, c.requestId));
    if (retry) { if (retry.worldId !== worldId || retry.authorId !== userId || retry.inputHash !== inputHash) throw new WorldError("This retained map request has different original details.", 409); return z.object({ id, kind: z.literal("pixel-map"), revision: rev, checkpointId: id.optional() }).parse(retry.result); }
    const [current] = await tx.select().from(worldPixelMap).where(and(eq(worldPixelMap.id, c.mapId), eq(worldPixelMap.worldId, worldId))).for("update");
    if (c.action === "create" ? !!current : !current) throw new WorldError("The map identity is unavailable or already exists. Your draft is retained.", 409);
    if (c.action !== "create" && current.revision !== c.revision) throw new WorldError("A newer map revision was saved. Keep your draft and review the current map before saving.", 409);
    if (current?.archivedAt && c.action !== "restore" && c.action !== "duplicate") throw new WorldError("Restore this map before editing.", 409);
    let result: { id: string; kind: "pixel-map"; revision: number; checkpointId?: string };
    if (c.action === "checkpoint") {
      const checkpointId = randomUUID(); await tx.execute(sql`insert into world_pixel_map_checkpoint(id,map_id,revision,label,creator_id) values(${checkpointId},${current.id},${current.revision},${c.label},${userId})`); result = { id: current.id, kind: "pixel-map", revision: current.revision, checkpointId };
    } else {
      let values: typeof worldPixelMap.$inferInsert;
      if (c.action === "create" || c.action === "save") {
        await validateBodies(tx, userId, c.document, c.bodies, current?.document,current?.id);
        if (c.geographyId) { const [place] = await tx.select().from(worldGeography).where(and(eq(worldGeography.id, c.geographyId), eq(worldGeography.worldId, worldId))); if (!place || place.archivedAt) throw new WorldError("Choose an active location from this World.", 400); }
        values = { id: c.mapId, worldId, name: c.name, description: c.description, geographyId: c.geographyId, protected: c.protected, document: c.document, creatorId: current?.creatorId ?? userId, authorId: userId, revision: (current?.revision ?? 0) + 1 };
      } else if (c.action === "duplicate") {
        // Duplicating creates a new use. A retained historical map does not
        // grant fresh library authority after archive or grant revocation.
        await validateBodies(tx,userId,current.document,await readBodies(tx,current.document));
        values = { ...current, id: randomUUID(), name: c.name, creatorId: userId, authorId: userId, revision: 1, archivedAt: null, createdAt: new Date(), updatedAt: new Date() };
      }
      else if (c.action === "restore-version") { const prior = (await tx.execute<{ snapshot: Record<string, unknown> }>(sql`select snapshot from world_pixel_map_version where map_id=${current.id} and revision=${c.sourceRevision}`)).rows[0]; if (!prior) unavailable(); const document = mapDocument.parse(prior.snapshot.document); await validateBodies(tx, userId, document, await readBodies(tx, document), current.document,current.id); const geographyId=prior.snapshot.geography_id===null?null:id.parse(prior.snapshot.geography_id);if(geographyId){const [location]=await tx.select().from(worldGeography).where(and(eq(worldGeography.id,geographyId),eq(worldGeography.worldId,worldId)));if(!location||location.archivedAt)throw new WorldError("Restore the checkpoint's original World location before restoring this map association.",409);}values = { ...current, name: String(prior.snapshot.name), description: String(prior.snapshot.description),geographyId,protected:z.boolean().parse(prior.snapshot.protected), document, revision: current.revision + 1, authorId: userId, updatedAt: new Date() }; }
      else { if (!!current.archivedAt === (c.action === "archive")) throw new WorldError("This map already has the requested archive state.", 409); values = { ...current, revision: current.revision + 1, authorId: userId, archivedAt: c.action === "archive" ? new Date() : null, updatedAt: new Date() }; }
      if (c.action === "create" || c.action === "duplicate") await tx.insert(worldPixelMap).values(values);
      else await tx.update(worldPixelMap).set({ name: values.name, description: values.description, geographyId: values.geographyId, document: values.document, protected: values.protected, revision: values.revision, authorId: userId, archivedAt: values.archivedAt, updatedAt: new Date() }).where(eq(worldPixelMap.id, current.id));
      result = { id: values.id, kind: "pixel-map", revision: values.revision };
    }
    await tx.insert(worldCreationOperation).values({ requestId: c.requestId, worldId, authorId: userId, inputHash, result, snapshot: { kind: "pixel-map", mapId: c.mapId, action: c.action } }); return result;
  }, "atlas");
}
export async function pixelMapHistory(userId: string, worldId: string, mapId: string, offset = 0, checkpointOffset=0) {
  await worldReadAccess(userId, worldId, false, "atlas"); if (worldOrdinaryContent(worldId)) unavailable();id.parse(mapId);if(!(await db.select({id:worldPixelMap.id}).from(worldPixelMap).where(and(eq(worldPixelMap.id,mapId),eq(worldPixelMap.worldId,worldId)))).length)unavailable(); z.number().int().min(0).max(100000).parse(offset);z.number().int().min(0).max(100000).parse(checkpointOffset);
  const versions = (await db.execute<{ revision: number; name: string; authorId: string; createdAt: string }>(sql`select revision,snapshot->>'name' name,snapshot->>'author_id' "authorId",created_at::text "createdAt" from world_pixel_map_version where map_id=${mapId} order by revision desc limit 51 offset ${offset}`)).rows;
  const checkpoints = (await db.execute(sql`select id,revision,label,created_at::text "createdAt" from world_pixel_map_checkpoint where map_id=${mapId} order by created_at desc,id limit 51 offset ${checkpointOffset}`)).rows;
  return { versions: versions.slice(0, 50), hasMore: versions.length > 50, checkpoints:checkpoints.slice(0,50),hasMoreCheckpoints:checkpoints.length>50 };
}
