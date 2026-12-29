import {projectImages} from "@/features/map-rendering/map-images";
import "server-only";
import {matchesBundledArtwork} from "@/features/map-rendering/bundled-artwork";
import {isCelestialFamily} from "@/features/map-rendering/map-family";
import {mapTransitionsAvailable,validateMapTransitionExtent} from "./pixel-map-transitions";
import {relocatePixelStructure,validateMobilePositions} from "./pixel-map-relocation";
import {pixelMapLevelsAvailable,projectMapParent,validateMapConnections,validateMapLevel} from "./pixel-map-connections";
import {ordinaryMapGeography,ordinaryMapObject,ordinaryExportObject,hiddenMapPlaces,mapHasBase,withoutFloorPlanNotes} from "./pixel-map-geography";
import type { MapChunkOverview } from "@/features/map-rendering/map-overview";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { worldPixelMap } from "@/db/world-pixel-map-schema";
import { worldGeography } from "@/db/world-atlas-schema";
import { worldCreationOperation } from "@/db/world-town-commerce-schema";
import {pixelMapCommand} from "@/features/map-rendering/map-commands";
import { MAP_LIMITS, mapDocument, mapChunk, validTile, expandChunk, type MapDocument, type MapChunk } from "@/features/map-rendering/map-document";
import { mapChunkWindow, windowChunkReferences, type MapChunkWindow } from "@/features/map-rendering/map-window";
import { worldReadAccess, worldWriteTransaction } from "./world-service";
import { worldOrdinaryContent,lockWorldForWrite, type WorldTransaction } from "./world-access-service";
import { worldContentHash } from "./world-continuity-codec";
import { WorldError } from "./world-errors";
import { assertSourceUse, assetRightsId } from "./source-rights-store";
import {pixelArtworkEntitled,collectionAccess} from "./artwork-library-service";
import {
  activePixelMapAppearance, appearanceCommand, ordinaryCanReadAppearance, pixelMapAppearanceLocation,
  pixelMapAppearancesAvailable, stablePixelMap, verifyAppearanceHistoryLink,
} from "./pixel-map-appearances";

const id = z.string().uuid(), rev = z.number().int().positive();
export {pixelMapCommand} from "@/features/map-rendering/map-commands";
function unavailable(): never { throw new WorldError("This map is unavailable in the selected World.", 404); }
export async function pixelMapAvailable() { return !!(await db.execute<{ ready: boolean }>(sql`select to_regclass('public.world_pixel_map') is not null ready`)).rows[0].ready; }
async function pixelMapWindowsAvailable() { return !!(await db.execute<{ready:boolean}>(sql`select to_regclass('public.world_pixel_chunk_overview') is not null ready`)).rows[0].ready; }
async function pixelMapStructuresAvailable(){return !!(await db.execute<{ready:boolean}>(sql`select to_regclass('public.world_pixel_structure_use') is not null ready`)).rows[0].ready;}
async function pixelMapConstructionAvailable(){return !!(await db.execute<{ready:boolean}>(sql`select to_regprocedure('public.world_pixel_construction_guard()') is not null ready`)).rows[0].ready;}
async function pixelMapFloorPlansAvailable(){
 return !!(await db.execute<{ready:boolean}>(sql`select to_regprocedure('public.world_pixel_floor_plan_guard()') is not null ready`)).rows[0].ready;
}
async function celestialMapsAvailable(){
 return !!(await db.execute<{ready:boolean}>(sql`select to_regprocedure('public.world_pixel_celestial_scale_valid(jsonb)') is not null ready`)).rows[0].ready;
}
export async function listPixelMaps(userId: string, worldId: string, archived = false, offset = 0, forceOrdinary = false, search = "") {
  z.string().max(160).parse(search);
  await worldReadAccess(userId, worldId, false, "atlas"); z.number().int().min(0).max(100000).parse(offset);
  if (!await pixelMapAvailable()) return { ready: false, records: [], hasMore: false };
  const appearances = await pixelMapAppearancesAvailable();
  const records = (await db.execute<{ id: string; name: string; description: string; revision: number; family: string; width: number; height: number; geographyId: string | null; protected: boolean }>(sql`select id,name,description,revision,document->>'family' family,(document->>'width')::int width,(document->>'height')::int height,geography_id "geographyId",protected from world_pixel_map m where world_id=${worldId} and (archived_at is not null)=${archived} and position(lower(${search}) in lower(name))>0 ${appearances ? sql`and ${stablePixelMap()}` : sql``} ${worldOrdinaryContent(worldId,forceOrdinary) ? sql`and not protected` : sql``} order by name,id limit 51 offset ${offset}`)).rows;
  const hidden=worldOrdinaryContent(worldId,forceOrdinary)?await hiddenMapPlaces(db,worldId):new Set<string>();
  const celestial=await celestialMapsAvailable();
  const bundledArtwork = celestial ? (await db.execute<{ id: string; version: number }>(
    sql`select asset_id id, version from atlas_pixel_bundled_artwork order by asset_id, version`,
  )).rows.map(({ id, version }) => `${id}:${version}`) : [];
  return { ready: true, appearances, largeMaps:await pixelMapWindowsAvailable(),construction:await pixelMapConstructionAvailable(),structures:await pixelMapStructuresAvailable(),floorPlans:await pixelMapFloorPlansAvailable(),levels:await pixelMapLevelsAvailable(),entrances:await mapTransitionsAvailable(),celestial,bundled:celestial,bundledArtwork,connections:!!(await db.execute(sql`select 1 from pg_class where oid=to_regclass('public.world_pixel_parent_use')`)).rows.length, records: records.slice(0, 50).map(r=>({...r,geographyId:r.geographyId&&hidden.has(r.geographyId)?null:r.geographyId})), hasMore: records.length > 50 };
}
export async function readBodies(tx: Pick<WorldTransaction, "execute">, chunks: MapDocument["chunks"]) {
  const hashes = [...new Set(Object.values(chunks))];
  const size = (await tx.execute<{ bytes: string; n: number }>(sql`select coalesce(sum(octet_length(body::text)),0)::text bytes,count(*)::int n from world_pixel_chunk where hash=any(${sql.param(hashes)}::text[])`)).rows[0];
  if (size.n !== hashes.length) throw new WorldError("A pinned map chunk is missing. Preserve the map and its recovery backup.", 409);
  if (Number(size.bytes) > 32 * 1024 * 1024) throw new WorldError("This map exceeds the 32 MiB hydrated editor allowance. Its saved history is retained.", 413);
  return Object.fromEntries((await tx.execute<{ hash: string; body: MapChunk }>(sql`select hash,body from world_pixel_chunk where hash=any(${sql.param(hashes)}::text[])`)).rows.map(row => { const body = mapChunk.parse(row.body); if (worldContentHash(body) !== row.hash) throw new WorldError("An immutable map chunk failed its checksum. Preserve recovery evidence.", 409); return [row.hash, body]; }));
}
async function readMapRevision(userId: string, worldId: string, mapId: string, revision: number | undefined, forceOrdinary: boolean, windowRead = false) {
  const {permission}=await worldReadAccess(userId, worldId, false, "atlas"); id.parse(mapId);
  const ordinary = worldOrdinaryContent(worldId, forceOrdinary);
  const [current] = await db.select().from(worldPixelMap).where(and(eq(worldPixelMap.id, mapId), eq(worldPixelMap.worldId, worldId))); if (!current || ordinary && current.protected) unavailable();
  const appearance = await pixelMapAppearanceLocation(db, worldId, mapId);
  if (ordinary && appearance && (current.archivedAt || !await ordinaryCanReadAppearance(worldId, appearance))) unavailable();
  let row = current;
  if (revision !== undefined) {
    rev.parse(revision);
    if (ordinary && (!windowRead || revision !== current.revision)) unavailable();
    if (revision !== current.revision) {
      const found = (await db.execute<{ snapshot: Record<string, unknown> }>(sql`select snapshot from world_pixel_map_version where map_id=${mapId} and revision=${revision}`)).rows[0];
      if (!found) unavailable();
      row = { ...current, document: found.snapshot.document as MapDocument, revision, name: String(found.snapshot.name), description: String(found.snapshot.description), geographyId: found.snapshot.geography_id as string | null };
    }
  }
  return { row, current, appearance, ordinary, canReadFloorNotes:permission.canCreateWorld };
}

