import { brushRows, BrushSweep, type BrushShape } from "./map-brush";
import { compressChunk, emptyMap, expandChunk, expandChunkMask, compressOverlayChunk, mapDocument, type MapChunk, type MapDocument, type MapTileValue } from "./map-document";
import {MapTerrainIndex,type MapConstructionSketch} from "./map-geography";
import type { MapPoint } from "./model";
import { requireUnprotectedArea } from "./map-edit-protection";
import { isGeographicOverview } from "./map-family";

export type MapDraft = { document: MapDocument; bodies: Record<string, MapChunk>; baseChunks?: MapDocument["chunks"]; sketch?:MapConstructionSketch };
export type PaintTool = "brush" | "erase" | "reset" | "fill" | "line" | "rectangle" | "outline";
export type MapAutotile={interiorFrame?:number;frames:readonly number[];turns?:readonly number[]};
export const MAX_EDIT_CELLS = 1024 * 1024;
const MAX_AUTOTILE_CELLS = MAX_EDIT_CELLS + 8192;
type PaintProgress = {
 shape?:BrushShape;
 signal?: AbortSignal;
 onProgress?: (visited: number) => void;
 readFillChunk?: (hash: string, point: MapPoint) => Promise<MapChunk>;
 allowBackgroundFill?: boolean;
 connectedArtwork?: ReadonlyMap<string, readonly MapAutotile[]>;
};

