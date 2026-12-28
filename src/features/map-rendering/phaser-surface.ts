import {brushRows,type BrushTip} from "./map-brush";
import type PhaserTypes from "phaser";
import {structureBounds} from "./map-structures";
import {featureBounds,terrainOutline,type GeographicBounds} from "./map-geography";
import {floorPlanWallArtwork} from "./floor-plan-walls";
import {gridSegments} from "./map-grid";
import {MapImageResources} from "./map-image-resources";
import { drawMapOverview } from "./draw-map-overview";
import { installMapInput } from "./map-input";
import { MAP_RENDER_LIMITS as LIMIT, PLAN_DETAIL_PIXELS, objectDrawing, type MapArtwork, type MapCamera, type MapPoint, type MapPointer, type MapRenderReader, type MapSurface } from "./model";

export type SurfaceOptions = {
  signal?: AbortSignal;
  backend?: "auto" | "canvas";
  cellPixels?: number;
  onPointer?: (event: MapPointer) => void;
  onCamera?: (camera: MapCamera) => void;
  onError?: (error: Error) => void;
};
type Chunk = { map: PhaserTypes.Tilemaps.Tilemap; layer: PhaserTypes.Tilemaps.TilemapLayer; underlay?:PhaserTypes.Tilemaps.TilemapLayer; used: number };
type LoadedArt = { definition: MapArtwork; key: string; image: HTMLImageElement };
const abortError = () => new DOMException("Map surface initialization cancelled", "AbortError");
const VIEW_TEXTURE_KEY = "map-overview-view";
const VIEW_TEXTURE_EDGE = 1536;
const covers = (area: GeographicBounds, box: GeographicBounds) =>
  area.x0 <= box.x0 && area.y0 <= box.y0 && area.x1 >= box.x1 && area.y1 >= box.y1;

/** The runtime is imported only after a real browser element has mounted.
 * Persisted models and server modules never depend on this module's runtime. */
