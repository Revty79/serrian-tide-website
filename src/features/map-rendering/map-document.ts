import { z } from "zod";
import type { MapRenderReader, MapTile } from "./model";

export const MAP_LIMITS = Object.freeze({ edge: 1024, layers: 8, objects: 4096, artwork: 16, chunks: 8192, chunkEdge: 32, requestBytes: 8 * 1024 * 1024 });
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
export const mapLayer = z.object({ id: identity, name: z.string().trim().min(1).max(80), visible: z.boolean(), locked: z.boolean(), opacity: z.number().min(0).max(1) }).strict();
export const mapObject = z.object({ id: identity, layer: identity, tile: mapTile, x: integer(1023), y: integer(1023), width: z.number().int().min(1).max(128), height: z.number().int().min(1).max(128), anchorX: z.number().min(0).max(1), anchorY: z.number().min(0).max(1), turn: integer(3), mirrorX: z.boolean(), mirrorY: z.boolean(), mechanics: mapMechanics.default({}) }).strict();
export const mapDocument = z.object({ version: z.literal(1), width: z.number().int().min(1).max(MAP_LIMITS.edge), height: z.number().int().min(1).max(MAP_LIMITS.edge), family: z.enum(["world", "regional", "settlement", "building", "interior", "underground", "mobile", "local", "tactical"]), calibration: z.object({ unit: z.enum(["ft", "m"]), x: z.number().positive().finite().max(1000000000), y: z.number().positive().finite().max(1000000000) }).strict().nullable(), artworkPixels: z.union([z.literal(32), z.literal(64), z.literal(128)]), layers: z.array(mapLayer).min(1).max(MAP_LIMITS.layers), objects: z.array(mapObject).max(MAP_LIMITS.objects), artwork: z.array(mapArtwork).min(1).max(MAP_LIMITS.artwork), chunks: z.record(z.string().regex(/^[a-f0-9-]{36}:(0|[1-9][0-9]?):(0|[1-9][0-9]?)$/), chunkHash) }).strict().superRefine((doc, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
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
export function mapReader(doc: MapDocument, bodies: Readonly<Record<string, MapChunk>>, revision: string, assetUrl: (id: string, version: number) => string): MapRenderReader {
  const cache = new Map<string, (MapTileValue | null)[]>();
  return { width: doc.width, height: doc.height, revision, artwork: doc.artwork.map(art => ({ ...art, url: art.id === "starter" ? `/atlas-v2/starter/v${art.version}/tiles-${art.framePixels}.png` : assetUrl(art.id, art.version) })), layers: doc.layers, objects: doc.objects.map(obj => ({ ...obj, tile: obj.tile as MapTile, turn: obj.turn as 0 | 1 | 2 | 3 })), tileAt(layer, x, y) { if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null; const hash = doc.chunks[`${layer}:${Math.floor(x / 32)}:${Math.floor(y / 32)}`]; if (!hash) return null; let cells = cache.get(hash); if (!cells) { const body = bodies[hash]; if (!body) throw Error("A pinned map chunk is unavailable"); cells = expandChunk(body); cache.set(hash, cells); } return cells[(y % 32) * 32 + x % 32] as MapTile | null; } };
}
export function emptyMap(layerId: string, family: MapDocument["family"] = "local", width = 64, height = 64): MapDocument { return mapDocument.parse({ version: 1, width, height, family, calibration: family === "tactical" ? { unit: "ft", x: 3, y: 3 } : null, artworkPixels: 64, layers: [{ id: layerId, name: "Ground", visible: true, locked: false, opacity: 1 }], objects: [], artwork: [{ id: "starter", version: 2, framePixels: 64, columns: 8, rows: 8 }], chunks: {} }); }