function visibleChunks(document: MapDocument, chunks: MapDocument["chunks"]) {
  const visible = new Set(document.layers.filter(layer => layer.visible).map(layer => layer.id));
  return Object.fromEntries(Object.entries(chunks).filter(([key]) => visible.has(key.split(":")[0])));
}

function ordinaryChunkBodies(chunks: MapDocument["chunks"], bodies: Record<string, MapChunk>, document:MapDocument) {
  const safeBodies: Record<string, MapChunk> = {}, safeChunks: Record<string, string> = {};
  for (const [key, hash] of Object.entries(chunks)) {
    const body = { ...bodies[hash], mechanics: {} };
    if(!body.runs.length&&(body.version===2?!body.mask?.length:!mapHasBase(document,key.split(":")[0])))continue;
    const safeHash = worldContentHash(body);
    safeBodies[safeHash] = body;
    safeChunks[key] = safeHash;
  }
  return { bodies: safeBodies, chunks: safeChunks };
}

export async function getPixelMapWindow(userId: string, worldId: string, mapId: string, revision: number, window: MapChunkWindow, forceOrdinary = false) {
  const area = mapChunkWindow.parse(window);
  const { row, ordinary } = await readMapRevision(userId, worldId, mapId, revision, forceOrdinary, true);
  const document = mapDocument.parse(row.document);
  if ((area.x + area.across) * 32 >= document.width + 32 || (area.y + area.down) * 32 >= document.height + 32) {
    throw new WorldError("The requested map area lies outside the saved map.", 400);
  }
  const references = windowChunkReferences(document, area);
  const chunks = ordinary ? visibleChunks(document, references) : references;
  const bodies = await readBodies(db, chunks);
  return { revision: row.revision, ...(ordinary ? ordinaryChunkBodies(chunks, bodies, document) : { chunks, bodies }) };
}

