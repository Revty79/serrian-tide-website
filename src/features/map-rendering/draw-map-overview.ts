import { bundledOverviewColor } from "./bundled-artwork";
import { featureBounds, terrainOutline, type GeographicBounds } from "./map-geography";
import { objectDrawing, type MapArtwork, type MapRenderReader, type MapTile } from "./model";
import { starterOverviewColor } from "./starter-artwork";

type OverviewArtwork = { definition: MapArtwork; image: HTMLImageElement };
type Projection = { area: GeographicBounds; unit: number; dirty?: readonly { x: number; y: number }[] };

/** Both map views composite the same ordered layers. Each wrapped section
 * reads the canonical map and projects it into that section of the canvas. */
export async function drawMapOverview(
  target: CanvasRenderingContext2D,
  reader: MapRenderReader,
  artwork: ReadonlyMap<string, OverviewArtwork>,
  { area, unit, dirty }: Projection,
  isCurrent: () => boolean,
) {
  const { width, height } = target.canvas;
  const layerCanvas = document.createElement("canvas");
  layerCanvas.width = width;
  layerCanvas.height = height;
  const ctx = layerCanvas.getContext("2d")!;
  const offsets = reader.wrapEastWest ? [-reader.width, 0, reader.width] : [0];
  const sections = offsets.map(offset => ({
    offset,
    bounds: { x0: Math.max(0, area.x0 - offset), y0: area.y0, x1: Math.min(reader.width, area.x1 - offset), y1: area.y1 },
  })).filter(({ bounds }) => bounds.x0 < bounds.x1);

  if (dirty) {
    for (const context of [target, ctx]) {
      context.beginPath();
      for (const { x, y } of dirty) context.rect(x * unit, y * unit, 32 * unit, 32 * unit);
      context.clip();
    }
    target.clearRect(0, 0, width, height);
  }
  // The drawing context supplies the view scale and origin. A pattern repeats
  // every logical cell regardless of where the viewport starts.
  const stamps = new Map<string, CanvasPattern | string>();
  function stamp(tile: MapTile) {
    const key = `${tile.artwork}:${tile.frame}:${tile.turn ?? 0}:${!!tile.mirrorX}:${!!tile.mirrorY}`;
    if (stamps.has(key)) return stamps.get(key);
    const art = artwork.get(tile.artwork);
    if (!art) return;
    const color = reader.cartographic && (tile.artwork === "starter"
      ? starterOverviewColor(art.definition.version, tile.frame)
      : bundledOverviewColor(tile.artwork, art.definition.version, tile.frame));
    if (color) {
      stamps.set(key, color);
      return color;
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.max(1, Math.ceil(unit));
    const c = canvas.getContext("2d")!;
    c.translate(canvas.width / 2, canvas.height / 2);
    c.rotate((tile.turn ?? 0) * Math.PI / 2);
    c.scale(tile.mirrorX ? -1 : 1, tile.mirrorY ? -1 : 1);
    const pixels = art.definition.framePixels;
    c.drawImage(art.image, tile.frame % art.definition.columns * pixels, Math.floor(tile.frame / art.definition.columns) * pixels,
      pixels, pixels, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
    const pattern = ctx.createPattern(canvas, "repeat")!;
    pattern.setTransform(new DOMMatrix().scale(1 / canvas.width));
    stamps.set(key, pattern);
    return pattern;
  }
  const equalTile = (a: MapTile | null, b: MapTile | null) => a === b || (a !== null && b !== null
    && a.artwork === b.artwork && a.frame === b.frame && (a.turn ?? 0) === (b.turn ?? 0)
    && !!a.mirrorX === !!b.mirrorX && !!a.mirrorY === !!b.mirrorY);
  let deadline = performance.now() + 8;
  async function nextFrame() {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    deadline = performance.now() + 8;
  }
  for (const layer of reader.layers) {
    if (!layer.visible || !layer.opacity) continue;
    ctx.clearRect(0, 0, width, height);
    for (const { offset, bounds } of sections) {
      if (!isCurrent()) return false;
      ctx.save();
      ctx.beginPath();
      // Join the wrapped sections at a shared texture pixel so an opaque
      // layer never shows a dark hairline between the two copies.
      const left = Math.round((bounds.x0 + offset - area.x0) * unit);
      const right = Math.round((bounds.x1 + offset - area.x0) * unit);
      ctx.rect(left, 0, right - left, Math.round((bounds.y1 - area.y0) * unit));
      ctx.clip();
      ctx.setTransform(unit, 0, 0, unit, (offset - area.x0) * unit, -area.y0 * unit);
      const background = layer.background && stamp(layer.background);
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(bounds.x0 - 1 / unit, bounds.y0, bounds.x1 - bounds.x0 + 2 / unit, bounds.y1 - bounds.y0 + 1 / unit);
      }
      for (const feature of reader.geography ?? []) {
        if (!feature.visible || feature.layer !== layer.id || (feature.kind !== "terrain" && feature.kind !== "route")) continue;
        const box = featureBounds(feature);
        if (box.y1 + 1 < bounds.y0 || box.y0 > bounds.y1) continue;
        const pattern = stamp(feature.tile as MapTile);
        if (!pattern) continue;
        ctx.fillStyle = ctx.strokeStyle = pattern;
        for (const shift of offsets) {
          if (box.x1 + shift + 1 < bounds.x0 || box.x0 + shift > bounds.x1) continue;
          const center = feature.kind === "route" ? .5 : 0;
          ctx.beginPath();
          for (const [n, point] of terrainOutline(feature).entries()) {
            const x = point.x + shift + center, y = point.y + center;
            if (n) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          if (feature.kind === "terrain") { ctx.closePath(); ctx.fill("evenodd"); }
          else { ctx.lineWidth = feature.width; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); }
        }
        if (performance.now() > deadline) { await nextFrame(); if (!isCurrent()) return false; }
      }
      if (reader.overviewSpans) {
        for (const { x, y, width, height, tile, clear, opacity } of reader.overviewSpans(layer.id, bounds)) {
          ctx.globalAlpha = opacity ?? 1;
          if (clear) {
            ctx.globalCompositeOperation = "destination-out";
            ctx.fillStyle = "#000";
            ctx.fillRect(x, y, width, height);
            ctx.globalCompositeOperation = "source-over";
          }
          const pattern = tile && stamp(tile);
          if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(x, y, width, height); }
          if (performance.now() > deadline) { await nextFrame(); if (!isCurrent()) return false; }
        }
      } else for (let y = bounds.y0; y < bounds.y1; y++) {
        let start = bounds.x0, tile = reader.tileAt(layer.id, start, y);
        for (let x = start + 1; x <= bounds.x1; x++) {
          const next = x === bounds.x1 ? null : reader.tileAt(layer.id, x, y);
          if (x !== bounds.x1 && equalTile(tile, next)) continue;
          const pattern = tile && stamp(tile);
          if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(start, y, x - start, 1); }
          tile = next;
          start = x;
        }
        if (performance.now() > deadline) { await nextFrame(); if (!isCurrent()) return false; }
      }
      ctx.globalAlpha = 1;
      for (const object of reader.objects) {
        if (object.layer !== layer.id) continue;
        const art = artwork.get(object.tile.artwork);
        if (!art) continue;
        const { frame } = object.tile, pixels = art.definition.framePixels;
        const pose = objectDrawing(object);
        const radius = Math.max(pose.width, pose.height) / 2;
        if (pose.x + radius < bounds.x0 || pose.x - radius > bounds.x1 || pose.y + radius < bounds.y0 || pose.y - radius > bounds.y1) continue;
        ctx.save();
        ctx.translate(pose.x, pose.y);
        ctx.rotate(pose.turn * Math.PI / 2);
        ctx.scale(pose.mirrorX ? -1 : 1, pose.mirrorY ? -1 : 1);
        ctx.drawImage(art.image, frame % art.definition.columns * pixels, Math.floor(frame / art.definition.columns) * pixels,
          pixels, pixels, -pose.width / 2, -pose.height / 2, pose.width, pose.height);
        ctx.restore();
        if (performance.now() > deadline) { await nextFrame(); if (!isCurrent()) return false; }
      }
      ctx.restore();
    }
    target.globalAlpha = layer.opacity;
    target.drawImage(layerCanvas, 0, 0);
  }
  target.globalAlpha = 1;
  return isCurrent();
}
