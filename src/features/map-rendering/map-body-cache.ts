import { mapChunk, type MapChunk, type MapDocument } from "./map-document";
import { mapHash } from "./map-edit";

export const MAP_BODY_CACHE_BYTES = 32 * 1024 * 1024;
/** Byte-bounded LRU. Dirty bodies and an in-flight edit's area cannot be
 * evicted. Failed checks/capacity leave the previous cache intact. */
export class MapBodyCache {
 constructor(private readonly budget=MAP_BODY_CACHE_BYTES){if(!Number.isSafeInteger(budget)||budget<1||budget>MAP_BODY_CACHE_BYTES)throw Error("Map caches must stay within 32 MiB.");}
 private entries = new Map<string, { body: MapChunk; bytes: number }>();
 private writes:Promise<void>=Promise.resolve();
 private generation=0;
 reset() { this.generation++;this.entries.clear(); }
 async add(bodies: Record<string, MapChunk>, protectedHashes: ReadonlySet<string> = new Set()) {
  const generation=this.generation;
  const pending=this.writes.then(()=>this.insert(bodies,protectedHashes,generation));
  this.writes=pending.catch(()=>{});await pending;
 }
 private async insert(bodies:Record<string,MapChunk>,protectedHashes:ReadonlySet<string>,generation:number){
  if(generation!==this.generation)throw Error("The map cache scope changed while loading.");
  const next = new Map(this.entries);
  for (const [hash, raw] of Object.entries(bodies)) {
   const body = mapChunk.parse(raw);
   if (await mapHash(body) !== hash) throw Error("A loaded map area failed its checksum. Your draft is retained.");
   next.delete(hash); next.set(hash, { body, bytes: new TextEncoder().encode(JSON.stringify(body)).byteLength });
  }
  let bytes = [...next.values()].reduce((sum, entry) => sum + entry.bytes, 0);
  for (const [hash, entry] of next) {
   if (bytes <= this.budget) break;
   if (!protectedHashes.has(hash)) { next.delete(hash); bytes -= entry.bytes; }
  }
  if (bytes > this.budget) throw Error("This edit's loaded and unsaved chunks exceed the bounded cache allowance. Save and work on a smaller area; your draft is retained.");
  if(generation!==this.generation)throw Error("The map cache scope changed while loading.");
  this.entries = next;
 }
 snapshot(chunks: MapDocument["chunks"]) {
  const result: Record<string, MapChunk> = {};
  for (const hash of new Set(Object.values(chunks))) { const entry = this.entries.get(hash); if (entry) result[hash] = entry.body; }
  return result;
 }
 bytes() { return [...this.entries.values()].reduce((sum, entry) => sum + entry.bytes, 0); }
}

export type MapCellArea = { x0: number; y0: number; x1: number; y1: number };
// A single average color per chunk hides small painted islands in a fitted
// World. Refine the visible area of everyday geographic canvases, using
// the existing revision-checked windows and LRU. Keep deep maps, large
// atlases, building plans and dense multi-layer stacks on their summaries.
export function refineTerrainOverview(doc:Pick<MapDocument,"family"|"width"|"height"|"chunks">){
 return (doc.family==="world"||doc.family==="continental"||doc.family==="regional")
   &&Math.max(doc.width,doc.height)<=1024&&doc.width*doc.height<=524288
   &&Object.keys(doc.chunks).length<=512;
}
/** Enumerate only existing chunk references, never the logical grid. */
export function missingAreaWindows(document: MapDocument, bodies: Readonly<Record<string, MapChunk>>, area: MapCellArea) {
 const groups = new Set<string>();
 for (const [key, hash] of Object.entries(document.chunks)) {
  const [, xx, yy] = key.split(":"), x = Number(xx), y = Number(yy);
  if (x * 32 > area.x1 || (x + 1) * 32 <= area.x0 || y * 32 > area.y1 || (y + 1) * 32 <= area.y0 || bodies[hash]) continue;
  groups.add(`${Math.floor(x / 4) * 4}:${Math.floor(y / 4) * 4}`);
 }
 return [...groups].sort().map(key => { const [x, y] = key.split(":").map(Number); return { x, y, across: Math.min(4, Math.ceil(document.width / 32) - x), down: Math.min(4, Math.ceil(document.height / 32) - y) }; });
}