async function mapOverviews(chunks:MapDocument["chunks"]){
 const hashes=[...new Set(Object.values(chunks))];
 const rows=(await db.execute<{hash:string;visual_hash:string;summary:MapChunkOverview}>(sql`select hash,visual_hash,summary from world_pixel_chunk_overview where hash=any(${sql.param(hashes)}::text[])`)).rows;
 if(rows.length!==hashes.length)throw new WorldError("A pinned overview is unavailable. Preserve the map and recovery evidence.",409);
 return new Map(rows.map(row=>[row.hash,row]));
}
export async function getPixelMap(userId: string, worldId: string, mapId: string, revision?: number, forceOrdinary = false, manifestOnly = false, forExport = false) {
 const {row,current,appearance,ordinary,canReadFloorNotes}=await readMapRevision(userId,worldId,mapId,revision,forceOrdinary);
 let document=mapDocument.parse(row.document);const hidden=ordinary?await hiddenMapPlaces(db,worldId):new Set<string>();if(ordinary)document=ordinaryMapGeography(document,hidden,forExport);else if(!canReadFloorNotes)document=withoutFloorPlanNotes(document);document=await projectMapParent(db,worldId,document,ordinary);const overviews:Record<string,MapChunkOverview>={};
  const windowed=manifestOnly&&await pixelMapWindowsAvailable();
 let bodies:Record<string,MapChunk>={};
 const references=ordinary?visibleChunks(document,document.chunks):document.chunks;
 if(windowed){
  const summaries=await mapOverviews(references);
  const safeChunks:Record<string,string>={};
  for(const[key,hash]of Object.entries(references)){
   const summary=summaries.get(hash)!,identity=ordinary?summary.visual_hash:hash;
   if(ordinary&&!summary.summary.coverage&&(summary.summary.version===2?!summary.summary.maskCoverage:!mapHasBase(document,key.split(":")[0])))continue;
   safeChunks[key]=identity;overviews[identity]=summary.summary;
  }
  if(ordinary){
   const layers=document.layers.filter(l=>l.visible),ids=new Set(layers.map(l=>l.id));
   const objects=document.objects.filter(o=>ids.has(o.layer)&&(!forExport||ordinaryExportObject(o,hidden))).map(o=>ordinaryMapObject(o,hidden));
   const used=new Set([...Object.values(overviews).flatMap(o=>o.artwork??[]),...layers.flatMap(l=>l.background?[l.background.artwork]:[]),...objects.map(o=>o.tile.artwork),...(document.geography??[]).flatMap(f=>"tile"in f?[f.tile.artwork]:[])]);
   document={...document,...projectImages(document,used),layers:layers.length?layers.map(l=>({...l,locked:true})):[{id:current.document.layers[0].id,name:"Visible map",visible:true,locked:true,opacity:1}],chunks:safeChunks,objects,artwork:document.artwork.filter(a=>used.has(a.id)||a.id==="starter")};
  }
 }else{
  bodies=await readBodies(db,references);
  if(ordinary){
   const layers=document.layers.filter(l=>l.visible),ids=new Set(layers.map(l=>l.id));
   const safe=ordinaryChunkBodies(references,bodies,document);
   const objects=document.objects.filter(o=>ids.has(o.layer)&&(!forExport||ordinaryExportObject(o,hidden))).map(o=>ordinaryMapObject(o,hidden));
   const used=new Set([...Object.values(safe.bodies).flatMap(b=>b.runs.map(r=>r[2].artwork)),...layers.flatMap(l=>l.background?[l.background.artwork]:[]),...objects.map(o=>o.tile.artwork),...(document.geography??[]).flatMap(f=>"tile"in f?[f.tile.artwork]:[])]);
   document={...document,...projectImages(document,used),layers:layers.length?layers.map(l=>({...l,locked:true})):[{id:current.document.layers[0].id,name:"Visible map",visible:true,locked:true,opacity:1}],chunks:safe.chunks,objects,artwork:document.artwork.filter(a=>used.has(a.id)||a.id==="starter")};bodies=safe.bodies;
  }
 }
 return {id:row.id,worldId,name:row.name,description:row.description,geographyId:row.geographyId&&hidden.has(row.geographyId)?null:row.geographyId,revision:row.revision,archived:!!current.archivedAt,protected:current.protected,creatorId:current.creatorId,authorId:current.authorId,document,bodies,...(appearance?{locationId:appearance.locationId,appearanceReadOnly:appearance.locationArchived||appearance.timelineArchived}:{}),...(windowed?{windowed:true,overviews}:{})};
}
/** Artwork delivery must not hydrate every map body for each texture/metadata
 * request. Ordinary readers still need one checksum-verified visible use. */