export async function createMapSurface(parent: HTMLElement, initial: MapRenderReader, options: SurfaceOptions = {}): Promise<MapSurface> {
  if (typeof window === "undefined") throw Error("Map surfaces require a browser");
  if (options.signal?.aborted) throw abortError();
  const { default: Phaser } = await import("phaser");
  if (options.signal?.aborted) throw abortError();
  const cell = options.cellPixels ?? 64;
  if (!Number.isInteger(cell) || cell < 16 || cell > 128) throw Error("Unsupported display cell size");
  let reader = initial, closed = false, loaded = false, generation = 0;
  let overviewUrl: string | null = null;
  let overview: PhaserTypes.GameObjects.Image | undefined, overviewTexture: PhaserTypes.Textures.CanvasTexture | undefined;
  let overviewView: { image: PhaserTypes.GameObjects.Image; area: GeographicBounds; zoom: number; bytes: number } | undefined;
  let viewTimer: number | undefined, viewSequence = 0;
  let lines: PhaserTypes.GameObjects.Graphics, showGrid = false, overviewMode = false;
  let geographicLines:PhaserTypes.GameObjects.Graphics,placementLines:PhaserTypes.GameObjects.Graphics;
  let outlineLines: PhaserTypes.GameObjects.Graphics | undefined;
  let outlinePreview: readonly MapPoint[] | null = null;
  let placement:{object:import("./model").MapRenderObject;invalid:boolean}|null=null;
  const placementSprites:PhaserTypes.GameObjects.Image[]=[];
  const geographicDecorations=new Map<string,PhaserTypes.GameObjects.Text|PhaserTypes.GameObjects.Image>();
  let decorationBytes=0,declutteredLabels=0;
  let wrappedOverviews:PhaserTypes.GameObjects.Image[]=[];
  let highlights: PhaserTypes.GameObjects.Graphics, selectedCells = new Set<number>();
  let selectedBounds:{x0:number;y0:number;x1:number;y1:number}|undefined;
  let frames = 0, lastFrameMs = 0, textureBytes = 0, activeTiles = 0;
  let cameraSignature = "", chunkRevision = "", overviewKey = "", wrappedViewClip = "";
  const artwork = new Map<string, LoadedArt>(), chunks = new Map<string, Chunk>();
  const sprites = new Map<string, PhaserTypes.GameObjects.Image>();
  const events = new AbortController();
  let input: ReturnType<typeof installMapInput> | undefined;
  let disposePromise: Promise<void> | undefined;
  let replaceQueue = Promise.resolve();
  let readyResolve: () => void, readyReject: (reason: unknown) => void;
  const ready = new Promise<void>((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
  const camera = () => scene.cameras.main;
  const cameraState = (): MapCamera => ({ x: (camera().scrollX + camera().width / 2) / cell, y: (camera().scrollY + camera().height / 2) / cell, zoom: camera().zoom });
  const removeChunk=(chunk:Chunk)=>{chunk.underlay?.destroy();chunk.layer.destroy();chunk.map.destroy();};
  const clearChunks = () => { for (const chunk of chunks.values()) removeChunk(chunk); chunks.clear(); activeTiles = 0; };
  const clearSprites = () => { for (const sprite of sprites.values()) sprite.destroy(); sprites.clear(); };
  let fitted=true;
  let brushTip:BrushTip|null=null, hover:{x:number;y:number}|undefined;
  let tipLines:PhaserTypes.GameObjects.Graphics, border:PhaserTypes.GameObjects.Graphics;
  function drawBoundary(){
    const cam=camera(), pad=1/cam.zoom;
    const left=reader.wrapEastWest?cam.scrollX+cam.width/2-reader.width*cell/2:0;
    const right=left+reader.width*cell,bottom=reader.height*cell;
    const x0=cam.scrollX+cam.width*(1-pad)/2,y0=cam.scrollY+cam.height*(1-pad)/2;
    const x1=x0+cam.width*pad,y1=y0+cam.height*pad;
    border.clear().setDepth(10005).fillStyle(0x030712,.7);
    function shade(x:number,y:number,r:number,b:number){
      if(r>x&&b>y)border.fillRect(x,y,r-x,b-y);
    }
    shade(x0,y0,x1,Math.min(0,y1));
    shade(x0,Math.max(bottom,y0),x1,y1);
    shade(x0,Math.max(0,y0),Math.min(left,x1),Math.min(bottom,y1));
    shade(Math.max(right,x0),Math.max(0,y0),x1,Math.min(bottom,y1));
    border.lineStyle(1.5*pad,0xb2d5e9,.8)
      .strokeRect(left-pad,-pad,reader.width*cell+2*pad,reader.height*cell+2*pad);
  }
  function drawBrush(){
    tipLines.clear();
    if(!brushTip||!hover)return;
    const cam=camera();
    cam.preRender();
    const world=cam.getWorldPoint(hover.x,hover.y);
    const x=Math.floor(world.x/cell),y=Math.floor(world.y/cell);
    if(y<0||y>=reader.height||(!reader.wrapEastWest&&(x<0||x>=reader.width)))return;
    const {size,shape,erase}=brushTip;
    const tint=erase?0xff887d:0xffdf7f;
    const pen=1/cam.zoom;
    const rows:{y:number;l:number;r:number}[]=[];
    brushRows(reader,{x,y},size,shape,(y,l,r)=>rows.push({y,l,r:r+1}));
    tipLines.setDepth(10006).fillStyle(tint,.3).lineStyle(pen,tint,1);
    for(const shift of reader.wrapEastWest?[-reader.width,0,reader.width]:[0]){
      for(let i=0;i<rows.length;i++){
        const {y,l,r}=rows[i],left=(l+shift)*cell,right=(r+shift)*cell,top=y*cell;
        tipLines.fillRect(left,top,right-left,cell);
        tipLines.lineBetween(left,top,left,top+cell);
        tipLines.lineBetween(right,top,right,top+cell);
        for(const dy of [-1,1]){
          const edge=dy===1?top+cell:top;
          const next=[rows[i+dy],rows[i+dy*2]].find(n=>n&&n.y===y+dy&&n.r>l&&n.l<r);
          if(!next)tipLines.lineBetween(left,edge,right,edge);
          else {
            if(next.l>l)tipLines.lineBetween(left,edge,(next.l+shift)*cell,edge);
            if(next.r<r)tipLines.lineBetween((next.r+shift)*cell,edge,right,edge);
          }
        }
      }
    }
  }
  const notify = (event: PointerEvent, phase: MapPointer["phase"]) => {
    const box = game.canvas.getBoundingClientRect();
    camera().preRender();
    const px=(event.clientX-box.left)*camera().width/box.width,py=(event.clientY-box.top)*camera().height/box.height;
    hover=phase==="cancel"||event.pointerType==="touch"&&phase==="up"?undefined:{x:px,y:py};
    drawBrush();
    const world = camera().getWorldPoint(px,py);
    const projected = { x: world.x / cell, y: world.y / cell };
    const precise = { x: reader.wrapEastWest ? ((projected.x % reader.width) + reader.width) % reader.width : projected.x, y: projected.y };
    options.onPointer?.({ phase, point: { x: Math.floor(precise.x), y: Math.floor(precise.y) }, precise, projected, shiftKey: event.shiftKey, buttons: event.buttons, pointerType: event.pointerType });
  };
  const fail = (error: unknown) => { if (!closed) options.onError?.(error instanceof Error ? error : Error("Map rendering failed")); };
  const bounds = () => { camera().preRender(); const view = camera().worldView; return { x0: Phaser.Math.Clamp(Math.floor(view.x / cell), reader.wrapEastWest?-reader.width:0, reader.width), y0: Phaser.Math.Clamp(Math.floor(view.y / cell), 0, reader.height), x1: Phaser.Math.Clamp(Math.ceil(view.right / cell), 0, reader.wrapEastWest?reader.width*2:reader.width), y1: Phaser.Math.Clamp(Math.ceil(view.bottom / cell), 0, reader.height) }; };
  const resources=new MapImageResources();
  const hasImages=(source:MapRenderReader)=>!!(source.images?.length||source.paper);
  const composedDetail = (source=reader) => source.planOverview || source.networkOverview || hasImages(source);
  const overviewUnit = () => Math.min(reader.cartographic ? 16 : composedDetail() ? 8 : 4, LIMIT.overviewEdge / Math.max(reader.width, reader.height));
  const minZoom = () => Math.max(.00001,Math.min(.01,Math.min(camera().width/(reader.width*cell),camera().height/(reader.height*cell))*.25));
  function clipWrappedView() {
    const cam = camera();
    // Keep one visible world period while panning across either copy of the seam.
    const margin = reader.wrapEastWest ? Math.max(0, (1 - reader.width * cell * cam.zoom / cam.width) * 50) : 0;
    const clip = margin > 0 ? `inset(0 ${margin}%)` : "";
    if (wrappedViewClip !== clip) {
      game.canvas.style.clipPath = clip;
      wrappedViewClip = clip;
    }
  }
  function fit(area?:GeographicBounds) {
    const cam=camera();
    fitted=!area;
    const frame=area??{x0:0,y0:0,x1:reader.width,y1:reader.height};
    const padding=area?4:0;
    const width=(frame.x1-frame.x0+padding)*cell;
    const height=(frame.y1-frame.y0+padding)*cell;
    cam.setZoom(Math.max(minZoom(),Math.min(4,Math.min(cam.width/width,cam.height/height)*.94)));
    cam.centerOn((frame.x0+frame.x1)*cell/2,(frame.y0+frame.y1)*cell/2);
  }
  function zoom(factor: number, at?: { x: number; y: number }) {
    fitted=false;
    const cam = camera(); cam.preRender(); const before = at && cam.getWorldPoint(at.x, at.y);
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * factor, minZoom(), 8));
    if (at && before) { cam.preRender(); const after = cam.getWorldPoint(at.x, at.y); cam.scrollX += before.x - after.x; cam.scrollY += before.y - after.y; }
  }
  async function loadArtwork() {
    const wanted = new Set(reader.artwork.map(art => art.id));
    for (const [id, art] of artwork) if (!wanted.has(id) || !reader.artwork.some(a => a.id === id && a.version === art.definition.version && a.url === art.definition.url)) { scene.textures.remove(art.key); artwork.delete(id); }
    textureBytes = 0;
    for (const art of reader.artwork) {
      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(art.id) || !Number.isInteger(art.version) || art.version < 1 || ![32, 64, 128].includes(art.framePixels) || !Number.isInteger(art.columns) || !Number.isInteger(art.rows) || art.columns < 1 || art.rows < 1 || art.columns > 64 || art.rows > 64) throw Error("Unsupported artwork manifest");
      const url = new URL(art.url, window.location.href);
      if (url.origin !== location.origin || url.username || url.password || !["http:", "https:"].includes(url.protocol)) throw Error("Map artwork must use same-origin authorized delivery");
      textureBytes += art.columns * art.rows * art.framePixels ** 2 * 4;
      if (textureBytes + LIMIT.overviewEdge ** 2 * 4 > LIMIT.textureBytes) throw Error("Artwork exceeds the texture memory budget");
      if (game.renderer?.type === Phaser.WEBGL) {
        const gl = (game.renderer as PhaserTypes.Renderer.WebGL.WebGLRenderer).gl;
        if (Math.max(art.columns, art.rows) * art.framePixels > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw Error("Artwork exceeds this device's supported texture edge");
      }
      if (artwork.has(art.id)) continue;
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        const cancel = () => { image.src = ""; reject(abortError()); };
        events.signal.addEventListener("abort", cancel, { once: true });
        image.onload = () => { events.signal.removeEventListener("abort", cancel); resolve(); };
        image.onerror = () => { events.signal.removeEventListener("abort", cancel); reject(Error("Map artwork could not be loaded")); };
        image.src = url.href;
      });
      if (closed) throw abortError();
      if (image.naturalWidth !== art.columns * art.framePixels || image.naturalHeight !== art.rows * art.framePixels) throw Error("Artwork dimensions differ from their versioned manifest");
      const key = `map-art-${art.id}-${art.version}`;
      scene.textures.addSpriteSheet(key, image, { frameWidth: art.framePixels, frameHeight: art.framePixels });
      artwork.set(art.id, { definition: art, key, image });
    }
  }
  async function buildOverview(sequence: number, previous:MapRenderReader) {
    const canPatch=!!overviewTexture&&previous.width===reader.width&&previous.height===reader.height&&previous.cartographic===reader.cartographic&&previous.geographicPresentation===reader.geographicPresentation&&previous.wrapEastWest===reader.wrapEastWest&&JSON.stringify([previous.images,previous.paper,previous.artwork,previous.layers,previous.objects,previous.geography])===JSON.stringify([reader.images,reader.paper,reader.artwork,reader.layers,reader.objects,reader.geography])&&!!previous.overviewChunks&&!!reader.overviewChunks;
    const dirty=canPatch?[...new Set([...Object.keys(previous.overviewChunks!),...Object.keys(reader.overviewChunks!)])].filter(key=>{const a=previous.overviewChunks![key],b=reader.overviewChunks![key];return a!==b||previous.overviewBodies?.has(a)!==reader.overviewBodies?.has(b);}).map(key=>{const[,x,y]=key.split(":");return{x:Number(x)*32,y:Number(y)*32};}):null;
    if(dirty?.length===0)return;
    const unit = overviewUnit();
    const width = Math.ceil(reader.width * unit), height = Math.ceil(reader.height * unit);
    const nextKey = `map-overview-${sequence}`;
    const texture = scene.textures.createCanvas(nextKey, width, height);
    if (!texture) throw Error("Overview texture allocation failed");
    let completed = false;
    try {
      if (dirty && overviewTexture) texture.context.drawImage(overviewTexture.canvas, 0, 0);
      const area = { x0: 0, y0: 0, x1: reader.width, y1: reader.height };
      completed = await drawMapOverview(texture.context, reader, artwork, { images:resources.bitmaps,area, unit, dirty: dirty ?? undefined },
        () => !closed && sequence === generation);
      if (!completed || closed || sequence !== generation) return;
    } finally {
      if (!closed && (!completed || sequence !== generation)) scene.textures.remove(nextKey);
    }
    if (reader.cartographic||composedDetail()) texture.setFilter(reader.geographicPresentation === "illustrated" ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR);
    texture.refresh(); overview?.destroy();for(const copy of wrappedOverviews)copy.destroy();wrappedOverviews=[]; if (overviewKey) scene.textures.remove(overviewKey);
    overviewKey = nextKey; overviewTexture = texture;overviewUrl=null;
    overview = scene.add.image(0, 0, nextKey).setOrigin(0).setDisplaySize(reader.width * cell, reader.height * cell).setDepth(-1000);
    if(reader.wrapEastWest)wrappedOverviews=[-1,1].map(offset=>scene.add.image(offset*reader.width*cell,0,nextKey).setOrigin(0).setDisplaySize(reader.width*cell,reader.height*cell).setDepth(-1000));
    cameraSignature = "";
  }
  function discardOverviewView() {
    window.clearTimeout(viewTimer);
    viewSequence++;
    if (!overviewView) return;
    overviewView.image.destroy();
    scene.textures.remove(VIEW_TEXTURE_KEY);
    overviewView = undefined;
  }
  function showOverviewView() {
    overview?.setVisible(false);
    for (const copy of wrappedOverviews) copy.setVisible(false);
    overviewView?.image.setVisible(true);
  }
  function refreshOverviewView() {
    const box = bounds(), zoom = camera().zoom;
    const eligible = overviewMode && (reader.cartographic||composedDetail()) && !!overviewTexture && !!reader.overviewSpans
      && zoom * cell > overviewUnit() * 1.1 && box.x1 > box.x0 && box.y1 > box.y0;
    if (eligible && overviewView?.zoom === zoom && covers(overviewView.area, box)) {
      showOverviewView();
      return;
    }
    discardOverviewView();
    if (!eligible) return;
    const padX = Math.ceil((box.x1 - box.x0) / 6), padY = Math.ceil((box.y1 - box.y0) / 6);
    const area = {
      x0: Math.max(reader.wrapEastWest ? -reader.width : 0, box.x0 - padX),
      y0: Math.max(0, box.y0 - padY),
      x1: Math.min(reader.wrapEastWest ? reader.width * 2 : reader.width, box.x1 + padX),
      y1: Math.min(reader.height, box.y1 + padY),
    };
    const sequence = viewSequence, source = reader;
    const isCurrent = () => !closed && sequence === viewSequence && source === reader && overviewMode
      && camera().zoom === zoom && covers(area, bounds());
    // Keep navigation responsive. A settled camera gets a new raster drawn from
    // the underlying geometry and tile spans at its current viewing scale.
    viewTimer = window.setTimeout(() => {
      if (!isCurrent()) return;
      void buildOverviewView(source, area, zoom, isCurrent).catch(fail);
    }, 120);
  }
  async function buildOverviewView(source: MapRenderReader, area: GeographicBounds, zoom: number, isCurrent: () => boolean) {
    const wide = area.x1 - area.x0, high = area.y1 - area.y0;
    const unit = Math.min(zoom * cell, VIEW_TEXTURE_EDGE / Math.max(wide, high));
    if (unit <= overviewUnit() * 1.1) return;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(wide * unit);
    canvas.height = Math.ceil(high * unit);
    const bytes = canvas.width * canvas.height * 4;
    const fits = () => textureBytes + decorationBytes + LIMIT.overviewEdge ** 2 * 4 + bytes <= LIMIT.textureBytes;
    if (!fits()) return;
    const context = canvas.getContext("2d");
    const planDetail = composedDetail(source) && unit >= PLAN_DETAIL_PIXELS;
    if (!context || !await drawMapOverview(context, source, artwork, { images:resources.bitmaps,area, unit, planDetail }, isCurrent) || !isCurrent() || !fits()) return;
    const texture = scene.textures.addCanvas(VIEW_TEXTURE_KEY, canvas);
    if (!texture) return;
    texture.setFilter(source.geographicPresentation === "illustrated"||composedDetail()&&zoom*cell>=11 ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR);
    const image = scene.add.image(area.x0 * cell, area.y0 * cell, VIEW_TEXTURE_KEY).setOrigin(0)
      .setDisplaySize(canvas.width / unit * cell, canvas.height / unit * cell).setDepth(-1000);
    overviewView = { image, area, zoom, bytes };
    showOverviewView();
  }
  function needsOverview(box: ReturnType<typeof bounds>) {
    if(hasImages(reader))return true;
    if ((box.x1 - box.x0) * (box.y1 - box.y0) > LIMIT.detailCells) return true;
    if (composedDetail() && reader.overviewSpans) {
      if (reader.width * reader.height <= LIMIT.detailCells || camera().zoom * cell < 11) return true;
      // Apply a translucent layer's opacity after its overlapping surfaces and
      // objects have been composited together.
      if (reader.layers.some(layer => layer.visible && layer.opacity > 0 && layer.opacity < 1)) return true;
    }
    const size = LIMIT.chunkCells;
    const columns = Math.ceil(box.x1 / size) - Math.floor(box.x0 / size);
    const rows = Math.ceil(box.y1 / size) - Math.floor(box.y0 / size);
    if(reader.layers.filter(layer => layer.visible).length * artwork.size * columns * rows > LIMIT.retainedChunks)return true;
    if (reader.geographicPresentation === "illustrated" && !showGrid && camera().zoom * cell < 6 && reader.overviewSpans) return true;
    // Draw the continuous geometry at ordinary geographic viewing scales
    // only when every saved paint body in this small view is available.
    return !!reader.cartographic&&!showGrid&&camera().zoom*cell<=overviewUnit()*2
      &&Object.values(reader.overviewChunks??{}).every(hash=>reader.overviewBodies?.has(hash));
  }
  function refreshDetail() {
    const box = bounds();
    overviewMode = needsOverview(box);
    overview?.setVisible(overviewMode);for(const copy of wrappedOverviews)copy.setVisible(overviewMode);
    if (overviewMode) { clearChunks(); clearSprites(); return; }
    const wanted = new Set<string>(), size = LIMIT.chunkCells;
    for (const [index, layer] of reader.layers.entries()) {
      if (!layer.visible) continue;
      const depth = index * 2;
      for (let cy = Math.floor(box.y0 / size); cy < Math.ceil(box.y1 / size); cy++) for (let cx = Math.floor(box.x0 / size); cx < Math.ceil(box.x1 / size); cx++) {
        for (const art of artwork.values()) {
          const key = `${layer.id}:${cx}:${cy}:${art.key}`;
          wanted.add(key); const existing = chunks.get(key);
          if (existing) { existing.used = frames; existing.layer.setVisible(true).setDepth(depth).setAlpha(layer.opacity);existing.underlay?.setVisible(true).setDepth(depth-.25).setAlpha(layer.opacity);continue; }
          const map = scene.make.tilemap({ tileWidth: art.definition.framePixels, tileHeight: art.definition.framePixels, width: size, height: size });
          const tileset = map.addTilesetImage(art.key, art.key, art.definition.framePixels, art.definition.framePixels, 0, 0);
          if (!tileset) { map.destroy(); throw Error("Unable to initialize map tileset"); }
          const tileLayer = map.createBlankLayer(key, tileset, cx * size * cell, cy * size * cell, size, size)!;
          tileLayer.setScale(cell / art.definition.framePixels).setDepth(depth).setAlpha(layer.opacity).setCullPadding(1, 1);
          let underlay:Chunk["underlay"];
          for (let y = 0; y < size && cy * size + y < reader.height; y++) for (let x = 0; x < size && (reader.wrapEastWest || cx * size + x < reader.width); x++) {
            const column=cx*size+x,row=cy*size+y;
            const beneath=reader.planOverview&&reader.planUnderlayAt?.(layer.id,column,row);
            if(beneath&&beneath.artwork===art.definition.id){
              if(!underlay){
                underlay=map.createBlankLayer(`${key}:floor`,tileset,cx*size*cell,cy*size*cell,size,size)!;
                underlay.setScale(cell/art.definition.framePixels).setDepth(depth-.25).setAlpha(layer.opacity).setCullPadding(1,1);
              }
              const floor=underlay.putTileAt(beneath.frame,x,y,false);
              if(floor){floor.rotation=(beneath.turn??0)*Math.PI/2;floor.flipX=!!beneath.mirrorX;floor.flipY=!!beneath.mirrorY;}
            }
            const tile = reader.tileAt(layer.id, column, row);
            if (!tile || tile.artwork !== art.definition.id) continue;
            const placed = tileLayer.putTileAt(tile.frame, x, y, false);
            if (placed) { placed.rotation = (tile.turn ?? 0) * Math.PI / 2; placed.flipX = tile.mirrorX ?? false; placed.flipY = tile.mirrorY ?? false; }
          }
          chunks.set(key, { map, layer: tileLayer, underlay, used: frames });
        }
      }
    }
    for (const [key, chunk] of chunks) if (!wanted.has(key)){chunk.layer.setVisible(false);chunk.underlay?.setVisible(false);}
    const unused = [...chunks.entries()].filter(([key]) => !wanted.has(key)).sort((a, b) => a[1].used - b[1].used);
    let tileLayers=chunks.size+[...chunks.values()].filter(chunk=>chunk.underlay).length;
    while (tileLayers > LIMIT.retainedChunks && unused.length) { const [key, chunk] = unused.shift()!; tileLayers-=chunk.underlay?2:1;removeChunk(chunk);chunks.delete(key); }
    // Visible detail is bounded as well as retained off-camera chunks.
    if (tileLayers > LIMIT.retainedChunks) { clearChunks(); clearSprites(); overviewMode = true; overview?.setVisible(true);for(const copy of wrappedOverviews)copy.setVisible(true); return; }
    activeTiles = wanted.size * size ** 2;
    const visibleObjects = new Set<string>();
    for (const original of reader.objects) for(const offset of reader.wrapEastWest?[-reader.width,0,reader.width]:[0]){
      const object={...original,id:`${original.id}:${offset}`,x:original.x+offset};
      const index = reader.layers.findIndex(layer => layer.id === object.layer && layer.visible);
      const radius = Math.max(object.width, object.height);
      if (index < 0 || object.x + radius < box.x0 || object.x - radius > box.x1 || object.y + radius < box.y0 || object.y - radius > box.y1) continue;
      const art = artwork.get(object.tile.artwork); if (!art) continue;
      visibleObjects.add(object.id);
      const sprite = sprites.get(object.id) ?? scene.add.image(0, 0, art.key, object.tile.frame);
      const pose=objectDrawing(object);
      sprite.setTexture(art.key, object.tile.frame).setPosition(pose.x * cell, pose.y * cell).setOrigin(.5,.5).setDisplaySize(pose.width * cell, pose.height * cell).setRotation(pose.turn * Math.PI / 2).setFlip(pose.mirrorX, pose.mirrorY).setDepth(index * 2 + 1).setAlpha(reader.layers[index].opacity);
      sprites.set(object.id, sprite);
    }
    for (const [id, sprite] of sprites) if (!visibleObjects.has(id)) { sprite.destroy(); sprites.delete(id); }
  }
  function renderGrid() {
    const zoom = camera().zoom;
    const screenCell = zoom * cell;
    lines.clear();
    if(showGrid&&reader.grid){
      const g=reader.grid;
      lines.lineStyle(g.thickness/zoom,Number.parseInt(g.color.slice(1),16),g.opacity).setDepth(10000);
      gridSegments(g,bounds(),screenCell,(x,y,a,b)=>lines.lineBetween(x*cell,y*cell,a*cell,b*cell));
      return;
    }
    if (!showGrid || overviewMode&&!composedDetail() || screenCell < 10) return;
    const b = bounds();if((b.x1-b.x0)*(b.y1-b.y0)>LIMIT.detailCells)return;
    // Keep floor materials and small furnishings readable when the whole plan
    // is framed. Close-up drawing retains the full-contrast grid.
    const opacity = 0.32 * Math.min(1, Math.max(0, (screenCell - 10) / 30));
    lines.lineStyle(1 / zoom, 0xe9dfbd, opacity).setDepth(10000);
    for (let x = b.x0; x <= b.x1; x++) lines.lineBetween(x * cell, b.y0 * cell, x * cell, b.y1 * cell);
    for (let y = b.y0; y <= b.y1; y++) lines.lineBetween(b.x0 * cell, y * cell, b.x1 * cell, y * cell);
  }
  function renderHighlights(){
    highlights.clear();
    if(reader.information&&camera().zoom*cell>=6){
      highlights.setDepth(10001);
      const b=bounds();
      if((b.x1-b.x0)*(b.y1-b.y0)<=LIMIT.detailCells)for(const p of reader.information(b))
        highlights.fillStyle(p.color,.54).fillRect(p.x*cell,p.y*cell,cell,cell);
    }
    if(!selectedCells.size)return;highlights.setDepth(10001).fillStyle(0xb8a6ff,0.28).lineStyle(1/camera().zoom,0xe4dfff,0.7);
    if(overviewMode){if(selectedBounds){const{x0,y0,x1,y1}=selectedBounds;highlights.strokeRect(x0*cell,y0*cell,(x1-x0+1)*cell,(y1-y0+1)*cell);}return;}
    const b=bounds();for(let y=b.y0;y<b.y1;y++)for(let x=b.x0;x<b.x1;x++)if(selectedCells.has(y*reader.width+((x%reader.width)+reader.width)%reader.width))highlights.fillRect(x*cell,y*cell,cell,cell);
  }
  function renderGeography(){
    geographicLines.clear().setDepth(9000);decorationBytes=0;declutteredLabels=0;let allocatedLabelBytes=[...geographicDecorations.values()].reduce((n,item)=>n+(item instanceof Phaser.GameObjects.Text?item.width*item.height*4:0),0);const occupied:{x:number;y:number;width:number;height:number}[]=[],wanted=new Set<string>(),box=bounds(),zoom=camera().zoom;
    function showName(key:string,name:string,position:MapPoint,size:number,color:string,alpha:number){
      if(!name.trim())return;
      const existing=geographicDecorations.get(key);
      const prior=existing instanceof Phaser.GameObjects.Text?existing:undefined;
      const signature=JSON.stringify([name,size,color]),estimate=name.length*(size+8)*(size*2+8)*4;
      const oldBytes=prior?prior.width*prior.height*4:0;
      if(occupied.length>=64||textureBytes+LIMIT.overviewEdge**2*4+(overviewView?.bytes??0)+Math.max(decorationBytes,allocatedLabelBytes-oldBytes)+estimate>LIMIT.textureBytes){declutteredLabels++;return;}
      if(existing&&!prior){existing.destroy();geographicDecorations.delete(key);}
      const text=prior??scene.add.text(0,0,"");
      if(text.getData("signature")!==signature){text.setText(name).setStyle({fontFamily:"Georgia, serif",fontSize:`${size}px`,color,stroke:"#171b16",strokeThickness:3});text.setData("signature",signature);allocatedLabelBytes+=text.width*text.height*4-oldBytes;}
      const rect={x:(position.x-camera().worldView.x)*zoom-text.width/2,y:(position.y-camera().worldView.y)*zoom-text.height/2,width:text.width,height:text.height};
      if(occupied.some(r=>rect.x<r.x+r.width+6&&rect.x+rect.width+6>r.x&&rect.y<r.y+r.height+4&&rect.y+rect.height+4>r.y)){
        if(!prior){allocatedLabelBytes-=text.width*text.height*4;text.destroy();}declutteredLabels++;return;
      }
      occupied.push(rect);decorationBytes+=Math.max(estimate,text.width*text.height*4);
      text.setScale(1/zoom).setPosition(position.x,position.y).setOrigin(.5).setDepth(9002).setAlpha(alpha);
      wanted.add(key);geographicDecorations.set(key,text);
    }
    for(const feature of reader.geography??[]){
      const layer=reader.layers.find(l=>l.id===feature.layer);if(!feature.visible||!layer?.visible||zoom<feature.minZoom||zoom>feature.maxZoom)continue;
      if(feature.kind==="terrain"||feature.kind==="route")continue;
      for(const offset of reader.wrapEastWest?[-reader.width,0,reader.width]:[0]){
        const b=featureBounds(feature),pad=100/(zoom*cell);if(b.x1+offset<box.x0-pad||b.x0+offset>box.x1+pad||b.y1<box.y0-pad||b.y0>box.y1+pad)continue;
        const key=`${feature.id}:${offset}`;
        if(feature.kind==="boundary"){
          if (reader.hideGeographicBoundaries && feature.classification !== "Editing protection" && feature.classification !== "Object selection") continue;
          const weight = reader.geographicPresentation === "political" ? 1.55 : 1;
          geographicLines.lineStyle(feature.width*weight/zoom,parseInt(feature.color.slice(1),16),layer.opacity);geographicLines.beginPath();terrainOutline(feature,reader.sky&&feature.classification!=="Connected map").forEach((p,n)=>{if(n)geographicLines.lineTo((p.x+offset)*cell,p.y*cell);else geographicLines.moveTo((p.x+offset)*cell,p.y*cell);});if(feature.closed)geographicLines.closePath();geographicLines.strokePath();
          if(feature.showName)showName(`${key}:name`,feature.name,{x:((b.x0+b.x1)/2+offset)*cell,y:b.y0*cell-12/zoom},15,feature.color,layer.opacity);
        }else{
          const point={x:(feature.point.x+offset)*cell,y:feature.point.y*cell};
          if(feature.kind==="label"){
            showName(key,feature.name,point,feature.size,feature.color,layer.opacity);
          }else{
            const art=artwork.get(feature.tile.artwork);if(!art)continue;
            let item=geographicDecorations.get(key);
            if(item&&!(item instanceof Phaser.GameObjects.Image)){item.destroy();item=undefined;}
            const image=item as PhaserTypes.GameObjects.Image|undefined??scene.add.image(0,0,art.key,feature.tile.frame);image.setTexture(art.key,feature.tile.frame).setDisplaySize(feature.size/zoom,feature.size/zoom).setRotation((feature.tile.turn??0)*Math.PI/2).setFlip(!!feature.tile.mirrorX,!!feature.tile.mirrorY);
            wanted.add(key);image.setPosition(point.x,point.y).setOrigin(.5).setDepth(9001).setAlpha(layer.opacity);geographicDecorations.set(key,image);
            if(feature.showName)showName(`${key}:name`,feature.name,{x:point.x,y:point.y+(feature.size/2+8)/zoom},15,"#e8e5f5",layer.opacity);
          }
        }
      }
    }
    for(const[key,item]of geographicDecorations)if(!wanted.has(key)){item.destroy();geographicDecorations.delete(key);}
  }
  function renderTerrainOutline() {
    outlineLines?.clear();
    const points = outlinePreview ?? reader.terrainOutlinePoints;
    if (!points?.length) return;
    const outline = outlineLines ??= scene.add.graphics().setDepth(10004);
    const zoom = camera().zoom;
    for (const offset of reader.wrapEastWest ? [-reader.width, 0, reader.width] : [0]) {
      if (points.length > 1) {
        outline.lineStyle(2 / zoom, 0xf2d27b, 1).beginPath();
        outline.moveTo((points[0].x + offset) * cell, points[0].y * cell);
        for (const point of points.slice(1)) outline.lineTo((point.x + offset) * cell, point.y * cell);
        if (points.length > 2) outline.closePath().fillStyle(0xf2d27b, .16).fillPath();
        outline.strokePath();
      }
      if (!reader.hideOutlineHandles) for (const point of points) {
        outline.fillStyle(0xf2d27b, 1).fillCircle((point.x + offset) * cell, point.y * cell, 6 / zoom);
        outline.fillStyle(0x171b16, 1).fillCircle((point.x + offset) * cell, point.y * cell, 3 / zoom);
      }
    }
  }
  function renderPlacement(){
    placementLines?.clear();for(const sprite of placementSprites)sprite.destroy();placementSprites.length=0;if(!placement||closed)return;
    const{object,invalid}=placement,art=artwork.get(object.tile.artwork);if(!art)return;const pose=objectDrawing(object),b=structureBounds(object);
    for(const offset of reader.wrapEastWest?[-reader.width,0,reader.width]:[0]){
      const sprite=scene.add.image((pose.x+offset)*cell,pose.y*cell,art.key,object.tile.frame).setOrigin(.5).setDisplaySize(pose.width*cell,pose.height*cell).setRotation(pose.turn*Math.PI/2).setFlip(pose.mirrorX,pose.mirrorY).setAlpha(.55).setDepth(10002);placementSprites.push(sprite);
      placementLines.setDepth(10003).lineStyle(2/camera().zoom,invalid?0xed775f:0xb6d77b,.95).strokeRect((b.x0+offset)*cell,b.y0*cell,(b.x1-b.x0)*cell,(b.y1-b.y0)*cell);
    }
  }
  async function replace(next: MapRenderReader): Promise<void> {
    if (closed) return Promise.resolve();
    if (![next.width, next.height].every(n => Number.isInteger(n) && n > 0 && n <= LIMIT.mapEdge) || next.layers.length < 1 || next.layers.length > LIMIT.layers || new Set(next.layers.map(layer => layer.id)).size !== next.layers.length || next.layers.some(layer => !Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1) || next.artwork.filter(art=>art.id!==floorPlanWallArtwork.id).length > 16 || new Set(next.artwork.map(art => art.id)).size !== next.artwork.length || next.objects.length > LIMIT.objects) throw Error("Map exceeds the renderer resource bounds");
    resources.cancel();
    const sequence = ++generation;
    replaceQueue = replaceQueue.catch(() => {}).then(async () => {
      if (closed || sequence !== generation) return;
      discardOverviewView();
      const previous=reader;reader = next;
      if(loaded&&(previous.width!==next.width||previous.height!==next.height))fit();
      placement=null;renderPlacement();
      if (previous.terrainOutlinePoints !== next.terrainOutlinePoints || previous.hideOutlineHandles !== next.hideOutlineHandles) { outlinePreview = null; renderTerrainOutline(); }
      clearChunks(); clearSprites(); await loadArtwork();
      if (closed || sequence !== generation) return;
      textureBytes+=await resources.load(next,Math.min(36*1024**2,LIMIT.textureBytes-textureBytes-16*1024**2));
      if(closed||sequence!==generation)return;
      await buildOverview(sequence,previous); chunkRevision = next.revision; cameraSignature = "";
    });
    return replaceQueue;
  }
  function installInput() {
    game.canvas.addEventListener("pointerleave",()=>{hover=undefined;tipLines.clear();},{signal:events.signal});
    input = installMapInput(game.canvas, {
      pointer: notify, fit, zoom,
      pan: (dx, dy) => { fitted=false;hover=undefined;camera().scrollX -= dx / camera().zoom; camera().scrollY -= dy / camera().zoom; },
    }, events.signal);
  }
  const resize = new ResizeObserver(() => {
    if (!closed && loaded) {
      const center = cameraState();
      input?.cancel();
      game.scale.resize(Math.max(1, parent.clientWidth), Math.max(1, parent.clientHeight));
      if(fitted)fit();else camera().centerOn(center.x * cell, center.y * cell);
      cameraSignature = "";
    }
  });
  function dispose(): Promise<void> {
    if (disposePromise) return disposePromise;
    resources.close();closed = true; generation++; window.clearTimeout(viewTimer); events.abort(); resize.disconnect();
    selectedCells.clear();selectedBounds=undefined;
    options.signal?.removeEventListener("abort", abort);
    disposePromise = new Promise<void>(resolve => {
      const flush = () => {
        game.events.once(Phaser.Core.Events.DESTROY, resolve);
        game.destroy(true, false);
        // Public step observes pendingDestroy before doing any update/render.
        // Flush it even when a hidden tab has suspended requestAnimationFrame.
        game.step(performance.now(), 0);
      };
      if (!game.isRunning) game.events.once(Phaser.Core.Events.READY, () => queueMicrotask(flush));
      else queueMicrotask(flush);
    });
    return disposePromise;
  }
  const abort = () => { readyReject(abortError()); void dispose(); };
  class MapScene extends Phaser.Scene {
    constructor() { super("atlas-map"); }
    create() {
      lines = this.add.graphics();tipLines=this.add.graphics();border=this.add.graphics();
      highlights=this.add.graphics();geographicLines=this.add.graphics();placementLines=this.add.graphics();
      camera().setBackgroundColor(reader.sky?"#0b1120":reader.cartographic||reader.planOverview?"#172028":"#242921");
      void replace(initial).then(() => { if (closed) return; loaded = true; fit(); installInput(); resize.observe(parent); readyResolve(); }, readyReject);
    }
    update(_time: number, delta: number) {
      if (closed || !loaded) return; frames++; lastFrameMs = delta;
      if(reader.wrapEastWest){const width=reader.width*cell,center=camera().scrollX+camera().width/2;if(center<0||center>=width)camera().scrollX=((center%width)+width)%width-camera().width/2;}
      if(input?.keys.size&&[...input.keys].some(key=>key!==" "))fitted=false;
      const pan = Math.min(delta, 50) * 0.6 / camera().zoom;
      if (input?.keys.has("ArrowLeft") || input?.keys.has("a")) camera().scrollX -= pan;
      if (input?.keys.has("ArrowRight") || input?.keys.has("d")) camera().scrollX += pan;
      if (input?.keys.has("ArrowUp") || input?.keys.has("w")) camera().scrollY -= pan;
      if (input?.keys.has("ArrowDown") || input?.keys.has("s")) camera().scrollY += pan;
      const signature = `${camera().scrollX},${camera().scrollY},${camera().zoom},${camera().width},${camera().height},${chunkRevision}`;
      if (signature !== cameraSignature) { cameraSignature = signature; try { clipWrappedView(); drawBoundary();drawBrush();refreshDetail(); renderGrid(); renderHighlights(); renderGeography(); refreshOverviewView();renderPlacement();renderTerrainOutline(); options.onCamera?.(cameraState()); } catch (error) { fail(error); } }
    }
  }
  const scene: PhaserTypes.Scene = new MapScene();
  const game = new Phaser.Game({
    type: options.backend === "canvas" ? Phaser.CANVAS : Phaser.AUTO,
    parent, width: Math.max(1, parent.clientWidth), height: Math.max(1, parent.clientHeight),
    banner: false, audio: { noAudio: true }, input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    render: { pixelArt: true, roundPixels: true, antialias: false, transparent: false },
    fps: { target: 60, smoothStep: false }, scene,
  });
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) abort();
  try { await ready; } catch (error) { await dispose(); throw error; }
  return {
    overviewImage:()=>overviewTexture?(overviewUrl??=overviewTexture.canvas.toDataURL("image/png")):null,
    preview:(object,invalid=false)=>{if(closed)return;placement=object?{object,invalid}:null;renderPlacement();},
    previewTerrainOutline: points => { if (!closed) { outlinePreview = points; renderTerrainOutline(); } },
    brushPreview:tip=>{if(!closed){brushTip=tip;drawBrush();}},
    replace, fit, center: point => {if(point)fitted=false;camera().centerOn((point?.x ?? reader.width / 2) * cell, (point?.y ?? reader.height / 2) * cell);},
    zoom, grid: visible => { showGrid = visible; cameraSignature="";renderGrid(); }, highlight: cells=>{if(cells&&(cells.length>reader.width*reader.height||cells.some(n=>!Number.isInteger(n)||n<0||n>=reader.width*reader.height)))throw Error("Selection exceeds map bounds");selectedCells=new Set(cells??[]);selectedBounds=undefined;if(selectedCells.size){let x0=reader.width,y0=reader.height,x1=0,y1=0;for(const n of selectedCells){x0=Math.min(x0,n%reader.width);x1=Math.max(x1,n%reader.width);y0=Math.min(y0,Math.floor(n/reader.width));y1=Math.max(y1,Math.floor(n/reader.width));}selectedBounds={x0,y0,x1,y1};}renderHighlights();}, canvas: () => game.canvas, dispose,
    stats: () => {
      const gl = game.renderer?.type === Phaser.WEBGL ? (game.renderer as PhaserTypes.Renderer.WebGL.WebGLRenderer).gl : null;
      const box = bounds();
      const overview = overviewMode || needsOverview(box);
      // Close composited plans and networks need their exact paint overrides.
      const needsDetailBodies = !overview || !!composedDetail() && camera().zoom * cell >= PLAN_DETAIL_PIXELS
        && (box.x1 - box.x0) * (box.y1 - box.y0) <= LIMIT.detailCells;
      return { backend: gl ? "WebGL" : "Canvas", backendVersion: gl ? gl.getParameter(gl.VERSION) : "Canvas 2D", maxTextureEdge: gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : null, activeChunks: chunks.size, activeTiles, activeObjects: sprites.size, textures: scene.textures.getTextureKeys().length, declutteredLabels,estimatedTextureBytes: textureBytes + decorationBytes + (overviewView?.bytes ?? 0) + (overviewTexture ? overviewTexture.width * overviewTexture.height * 4 : 0), overview, needsDetailBodies, camera: cameraState(), frames, lastFrameMs };
    },
  };
}
