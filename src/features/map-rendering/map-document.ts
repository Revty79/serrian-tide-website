import { z } from "zod";
import { assertMapDimensions } from "./map-family";
import type { MapChunkOverview } from "./map-overview";
import type { MapOverviewSpan, MapRenderReader, MapTile } from "./model";

export const MAP_LIMITS = Object.freeze({ edge: 32768, layers: 8, objects: 4096, artwork: 16, chunks: 8192, chunkEdge: 32, requestBytes: 8 * 1024 * 1024 });
const integer = (max: number) => z.number().int().min(0).max(max);
const identity = z.string().uuid();
export const chunkHash = z.string().regex(/^[a-f0-9]{64}$/);
export const mapTile = z.object({ artwork: z.string().regex(/^(starter|[a-f0-9-]{36})$/), frame: integer(4095), turn: integer(3).optional(), mirrorX: z.boolean().optional(), mirrorY: z.boolean().optional() }).strict();
/** Descriptive, optional metadata. No movement costs or combat calculations. */
export const mapMechanics = z.object({ classification: z.string().max(160).optional(), passability: z.enum(["unspecified", "open", "blocked"]).optional(), elevation: z.number().finite().min(-100000).max(100000).optional(), wall: z.boolean().optional(), door: z.enum(["unspecified", "open", "closed"]).optional(), cover: z.string().max(160).optional(), obstructsVisibility: z.boolean().optional(), interactive: z.boolean().optional(), connection: z.string().max(300).optional(), notes: z.string().max(2000).optional() }).strict();
export const mapChunk = z.object({ version: z.literal(1), runs: z.array(z.tuple([integer(1023), z.number().int().min(1).max(1024), mapTile])).max(1024), mechanics: z.record(z.string().regex(/^(0|[1-9][0-9]{0,3})$/), mapMechanics).default({}) }).strict().superRefine((chunk, ctx) => {
  let end = 0;
  for (const [start, count] of chunk.runs) { if (start < end || start + count > 1024) ctx.addIssue({ code: "custom", message: "Chunk runs must be ordered, disjoint and inside 32 by 32 cells." }); end = start + count; }
  if (Object.keys(chunk.mechanics).some(key => Number(key) > 1023)) ctx.addIssue({ code: "custom", message: "Mechanical cells must be inside their chunk." });
});
export const mapArtwork = z.object({ id: z.string().regex(/^(starter|[a-f0-9-]{36})$/), version: z.number().int().min(1), framePixels: z.union([z.literal(32), z.literal(64), z.literal(128)]), columns: z.number().int().min(1).max(64), rows: z.number().int().min(1).max(64) }).strict();
export const mapLayer = z.object({ id: identity, name: z.string().trim().min(1).max(80), visible: z.boolean(), locked: z.boolean(), opacity: z.number().min(0).max(1), background: mapTile.nullable().optional() }).strict();
export const mapObject = z.object({ id: identity, layer: identity, tile: mapTile, x: integer(32767), y: integer(32767), width: z.number().int().min(1).max(128), height: z.number().int().min(1).max(128), anchorX: z.number().min(0).max(1), anchorY: z.number().min(0).max(1), turn: integer(3), mirrorX: z.boolean(), mirrorY: z.boolean(), mechanics: mapMechanics.default({}) }).strict();
export const mapDocument = z.object({ version: z.literal(1), width: z.number().int().min(1).max(MAP_LIMITS.edge), height: z.number().int().min(1).max(MAP_LIMITS.edge), family: z.enum(["world", "continental", "regional", "settlement", "building", "interior", "underground", "mobile", "local", "tactical"]), calibration: z.object({ unit: z.enum(["ft", "m"]), x: z.number().positive().finite().max(1000000000), y: z.number().positive().finite().max(1000000000) }).strict().nullable(), wrapEastWest: z.boolean().optional(), artworkPixels: z.union([z.literal(32), z.literal(64), z.literal(128)]), layers: z.array(mapLayer).min(1).max(MAP_LIMITS.layers), objects: z.array(mapObject).max(MAP_LIMITS.objects), artwork: z.array(mapArtwork).min(1).max(MAP_LIMITS.artwork), chunks: z.record(z.string().regex(/^[a-f0-9-]{36}:(0|[1-9][0-9]{0,3}):(0|[1-9][0-9]{0,3})$/), chunkHash) }).strict().superRefine((doc, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  try { assertMapDimensions(doc.family, doc.width, doc.height); } catch (error) { issue((error as Error).message); }
  for (const layer of doc.layers) if (layer.background && !validTile(doc, layer.background)) issue("Background terrain requires its exact pinned artwork.");
  if (doc.wrapEastWest && doc.family !== "world") issue("East/west wrapping is available for world maps.");
  if (doc.family === "tactical" && (doc.calibration?.unit !== "ft" || doc.calibration.x !== 3 || doc.calibration.y !== 3)) issue("Tactical cells are exactly 3 ft by 3 ft.");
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
export function validTile(doc: Pick<MapDocument, "artwork">, tile: MapTileValue) { const art = doc.artwork.find(a => a.id === tile.artwork); return !!art && tile.frame < art.columns * art.rows; }
export function expandChunk(chunk: MapChunk): (MapTileValue | null)[] { const cells: (MapTileValue | null)[] = Array(1024).fill(null); for (const [start, count, tile] of chunk.runs) cells.fill(tile, start, start + count); return cells; }
export function compressChunk(cells: readonly (MapTileValue | null)[], mechanics: MapChunk["mechanics"] = {}): MapChunk {
  const runs: MapChunk["runs"] = []; for (let i = 0; i < 1024;) { const tile = cells[i]; if (!tile) { i++; continue; } let end = i + 1; const text = JSON.stringify(tile); while (end < 1024 && JSON.stringify(cells[end]) === text) end++; runs.push([i, end - i, tile]); i = end; } return { version: 1, runs, mechanics };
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
  const cache = new Map<string, (MapTileValue | null)[]>();
  function bodyFor(hash: string) {
    const body = bodies[hash];
    if (!body && !partial) throw Error("A pinned map chunk is unavailable");
    return body;
  }
  return {
    width: doc.width, height: doc.height, wrapEastWest: doc.wrapEastWest, revision,
    artwork: doc.artwork.map(art => ({ ...art, url: art.id === "starter" ? `/atlas-v2/starter/v${art.version}/tiles-${art.framePixels}.png` : assetUrl(art.id, art.version) })),
    layers: doc.layers.map(layer=>({...layer,background:layer.background as MapTile|null|undefined})),
    objects: doc.objects.map(obj => ({ ...obj, tile: obj.tile as MapTile, turn: obj.turn as 0 | 1 | 2 | 3 })),
    overviewChunks:doc.chunks,overviewBodies:new Set(Object.keys(bodies)),
    *overviewSpans(layer,area) {
      for (const [key, hash] of Object.entries(doc.chunks)) {
        const [layerId, x, y] = key.split(":");
        if (layerId !== layer || area&&(Number(x)*32>area.x1||(Number(x)+1)*32<=area.x0||Number(y)*32>area.y1||(Number(y)+1)*32<=area.y0)) continue;
        yield { x:Number(x)*32,y:Number(y)*32,width:Math.min(32,doc.width-Number(x)*32),height:Math.min(32,doc.height-Number(y)*32),tile:null,clear:true };
        const body = bodyFor(hash);
        if (body) yield* chunkRunSpans(body, Number(x) * 32, Number(y) * 32, doc.width, doc.height);
        else if (overviews?.[hash]?.tile) yield { x: Number(x) * 32, y: Number(y) * 32, width: Math.min(32,doc.width-Number(x)*32), height: Math.min(32,doc.height-Number(y)*32), tile: overviews[hash].tile! as MapTile, opacity: overviews[hash].coverage };
      }
    },
    tileAt(layer, x, y) {
      if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null;
      const hash = doc.chunks[`${layer}:${Math.floor(x / 32)}:${Math.floor(y / 32)}`];
      if (!hash) return (doc.layers.find(l=>l.id===layer)?.background ?? null) as MapTile|null;
      let cells = cache.get(hash);
      if (cells) cache.delete(hash);
      else { const body=bodyFor(hash); if (!body) return null; cells = expandChunk(body); }
      cache.set(hash, cells);
      if (cache.size > 48) cache.delete(cache.keys().next().value!);
      return cells[(y % 32) * 32 + x % 32] as MapTile | null;
    },
  };
}
export function emptyMap(layerId: string, family: MapDocument["family"] = "local", width = 64, height = 64): MapDocument { return mapDocument.parse({ version: 1, width, height, family, calibration: family === "tactical" ? { unit: "ft", x: 3, y: 3 } : null, artworkPixels: 64, layers: [{ id: layerId, name: "Ground", visible: true, locked: false, opacity: 1 }], objects: [], artwork: [{ id: "starter", version: 2, framePixels: 64, columns: 8, rows: 8 }], chunks: {} }); }
