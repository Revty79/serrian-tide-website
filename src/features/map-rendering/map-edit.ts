import { compressChunk, emptyMap, expandChunk, mapDocument, type MapChunk, type MapDocument, type MapTileValue } from "./map-document";
import type { MapPoint } from "./model";

export type MapDraft = { document: MapDocument; bodies: Record<string, MapChunk> };
export type PaintTool = "brush" | "erase" | "fill" | "line" | "rectangle" | "outline";
export const sameTile = (a: MapTileValue | null, b: MapTileValue | null) => a === b || !!a && !!b && a.artwork === b.artwork && a.frame === b.frame && (a.turn ?? 0) === (b.turn ?? 0) && !!a.mirrorX === !!b.mirrorX && !!a.mirrorY === !!b.mirrorY;
/** ASCII schema keys use code-unit order, identical to the server's canonical JSON. */
export function canonicalMapJson(value: unknown): string { if (value === null || typeof value !== "object") return JSON.stringify(value); if (Array.isArray(value)) return `[${value.map(canonicalMapJson).join(",")}]`; return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalMapJson((value as Record<string, unknown>)[key])}`).join(",")}}`; }
export async function mapHash(value: unknown) { const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalMapJson(value))); return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join(""); }
export function linePoints(a: MapPoint, b: MapPoint, visit: (x: number, y: number) => void) {
 let x = a.x, y = a.y; const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y), sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1; let err = dx + dy;
 for (;;) { visit(x, y); if (x === b.x && y === b.y) break; const e = 2 * err; if (e >= dy) { err += dy; x += sx; } if (e <= dx) { err += dx; y += sy; } }
}
export function draftTile(draft: MapDraft, layer: string, x: number, y: number): MapTileValue | null {
 if (x < 0 || y < 0 || x >= draft.document.width || y >= draft.document.height) return null;
 const hash = draft.document.chunks[`${layer}:${Math.floor(x / 32)}:${Math.floor(y / 32)}`], n = y % 32 * 32 + x % 32; if (!hash) return null;
 const body = draft.bodies[hash]; if (!body) throw Error("A draft chunk is unavailable"); const run = body.runs.find(([start, count]) => n >= start && n < start + count); return run?.[2] ?? null;
}
/** Bounded mutable scratch chunks; only changed bodies are copied and hashed. */
export function mapMutation(draft: MapDraft) {
 const document = structuredClone(draft.document), changed = new Map<string, { cells: (MapTileValue | null)[]; mechanics: MapChunk["mechanics"] }>();
 function chunk(layer: string, x: number, y: number) { const key = `${layer}:${Math.floor(x / 32)}:${Math.floor(y / 32)}`; let row = changed.get(key); if (!row) { const body = draft.bodies[document.chunks[key]]; row = { cells: body ? expandChunk(body) : Array(1024).fill(null), mechanics: { ...body?.mechanics } }; changed.set(key, row); } return row; }
 return { document, set(layer: string, x: number, y: number, tile: MapTileValue | null) { if (x < 0 || y < 0 || x >= document.width || y >= document.height) return; const l = document.layers.find(l => l.id === layer); if (!l || l.locked) throw Error("Choose an unlocked layer"); chunk(layer, x, y).cells[y % 32 * 32 + x % 32] = tile; }, metadata(layer: string,x:number,y:number,value:MapChunk["mechanics"][string]|null){if(x<0||y<0||x>=document.width||y>=document.height)return;const l=document.layers.find(l=>l.id===layer);if(!l||l.locked)throw Error("Choose an unlocked layer");const row=chunk(layer,x,y),key=String(y%32*32+x%32);if(value)row.mechanics[key]=value;else delete row.mechanics[key];}, async finish(): Promise<MapDraft> { const bodies = { ...draft.bodies }; for (const [key, scratch] of changed) { const body = compressChunk(scratch.cells, scratch.mechanics); if (!body.runs.length && !Object.keys(body.mechanics).length) delete document.chunks[key]; else { const hash = await mapHash(body); document.chunks[key] = hash; bodies[hash] = body; } } return { document: mapDocument.parse(document), bodies: Object.fromEntries([...new Set(Object.values(document.chunks))].map(hash=>[hash,bodies[hash]])) }; } };
}
export async function paintMap(draft: MapDraft, layer: string, tool: PaintTool, points: readonly MapPoint[], tile: MapTileValue, size = 1): Promise<MapDraft> {
 if (!points.length) return draft; if (!Number.isInteger(size) || size < 1 || size > 16) throw Error("Brush size must be 1â€“16 cells");
 const { width, height } = draft.document, inside = (p: MapPoint) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
 if (points.some(p => !Number.isInteger(p.x) || !Number.isInteger(p.y) || Math.abs(p.x) > 4096 || Math.abs(p.y) > 4096) || points.length > 32768) throw Error("Stroke coordinates exceed the editor allowance");
 const mutation = mapMutation(draft), first = points[0], last = points.at(-1)!;
 const brush = (x: number, y: number) => { const offset = Math.floor((size - 1) / 2); for (let yy = y - offset; yy < y - offset + size; yy++) for (let xx = x - offset; xx < x - offset + size; xx++) mutation.set(layer, xx, yy, tool === "erase" ? null : tile); };
 if (tool === "brush" || tool === "erase") { brush(first.x, first.y); for (let i = 1; i < points.length; i++) linePoints(points[i - 1], points[i], brush); }
 else if (tool === "line") linePoints(first, last, brush);
 else if (tool === "rectangle" || tool === "outline") { const x0 = Math.max(0, Math.min(first.x, last.x)), y0 = Math.max(0, Math.min(first.y, last.y)), x1 = Math.min(width - 1, Math.max(first.x, last.x)), y1 = Math.min(height - 1, Math.max(first.y, last.y)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (tool === "rectangle" || x === x0 || y === y0 || x === x1 || y === y1) mutation.set(layer, x, y, tile); }
 else if (inside(first)) {
  const target = draftTile(draft, layer, first.x, first.y); if (sameTile(target, tile)) return draft;
  const queue = new Int32Array(width * height), seen = new Uint8Array(width * height); let read = 0, write = 0; queue[write++] = first.y * width + first.x; seen[queue[0]] = 1;
  while (read < write) { const n = queue[read++], x = n % width, y = Math.floor(n / width); mutation.set(layer, x, y, tile); for (const [xx, yy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (xx >= 0 && yy >= 0 && xx < width && yy < height) { const next = yy * width + xx; if (!seen[next] && sameTile(draftTile(draft, layer, xx, yy), target)) { seen[next] = 1; queue[write++] = next; } } }
 }
 return mutation.finish();
}
export function newMapDraft(family: MapDocument["family"], width: number, height: number): MapDraft { return { document: emptyMap(crypto.randomUUID(), family, width, height), bodies: {} }; }
