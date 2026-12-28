import {supportsFloorPlans} from "./floor-plan";
import {mapLevel,supportsMapLevels} from "./map-levels";
import {mapGrid,physicalUnits} from "./map-grid";
import {imagePlane,imageSource} from "./map-images";
import {bundledArtworkById,bundledArtworkImage,matchesBundledArtwork} from "./bundled-artwork";
import { z } from "zod";
import {mapParent,constructionPin} from "./map-connections";
import {geographicFeatureSchema,MapTerrainIndex,featurePoints,featureBounds} from "./map-geography";
import {mapMechanics} from "./map-mechanics";
import { assertMapDimensions, hasGeographicTerrain, isCelestialFamily, isGeographicOverview, MAP_FAMILIES } from "./map-family";
import { geographicPresentations } from "./geographic-presentation";
import { createFloorPlanRendering } from "./floor-plan-rendering";
import {structureBounds} from "./map-structures";
import { MAP_EDIT_AREA_LIMIT, mapEditArea } from "./map-edit-protection";
import type { MapChunkOverview } from "./map-overview";
import type { MapOverviewSpan, MapRenderReader, MapTile } from "./model";

export const MAP_LIMITS = Object.freeze({ edge: 32768, layers: 8, objects: 4096, artwork: 16, chunks: 8192, chunkEdge: 32, requestBytes: 8 * 1024 * 1024 });
const integer = (max: number) => z.number().int().min(0).max(max);
const identity = z.string().uuid();
export const chunkHash = z.string().regex(/^[a-f0-9]{64}$/);
export const mapTile = z.object({ artwork: z.string().regex(/^(starter|[a-f0-9-]{36})$/), frame: integer(4095), turn: integer(3).optional(), mirrorX: z.boolean().optional(), mirrorY: z.boolean().optional() }).strict();
export {mapMechanics} from "./map-mechanics";
export const mapChunk = z.object({ version: z.union([z.literal(1),z.literal(2)]), mask:z.array(z.tuple([integer(1023),z.number().int().min(1).max(1024)])).max(1024).optional(), runs: z.array(z.tuple([integer(1023), z.number().int().min(1).max(1024), mapTile])).max(1024), mechanics: z.record(z.string().regex(/^(0|[1-9][0-9]{0,3})$/), mapMechanics).default({}) }).strict().superRefine((chunk, ctx) => {
  let end = 0;
  for (const [start, count] of chunk.runs) { if (start < end || start + count > 1024) ctx.addIssue({ code: "custom", message: "Chunk runs must be ordered, disjoint and inside 32 by 32 cells." }); end = start + count; }
  if(chunk.version===1&&chunk.mask!==undefined||chunk.version===2&&!chunk.mask)ctx.addIssue({code:"custom",message:"Chunk versions have exact full or overlay representations."});
  if(chunk.mask){let end=0;const selected=new Uint8Array(1024);for(const[start,count]of chunk.mask){if(start<end||start+count>1024)ctx.addIssue({code:"custom",message:"Overlay masks must be ordered and inside their chunk."});selected.fill(1,start,Math.min(1024,start+count));end=start+count;}for(const[start,count]of chunk.runs)for(let n=start;n<start+count;n++)if(!selected[n]){ctx.addIssue({code:"custom",message:"Every painted run must belong to its overlay mask."});break;}}
  if (Object.keys(chunk.mechanics).some(key => Number(key) > 1023)) ctx.addIssue({ code: "custom", message: "Mechanical cells must be inside their chunk." });
});
export const mapGeographicFeature=geographicFeatureSchema(mapTile);
export const mapArtwork = z.object({ image:imageSource.optional(), id: z.string().regex(/^(starter|[a-f0-9-]{36})$/), version: z.number().int().min(1), framePixels: z.union([z.literal(32), z.literal(64), z.literal(128)]), columns: z.number().int().min(1).max(64), rows: z.number().int().min(1).max(64) }).strict();
export const mapLayer = z.object({ id: identity, name: z.string().trim().min(1).max(80), visible: z.boolean(), locked: z.boolean(), opacity: z.number().min(0).max(1), background: mapTile.nullable().optional() }).strict();
export const mapStructure=z.object({name:z.string().min(1).max(160).refine(value=>!!value.trim(),"Enter a structure name."),classification:z.string().max(80),description:z.string().max(2000).optional(),mobile:z.boolean().optional(),protected:z.boolean(),townId:identity.nullable(),placeId:identity.nullable(),shopId:identity.nullable(),geographyId:identity.nullable(),interior:z.object({id:identity,name:z.string().min(1).max(160).refine(value=>!!value.trim(),"Enter a planned interior name.")}).strict().nullable()}).strict();
export const mapObject = z.object({ id: identity, layer: identity, tile: mapTile, x: z.number().finite().min(0).max(32768), y: z.number().finite().min(0).max(32768), width: z.number().int().min(1).max(128), height: z.number().int().min(1).max(128), anchorX: z.number().min(0).max(1), anchorY: z.number().min(0).max(1), turn: integer(3), mirrorX: z.boolean(), mirrorY: z.boolean(), mechanics: mapMechanics.default({}),placementVersion:z.literal(2).optional(),structure:mapStructure.optional() }).strict().superRefine((object,ctx)=>{if(object.structure&&object.placementVersion!==2)ctx.addIssue({code:"custom",message:"Structures require their exact placement geometry version."});if(object.placementVersion!==2&&(!Number.isInteger(object.x)||!Number.isInteger(object.y)))ctx.addIssue({code:"custom",message:"Original decorative objects retain integer cell positions."});});
export const mapDocument = z.object({
  version: z.literal(1), parent: mapParent.optional(), level: mapLevel.optional(),
  constructionSources: z.array(constructionPin).max(256).optional(), structuresVersion: z.literal(1).optional(),
  settlementType: z.string().max(80).optional(), constructionVersion: z.literal(2).optional(),
  geography: z.array(mapGeographicFeature).max(512).optional(),
  geographicView: z.object({ presentation: z.enum(geographicPresentations), hideBoundaries: z.boolean().optional() }).strict().optional(),
  protectedAreas: z.array(mapEditArea).max(MAP_EDIT_AREA_LIMIT).optional(),
  width: z.number().int().min(1).max(MAP_LIMITS.edge), height: z.number().int().min(1).max(MAP_LIMITS.edge), family: z.enum(MAP_FAMILIES),
  calibration: z.object({ unit: z.enum(["ft", "m", "au", "ly"]), x: z.number().positive().finite().max(1000000000), y: z.number().positive().finite().max(1000000000) }).strict().nullable(),
  grid:mapGrid.optional(),displayUnit:z.enum(physicalUnits).optional(),scaleBar:z.boolean().optional(),
  paper:z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(), images:z.array(imagePlane).max(8).optional(),
  wrapEastWest: z.boolean().optional(), artworkPixels: z.union([z.literal(32), z.literal(64), z.literal(128)]),
  layers: z.array(mapLayer).min(1).max(MAP_LIMITS.layers), objects: z.array(mapObject).max(MAP_LIMITS.objects),
  artwork: z.array(mapArtwork).min(1).max(MAP_LIMITS.artwork), chunks: z.record(z.string().regex(/^[a-f0-9-]{36}:(0|[1-9][0-9]{0,3}):(0|[1-9][0-9]{0,3})$/), chunkHash),
}).strict().superRefine((doc, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  try { assertMapDimensions(doc.family, doc.width, doc.height); } catch (error) { issue((error as Error).message); }
  if(doc.displayUnit&&isCelestialFamily(doc.family)!==["au","ly"].includes(doc.displayUnit))issue("Choose a display unit for this map family.");
  const images=doc.images??[];
  if(new Set([...images,...doc.layers].map(l=>l.id)).size!==images.length+doc.layers.length ||
     images.some((p,i)=>p.at>doc.layers.length||p.at<(images[i-1]?.at??0)||!doc.artwork.some(a=>a.id===p.artwork&&a.image))||
     doc.artwork.some(a=>a.image&&(a.columns!==1||a.rows!==1||a.id==="starter"||bundledArtworkById(a.id)||!images.some(p=>p.artwork===a.id))))issue("Check image layer order, identities and exact sources.");
  if(images.length&&doc.artwork.reduce((bytes,a)=>bytes+(a.image?0:a.columns*a.rows*a.framePixels**2*4),0)>44*1024*1024)issue("Keep native artwork below 44 MiB when using map images.");
  for (const layer of doc.layers) if (layer.background && !validTile(doc, layer.background)) issue("Background terrain requires its exact pinned artwork.");
  if (doc.wrapEastWest && doc.family !== "world") issue("East/west wrapping is available for world maps.");
  if (doc.calibration && isCelestialFamily(doc.family) !== (doc.calibration.unit === "au" || doc.calibration.unit === "ly")) issue("Choose a physical unit suitable for this map family.");
  if(doc.artwork.some(art=>bundledArtworkById(art.id)&&!matchesBundledArtwork(art)))issue("Keep the exact version and slicing of the built-in artwork.");
  if (doc.level && (!supportsMapLevels(doc.family) || doc.level.reference.x >= doc.width || doc.level.reference.y >= doc.height)) issue("Choose a level alignment point inside a detailed map.");
  const areas = doc.protectedAreas ?? [];
  if (new Set(areas.map(area => area.id)).size !== areas.length || areas.some(area =>
    !doc.layers.some(layer => layer.id === area.layer) || area.x + area.width > doc.width || area.y + area.height > doc.height
  )) issue("Editing protection requires a unique named area inside its original layer and map bounds.");
  if(doc.geography?.length&&doc.constructionVersion!==2)issue("Geographic construction requires its reviewed overlay format.");
  if(doc.geography){
   if(doc.geography.some(feature=>feature.floorPlan)&&!supportsFloorPlans(doc.family))issue("Floor plans require a detailed environment map.");
   if(new Set(doc.geography.map(f=>f.id)).size!==doc.geography.length||doc.geography.reduce((n,f)=>n+featurePoints(f).length,0)>32768)issue("Geographic feature identities and vertex budgets must remain bounded.");
   for(const feature of doc.geography){
    if(!doc.layers.some(l=>l.id===feature.layer))issue("A geographic feature needs its original map layer.");
    if(featurePoints(feature).some(p=>p.y>doc.height||p.x<(doc.wrapEastWest?-doc.width:0)||p.x>(doc.wrapEastWest?doc.width*2:doc.width))||doc.wrapEastWest&&featureBounds(feature).x1-featureBounds(feature).x0>doc.width)issue("A complete geographic feature must fit its logical map extent.");
    if("transition"in feature&&feature.transition?.interiorFrame!==undefined&&!validTile(doc,{artwork:feature.tile.artwork,frame:feature.transition.interiorFrame}))issue("A path interior requires its exact pinned artwork frame.");
    if("tile"in feature&&!validTile(doc,feature.tile)||"transition"in feature&&feature.transition&&feature.transition.frames.some(frame=>!validTile(doc,{artwork:feature.tile.artwork,frame})))issue("Geographic artwork and transitions require exact pinned frames.");
   }
  }
  if (doc.family === "tactical" && (doc.calibration?.unit !== "ft" || doc.calibration.x !== 3 || doc.calibration.y !== 3)) issue("Tactical cells are exactly 3 ft by 3 ft.");
  if(doc.settlementType!==undefined&&doc.family!=="settlement")issue("Settlement classification belongs to a settlement map.");
  if((doc.settlementType!==undefined||doc.objects.some(o=>o.structure||o.placementVersion===2))&&doc.structuresVersion!==1)issue("Named structures require their reviewed map format.");
  for(const object of doc.objects)if(object.structure){const b=structureBounds(object);if(b.y0<0||b.y1>doc.height||(doc.wrapEastWest?b.x1-b.x0>doc.width:b.x0<0||b.x1>doc.width))issue("The complete structure footprint must fit inside the map.");}
  if(doc.constructionSources&&new Set(doc.constructionSources.map(p=>p.instanceId)).size!==doc.constructionSources.length)issue("Use distinct construction instance identities.");
  if (new Set(doc.layers.map(l => l.id)).size !== doc.layers.length || new Set(doc.objects.map(o => o.id)).size !== doc.objects.length || new Set(doc.artwork.map(a => a.id)).size !== doc.artwork.length) issue("Use unique layer, object and artwork identities.");
  if (Object.keys(doc.chunks).length > MAP_LIMITS.chunks) issue("Map chunk budget exceeded.");
  for (const key of Object.keys(doc.chunks)) { const [layer, x, y] = key.split(":"); if (!doc.layers.some(l => l.id === layer) || Number(x) * 32 >= doc.width || Number(y) * 32 >= doc.height) issue("A chunk is outside its layer or logical dimensions."); }
  for (const obj of doc.objects) if (!doc.layers.some(l => l.id === obj.layer) || obj.x >= doc.width || obj.y >= doc.height || !validTile(doc, obj.tile)) issue("An object has an unavailable layer, artwork or position.");
  for (const art of doc.artwork) if (art.id === "starter" && !(art.version===1&&art.columns===4&&art.rows===4||art.version===2&&art.columns===8&&art.rows===8)) issue("Starter artwork has an exact versioned manifest.");
  if(doc.artwork.reduce((bytes,art)=>bytes+art.columns*art.rows*art.framePixels**2*4,0)+1024**2*4>64*1024*1024)issue("Pinned artwork exceeds the 64 MiB renderer texture budget.");
});
export type MapDocument = z.infer<typeof mapDocument>;
export type MapChunk = z.infer<typeof mapChunk>;
export type MapObject = z.infer<typeof mapObject>;
export type MapTileValue = z.infer<typeof mapTile>;
export function validTile(doc: Pick<MapDocument, "artwork">, tile: MapTileValue) { const art = doc.artwork.find(a => a.id === tile.artwork); return !!art && !art.image && tile.frame < art.columns * art.rows; }
export function expandChunk(chunk: MapChunk): (MapTileValue | null)[] { const cells: (MapTileValue | null)[] = Array(1024).fill(null); for (const [start, count, tile] of chunk.runs) cells.fill(tile, start, start + count); return cells; }
export function compressChunk(cells: readonly (MapTileValue | null)[], mechanics: MapChunk["mechanics"] = {}): MapChunk {
  const runs: MapChunk["runs"] = []; for (let i = 0; i < 1024;) { const tile = cells[i]; if (!tile) { i++; continue; } let end = i + 1; const text = JSON.stringify(tile); while (end < 1024 && JSON.stringify(cells[end]) === text) end++; runs.push([i, end - i, tile]); i = end; } return { version: 1, runs, mechanics };
}
export function expandChunkMask(chunk:MapChunk):Uint8Array{const mask=new Uint8Array(1024);if(chunk.version===1)mask.fill(1);else for(const[start,count]of chunk.mask??[])mask.fill(1,start,start+count);return mask;}
export function compressOverlayChunk(cells:readonly(MapTileValue|null)[],mask:Uint8Array,mechanics:MapChunk["mechanics"]={}):MapChunk{
 const selected:(MapTileValue|null)[]=cells.map((tile,n)=>mask[n]?tile:null),runs:[number,number][]=[];
 for(let n=0;n<1024;){if(!mask[n]){n++;continue;}let end=n+1;while(end<1024&&mask[end])end++;runs.push([n,end-n]);n=end;}
 return{...compressChunk(selected,mechanics),version:2,mask:runs};
}
/** A run crosses at most one partial row at each end. Emit full rows as a
 * single rectangle so uniform terrain costs no more than its stored runs. */
