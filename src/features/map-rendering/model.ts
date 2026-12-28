import type {GeographicBounds, MapGeographicFeature} from "./map-geography";
import type { GeographicPresentation } from "./geographic-presentation";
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
export type MapRenderLayer = Readonly<{ id: string; visible: boolean; opacity: number; background?: MapTile | null }>;
export type MapRenderObject = Readonly<{
  id: string; layer: string; tile: MapTile;
  x: number; y: number; width: number; height: number;
  /** Anchor is a fraction of the artwork rectangle, independent of its pixels. */
  anchorX: number; anchorY: number; turn: 0 | 1 | 2 | 3; mirrorX: boolean; mirrorY: boolean;
}>;
/** Texture transforms act about its centre inside the logical footprint;
 * the object's quarter turn alone rotates that footprint about its anchor. */
export function objectDrawing(object:MapRenderObject){
 const dx=(.5-object.anchorX)*object.width,dy=(.5-object.anchorY)*object.height;
 const [x,y]=object.turn===1?[-dy,dx]:object.turn===2?[-dx,-dy]:object.turn===3?[dy,-dx]:[dx,dy];
 const inner=object.tile.turn??0,reflected=object.mirrorX!==object.mirrorY;
 return {x:object.x+x,y:object.y+y,width:inner%2?object.height:object.width,height:inner%2?object.width:object.height,turn:((object.turn+(reflected?-inner:inner)+4)%4) as 0|1|2|3,mirrorX:object.mirrorX!==!!object.tile.mirrorX,mirrorY:object.mirrorY!==!!object.tile.mirrorY};
}
export interface MapRenderReader {
  readonly width: number;
  readonly height: number;
  readonly wrapEastWest?: boolean;
  readonly cartographic?: boolean;
  readonly geographicPresentation?: GeographicPresentation;
  readonly hideGeographicBoundaries?: boolean;
  readonly sky?: boolean;
  readonly revision: string;
  readonly images?: readonly (import("./map-images").ImagePlane & {source:{width:number;height:number};url:string})[];
  readonly information?:(area:{x0:number;y0:number;x1:number;y1:number})=>Iterable<{x:number;y:number;color:number}>;
  readonly grid?:import("./map-grid").MapGrid;
  readonly paper?:string;
  readonly artwork: readonly MapArtwork[];
  readonly layers: readonly MapRenderLayer[];
  readonly objects: readonly MapRenderObject[];
  readonly geography?:readonly MapGeographicFeature[];
  readonly terrainOutlinePoints?: readonly MapPoint[];
  readonly hideOutlineHandles?: boolean;
  readonly planOverview?: boolean;
  readonly floorPlanBounds?: GeographicBounds;
  readonly networkOverview?: boolean;
  planConnectedCells?(layer: string, area: {x0:number;y0:number;x1:number;y1:number}, networks?:boolean): Iterable<{x:number;y:number;tile:MapTile}>;
  planPortalTile?(layer:string,x:number,y:number): MapTile | undefined;
  planUnderlayAt?(layer:string,x:number,y:number): MapTile | undefined;
  /** Exact rectangles made from the saved chunk runs, in logical cells. */
  readonly overviewChunks?: Readonly<Record<string,string>>;
  readonly overviewBodies?: ReadonlySet<string>;
  overviewSpans?(layer: string, area?: {x0:number;y0:number;x1:number;y1:number}): Iterable<MapOverviewSpan>;
  tileAt(layer: string, x: number, y: number): MapTile | null;
}
export type MapOverviewSpan = Readonly<{ x: number; y: number; width: number; height: number; tile: MapTile | null; opacity?: number; clear?: boolean }>;
export type MapPoint = Readonly<{ x: number; y: number }>;
export type MapPointer = Readonly<{ phase: "down" | "move" | "up" | "cancel"; point: MapPoint; precise?:MapPoint; projected?:MapPoint; shiftKey?:boolean; buttons: number; pointerType: string }>;
export type MapCamera = Readonly<{ x: number; y: number; zoom: number }>;
export type MapSurfaceStats = Readonly<{
  backend: "WebGL" | "Canvas";
  backendVersion: string; maxTextureEdge: number | null;
  activeChunks: number; activeTiles: number; activeObjects: number;
  declutteredLabels?:number;
  textures: number; estimatedTextureBytes: number; overview: boolean;
  needsDetailBodies: boolean;
  camera: MapCamera; frames: number; lastFrameMs: number;
}>;
export interface MapSurface {
  brushPreview?(tip:import("./map-brush").BrushTip|null):void;
  preview?(object:MapRenderObject|null,invalid?:boolean):void;
  previewTerrainOutline?(points: readonly MapPoint[] | null): void;
  replace(reader: MapRenderReader): Promise<void>;
  fit(area?: GeographicBounds): void;
  center(point?: MapPoint): void;
  zoom(factor: number): void;
  grid(visible: boolean): void;
  highlight(cells: readonly number[] | null): void;
  stats(): MapSurfaceStats;
  canvas(): HTMLCanvasElement;
  overviewImage?(): string | null;
  dispose(): Promise<void>;
}
export const MAP_RENDER_LIMITS = Object.freeze({ mapEdge: 32768, layers: 8, objects: 4096, chunkCells: 32, retainedChunks: 48, detailCells: 24000, overviewEdge: 1024, textureBytes: 64 * 1024 * 1024 });
export const PLAN_DETAIL_PIXELS = 8;
