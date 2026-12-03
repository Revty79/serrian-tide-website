import type PhaserTypes from "phaser";
import { MAP_RENDER_LIMITS as LIMIT, objectDrawing, type MapArtwork, type MapCamera, type MapPoint, type MapPointer, type MapRenderReader, type MapSurface, type MapTile } from "./model";

export type SurfaceOptions = {
  signal?: AbortSignal;
  backend?: "auto" | "canvas";
  cellPixels?: number;
  onPointer?: (event: MapPointer) => void;
  onCamera?: (camera: MapCamera) => void;
  onError?: (error: Error) => void;
};
type Chunk = { map: PhaserTypes.Tilemaps.Tilemap; layer: PhaserTypes.Tilemaps.TilemapLayer; used: number };
type LoadedArt = { definition: MapArtwork; key: string; image: HTMLImageElement };
const abortError = () => new DOMException("Map surface initialization cancelled", "AbortError");
const pause = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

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
  let overview: PhaserTypes.GameObjects.Image | undefined, overviewTexture: PhaserTypes.Textures.CanvasTexture | undefined;
  let lines: PhaserTypes.GameObjects.Graphics, showGrid = false, overviewMode = false;
  let highlights: PhaserTypes.GameObjects.Graphics, selectedCells = new Set<number>();
  let selectedBounds:{x0:number;y0:number;x1:number;y1:number}|undefined;
  let frames = 0, lastFrameMs = 0, textureBytes = 0, activeTiles = 0;
  let cameraSignature = "", chunkRevision = "", overviewKey = "";
  const artwork = new Map<string, LoadedArt>(), chunks = new Map<string, Chunk>();
  const sprites = new Map<string, PhaserTypes.GameObjects.Image>();
  const events = new AbortController(), keys = new Set<string>();
  const touches = new Map<number, { x: number; y: number }>();
  let gesture: { x: number; y: number; distance: number } | undefined;
  let previousPointer: { x: number; y: number } | undefined, painting = false;
  let disposePromise: Promise<void> | undefined;
  let replaceQueue = Promise.resolve();
  let readyResolve: () => void, readyReject: (reason: unknown) => void;
  const ready = new Promise<void>((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
  const camera = () => scene.cameras.main;
  const cameraState = (): MapCamera => ({ x: (camera().scrollX + camera().width / 2) / cell, y: (camera().scrollY + camera().height / 2) / cell, zoom: camera().zoom });
  const clearChunks = () => { for (const chunk of chunks.values()) { chunk.layer.destroy(); chunk.map.destroy(); } chunks.clear(); activeTiles = 0; };
  const clearSprites = () => { for (const sprite of sprites.values()) sprite.destroy(); sprites.clear(); };
  const point = (event: PointerEvent): MapPoint => { const box = game.canvas.getBoundingClientRect(); camera().preRender(); const p = camera().getWorldPoint(event.clientX - box.left, event.clientY - box.top); return { x: Math.floor(p.x / cell), y: Math.floor(p.y / cell) }; };
  const notify = (event: PointerEvent, phase: MapPointer["phase"]) => options.onPointer?.({ phase, point: point(event), buttons: event.buttons, pointerType: event.pointerType });
  const fail = (error: unknown) => { if (!closed) options.onError?.(error instanceof Error ? error : Error("Map rendering failed")); };
  const bounds = () => { camera().preRender(); const view = camera().worldView; return { x0: Phaser.Math.Clamp(Math.floor(view.x / cell), 0, reader.width), y0: Phaser.Math.Clamp(Math.floor(view.y / cell), 0, reader.height), x1: Phaser.Math.Clamp(Math.ceil(view.right / cell), 0, reader.width), y1: Phaser.Math.Clamp(Math.ceil(view.bottom / cell), 0, reader.height) }; };
  function fit() {
    camera().setZoom(Math.max(0.01, Math.min(4, Math.min(camera().width / (reader.width * cell), camera().height / (reader.height * cell)) * 0.94)));
    camera().centerOn(reader.width * cell / 2, reader.height * cell / 2);
  }
  function zoom(factor: number, at?: { x: number; y: number }) {
    const cam = camera(); cam.preRender(); const before = at && cam.getWorldPoint(at.x, at.y);
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * factor, 0.01, 8));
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
  async function buildOverview(sequence: number) {
    const unit = Math.min(4, LIMIT.overviewEdge / Math.max(reader.width, reader.height));
    const width = Math.ceil(reader.width * unit), height = Math.ceil(reader.height * unit);
    const nextKey = `map-overview-${sequence}`;
    const texture = scene.textures.createCanvas(nextKey, width, height);
    if (!texture) throw Error("Overview texture allocation failed");
    const ctx = texture.context;
    // Actual artwork is downsampled once per frame, then stamped into a bounded overview.
    const stamps = new Map<string, CanvasPattern>();
    const stamp = (tile: MapTile) => {
      const key = `${tile.artwork}:${tile.frame}:${tile.turn ?? 0}:${!!tile.mirrorX}:${!!tile.mirrorY}`; if (stamps.has(key)) return stamps.get(key)!;
      const art = artwork.get(tile.artwork); if (!art) return undefined;
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = Math.max(1, Math.ceil(unit));
      const c = canvas.getContext("2d")!;
      c.translate(canvas.width / 2, canvas.height / 2); c.rotate((tile.turn ?? 0) * Math.PI / 2); c.scale(tile.mirrorX ? -1 : 1, tile.mirrorY ? -1 : 1);
      c.drawImage(art.image, tile.frame % art.definition.columns * art.definition.framePixels, Math.floor(tile.frame / art.definition.columns) * art.definition.framePixels, art.definition.framePixels, art.definition.framePixels, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
      const pattern = ctx.createPattern(canvas, "repeat")!; pattern.setTransform(new DOMMatrix().scale(unit / canvas.width));
      stamps.set(key, pattern); return pattern;
    };
    const equalTile = (a: MapTile | null, b: MapTile | null) => a === b || (a !== null && b !== null && a.artwork === b.artwork && a.frame === b.frame && (a.turn ?? 0) === (b.turn ?? 0) && !!a.mirrorX === !!b.mirrorX && !!a.mirrorY === !!b.mirrorY);
    let slice = performance.now();
    for (const layer of reader.layers.filter(layer => layer.visible)) {
      ctx.globalAlpha = layer.opacity;
      for (let y = 0; y < reader.height; y++) {
        if (closed) return;
        if (sequence !== generation) { scene.textures.remove(nextKey); return; }
        // Run-length stamping avoids a draw call for every populated grass cell.
        let start = 0, tile = reader.tileAt(layer.id, 0, y);
        for (let x = 1; x <= reader.width; x++) {
          const next = x === reader.width ? null : reader.tileAt(layer.id, x, y);
          if (x !== reader.width && equalTile(tile, next)) continue;
          if (tile) { const pattern = stamp(tile); if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(start * unit, y * unit, (x - start) * unit, unit); } }
          tile = next; start = x;
        }
        if (performance.now() - slice > 8) { await pause(); slice = performance.now(); }
      }
      for (const object of reader.objects.filter(object => object.layer === layer.id)) {
        const art = artwork.get(object.tile.artwork); if (!art) continue;
        const { frame } = object.tile, pixels = art.definition.framePixels;
        const pose=objectDrawing(object);
        ctx.save(); ctx.translate(pose.x * unit, pose.y * unit); ctx.rotate(pose.turn * Math.PI / 2); ctx.scale(pose.mirrorX ? -1 : 1, pose.mirrorY ? -1 : 1);
        ctx.drawImage(art.image, frame % art.definition.columns * pixels, Math.floor(frame / art.definition.columns) * pixels, pixels, pixels, -pose.width * unit/2, -pose.height * unit/2, pose.width * unit, pose.height * unit); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (closed) return;
    if (sequence !== generation) { scene.textures.remove(nextKey); return; }
    texture.refresh(); overview?.destroy(); if (overviewKey) scene.textures.remove(overviewKey);
    overviewKey = nextKey; overviewTexture = texture;
    overview = scene.add.image(0, 0, nextKey).setOrigin(0).setDisplaySize(reader.width * cell, reader.height * cell).setDepth(-1000);
    cameraSignature = "";
  }
  function refreshDetail() {
    const box = bounds();
    overviewMode = (box.x1 - box.x0) * (box.y1 - box.y0) > LIMIT.detailCells;
    overview?.setVisible(overviewMode);
    if (overviewMode) { clearChunks(); clearSprites(); return; }
    const wanted = new Set<string>(), size = LIMIT.chunkCells;
    const groups = reader.layers.filter(layer => layer.visible).length * artwork.size * (Math.ceil(box.x1 / size) - Math.floor(box.x0 / size)) * (Math.ceil(box.y1 / size) - Math.floor(box.y0 / size));
    if (groups > LIMIT.retainedChunks) { clearChunks(); clearSprites(); overviewMode = true; overview?.setVisible(true); return; }
    for (const [index, layer] of reader.layers.entries()) {
      if (!layer.visible) continue;
      const depth = index * 2;
      for (let cy = Math.floor(box.y0 / size); cy < Math.ceil(box.y1 / size); cy++) for (let cx = Math.floor(box.x0 / size); cx < Math.ceil(box.x1 / size); cx++) {
        for (const art of artwork.values()) {
          const key = `${layer.id}:${cx}:${cy}:${art.key}`;
          wanted.add(key); const existing = chunks.get(key);
          if (existing) { existing.used = frames; existing.layer.setVisible(true).setDepth(depth).setAlpha(layer.opacity); continue; }
          const map = scene.make.tilemap({ tileWidth: art.definition.framePixels, tileHeight: art.definition.framePixels, width: size, height: size });
          const tileset = map.addTilesetImage(art.key, art.key, art.definition.framePixels, art.definition.framePixels, 0, 0);
          if (!tileset) { map.destroy(); throw Error("Unable to initialize map tileset"); }
          const tileLayer = map.createBlankLayer(key, tileset, cx * size * cell, cy * size * cell, size, size)!;
          tileLayer.setScale(cell / art.definition.framePixels).setDepth(depth).setAlpha(layer.opacity).setCullPadding(1, 1);
          for (let y = 0; y < size && cy * size + y < reader.height; y++) for (let x = 0; x < size && cx * size + x < reader.width; x++) {
            const tile = reader.tileAt(layer.id, cx * size + x, cy * size + y);
            if (!tile || tile.artwork !== art.definition.id) continue;
            const placed = tileLayer.putTileAt(tile.frame, x, y, false);
            if (placed) { placed.rotation = (tile.turn ?? 0) * Math.PI / 2; placed.flipX = tile.mirrorX ?? false; placed.flipY = tile.mirrorY ?? false; }
          }
          chunks.set(key, { map, layer: tileLayer, used: frames });
        }
      }
    }
    for (const [key, chunk] of chunks) if (!wanted.has(key)) chunk.layer.setVisible(false);
    const unused = [...chunks.entries()].filter(([key]) => !wanted.has(key)).sort((a, b) => a[1].used - b[1].used);
    while (chunks.size > LIMIT.retainedChunks && unused.length) { const [key, chunk] = unused.shift()!; chunk.layer.destroy(); chunk.map.destroy(); chunks.delete(key); }
    // Visible detail is bounded as well as retained off-camera chunks.
    if (wanted.size > LIMIT.retainedChunks) { clearChunks(); clearSprites(); overviewMode = true; overview?.setVisible(true); return; }
    activeTiles = wanted.size * size ** 2;
    const visibleObjects = new Set<string>();
    for (const object of reader.objects) {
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
    lines.clear(); if (!showGrid || overviewMode || camera().zoom * cell < 10) return;
    const b = bounds(); lines.lineStyle(1 / camera().zoom, 0xe9dfbd, 0.32).setDepth(10000);
    for (let x = b.x0; x <= b.x1; x++) lines.lineBetween(x * cell, b.y0 * cell, x * cell, b.y1 * cell);
    for (let y = b.y0; y <= b.y1; y++) lines.lineBetween(b.x0 * cell, y * cell, b.x1 * cell, y * cell);
  }
  function renderHighlights(){
    highlights.clear();if(!selectedCells.size)return;highlights.setDepth(10001).fillStyle(0xb8a6ff,0.28).lineStyle(1/camera().zoom,0xe4dfff,0.7);
    if(overviewMode){if(selectedBounds){const{x0,y0,x1,y1}=selectedBounds;highlights.strokeRect(x0*cell,y0*cell,(x1-x0+1)*cell,(y1-y0+1)*cell);}return;}
    const b=bounds();for(let y=b.y0;y<b.y1;y++)for(let x=b.x0;x<b.x1;x++)if(selectedCells.has(y*reader.width+x))highlights.fillRect(x*cell,y*cell,cell,cell);
  }
  async function replace(next: MapRenderReader): Promise<void> {
    if (closed) return Promise.resolve();
    if (![next.width, next.height].every(n => Number.isInteger(n) && n > 0 && n <= LIMIT.mapEdge) || next.layers.length < 1 || next.layers.length > LIMIT.layers || new Set(next.layers.map(layer => layer.id)).size !== next.layers.length || next.layers.some(layer => !Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1) || next.artwork.length > 16 || new Set(next.artwork.map(art => art.id)).size !== next.artwork.length || next.objects.length > LIMIT.objects) throw Error("Map exceeds the renderer resource bounds");
    const sequence = ++generation;
    replaceQueue = replaceQueue.catch(() => {}).then(async () => {
      if (closed || sequence !== generation) return;
      reader = next; clearChunks(); clearSprites(); await loadArtwork();
      if (closed || sequence !== generation) return;
      await buildOverview(sequence); chunkRevision = next.revision; cameraSignature = "";
    });
    return replaceQueue;
  }
  function installInput() {
    const canvas = game.canvas; canvas.tabIndex = 0; canvas.setAttribute("aria-label", "Map canvas. Arrow keys or W A S D pan; plus and minus zoom; Home fits the map.");
    canvas.style.touchAction = "none";
    const listen = <K extends keyof HTMLElementEventMap>(name: K, fn: (event: HTMLElementEventMap[K]) => void, passive = false) => canvas.addEventListener(name, fn as EventListener, { signal: events.signal, passive });
    listen("contextmenu", event => event.preventDefault());
    listen("wheel", event => { event.preventDefault(); const box = canvas.getBoundingClientRect(); zoom(Math.exp(-event.deltaY * 0.0015), { x: event.clientX - box.left, y: event.clientY - box.top }); });
    listen("keydown", event => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", " "].includes(event.key)) { event.preventDefault(); keys.add(event.key); }
      if (["+", "=", "-", "Home"].includes(event.key)) { event.preventDefault(); if (event.key === "Home") fit(); else zoom(event.key === "-" ? 0.8 : 1.25); }
    });
    listen("keyup", event => { keys.delete(event.key); });
    listen("blur", () => keys.clear());
    listen("pointerdown", event => {
      canvas.focus({ preventScroll: true }); canvas.setPointerCapture(event.pointerId); previousPointer = { x: event.clientX, y: event.clientY };
      if (event.pointerType === "touch") touches.set(event.pointerId, previousPointer);
      if (touches.size >= 2) { if (painting) notify(event, "cancel"); painting = false; gesture = undefined; }
      else if (event.button === 0 && !keys.has(" ")) { painting = true; notify(event, "down"); }
    });
    listen("pointermove", event => {
      if (event.pointerType === "touch" && touches.has(event.pointerId)) touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size >= 2) {
        const [a, b] = [...touches.values()], now = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
        if (gesture) { const box = canvas.getBoundingClientRect(); if (gesture.distance > 0) zoom(now.distance / gesture.distance, { x: now.x - box.left, y: now.y - box.top }); camera().scrollX -= (now.x - gesture.x) / camera().zoom; camera().scrollY -= (now.y - gesture.y) / camera().zoom; }
        gesture = now;
      } else if (previousPointer && (event.buttons === 4 || (keys.has(" ") && event.buttons === 1))) { camera().scrollX -= (event.clientX - previousPointer.x) / camera().zoom; camera().scrollY -= (event.clientY - previousPointer.y) / camera().zoom; }
      else notify(event, "move");
      previousPointer = { x: event.clientX, y: event.clientY };
    });
    const end = (event: PointerEvent, phase: "up" | "cancel") => { if (painting) notify(event, phase); painting = false; touches.delete(event.pointerId); if (touches.size < 2) gesture = undefined; previousPointer = undefined; if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); };
    listen("pointerup", event => end(event, "up")); listen("pointercancel", event => end(event, "cancel"));
    listen("lostpointercapture", event => { if (painting) end(event, "cancel"); });
  }
  const resize = new ResizeObserver(() => { if (!closed && loaded) { game.scale.resize(Math.max(1, parent.clientWidth), Math.max(1, parent.clientHeight)); cameraSignature = ""; } });
  function dispose(): Promise<void> {
    if (disposePromise) return disposePromise;
    closed = true; generation++; events.abort(); resize.disconnect(); keys.clear(); touches.clear();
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
      lines = this.add.graphics();
      highlights=this.add.graphics();
      camera().setBackgroundColor("#242921");
      void replace(initial).then(() => { if (closed) return; loaded = true; fit(); installInput(); resize.observe(parent); readyResolve(); }, readyReject);
    }
    update(_time: number, delta: number) {
      if (closed || !loaded) return; frames++; lastFrameMs = delta;
      const pan = Math.min(delta, 50) * 0.6 / camera().zoom;
      if (keys.has("ArrowLeft") || keys.has("a")) camera().scrollX -= pan;
      if (keys.has("ArrowRight") || keys.has("d")) camera().scrollX += pan;
      if (keys.has("ArrowUp") || keys.has("w")) camera().scrollY -= pan;
      if (keys.has("ArrowDown") || keys.has("s")) camera().scrollY += pan;
      const signature = `${camera().scrollX},${camera().scrollY},${camera().zoom},${camera().width},${camera().height},${chunkRevision}`;
      if (signature !== cameraSignature) { cameraSignature = signature; try { refreshDetail(); renderGrid(); renderHighlights(); options.onCamera?.(cameraState()); } catch (error) { fail(error); } }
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
    replace, fit, center: point => camera().centerOn((point?.x ?? reader.width / 2) * cell, (point?.y ?? reader.height / 2) * cell),
    zoom, grid: visible => { showGrid = visible; renderGrid(); }, highlight: cells=>{if(cells&&(cells.length>reader.width*reader.height||cells.some(n=>!Number.isInteger(n)||n<0||n>=reader.width*reader.height)))throw Error("Selection exceeds map bounds");selectedCells=new Set(cells??[]);selectedBounds=undefined;if(selectedCells.size){let x0=reader.width,y0=reader.height,x1=0,y1=0;for(const n of selectedCells){x0=Math.min(x0,n%reader.width);x1=Math.max(x1,n%reader.width);y0=Math.min(y0,Math.floor(n/reader.width));y1=Math.max(y1,Math.floor(n/reader.width));}selectedBounds={x0,y0,x1,y1};}renderHighlights();}, canvas: () => game.canvas, dispose,
    stats: () => {
      const gl = game.renderer?.type === Phaser.WEBGL ? (game.renderer as PhaserTypes.Renderer.WebGL.WebGLRenderer).gl : null;
      return { backend: gl ? "WebGL" : "Canvas", backendVersion: gl ? gl.getParameter(gl.VERSION) : "Canvas 2D", maxTextureEdge: gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : null, activeChunks: chunks.size, activeTiles, activeObjects: sprites.size, textures: scene.textures.getTextureKeys().length, estimatedTextureBytes: textureBytes + (overviewTexture ? overviewTexture.width * overviewTexture.height * 4 : 0), overview: overviewMode, camera: cameraState(), frames, lastFrameMs };
    },
  };
}
