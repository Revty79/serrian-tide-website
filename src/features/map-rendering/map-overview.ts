import type { MapChunk, MapTileValue } from "./map-document";

/** One representative tile and actual visual coverage per immutable 32-cell
 * chunk. Overview pixels are a navigation aid; detail always uses real cells. */
export type MapChunkOverview = { tile: MapTileValue | null; coverage: number; artwork?: string[] };
export function chunkOverview(body: MapChunk): MapChunkOverview {
  let longest = 0, tile: MapTileValue | null = null, painted = 0;
  for (const [, count, value] of body.runs) {
    painted += count;
    if (count > longest) { tile = value; longest = count; }
  }
  return { tile, coverage: painted / 1024 };
}
