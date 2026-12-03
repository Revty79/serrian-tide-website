import "server-only";
import {projectMapParent} from "./pixel-map-connections";
import {ordinaryMapGeography,ordinaryMapObject,hiddenMapPlaces,mapHasBase} from "./pixel-map-geography";
import { sql } from "drizzle-orm";
import { mapDocument, type MapChunk, type MapDocument } from "@/features/map-rendering/map-document";
import type { WorldTransaction } from "./world-access-service";
import { worldContentHash } from "./world-continuity-codec";
import { WorldError } from "./world-errors";

/** An ordinary editable source contains the same public visual projection as
 * its reader. Projection bodies are immutable CAS entries; no original map,
 * head, history, source chunk or private annotation is changed. */
export async function ordinaryPixelSource(tx: WorldTransaction, raw: unknown,worldId?:string): Promise<MapDocument> {
  const parsed=mapDocument.parse(raw);if((parsed.parent||parsed.geography?.length||parsed.objects.some(o=>o.structure))&&!worldId)throw new WorldError("Geographic source projection requires its original World scope.",409);
  const hidden=worldId?await hiddenMapPlaces(tx,worldId):new Set<string>(),document=await projectMapParent(tx,worldId??"",ordinaryMapGeography(parsed,hidden),true), layers = document.layers.filter(l => l.visible), visible = new Set(layers.map(l => l.id));
  const chunks: Record<string, string> = {}, projected = new Map<string, string>();
  const selected = Object.entries(document.chunks).filter(([key]) => visible.has(key.split(":")[0]));
  const hashes = [...new Set(selected.map(([, hash]) => hash))];
  const used = new Set<string>(),painted=new Set<string>(),overlays=new Set<string>();
  for(const layer of layers)if(layer.background)used.add(layer.background.artwork);
  for(let start=0;start<hashes.length;start+=64){
   const batch=hashes.slice(start,start+64);
   const size=(await tx.execute<{bytes:string}>(sql`select coalesce(sum(octet_length(body::text)),0)::text bytes from world_pixel_chunk where hash=any(${sql.param(batch)}::text[])`)).rows[0];
   if(Number(size.bytes)>32*1024*1024)throw new WorldError("The ordinary projection batch exceeds 32 MiB. No partial source was accepted.",413);
   const rows=(await tx.execute<{hash:string;body:MapChunk}>(sql`select hash,body from world_pixel_chunk where hash=any(${sql.param(batch)}::text[])`)).rows;
   if(rows.length!==batch.length)throw new WorldError("A source map chunk is unavailable. No partial release was created.",409);
   for(const row of rows){
    if(worldContentHash(row.body)!==row.hash)throw new WorldError("A source map chunk failed its immutable checksum.",409);
    const body={...row.body,mechanics:{}};if(body.version===2)overlays.add(row.hash);body.runs.forEach(r=>used.add(r[2].artwork));if(body.runs.length||body.version===2&&body.mask?.length)painted.add(row.hash);
    const hash=worldContentHash(body);projected.set(row.hash,hash);
    await tx.execute(sql`insert into world_pixel_chunk(hash,body) values(${hash},${JSON.stringify(body)}::jsonb) on conflict(hash) do nothing`);
   }
  }
  selected.forEach(([key, hash]) => { if(painted.has(hash)||!overlays.has(hash)&&mapHasBase(document,key.split(":")[0]))chunks[key] = projected.get(hash)!; });
  const objects = document.objects.filter(o => visible.has(o.layer)).map(o => { used.add(o.tile.artwork); return ordinaryMapObject(o,hidden); });
  for(const feature of document.geography??[])if("tile"in feature)used.add(feature.tile.artwork);
  const artwork = document.artwork.filter(a => used.has(a.id)); if (!artwork.length) artwork.push({ id: "starter", version: 1, framePixels: document.artworkPixels, columns: 4, rows: 4 });
  return mapDocument.parse({ ...document, layers: layers.length ? layers : [{ id: document.layers[0].id, name: "Ground", visible: true, locked: false, opacity: 1 }], objects, artwork, chunks });
}