function editLimit(): never {
 throw Error("This edit covers too many cells at once. Use a smaller area. Your previous draft is intact.");
}
export const sameTile = (a: MapTileValue | null, b: MapTileValue | null) => a === b || !!a && !!b && a.artwork === b.artwork && a.frame === b.frame && (a.turn ?? 0) === (b.turn ?? 0) && !!a.mirrorX === !!b.mirrorX && !!a.mirrorY === !!b.mirrorY;
/** ASCII schema keys use code-unit order, identical to the server's canonical JSON. */
export function canonicalMapJson(value: unknown): string { if (value === null || typeof value !== "object") return JSON.stringify(value); if (Array.isArray(value)) return `[${value.map(canonicalMapJson).join(",")}]`; return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalMapJson((value as Record<string, unknown>)[key])}`).join(",")}}`; }
export async function mapHash(value: unknown) { const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalMapJson(value))); return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join(""); }
export function linePoints(a: MapPoint, b: MapPoint, visit: (x: number, y: number) => void) {
 let x = a.x, y = a.y; const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y), sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1; let err = dx + dy;
 for (;;) { visit(x, y); if (x === b.x && y === b.y) break; const e = 2 * err; if (e >= dy) { err += dy; x += sx; } if (e <= dx) { err += dx; y += sy; } }
}
export function draftTile(draft: MapDraft, layer: string, x: number, y: number,terrain?:MapTerrainIndex): MapTileValue | null {
 if(draft.document.wrapEastWest)x=((x%draft.document.width)+draft.document.width)%draft.document.width;
 if (x < 0 || y < 0 || x >= draft.document.width || y >= draft.document.height) return null;
 const hash = draft.document.chunks[`${layer}:${Math.floor(x / 32)}:${Math.floor(y / 32)}`], n = y % 32 * 32 + x % 32; if (!hash) return (terrain??new MapTerrainIndex(draft.document)).tileAt(layer,x,y);
 const body = draft.bodies[hash]; if(body?.version===2&&!body.mask?.some(([start,count])=>n>=start&&n<start+count))return (terrain??new MapTerrainIndex(draft.document)).tileAt(layer,x,y);if (!body) throw Error("A draft chunk is unavailable"); const run = body.runs.find(([start, count]) => n >= start && n < start + count); return run?.[2] ?? null;
}
/** Bounded mutable scratch chunks; only changed bodies are copied and hashed. */
export function mapMutation(draft: MapDraft) {
 const document = structuredClone(draft.document),terrain=new MapTerrainIndex(document);
 const changed = new Map<string, { cells: (MapTileValue | null)[]; mechanics: MapChunk["mechanics"]; dirty:boolean;mask?:Uint8Array }>();
 function chunk(layer: string, x: number, y: number) {
  const key = `${layer}:${Math.floor(x / 32)}:${Math.floor(y / 32)}`;
  let row = changed.get(key);
  if (!row) {
   const hash = document.chunks[key], body = draft.bodies[hash];
   if (hash && !body) throw Error("Wait for the saved map area to load before editing it.");
   const background = document.layers.find(l=>l.id===layer)?.background ?? null;
   row = { cells: body ? expandChunk(body) : Array.from({length:1024},(_,n)=>Math.floor(x/32)*32+n%32<document.width&&Math.floor(y/32)*32+Math.floor(n/32)<document.height?background:null), mechanics: { ...body?.mechanics },dirty:false,...(document.constructionVersion===2?{mask:body?expandChunkMask(body):new Uint8Array(1024)}:{}) };
   if(row.mask)for(let n=0;n<1024;n++)if(Math.floor(x/32)*32+n%32>=document.width||Math.floor(y/32)*32+Math.floor(n/32)>=document.height)row.mask[n]=0;
   changed.set(key,row);
  }
  return row;
 }
 function editable(layer: string, x: number, y: number) {
  const found=document.layers.find(l=>l.id===layer);
  if(!found||found.locked)throw Error("Choose an unlocked layer");
  if(!found.visible)throw Error("Show the layer before editing it.");
  if (document.protectedAreas?.length) requireUnprotectedArea(document, layer, {x0:x,y0:y,x1:x+1,y1:y+1});
 }
 return {
  document,
  get(layer:string,x:number,y:number):MapTileValue|null {
   if(document.wrapEastWest)x=((x%document.width)+document.width)%document.width;
   if(x<0||y<0||x>=document.width||y>=document.height)return null;
   const row=changed.get(`${layer}:${Math.floor(x/32)}:${Math.floor(y/32)}`);
   const n=y%32*32+x%32;if(row)return row.mask&&!row.mask[n]?terrain.tileAt(layer,x,y):row.cells[n];
   const hash=document.chunks[`${layer}:${Math.floor(x/32)}:${Math.floor(y/32)}`],body=draft.bodies[hash];if(!hash||body?.version===2&&!body.mask?.some(([start,count])=>n>=start&&n<start+count))return terrain.tileAt(layer,x,y);return draftTile(draft,layer,x,y);
  },
  set(layer:string,x:number,y:number,tile:MapTileValue|null,explicit=false) {
   if(document.wrapEastWest)x=((x%document.width)+document.width)%document.width;
   if(x<0||y<0||x>=document.width||y>=document.height)return;
   editable(layer,x,y);const row=chunk(layer,x,y),n=y%32*32+x%32,current=row.mask&&!row.mask[n]?terrain.tileAt(layer,x,y):row.cells[n];if(!sameTile(current,tile)||explicit&&row.mask&&!row.mask[n]){row.dirty=true;if(row.mask&&!explicit&&sameTile(terrain.tileAt(layer,x,y),tile)){row.mask[n]=0;row.cells[n]=null;}else{row.cells[n]=tile;if(row.mask)row.mask[n]=1;}}
  },
  reset(layer:string,x:number,y:number){
   if(document.wrapEastWest)x=((x%document.width)+document.width)%document.width;
   if(x<0||y<0||x>=document.width||y>=document.height)return;
   editable(layer,x,y);const row=chunk(layer,x,y);if(!row.mask)throw Error("Reset to base terrain needs the reviewed construction format.");const n=y%32*32+x%32;if(row.mask[n]){row.mask[n]=0;row.cells[n]=null;row.dirty=true;}
  },
  metadata(layer:string,x:number,y:number,value:MapChunk["mechanics"][string]|null) {
   if(document.wrapEastWest)x=((x%document.width)+document.width)%document.width;
   if(x<0||y<0||x>=document.width||y>=document.height)return;
   editable(layer,x,y);const row=chunk(layer,x,y),key=String(y%32*32+x%32);
   if(canonicalMapJson(row.mechanics[key]??null)===canonicalMapJson(value))return;row.dirty=true;if(value)row.mechanics[key]=value;else delete row.mechanics[key];
  },
  async finish():Promise<MapDraft> {
   const bodies={...draft.bodies};
   for(const[key,scratch]of changed){
    if(!scratch.dirty)continue;
    const [layer,cx,cy]=key.split(":"),background=document.layers.find(l=>l.id===layer)?.background??null;
    const matchesBackground=!Object.keys(scratch.mechanics).length&&scratch.cells.every((tile,n)=>sameTile(tile,Number(cx)*32+n%32<document.width&&Number(cy)*32+Math.floor(n/32)<document.height?background:null));
    const body=scratch.mask?compressOverlayChunk(scratch.cells,scratch.mask,scratch.mechanics):compressChunk(scratch.cells,scratch.mechanics),hash=await mapHash(body);if(document.chunks[key]===hash)continue;
    if(scratch.mask?!scratch.mask.some(Boolean)&&!Object.keys(scratch.mechanics).length:matchesBackground)delete document.chunks[key];else{document.chunks[key]=hash;bodies[hash]=body;}
   }
   return {...draft,document:mapDocument.parse(document),bodies:Object.fromEntries([...new Set(Object.values(document.chunks))].filter(hash=>bodies[hash]).map(hash=>[hash,bodies[hash]]))};
  },
 };
}
export async function paintMap(draft: MapDraft, layer: string, tool: PaintTool, inputPoints: readonly MapPoint[], tile: MapTileValue, size = 1, transitions?:MapAutotile, progress?: PaintProgress): Promise<MapDraft> {
 const points:MapPoint[]=[];
 for(const point of inputPoints){let x=point.x;const previous=points.at(-1);if(previous&&draft.document.wrapEastWest&&["brush","erase","reset","line"].includes(tool))x+=Math.round((previous.x-x)/draft.document.width)*draft.document.width;points.push({x,y:point.y});}
 if (!points.length) return draft;
 if (!Number.isInteger(size) || size < 1 || size > 256) throw Error("Brush size must be 1–256 cells");
 const { width, height } = draft.document;
 const inside = (p: MapPoint) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
 if (points.length > 32768 || points.some(p => !Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < -4096 || p.x > Math.max(4096, width + 4096) || p.y < -4096 || p.y > Math.max(4096, height + 4096))) throw Error("Stroke coordinates exceed the editor allowance");
 progress?.signal?.throwIfAborted();
 const readFillChunk = tool === "fill" ? progress?.readFillChunk : undefined;
 if (readFillChunk) draft = { ...draft, bodies: { ...draft.bodies } };
 let additionalBytes = 0;
 function missingBody(x: number, y: number) {
  if (draft.document.wrapEastWest) x = ((x % width) + width) % width;
  if (!readFillChunk || x < 0 || y < 0 || x >= width || y >= height) return;
  const hash = draft.document.chunks[`${layer}:${Math.floor(x / 32)}:${Math.floor(y / 32)}`];
  if (hash && !draft.bodies[hash]) return hash;
 }
 async function loadFillBody(hash: string, x: number, y: number) {
  const body = await readFillChunk!(hash, { x, y });
  progress?.signal?.throwIfAborted();
  additionalBytes += new TextEncoder().encode(JSON.stringify(body)).byteLength;
  if (additionalBytes > 32 * 1024 * 1024) throw Error("This fill needs too many saved chunks. Use a smaller area; the current draft is intact.");
  draft.bodies[hash] = body;
 }
 const sourceTerrain=new MapTerrainIndex(draft.document),sample=(x:number,y:number)=>draftTile(draft,layer,x,y,sourceTerrain);
 const mutation = mapMutation(draft), first = points[0], last = points.at(-1)!;
 const rules = progress?.connectedArtwork ?? (transitions ? new Map([[tile.artwork, [transitions]]]) : undefined);
 const ruleFor = (value: MapTileValue | null) => value && rules?.get(value.artwork)?.find(rule => rule.frames.length === 16 && rule.frames.includes(value.frame));
 const affected = rules?.size ? new Set<number>() : null;
 let visited = 0;
 function visit() {
  if (++visited > MAX_EDIT_CELLS) editLimit();
 }
 async function yieldProgress() {
  progress?.onProgress?.(visited);
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  progress?.signal?.throwIfAborted();
 }
 const directions=[[0,-1,1],[1,0,2],[0,1,4],[-1,0,8]] as const;
 const mark = (x: number, y: number) => {
  if(draft.document.wrapEastWest)x=((x%width)+width)%width;
  if (affected && x >= 0 && y >= 0 && x < width && y < height) {
   affected.add(y * width + x);
   if (affected.size > MAX_AUTOTILE_CELLS) editLimit();
  }
 };
 const markNeighbors = (x: number, y: number) => {
  mark(x,y);
  for (const [dx, dy] of directions) mark(x + dx, y + dy);
 };
 const set = (x: number, y: number, value: MapTileValue | null) => {
  visit();
  const connected = affected && (ruleFor(value) || ruleFor(mutation.get(layer, x, y)));
  mutation.set(layer, x, y, value);
  if (connected) markNeighbors(x, y);
 };
 if (tool === "brush" || tool === "erase" || tool === "reset" || tool === "line") {
  const path = tool === "line" ? [first, last] : points;
  const sweep=new BrushSweep(MAX_EDIT_CELLS);
  let samples=0,lastYield=0;
  const stamp=(x:number,y:number)=>{
   if(++samples>MAX_EDIT_CELLS)editLimit();
   brushRows(draft.document,{x,y},size,progress?.shape??"square",sweep.append);
  };
  stamp(first.x,first.y);
  for(let i=1;i<path.length;i++){
   if(path[i-1].x===path[i].x&&path[i-1].y===path[i].y)continue;
   linePoints(path[i-1],path[i],stamp);
   if((samples-lastYield)*size>=65536){await yieldProgress();lastYield=samples;}
  }
  lastYield=0;
  for(const {y,left,right} of sweep.spans()){
   for(let x=left;x<=right;x++){
    if(tool==="reset"){
     visit();
     const connected = affected && ruleFor(mutation.get(layer,x,y));
     mutation.reset(layer,x,y);
     if (connected || affected && ruleFor(mutation.get(layer,x,y))) markNeighbors(x,y);
    }else set(x,y,tool==="erase"?null:tile);
   }
   if(visited-lastYield>=8192){await yieldProgress();lastYield=visited;}
  }
 } else if (tool === "rectangle" || tool === "outline") {
  const x0 = Math.max(0, Math.min(first.x, last.x)), y0 = Math.max(0, Math.min(first.y, last.y));
  const x1 = Math.min(width - 1, Math.max(first.x, last.x)), y1 = Math.min(height - 1, Math.max(first.y, last.y));
  if (x1 < x0 || y1 < y0) return draft;
  const across = x1 - x0 + 1, down = y1 - y0 + 1;
  if (tool === "rectangle" && across * down > MAX_EDIT_CELLS) editLimit();
  let lastYield = 0;
  for (let y = y0; y <= y1; y++) {
   if (tool === "rectangle" || y === y0 || y === y1) {
    for (let x = x0; x <= x1; x++) set(x, y, tile);
   } else { set(x0, y, tile); if (x1 > x0) set(x1, y, tile); }
   if (visited - lastYield >= 8192) { await yieldProgress(); lastYield = visited; }
  }
 }
 else if (inside(first)) {
  const firstHash = missingBody(first.x, first.y);
  if (firstHash) await loadFillBody(firstHash, first.x, first.y);
  const target = sample(first.x,first.y); if (sameTile(target, tile)) return draft;
  if (progress?.allowBackgroundFill && width * height > MAX_EDIT_CELLS && !ruleFor(tile)
    && !Object.keys(draft.document.chunks).some(key => key.startsWith(`${layer}:`))
    && !draft.document.geography?.some(feature => feature.layer === layer && feature.visible && (feature.kind === "terrain" || feature.kind === "route"))) {
   const layers = draft.document.layers.map(entry => entry.id === layer ? { ...entry, background: tile } : entry);
   if (!layers.some(entry => entry.id === layer && entry.visible && !entry.locked)) throw Error("Choose a visible, unlocked layer.");
   requireUnprotectedArea(draft.document, layer, { x0: 0, y0: 0, x1: width, y1: height });
   return { ...draft, document: mapDocument.parse({ ...draft.document, layers }) };
  }
  const queue = [first.y * width + first.x], seen = new Set(queue);
  for (let read = 0; read < queue.length; read++) {
   const n = queue[read], x = n % width, y = Math.floor(n / width);
   set(x, y, tile);
   for (const [dx, dy] of directions) {
    let xx = x + dx;const yy = y + dy;if(draft.document.wrapEastWest)xx=((xx%width)+width)%width;
    if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
    const next = yy * width + xx;
    if (seen.has(next)) continue;
    const hash = missingBody(xx, yy);
    if (hash) await loadFillBody(hash, xx, yy);
    if (sameTile(sample(xx,yy), target)) {
     if (queue.length === MAX_EDIT_CELLS) {
      if (progress?.allowBackgroundFill && isGeographicOverview(draft.document.family)) throw Error("This connected area is too large to fill cell by cell. Choose Fill by points, trace its edge, then choose Fill outlined area. Your draft is intact.");
      editLimit();
     }
     seen.add(next); queue.push(next);
    }
   }
   if (visited % 8192 === 0) await yieldProgress();
  }
 }
 if(affected){
  let count = 0;
  for (const n of affected) {
   const x = n % width, y = Math.floor(n / width);
   const hash = missingBody(x, y);
   if (hash) await loadFillBody(hash, x, y);
   const current = mutation.get(layer, x, y), rule = ruleFor(current);
   if (current && rule) {
    let mask = 0;
    for (const [dx, dy, bit] of directions) {
     const hash = missingBody(x + dx, y + dy);
     if (hash) await loadFillBody(hash, x + dx, y + dy);
     const neighbor = mutation.get(layer, x + dx, y + dy);
     if (neighbor?.artwork === current.artwork && ruleFor(neighbor) === rule) mask |= bit;
    }
    mutation.set(layer, x, y, { artwork: current.artwork, frame: rule.frames[mask], turn: rule.turns?.[mask] ?? 0 });
   }
   if (++count % 8192 === 0) await yieldProgress();
  }
 }
 progress?.signal?.throwIfAborted();
 return mutation.finish();
}
export function newMapDraft(family: MapDocument["family"], width: number, height: number): MapDraft { return { document: emptyMap(crypto.randomUUID(), family, width, height), bodies: {} }; }