export function* chunkRunSpans(body: MapChunk, x0: number, y0: number, width: number, height: number): Iterable<MapOverviewSpan> {
  for (const [start, count, art] of body.runs) {
    const tile = art as MapTile;
    let cursor = start, remaining = count;
    while (remaining > 0) {
      const column = cursor % 32, row = Math.floor(cursor / 32);
      const fullRows = column === 0 ? Math.floor(remaining / 32) : 0;
      const spanWidth = fullRows ? 32 : Math.min(32 - column, remaining);
      const spanHeight = fullRows || 1;
      const x = x0 + column, y = y0 + row;
      const clippedWidth = Math.min(spanWidth, width - x), clippedHeight = Math.min(spanHeight, height - y);
      if (clippedWidth > 0 && clippedHeight > 0) yield { x, y, width: clippedWidth, height: clippedHeight, tile };
      cursor += spanWidth * spanHeight;
      remaining -= spanWidth * spanHeight;
    }
  }
}
export function mapReader(doc: MapDocument, bodies: Readonly<Record<string, MapChunk>>, revision: string, assetUrl: (id: string, version: number) => string, overviews?: Readonly<Record<string, MapChunkOverview>>, partial = false): MapRenderReader {
  const cache = new Map<string,{cells:(MapTileValue|null)[];mask:Uint8Array}>(),terrain=new MapTerrainIndex(doc);
  function bodyFor(hash: string) {
    const body = bodies[hash];
    if (!body && !partial) throw Error("A pinned map chunk is unavailable");
    return body;
  }
  function cellOverride(layer:string,x:number,y:number){
    const hash=doc.chunks[`${layer}:${Math.floor(x/32)}:${Math.floor(y/32)}`];
    if(!hash)return;
    let cells=cache.get(hash);
    if(cells)cache.delete(hash);
    else{const body=bodyFor(hash);if(!body)return;cells={cells:expandChunk(body),mask:expandChunkMask(body)};}
    cache.set(hash,cells);
    if(cache.size>48)cache.delete(cache.keys().next().value!);
    const n=(y%32)*32+x%32;
    if(cells.mask[n])return {tile:cells.cells[n] as MapTile|null};
  }
  const {artwork:planArtwork,joinedWallAt,...plan}=createFloorPlanRendering(doc,terrain,(layer,x,y)=>!!cellOverride(layer,x,y));
  return {
    width: doc.width, height: doc.height, wrapEastWest: doc.wrapEastWest, cartographic: isGeographicOverview(doc.family), sky: isCelestialFamily(doc.family), revision,
    geographicPresentation: hasGeographicTerrain(doc.family) ? doc.geographicView?.presentation : undefined,
    hideGeographicBoundaries: hasGeographicTerrain(doc.family) && doc.geographicView?.hideBoundaries,
    layers: doc.layers.map(layer => ({ ...layer, background: layer.background as MapTile | null | undefined })),
    geography: doc.geography,
    objects: doc.objects.map(object => ({ ...object, tile: object.tile as MapTile, turn: object.turn as 0 | 1 | 2 | 3 })),
    ...plan,
    paper:doc.paper,grid:doc.grid,
    images:doc.images?.filter(p=>p.visible&&p.opacity>0).map(p=>{
      const pin=doc.artwork.find(a=>a.id===p.artwork)!;
      return {...p,source:pin.image!,url:assetUrl(pin.id,pin.version)};
    }),
    artwork: [...doc.artwork.filter(art=>!art.image).map(art => {
      const bundled=bundledArtworkById(art.id);
      return {...art,url:bundled?bundledArtworkImage(bundled,art.framePixels):art.id==="starter"?`/atlas-v2/starter/v${art.version}/tiles-${art.framePixels}.png`:assetUrl(art.id,art.version)};
    }),...(planArtwork?[planArtwork]:[])],
    overviewChunks:doc.chunks,overviewBodies:new Set(Object.keys(bodies)),
    *overviewSpans(layer,area) {
      for (const [key, hash] of Object.entries(doc.chunks)) {
        const [layerId, x, y] = key.split(":");
        if (layerId !== layer || area&&(Number(x)*32>area.x1||(Number(x)+1)*32<=area.x0||Number(y)*32>area.y1||(Number(y)+1)*32<=area.y0)) continue;
        const body = bodyFor(hash);
        const summary=overviews?.[hash];
        if(body?.version===2){for(const[start,count]of body.mask??[])for(const span of chunkRunSpans({version:1,runs:[[start,count,{artwork:"starter",frame:0}]],mechanics:{}},Number(x)*32,Number(y)*32,doc.width,doc.height))yield{...span,tile:null,clear:true};}
        else if(summary?.version!==2)yield { x:Number(x)*32,y:Number(y)*32,width:Math.min(32,doc.width-Number(x)*32),height:Math.min(32,doc.height-Number(y)*32),tile:null,clear:true };
        else if(summary.maskCoverage&&summary.coverage<1)yield{x:Number(x)*32,y:Number(y)*32,width:Math.min(32,doc.width-Number(x)*32),height:Math.min(32,doc.height-Number(y)*32),tile:null,clear:true,opacity:Math.max(0,(summary.maskCoverage-summary.coverage)/(1-summary.coverage))};
        if (body) yield* chunkRunSpans(body, Number(x) * 32, Number(y) * 32, doc.width, doc.height);
        else if (overviews?.[hash]?.tile) yield { x: Number(x) * 32, y: Number(y) * 32, width: Math.min(32,doc.width-Number(x)*32), height: Math.min(32,doc.height-Number(y)*32), tile: overviews[hash].tile! as MapTile, opacity: overviews[hash].coverage };
      }
    },
    tileAt(layer, x, y) {
      if(doc.wrapEastWest)x=((x%doc.width)+doc.width)%doc.width;
      if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null;
      const override=cellOverride(layer,x,y);
      if(override)return override.tile;
      return joinedWallAt(layer,x,y)??plan.planPortalTile(layer,x,y)??terrain.tileAt(layer,x,y) as MapTile|null;
    },
  };
}
export function emptyMap(layerId: string, family: MapDocument["family"] = "local", width = 64, height = 64): MapDocument { return mapDocument.parse({ version: 1, width, height, family, calibration: family === "tactical" ? { unit: "ft", x: 3, y: 3 } : null, artworkPixels: 64, layers: [{ id: layerId, name: "Ground", visible: true, locked: false, opacity: 1 }], objects: [], artwork: [{ id: "starter", version: 2, framePixels: 64, columns: 8, rows: 8 }], chunks: {} }); }