export async function pixelMapArtworkPinned(userId:string,worldId:string,mapId:string,assetId:string,version:number,revision?:number,forceOrdinary=false){
  id.parse(assetId);rev.parse(version);
  const { row: map, ordinary } = await readMapRevision(userId, worldId, mapId, revision, forceOrdinary);
  const parsed=mapDocument.parse(map.document);
  if(!parsed.artwork.some(a=>a.id===assetId&&a.version===version))return false;
  if(!ordinary)return true;
  if(parsed.artwork.some(a=>a.id===assetId&&a.image))return !!parsed.images?.some(p=>p.artwork===assetId&&p.visible&&p.opacity>0&&!p.protected);
  const visible=new Set(parsed.layers.filter(l=>l.visible).map(l=>l.id));
  if(parsed.geography?.some(f=>f.visible&&!f.protected&&visible.has(f.layer)&&"tile"in f&&f.tile.artwork===assetId))return true;
  if(parsed.objects.some(o=>visible.has(o.layer)&&o.tile.artwork===assetId)||parsed.layers.some(l=>l.visible&&l.background?.artwork===assetId))return true;
  const hashes=[...new Set(Object.entries(parsed.chunks).filter(([key])=>visible.has(key.split(":")[0])).map(([,hash])=>hash))];
  const row=(await db.execute<{hash:string;body:MapChunk}>(sql`select c.hash,c.body from world_pixel_chunk c where c.hash=any(${sql.param(hashes)}::text[]) and exists(select 1 from jsonb_array_elements(c.body->'runs') r where r->2->>'artwork'=${assetId}) limit 1`)).rows[0];
  if(!row)return false;
  if(worldContentHash(mapChunk.parse(row.body))!==row.hash)throw new WorldError("An immutable visible map chunk failed its checksum. Preserve recovery evidence.",409);
  return true;
}
async function requiresNewArtworkUse(tx: WorldTransaction, before: MapDocument, after: MapDocument, id: string) {
  if (after.images?.some(p=>p.artwork===id&&!before.images?.some(q=>q.id===p.id&&q.artwork===id))) return true;
  if (after.layers.some(layer=>layer.background?.artwork===id&&before.layers.find(old=>old.id===layer.id)?.background?.artwork!==id)) return true;
  const objects = new Map(before.objects.map(object=>[object.id,object.tile.artwork]));
  if (after.objects.some(object=>object.tile.artwork===id&&objects.get(object.id)!==id)) return true;
  const geography = new Map(before.geography?.flatMap(feature=>"tile"in feature?[[feature.id,feature.tile.artwork] as const]:[]));
  if (after.geography?.some(feature=>"tile"in feature&&feature.tile.artwork===id&&geography.get(feature.id)!==id)) return true;
  const changed = Object.entries(after.chunks).filter(([key,hash])=>before.chunks[key]!==hash);
  for (let offset=0;offset<changed.length;offset+=32) {
    const group=changed.slice(offset,offset+32);
    const newBodies=await readBodies(tx,Object.fromEntries(group));
    const relevant=group.filter(([,hash])=>newBodies[hash].runs.some(([, , tile])=>tile.artwork===id));
    const oldBodies=await readBodies(tx,Object.fromEntries(relevant.flatMap(([key])=>before.chunks[key]?[[key,before.chunks[key]]]:[])));
    for (const [key,hash] of relevant) {
      const original=oldBodies[before.chunks[key]];
      if (!original) return true;
      const oldCells=expandChunk(original);
      for (const [start,count,tile] of newBodies[hash].runs) if (tile.artwork===id) {
        for (let position=start;position<start+count;position++) if (oldCells[position]?.artwork!==id) return true;
      }
    }
  }
  return false;
}

