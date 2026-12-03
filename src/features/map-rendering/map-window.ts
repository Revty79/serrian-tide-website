import { z } from "zod";
import { MAP_LIMITS, type MapDocument } from "./map-document";

export const MAP_WINDOW_CHUNKS = 16;
const coordinate = z.number().int().min(0).max(1023);
export const mapChunkWindow = z.object({
  x: coordinate,
  y: coordinate,
  across: z.number().int().min(1).max(MAP_WINDOW_CHUNKS),
  down: z.number().int().min(1).max(MAP_WINDOW_CHUNKS),
}).strict().refine(window => window.across * window.down <= MAP_WINDOW_CHUNKS, "Load at most 16 chunk positions at once.");

export type MapChunkWindow = z.infer<typeof mapChunkWindow>;

/** Look up the requested grid positions directly. Each can contain at most
 * eight immutable 256 KiB CAS bodies, within the legacy 32 MiB byte bound. */
export function windowChunkReferences(document: MapDocument, window: MapChunkWindow) {
  const endX = window.x + window.across, endY = window.y + window.down;
  if (endX > Math.ceil(document.width / MAP_LIMITS.chunkEdge) || endY > Math.ceil(document.height / MAP_LIMITS.chunkEdge)) {
    throw new Error("The requested map area lies outside the saved map.");
  }
  const entries: [string, string][] = [];
  for (const layer of document.layers) {
    for (let y = window.y; y < endY; y++) {
      for (let x = window.x; x < endX; x++) {
        const key = `${layer.id}:${x}:${y}`;
        const hash = document.chunks[key];
        if (hash) entries.push([key, hash]);
      }
    }
  }
  return Object.fromEntries(entries);
}
