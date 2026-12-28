import {structureBounds} from "./map-structures";
import {MapTerrainIndex,moveGeographicFeature,featurePoints} from "./map-geography";
import { assertMapDimensions } from "./map-family";
import { expandChunk, expandChunkMask, mapDocument, type MapDocument } from "./map-document";
import { draftTile, mapMutation, MAX_EDIT_CELLS, type MapDraft } from "./map-edit";
import type { MapPoint } from "./model";
import {mapChunk} from "./map-document";

export type MapSelection = { layer: string; cells: number[] };
/** Picking uses the same logical anchor/quarter-turn rectangle as rendering;
 * it never infers a movement footprint or a mechanical collision rule. */
export function objectContainsPoint(object:MapDocument["objects"][number],point:MapPoint){const dx=point.x-object.x,dy=point.y-object.y,[x,y]=object.turn===1?[dy,-dx]:object.turn===2?[-dx,-dy]:object.turn===3?[-dy,dx]:[dx,dy];return x>=-object.anchorX*object.width&&x<=(1-object.anchorX)*object.width&&y>=-object.anchorY*object.height&&y<=(1-object.anchorY)*object.height;}
export function selectCells(doc: MapDocument, layer: string, points: readonly MapPoint[], mode: "single" | "rectangle" | "polygon", previous?: MapSelection): MapSelection {
 const tooLarge = () => { throw Error("Select a smaller map area. The previous selection is intact."); };
 const cells = new Set(previous?.layer === layer ? previous.cells : []), add = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < doc.width && y < doc.height) { cells.add(y * doc.width + x); if (cells.size > MAX_EDIT_CELLS) tooLarge(); } };
 if (!points.length) return { layer, cells: [...cells] }; if (points.length > 128) throw Error("Use at most 128 selection vertices");
 if (mode === "single") add(points[0].x, points[0].y);
 else { const x0 = Math.max(0, Math.min(...points.map(p => p.x))), y0 = Math.max(0, Math.min(...points.map(p => p.y))), x1 = Math.min(doc.width - 1, Math.max(...points.map(p => p.x))), y1 = Math.min(doc.height - 1, Math.max(...points.map(p => p.y)));
  const area = Math.max(0, x1 - x0 + 1) * Math.max(0, y1 - y0 + 1);
  if (area > MAX_EDIT_CELLS || mode === "polygon" && area * points.length > MAX_EDIT_CELLS * 16) tooLarge();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
   let inside = mode === "rectangle"; if (mode === "polygon") for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const a = points[i], b = points[j]; if ((a.y > y + 0.5) !== (b.y > y + 0.5) && x + 0.5 < (b.x - a.x) * (y + 0.5 - a.y) / (b.y - a.y) + a.x) inside = !inside; }
   if (inside) add(x, y);
  }
 }
 return { layer, cells: [...cells].sort((a, b) => a - b) };
}
export type MapClipboard = { width: number; height: number; cells: { x: number; y: number; tile: ReturnType<typeof draftTile> }[]; artwork: MapDocument["artwork"] };
export function copySelection(draft: MapDraft, selection: MapSelection): MapClipboard {
 if (!selection.cells.length) throw Error("Select tiles first"); let x0 = draft.document.width, y0 = draft.document.height, x1 = 0, y1 = 0;
 for (const n of selection.cells) { const x = n % draft.document.width, y = Math.floor(n / draft.document.width); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
 const terrain=new MapTerrainIndex(draft.document);
 const cells = selection.cells.map(n => { const x = n % draft.document.width, y = Math.floor(n / draft.document.width); return { x: x - x0, y: y - y0, tile: draftTile(draft, selection.layer, x, y,terrain) }; }); return { width: x1 - x0 + 1, height: y1 - y0 + 1, cells, artwork: structuredClone(draft.document.artwork) };
}
export function transformClipboard(clip: MapClipboard, action: "rotate" | "mirrorX" | "mirrorY"): MapClipboard {
 return { ...clip, width: action === "rotate" ? clip.height : clip.width, height: action === "rotate" ? clip.width : clip.height, cells: clip.cells.map(cell => { const point = action === "rotate" ? { x: clip.height - 1 - cell.y, y: cell.x } : action === "mirrorX" ? { x: clip.width - 1 - cell.x, y: cell.y } : { x: cell.x, y: clip.height - 1 - cell.y }; const tile = cell.tile && { ...cell.tile }; if (tile) { if (action === "rotate") tile.turn = ((tile.turn ?? 0) + 1) % 4; else { tile.turn = (4 - (tile.turn ?? 0)) % 4; tile[action] = !tile[action]; } } return { ...point, tile }; }) };
}
export async function clearSelection(draft: MapDraft, selection: MapSelection) { const mutation = mapMutation(draft); for (const n of selection.cells) mutation.set(selection.layer, n % draft.document.width, Math.floor(n / draft.document.width), null); return mutation.finish(); }
export async function pasteSelection(draft: MapDraft, layer: string, clip: MapClipboard, at: MapPoint): Promise<MapDraft> {
 if (at.x < 0 || at.y < 0 || at.x + clip.width > draft.document.width || at.y + clip.height > draft.document.height) throw Error("The complete pasted selection must fit inside the map");
 const mutation = mapMutation(draft), required = new Set(clip.cells.flatMap(c => c.tile ? [c.tile.artwork] : []));
 for (const art of clip.artwork.filter(a => required.has(a.id))) { const existing = mutation.document.artwork.find(a => a.id === art.id); if (existing && JSON.stringify(existing) !== JSON.stringify(art)) throw Error("Paste requires the exact pinned artwork version; no version was substituted"); if (!existing) mutation.document.artwork.push(art); }
 for (const cell of clip.cells) mutation.set(layer, at.x + cell.x, at.y + cell.y, cell.tile); return mutation.finish();
}
export function changeLayer(draft: MapDraft, layerId: string, action: "add" | "duplicate" | "remove" | "up" | "down" | "top" | "bottom" | "visibility" | "lock" | "rename", name = "Layer"): MapDraft {
 if(draft.sketch&&["remove","duplicate"].includes(action)&&draft.sketch.layer===layerId)throw Error("Finish or cancel the retained outline before changing its layer lifecycle.");
 const document = structuredClone(draft.document), index = document.layers.findIndex(l => l.id === layerId), layer = document.layers[index]; if (!layer) throw Error("Choose a layer");
 if (action === "add" || action === "duplicate") { const id = crypto.randomUUID(); for(const p of document.images??[])if(p.at>index+1)p.at++; document.layers.splice(index + 1, 0, action === "add" ? { id, name, visible: true, locked: false, opacity: 1 } : { ...layer, id, name }); if (action === "duplicate") { for (const [key, hash] of Object.entries(document.chunks)) if (key.startsWith(layerId + ":")) document.chunks[id + key.slice(layerId.length)] = hash; document.objects.push(...document.objects.filter(o => o.layer === layerId).map(o => ({ ...o, id: crypto.randomUUID(), layer: id,...(o.structure?.interior?{structure:{...o.structure,interior:{...o.structure.interior,id:crypto.randomUUID()}}}:{}) }))); if(document.geography)document.geography.push(...document.geography.filter(f=>f.layer===layerId).map(f=>({...f,id:crypto.randomUUID(),layer:id}))); } }
 else if (action === "remove") { if(document.protectedAreas?.some(area=>area.layer===layerId))throw Error("Remove the explicit editing protections before removing their layer."); if (layer.locked) throw Error("Unlock the layer before removing it"); if (document.layers.length === 1) throw Error("Keep at least one layer"); for(const p of document.images??[])if(p.at>index)p.at--; document.layers.splice(index, 1); document.chunks = Object.fromEntries(Object.entries(document.chunks).filter(([key]) => !key.startsWith(layerId + ":"))); document.objects = document.objects.filter(o => o.layer !== layerId);if(document.geography)document.geography=document.geography.filter(f=>f.layer!==layerId); }
 else if (action === "up" || action === "down" || action === "top" || action === "bottom") {
  const next = {up:index+1,down:index-1,top:document.layers.length-1,bottom:0}[action];
  if (next >= 0 && next < document.layers.length && next !== index) {
   document.layers.splice(index, 1);
   document.layers.splice(next, 0, layer);
  }
 }
 else if (action === "visibility") layer.visible = !layer.visible;
 else if (action === "lock") layer.locked = !layer.locked;
 else layer.name = name;
 return { ...draft, document: mapDocument.parse(document) };
}

/** Document checkpoints share immutable bodies. Bounds include retained undo
 * bodies, not just the current document. Accepted remote revisions are separate. */
export class MapUndo {
 past: { label: string; value: MapDraft }[] = []; future: { label: string; value: MapDraft }[] = [];
 reset(){this.past=[];this.future=[];}
 push(label: string, before: MapDraft) { this.past.push({ label, value: before }); this.future = []; while (this.past.length > 100 || this.bytes() > 32 * 1024 * 1024) this.past.shift(); }
 bytes() { const bodies = new Map<string, unknown>(); let bytes = 0; for (const entry of [...this.past, ...this.future]) { bytes += new TextEncoder().encode(JSON.stringify(entry.value.document)).byteLength; for (const [hash,body] of Object.entries(entry.value.bodies)) bodies.set(hash,body); } for (const body of bodies.values()) bytes += new TextEncoder().encode(JSON.stringify(body)).byteLength; return bytes; }
 undo(current: MapDraft) { const entry = this.past.pop(); if (!entry) return current; this.future.push({ label: entry.label, value: current }); return entry.value; }
 redo(current: MapDraft) { const entry = this.future.pop(); if (!entry) return current; this.past.push({ label: entry.label, value: current }); return entry.value; }
}

export type ResizeAnchor = "north-west" | "north-center" | "north-east" | "center-west" | "center-center" | "center-east" | "south-west" | "south-center" | "south-east";
export function resizeOffset(map:{width:number;height:number},width:number,height:number,anchor:ResizeAnchor){
 const [vertical,horizontal]=anchor.split("-"),dx=horizontal==="west"?0:horizontal==="east"?width-map.width:Math.floor((width-map.width)/2),dy=vertical==="north"?0:vertical==="south"?height-map.height:Math.floor((height-map.height)/2);
 return {dx,dy};
}
export function resizePlan(draft: MapDraft,width:number,height:number,anchor:ResizeAnchor){
 if(draft.sketch)throw Error("Finish or cancel the retained outline before resizing its map.");
 assertMapDimensions(draft.document.family,width,height);
 const {dx,dy}=resizeOffset(draft.document,width,height,anchor);
 const clippedImages=(draft.document.images??[]).filter(p=>{
  const angle=p.angle*Math.PI/180, c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const halfX=(p.width*c+p.height*s)/2,halfY=(p.width*s+p.height*c)/2;
  const x=p.x+p.width/2+dx,y=p.y+p.height/2+dy;
  return x-halfX<0||y-halfY<0||x+halfX>width||y+halfY>height;
 }).length;
 const reference=draft.document.level?.reference;
 if(reference&&(reference.x+dx<0||reference.x+dx>=width||reference.y+dy<0||reference.y+dy>=height))throw Error("Move the level alignment point inside the proposed map before resizing.");
 if(!dx&&!dy&&width>=draft.document.width&&height>=draft.document.height)return{width,height,anchor,dx,dy,clippedImages,croppedErasures:0,croppedTiles:0,croppedMetadata:0,croppedObjects:0,croppedGeography:0};
 if(Object.keys(draft.document.chunks).length*1024>MAX_EDIT_CELLS)throw Error("Moving or cropping this map exceeds the one-million-cell resize allowance. Northwest expansion preserves all sparse chunks without that scan.");
 let croppedErasures=0,croppedTiles=0,croppedMetadata=0;const outside=(x:number,y:number)=>x+dx<0||y+dy<0||x+dx>=width||y+dy>=height;
 for(const[key,hash]of Object.entries(draft.document.chunks)){const[,cx,cy]=key.split(":"),body=draft.bodies[hash];if(!body)throw Error("Load this saved area before moving or cropping it. Northwest expansion keeps unloaded chunks intact.");for(const[start,count]of body.runs)for(let n=start;n<start+count;n++)if(outside(Number(cx)*32+n%32,Number(cy)*32+Math.floor(n/32)))croppedTiles++;if(body.version===2){const cells=expandChunk(body);for(const[start,count]of body.mask??[])for(let n=start;n<start+count;n++)if(!cells[n]&&outside(Number(cx)*32+n%32,Number(cy)*32+Math.floor(n/32)))croppedErasures++;}for(const n of Object.keys(body.mechanics))if(outside(Number(cx)*32+Number(n)%32,Number(cy)*32+Math.floor(Number(n)/32)))croppedMetadata++;}
 const croppedObjects=draft.document.objects.filter(o=>{if(!o.structure)return outside(o.x,o.y);const b=structureBounds({...o,x:o.x+dx,y:o.y+dy});return b.y0<0||b.y1>height||(!draft.document.wrapEastWest&&(b.x0<0||b.x1>width));}).length,croppedGeography=(draft.document.geography??[]).filter(f=>featurePoints(f).some(p=>p.y+dy<0||p.y+dy>height||!draft.document.wrapEastWest&&(p.x+dx<0||p.x+dx>width))).length;
 if(draft.document.protectedAreas?.length)throw Error("Review the protected areas before a resize that can move or crop saved content.");
 if((dx||dy||croppedTiles||croppedErasures||croppedMetadata||croppedObjects||croppedGeography)&&draft.document.layers.some(l=>l.locked))throw Error("Unlock all layers before a resize that moves or crops content");
 return{width,height,anchor,dx,dy,clippedImages,croppedErasures,croppedTiles,croppedMetadata,croppedObjects,croppedGeography};
}
export async function resizeMap(draft:MapDraft,width:number,height:number,anchor:ResizeAnchor,signal?:AbortSignal):Promise<MapDraft>{
 signal?.throwIfAborted();const plan=resizePlan(draft,width,height,anchor),inside=(x:number,y:number)=>x>=0&&y>=0&&x<width&&y<height;
 if(!plan.dx&&!plan.dy&&!plan.croppedTiles&&!plan.croppedErasures&&!plan.croppedMetadata&&!plan.croppedObjects&&!plan.croppedGeography)return{...draft,document:mapDocument.parse({...draft.document,width,height})};
 const level=draft.document.level;
 const target:MapDraft={document:{...draft.document,width,height,...(draft.document.grid?{grid:{...draft.document.grid,x:draft.document.grid.x+plan.dx,y:draft.document.grid.y+plan.dy}}:{}),...(draft.document.images?{images:draft.document.images.map(p=>({...p,x:p.x+plan.dx,y:p.y+plan.dy}))}:{}),chunks:{},...(level?{level:{...level,reference:{x:level.reference.x+plan.dx,y:level.reference.y+plan.dy}}}:{}),...(draft.document.geography?{geography:draft.document.geography.map(f=>moveGeographicFeature(f,plan.dx,plan.dy)).filter(f=>featurePoints(f).every(p=>p.y>=0&&p.y<=height&&(draft.document.wrapEastWest||p.x>=0&&p.x<=width)))}:{}),objects:draft.document.objects.map(o=>({...o,x:o.x+plan.dx,y:o.y+plan.dy})).filter(o=>{if(!o.structure)return inside(o.x,o.y);const b=structureBounds(o);return b.y0>=0&&b.y1<=height&&(draft.document.wrapEastWest||b.x0>=0&&b.x1<=width);})},bodies:{}},mutation=mapMutation(target);
 let visited=0;
 for(const[key,hash]of Object.entries(draft.document.chunks)){
  const[layer,cx,cy]=key.split(":"),body=mapChunk.parse(draft.bodies[hash]);
  const cells=expandChunk(body),mask=expandChunkMask(body);
  for(let n=0;n<1024;n++){
   const x=Number(cx)*32+n%32+plan.dx,y=Number(cy)*32+Math.floor(n/32)+plan.dy;
   if(x-plan.dx<draft.document.width&&y-plan.dy<draft.document.height&&inside(x,y)&&mask[n])mutation.set(layer,x,y,cells[n],true);
  }
  for(const[n,value]of Object.entries(body.mechanics)){const x=Number(cx)*32+Number(n)%32+plan.dx,y=Number(cy)*32+Math.floor(Number(n)/32)+plan.dy;if(inside(x,y))mutation.metadata(layer,x,y,value);}
  if(++visited%8===0){await new Promise<void>(resolve=>setTimeout(resolve,0));signal?.throwIfAborted();}
 }

 return mutation.finish();
}