async function validateBodies(tx: WorldTransaction, userId: string, document: MapDocument, bodies: Record<string, MapChunk>, previous?: MapDocument,retainedMapId?:string,trustedChunks?:MapDocument,worldId?:string) {
  if (Buffer.byteLength(JSON.stringify({ document, bodies })) > MAP_LIMITS.requestBytes) throw new WorldError("Save exceeds the 8 MiB request allowance. Your draft is retained.", 413);
  const constructionPins = [...(document.constructionSources ?? [])].sort((a,b) => a.collectionId.localeCompare(b.collectionId));
  for(const pin of constructionPins){
   const retained=previous?.constructionSources?.some(p=>worldContentHash(p)===worldContentHash(pin))||retainedMapId&&(await tx.execute(sql`select 1 from world_pixel_construction_use where map_id=${retainedMapId} and instance_id=${pin.instanceId} and collection_id=${pin.collectionId} and collection_version=${pin.collectionVersion} and definition_id=${pin.definitionId} and definition_version=${pin.definitionVersion} and kind=${pin.kind} limit 1`)).rows.length;
   if(!retained){const a=await collectionAccess(tx,userId,pin.collectionId,pin.collectionVersion,true,true);if(a.collection.archived||a.saved.manifest.version!==2||!a.saved.manifest.constructions.some(d=>d.id===pin.definitionId&&d.version===pin.definitionVersion&&d.kind===pin.kind&&d.display&&d.modify))throw new WorldError("Choose an exact usable construction from your authorized library.",403);}
  }
  const structures=document.objects.flatMap(o=>o.structure?[o.structure]:[]),oldStructures=previous?.objects.flatMap(o=>o.structure?[o.structure]:[])??[];
  const newDomainLinks=structures.some(s=>(["townId","placeId","shopId"]as const).some(field=>s[field]&&!oldStructures.some(old=>old[field]===s[field])));
  if(structures.length&&!worldId)throw new WorldError("Structure validation requires its original World.",400);
  if(newDomainLinks)await lockWorldForWrite(tx,userId,worldId!,"settlements");
  for(const field of ["townId","placeId","shopId","geographyId"]as const){
   const ids=[...new Set(structures.flatMap(s=>s[field]?[s[field]]:[]))];if(!ids.length)continue;
   const table=field==="townId"?"world_settlement_profile":field==="placeId"?"world_town_place":field==="shopId"?"world_shop":null;
   const rows=(await tx.execute<{id:string;archived:boolean}>(sql`select g.id,(g.archived_at is not null) archived from world_geography g ${table?sql`join ${sql.identifier(table)} t on t.geography_id=g.id and t.world_id=g.world_id`:sql``} where g.world_id=${worldId!} and g.id=any(${sql.param(ids)}::text[]) for key share of g`)).rows;
   const retained=new Set(oldStructures.flatMap(s=>s[field]?[s[field]]:[]));if(rows.length!==ids.length||rows.some(r=>r.archived&&!retained.has(r.id)))throw new WorldError("Choose active structure references from this World, or keep the original retained association.",400);
  }
  for(const structure of structures)if(structure.shopId&&structure.townId){const link=(await tx.execute<{removed:boolean}>(sql`select (removed_at is not null) removed from world_shop_location where world_id=${worldId!} and shop_id=${structure.shopId} and town_id=${structure.townId} and (${structure.placeId}::text is null or place_id is null or place_id=${structure.placeId})`)).rows[0];if(!link||link.removed&&!oldStructures.some(s=>s.shopId===structure.shopId&&s.townId===structure.townId&&s.placeId===structure.placeId))throw new WorldError("Use an existing Shop location for this Town/place. World management retains control of its location records.",400);}
  const references=[...new Set((document.geography??[]).flatMap(f=>f.geographyId?[f.geographyId]:[]))];
  if(references.length){if(!worldId)throw new WorldError("Geographic validation requires the original World scope.",400);const places=(await tx.execute<{id:string;archived:boolean}>(sql`select id,(archived_at is not null) archived from world_geography where world_id=${worldId} and id=any(${sql.param(references)}::text[]) for share`)).rows;const retained=new Set((previous?.geography??[]).flatMap(f=>f.geographyId?[f.geographyId]:[]));if(places.length!==references.length||places.some(p=>p.archived&&!retained.has(p.id)))throw new WorldError("Choose active geographic records from this World. Retained associations remain independently editable.",400);}
  const old = new Set([...Object.values(previous?.chunks ?? {}),...Object.values(trustedChunks?.chunks??{})]), wanted = new Set(Object.values(document.chunks));
  if (Object.keys(bodies).some(hash => !wanted.has(hash))) throw new WorldError("Only chunks referenced by this save may be submitted.", 400);
  for (const hash of wanted) if (!old.has(hash) && !bodies[hash]) throw new WorldError("A new chunk must include its exact body; another map's hash does not grant access.", 400);
  if(document.constructionVersion!==2&&Object.values(bodies).some(b=>b.version===2))throw new WorldError("Overlay artwork requires its reviewed map format.",400);
  for (const [hash, body] of Object.entries(bodies)) { if (worldContentHash(body) !== hash || body.runs.some(run => !validTile(document, run[2]))) throw new WorldError("Chunk checksum or pinned artwork is invalid.", 400); await tx.execute(sql`insert into world_pixel_chunk(hash,body) values(${hash},${JSON.stringify(body)}::jsonb) on conflict(hash) do nothing`); }
  // Validate in bounded batches; saves never hydrate the complete map.
  // Retained bodies remain immutable, but changed positions/dimensions and
  // artwork pins must still be checked against every exact run and metadata cell.
  const entries=Object.entries(document.chunks),hashes=[...new Set(entries.map(([,hash])=>hash))];
  const unchanged=previous&&JSON.stringify(previous.artwork)===JSON.stringify(document.artwork)&&document.width>=previous.width&&document.height>=previous.height;
  const needed=new Set(entries.filter(([key,hash])=>!unchanged||previous!.chunks[key]!==hash).map(([,hash])=>hash));
  for(let start=0;start<hashes.length;start+=64){
   const batch=hashes.slice(start,start+64).filter(hash=>needed.has(hash));if(!batch.length)continue;
   const complete=await readBodies(tx,Object.fromEntries(batch.map(hash=>[hash,hash])));
   for(const[key,hash]of entries){if(!batch.includes(hash))continue;const[,cx,cy]=key.split(":"),body=complete[hash];
    for(const[first,count,tile]of body.runs){
     if(!validTile(document,tile))throw new WorldError("A retained tile requires its exact pinned artwork.",400);
     const end=first+count-1,maxX=Math.floor(first/32)===Math.floor(end/32)?end%32:31;
     if(Number(cx)*32+maxX>=document.width||Number(cy)*32+Math.floor(end/32)>=document.height)throw new WorldError("Resize must explicitly crop tiles beyond the new bounds.",400);
    }
    if(body.version===2)for(const[first,count]of body.mask??[])for(let n=first;n<first+count;n++)if(Number(cx)*32+n%32>=document.width||Number(cy)*32+Math.floor(n/32)>=document.height)throw new WorldError("Resize must explicitly crop erased overlay cells beyond the new bounds.",400);
    for(const position of Object.keys(body.mechanics)){const n=Number(position);if(Number(cx)*32+n%32>=document.width||Number(cy)*32+Math.floor(n/32)>=document.height)throw new WorldError("Resize must explicitly crop metadata beyond the new bounds.",400);}
   }
  }
  const externalArtwork = document.artwork.filter(a => a.id !== "starter" && !matchesBundledArtwork(a));
  externalArtwork.sort((a,b) => a.id.localeCompare(b.id));
  for (const art of externalArtwork) {
    const asset = (await tx.execute<{ owner_id: string; archived: boolean; official: boolean; image:boolean; width: number; height: number; frame_pixels: number; columns: number; rows: number }>(sql`
      select a.owner_id,a.archived,v.width,v.height,p.manifest ? 'mapImage' as image,p.frame_pixels,p.columns,p.rows,
        exists(select 1 from artwork_collection_asset m join artwork_collection c on c.id=m.collection_id
          where m.asset_id=a.id and m.asset_version=v.version and c.official) official
      from atlas_asset a join atlas_asset_version v on v.asset_id=a.id and v.version=${art.version}
      join atlas_pixel_artwork p on p.asset_id=v.asset_id and p.version=v.version where a.id=${art.id} for share of a`)).rows[0];
    const retained=!!previous?.artwork.some(a=>a.id===art.id&&a.version===art.version)||!!retainedMapId&&!!(await tx.execute(sql`select 1 from world_pixel_asset_use where map_id=${retainedMapId} and asset_id=${art.id} and asset_version=${art.version} limit 1`)).rows.length;
    if (!asset || asset.image!==!!art.image || art.image&&(asset.width!==art.image.width||asset.height!==art.image.height) || asset.archived&&!retained || asset.frame_pixels !== art.framePixels || asset.columns !== art.columns || asset.rows !== art.rows) throw new WorldError("Artwork version or slicing manifest is unavailable.", 409);
    // Owned originals and independently reviewed imported rights use the same
    // existing source-rights authority. Viewing a library is never sufficient.
    if (asset.owner_id !== userId || asset.archived || asset.official) {
      const needsUse = !retained || !trustedChunks && !!previous && await requiresNewArtworkUse(tx,previous,document,art.id);
      if (needsUse && !await pixelArtworkEntitled(tx,userId,art.id,art.version)) throw new WorldError("Add new artwork placements only from your authorized import library. Existing placements and history are retained.", 403);
    }
    await assertSourceUse(tx, await assetRightsId(tx, art.id, art.version), ["display", "editable-data"]);
  }
}
function preserveFloorNotes(document:MapDocument,previous?:MapDocument){
 if(document!==withoutFloorPlanNotes(document))throw new WorldError("G.O.D. permission is required to write floor-plan notes.",403);
 const originals=previous?.geography?.filter(f=>f.floorPlan?.refereeNotes!==undefined)??[];
 if(!originals.length)return document;
 const notes=new Map(originals.map(f=>[f.id,f.floorPlan!.refereeNotes!]));
 if(originals.some(f=>!document.geography?.some(current=>current.id===f.id&&current.floorPlan)))throw new WorldError("A G.O.D. must review removal of this floor-plan feature.",403);
 return {...document,geography:document.geography!.map(feature=>feature.floorPlan&&notes.has(feature.id)?{...feature,floorPlan:{...feature.floorPlan,refereeNotes:notes.get(feature.id)!}}:feature)};
}
export async function changePixelMapAppearance(userId: string, worldId: string, input: unknown) {
  const command = appearanceCommand.parse(input);
  if (!await pixelMapAppearancesAvailable()) throw new WorldError("Map appearances require the reviewed Atlas database update.", 409);
  const inputHash = worldContentHash(command);
  return worldWriteTransaction(userId, worldId, async (tx, { permission }) => {
    if (worldOrdinaryContent(worldId)) throw new WorldError("Authoring map appearances requires full Atlas editing access.", 403);
    const [retry] = await tx.select().from(worldCreationOperation).where(eq(worldCreationOperation.requestId, command.requestId));
    if (retry) {
      if (retry.worldId !== worldId || retry.authorId !== userId || retry.inputHash !== inputHash) {
        throw new WorldError("This retained appearance request has different original details.", 409);
      }
      return z.object({ id, revision: rev }).parse(retry.result);
    }
    const { locationId, mapId, timelineId } = command;
    const location = (await tx.execute<{ protected: boolean }>(sql`
      select m.protected from world_pixel_map m
      where m.world_id=${worldId} and m.id=${locationId} and m.archived_at is null and ${stablePixelMap()}
    `)).rows[0];
    const timeline = (await tx.execute<{ primary: boolean }>(sql`
      select is_primary "primary" from world_timeline where id=${timelineId} and world_id=${worldId} and archived_at is null
    `)).rows[0];
    if (!location || !timeline || (!timeline.primary && !permission.scopes.includes("history"))) unavailable();
    let result: { id: string; revision: number };
    if (command.action === "activate") {
      const currentChoice = await activePixelMapAppearance(tx, worldId, locationId, timelineId);
      if (currentChoice !== command.expectedMapId) throw new WorldError("The active appearance changed. Reopen the appearance list and review the current choice.", 409);
      const target = (await tx.execute<{ revision: number }>(sql`
        select m.revision from world_pixel_map m where m.world_id=${worldId} and m.id=${mapId} and m.archived_at is null
        and (m.id=${locationId} or exists (
          select 1 from world_pixel_appearance a where a.map_id=m.id and a.location_id=${locationId}
             and a.world_id=${worldId} and a.timeline_id=${timelineId}
        ))
      `)).rows[0];
      if (!target || target.revision !== command.revision) throw new WorldError("Choose a current saved appearance from this location and timeline.", 409);
      if (mapId === locationId) {
        await tx.execute(sql`delete from world_pixel_appearance_choice where world_id=${worldId} and location_id=${locationId} and timeline_id=${timelineId}`);
      } else {
        await tx.execute(sql`
          insert into world_pixel_appearance_choice(location_id,world_id,timeline_id,map_id)
          values(${locationId},${worldId},${timelineId},${mapId})
          on conflict(location_id,world_id,timeline_id) do update set map_id=excluded.map_id
        `);
      }
      result = { id: mapId, revision: target.revision };
    } else {
      const { sourceMapId, sourceRevision, eraId, entryId } = command;
      const source = (await tx.execute<{ document: MapDocument; protected: boolean }>(sql`
        select v.snapshot->'document' document, (m.protected or (v.snapshot->>'protected')::boolean) protected
        from world_pixel_map m join world_pixel_map_version v on v.map_id=m.id and v.revision=${sourceRevision}
        where m.world_id=${worldId} and m.id=${sourceMapId} and (m.id=${locationId} or exists (
          select 1 from world_pixel_appearance a where a.map_id=m.id and a.location_id=${locationId}
            and a.world_id=${worldId} and a.timeline_id=${timelineId}
        ))
      `)).rows[0];
      if (!source) throw new WorldError("Choose the reviewed saved revision of an appearance at this location.", 409);
      if ((await tx.execute(sql`select 1 from world_pixel_map where id=${mapId}`)).rows.length) {
        throw new WorldError("This appearance identity already exists. Reopen the location to review its saved appearances.", 409);
      }
      const { count } = (await tx.execute<{ count: number }>(sql`
        select count(*)::int count from world_pixel_appearance where world_id=${worldId} and location_id=${locationId} and timeline_id=${timelineId}
      `)).rows[0];
      if (count >= 64) throw new WorldError("This location can retain up to 64 appearances per timeline.", 413);
      await verifyAppearanceHistoryLink(tx, worldId, timelineId, eraId, entryId);
      const original = mapDocument.parse(source.document);
      const document = { ...(permission.canCreateWorld ? original : withoutFloorPlanNotes(original)) };
      // Location-level relationships are queried against their stable map ID.
      delete document.parent;
      delete document.level;
      await validateBodies(tx, userId, document, {}, undefined, undefined, original, worldId);
      await tx.insert(worldPixelMap).values({
        id: mapId, worldId, name: command.name, description: command.description, geographyId: null,
        protected: location.protected || source.protected, document, creatorId: userId, authorId: userId, revision: 1,
      });
      await tx.execute(sql`
        insert into world_pixel_appearance(map_id,location_id,world_id,timeline_id,era_id,entry_id)
        values(${mapId},${locationId},${worldId},${timelineId},${eraId},${entryId})
      `);
      result = { id: mapId, revision: 1 };
    }
    await tx.insert(worldCreationOperation).values({
      requestId: command.requestId, worldId, authorId: userId, inputHash, result: { kind: "pixel-map-appearance", ...result },
      snapshot: { kind: "pixel-map-appearance", ...command },
    });
    return result;
  }, "atlas");
}
export async function changePixelMap(userId: string, worldId: string, input: unknown) {
  const c = pixelMapCommand.parse(input), inputHash = worldContentHash(c);
  if((c.action==="create"||c.action==="save")&&(c.document.structuresVersion||c.document.objects.some(o=>o.structure||o.placementVersion))&&!await pixelMapStructuresAvailable())throw new WorldError("Settlement structures require the reviewed Atlas database update through serrian-update. Your draft is retained.",409);
  if((c.action==="create"||c.action==="save")&&(c.document.constructionVersion||c.document.geography)&&!await pixelMapConstructionAvailable())throw new WorldError("Geographic construction requires the reviewed Atlas database update through serrian-update. Your draft is retained.",409);
  if((c.action==="create"||c.action==="save")&&(c.document.width>1024||c.document.height>1024||c.document.family==="continental"||c.document.wrapEastWest||c.document.layers.some(l=>l.background!==undefined))&&!await pixelMapWindowsAvailable())throw new WorldError("Large maps and repeated terrain require the reviewed Atlas database update through serrian-update. Your draft is retained.",409);
  if((c.action==="create"||c.action==="save")&&(c.document.parent||c.document.constructionSources?.length)&&!(await db.execute(sql`select 1 from pg_class where oid=to_regclass('public.world_pixel_parent_use')`)).rows.length)throw new WorldError("Connected maps require the reviewed Atlas database update. Your draft is retained.",409);
  if((c.action==="create"||c.action==="save")&&c.document.geography?.some(f=>f.floorPlan)&&!await pixelMapFloorPlansAvailable())throw new WorldError("Floor plans require the reviewed Atlas database update through serrian-update. Your draft is retained.",409);
  if((c.action==="create"||c.action==="save")&&c.document.level&&!await pixelMapLevelsAvailable())throw new WorldError("Levels require the reviewed Atlas database update. Your draft is retained.",409);
  if((c.action==="create"||c.action==="save")&&(isCelestialFamily(c.document.family)||c.document.artwork.some(matchesBundledArtwork))&&!await celestialMapsAvailable())throw new WorldError("Celestial maps and new built-in artwork require the reviewed Atlas database update. Your draft is retained.",409);
  return worldWriteTransaction(userId, worldId, async (tx,{permission}) => {
    if (worldOrdinaryContent(worldId)) throw new WorldError("Full map editing requires protected-content editing access. This visual preview is read-only.", 403);
    const [retry] = await tx.select().from(worldCreationOperation).where(eq(worldCreationOperation.requestId, c.requestId));
    if (retry) { if (retry.worldId !== worldId || retry.authorId !== userId || retry.inputHash !== inputHash) throw new WorldError("This retained map request has different original details.", 409); return z.object({ id, kind: z.literal("pixel-map"), revision: rev, checkpointId: id.optional() }).parse(retry.result); }
    const [current] = await tx.select().from(worldPixelMap).where(and(eq(worldPixelMap.id, c.mapId), eq(worldPixelMap.worldId, worldId))).for("update");
    if (c.action === "create" ? !!current : !current) throw new WorldError("The map identity is unavailable or already exists. Your draft is retained.", 409);
    if (c.action !== "create" && current.revision !== c.revision) throw new WorldError("A newer map revision was saved. Keep your draft and review the current map before saving.", 409);
    if (current?.archivedAt && c.action !== "restore" && c.action !== "duplicate") throw new WorldError("Restore this map before editing.", 409);
    const appearance = current ? await pixelMapAppearanceLocation(tx, worldId, current.id) : undefined;
    if (appearance?.locationArchived || appearance?.timelineArchived) throw new WorldError("Restore the location and its timeline before editing this appearance.", 409);
    if (appearance && (c.action === "relocate-structure" || c.action === "save" && (c.document.parent || c.document.level || c.geographyId))) {
      throw new WorldError("Change connected locations, levels and World associations from the base map.", 409);
    }
    let result: { id: string; kind: "pixel-map"; revision: number; checkpointId?: string };
    if (c.action === "checkpoint") {
      const checkpointId = randomUUID(); await tx.execute(sql`insert into world_pixel_map_checkpoint(id,map_id,revision,label,creator_id) values(${checkpointId},${current.id},${current.revision},${c.label},${userId})`); result = { id: current.id, kind: "pixel-map", revision: current.revision, checkpointId };
    } else if(c.action==="relocate-structure") {
      result=await relocatePixelStructure(tx,worldId,userId,current,c,permission.canCreateWorld,(document,destination)=>validateBodies(tx,userId,document,{},destination.document,destination.id,undefined,worldId));
    } else {
      let values: typeof worldPixelMap.$inferInsert;
      if (c.action === "create" || c.action === "save") {
        let copySource:MapDocument|undefined;
        if(c.action==="create"&&c.from){
          const source=(await tx.execute<{document:MapDocument}>(sql`select v.snapshot->'document' document from world_pixel_map m join world_pixel_map_version v on v.map_id=m.id and v.revision=${c.from.revision} where m.id=${c.from.mapId} and m.world_id=${worldId}`)).rows[0];
          if(!source)throw new WorldError("The exact source map revision is unavailable in this World. Your draft is retained.",409);
          copySource=mapDocument.parse(source.document);
        }
        const document=permission.canCreateWorld?c.document:preserveFloorNotes(c.document,current?.document);
        await validateBodies(tx, userId, document, c.bodies, current?.document,current?.id,copySource,worldId);
        if (c.geographyId) { const [place] = await tx.select().from(worldGeography).where(and(eq(worldGeography.id, c.geographyId), eq(worldGeography.worldId, worldId))); if (!place || place.archivedAt) throw new WorldError("Choose an active location from this World.", 400); }
        values = { id: c.mapId, worldId, name: c.name, description: c.description, geographyId: c.geographyId, protected: c.protected, document, creatorId: current?.creatorId ?? userId, authorId: userId, revision: (current?.revision ?? 0) + 1 };
      } else if (c.action === "duplicate") {
        // Duplicating creates a new use. A retained historical map does not
        // grant fresh library authority after archive or grant revocation.
        await validateBodies(tx,userId,current.document,{},undefined,undefined,current.document,worldId);
        const document={...(permission.canCreateWorld?current.document:withoutFloorPlanNotes(current.document))};
        if(document.level){delete document.level;delete document.parent;}
        values = { ...current, document, id: randomUUID(), name: c.name, creatorId: userId, authorId: userId, revision: 1, archivedAt: null, createdAt: new Date(), updatedAt: new Date() };
      }
      else if (c.action === "restore-version") { const prior = (await tx.execute<{ snapshot: Record<string, unknown> }>(sql`select snapshot from world_pixel_map_version where map_id=${current.id} and revision=${c.sourceRevision}`)).rows[0]; if (!prior) unavailable(); const document = mapDocument.parse(prior.snapshot.document); if(!permission.canCreateWorld&&(document!==withoutFloorPlanNotes(document)||current.document!==withoutFloorPlanNotes(current.document)))throw new WorldError("A G.O.D. must review restoration of these floor-plan notes.",403); await validateBodies(tx, userId, document, {}, current.document,current.id,document,worldId); const geographyId=prior.snapshot.geography_id===null?null:id.parse(prior.snapshot.geography_id);if(geographyId){const [location]=await tx.select().from(worldGeography).where(and(eq(worldGeography.id,geographyId),eq(worldGeography.worldId,worldId)));if(!location||location.archivedAt)throw new WorldError("Restore the checkpoint's original World location before restoring this map association.",409);}values = { ...current, name: String(prior.snapshot.name), description: String(prior.snapshot.description),geographyId,protected:z.boolean().parse(prior.snapshot.protected), document, revision: current.revision + 1, authorId: userId, updatedAt: new Date() }; }
      else { if (!!current.archivedAt === (c.action === "archive")) throw new WorldError("This map already has the requested archive state.", 409); values = { ...current, revision: current.revision + 1, authorId: userId, archivedAt: c.action === "archive" ? new Date() : null, updatedAt: new Date() }; }
      if(c.action==="save"||c.action==="restore-version")validateMobilePositions(current!.document,values.document);
      await validateMapConnections(tx,worldId,values.id,values.document,!!values.archivedAt);
      await validateMapLevel(tx,worldId,values.id,values.document,c.action==="duplicate"?undefined:current?.document,!!values.archivedAt);
      if (!appearance || c.action === "duplicate" || c.action === "save" || c.action === "restore-version") {
        await validateMapTransitionExtent(tx,worldId,appearance&&c.action!=="duplicate"?appearance.locationId:values.id,values.document,c.action==="duplicate"?undefined:current?.document,!!values.archivedAt);
      }
      if (c.action === "create" || c.action === "duplicate") await tx.insert(worldPixelMap).values(values);
      else await tx.update(worldPixelMap).set({ name: values.name, description: values.description, geographyId: values.geographyId, document: values.document, protected: values.protected, revision: values.revision, authorId: userId, archivedAt: values.archivedAt, updatedAt: new Date() }).where(eq(worldPixelMap.id, current.id));
      if (appearance && c.action === "archive") await tx.execute(sql`delete from world_pixel_appearance_choice where map_id=${current.id}`);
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
