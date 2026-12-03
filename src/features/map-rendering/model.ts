/** Renderer-neutral read contract. No Phaser objects, camera or zoom are saved. */
export type MapArtwork = Readonly<{
  id: string;
  version: number;
  url: string;
  framePixels: 32 | 64 | 128;
  columns: number;
  rows: number;
}>;
export type MapTile = Readonly<{ artwork: string; frame: number; turn?: 0 | 1 | 2 | 3; mirrorX?: boolean; mirrorY?: boolean }>;
export type MapRenderLayer = Readonly<{ id: string; visible: boolean; opacity: number }>;
export type MapRenderObject = Readonly<{
  id: string; layer: string; tile: MapTile;
  x: number; y: number; width: number; height: number;
  /** Anchor is a fraction of the artwork rectangle, independent of its pixels. */
  anchorX: number; anchorY: number; turn: 0 | 1 | 2 | 3; mirrorX: boolean; mirrorY: boolean;
}>;
export interface MapRenderReader {
  readonly width: number;
  readonly height: number;
  readonly revision: string;
  readonly artwork: readonly MapArtwork[];
  readonly layers: readonly MapRenderLayer[];
  readonly objects: readonly MapRenderObject[];
  tileAt(layer: string, x: number, y: number): MapTile | null;
}
export type MapPoint = Readonly<{ x: number; y: number }>;
export type MapPointer = Readonly<{ phase: "down" | "move" | "up" | "cancel"; point: MapPoint; buttons: number; pointerType: string }>;
export type MapCamera = Readonly<{ x: number; y: number; zoom: number }>;
export type MapSurfaceStats = Readonly<{
  backend: "WebGL" | "Canvas";
  backendVersion: string; maxTextureEdge: number | null;
  activeChunks: number; activeTiles: number; activeObjects: number;
  textures: number; estimatedTextureBytes: number; overview: boolean;
  camera: MapCamera; frames: number; lastFrameMs: number;
}>;
export interface MapSurface {
  replace(reader: MapRenderReader): Promise<void>;
  fit(): void;
  center(point?: MapPoint): void;
  zoom(factor: number): void;
  grid(visible: boolean): void;
  highlight(cells: readonly number[] | null): void;
  stats(): MapSurfaceStats;
  canvas(): HTMLCanvasElement;
  dispose(): Promise<void>;
}
export const MAP_RENDER_LIMITS = Object.freeze({ mapEdge: 1024, layers: 8, objects: 4096, chunkCells: 32, retainedChunks: 48, detailCells: 24000, overviewEdge: 1024, textureBytes: 64 * 1024 * 1024 });
