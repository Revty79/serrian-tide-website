import { bundledOverviewColor } from "./bundled-artwork";
import {imageTransform} from "./map-images";
import { floorPlanWallArtwork, stockWallMaterial } from "./floor-plan-walls";
import { illustratedAreaEdge, illustratedBiomeEdge, illustratedRoute, planRouteSurface, planWaterRepeat, planWaterSurface, railUsesConnectedTiles, routeSurfaceStrokes, stockRailSurface, terrainIllustrationFor, textureRepeat, type TerrainIllustration } from "./geographic-presentation";
import { illustratedTerrainTexture } from "./illustrated-terrain-v1";
import { featureBounds, terrainOutline, wideRoadSurface, type GeographicBounds } from "./map-geography";
import { objectDrawing, type MapArtwork, type MapRenderReader, type MapTile } from "./model";
import { starterOverviewColor } from "./starter-artwork";

type OverviewArtwork = { definition: MapArtwork; image: HTMLImageElement };
type Projection = { images?:ReadonlyMap<string,ImageBitmap>; area: GeographicBounds; unit: number; planDetail?:boolean; dirty?: readonly { x: number; y: number }[] };

/** Both map views composite the same ordered layers. Each wrapped section
 * reads the canonical map and projects it into that section of the canvas. */
export async function drawMapOverview(
  target: CanvasRenderingContext2D,
  reader: MapRenderReader,
  artwork: ReadonlyMap<string, OverviewArtwork>,
  { area, unit, dirty, planDetail,images }: Projection,
  isCurrent: () => boolean,
) {
  const { width, height } = target.canvas;
  const layerCanvas = document.createElement("canvas");
  layerCanvas.width = width;
  layerCanvas.height = height;
  const ctx = layerCanvas.getContext("2d")!;
  const illustrated = reader.geographicPresentation === "illustrated";
  const planSummary=reader.planOverview&&!planDetail;
  const wrapWidth = reader.wrapEastWest ? reader.width : undefined;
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
  const stamps = new Map<string, CanvasPattern | string>();
  const joinsWalls=artwork.has(floorPlanWallArtwork.id);
  const starterVersion=artwork.get("starter")?.definition.version;
  let biomeCanvas: HTMLCanvasElement | undefined;
  function paintBiome(path: Path2D, pattern: CanvasPattern | string, box: GeographicBounds, shift: number, edge: NonNullable<ReturnType<typeof illustratedBiomeEdge>>) {
    const transform=ctx.getTransform();
    const left=Math.max(0,Math.floor((box.x0+shift)*unit+transform.e)-1);
    const top=Math.max(0,Math.floor(box.y0*unit+transform.f)-1);
    const right=Math.min(width,Math.ceil((box.x1+shift)*unit+transform.e)+1);
    const bottom=Math.min(height,Math.ceil(box.y1*unit+transform.f)+1);
    if(left>=right||top>=bottom)return;
    if(!biomeCanvas){
      biomeCanvas=document.createElement("canvas");
      biomeCanvas.width=width;
      biomeCanvas.height=height;
    }
    const paint=biomeCanvas.getContext("2d")!;
    paint.clearRect(left,top,right-left,bottom-top);
    paint.save();
    paint.setTransform(transform);
    paint.fillStyle=pattern;
    paint.fill(path,"evenodd");
    // Fade this feature before composing it, leaving any base terrain intact.
    paint.globalCompositeOperation="destination-out";
    paint.lineJoin="round";
    for(const {pixels,opacity} of edge){
      paint.globalAlpha=opacity;
      paint.lineWidth=pixels/unit;
      paint.stroke(path);
    }
    paint.restore();
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(biomeCanvas,left,top,right-left,bottom-top,left,top,right-left,bottom-top);
    ctx.restore();
  }
  function terrainStamp(kind: TerrainIllustration,plan=false) {
    const key = `terrain:${kind}:${plan}`;
    if (stamps.has(key)) return stamps.get(key);
    const texture = illustratedTerrainTexture(kind);
    const canvas = document.createElement("canvas");
    canvas.width = texture.width;
    canvas.height = texture.height;
    canvas.getContext("2d")!.putImageData(new ImageData(texture.pixels, texture.width, texture.height), 0, 0);
    const repeat = plan?planWaterRepeat:textureRepeat(unit, texture, wrapWidth);
    const pattern = ctx.createPattern(canvas, "repeat")!;
    pattern.setTransform(new DOMMatrix().scale(repeat.width / texture.width, repeat.height / texture.height));
    stamps.set(key, pattern);
    return pattern;
  }
  function stamp(tile: MapTile, kind?: TerrainIllustration, summarize=false) {
    const key = `${tile.artwork}:${tile.frame}:${tile.turn ?? 0}:${!!tile.mirrorX}:${!!tile.mirrorY}:${summarize}`;
    const art = artwork.get(tile.artwork);
    if (!art) return;
    if (illustrated) {
      const material = kind ?? terrainIllustrationFor(tile, art.definition.version);
      if (material) return terrainStamp(material);
    }
    if (stamps.has(key)) return stamps.get(key);
    const color = !illustrated && (reader.cartographic||summarize) && (tile.artwork === "starter"
      ? starterOverviewColor(art.definition.version, tile.frame)
      : bundledOverviewColor(tile.artwork, art.definition.version, tile.frame));
    if (color&&!summarize) {
      stamps.set(key, color);
      return color;
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = illustrated ? 24 : Math.max(1, Math.ceil(unit));
    const c = canvas.getContext("2d")!;
    if (illustrated) c.imageSmoothingEnabled = false;
    c.translate(canvas.width / 2, canvas.height / 2);
    c.rotate((tile.turn ?? 0) * Math.PI / 2);
    c.scale(tile.mirrorX ? -1 : 1, tile.mirrorY ? -1 : 1);
    const pixels = art.definition.framePixels;
    c.drawImage(art.image, tile.frame % art.definition.columns * pixels, Math.floor(tile.frame / art.definition.columns) * pixels,
      pixels, pixels, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
    if(summarize){
      let muted=color||undefined;
      if(!muted){
        const sample=document.createElement("canvas");sample.width=sample.height=1;
        const average=sample.getContext("2d")!;
        average.drawImage(canvas,0,0,1,1);
        const [r,g,b,alpha]=average.getImageData(0,0,1,1).data;
        if(alpha>220)muted=`rgb(${r},${g},${b})`;
      }
      if(muted){
        c.resetTransform();c.globalCompositeOperation="source-atop";c.globalAlpha=.58;
        c.fillStyle=muted;c.fillRect(0,0,canvas.width,canvas.height);
      }
    }
    const pattern = ctx.createPattern(canvas, "repeat")!;
    const repeat = illustrated ? textureRepeat(unit, canvas, wrapWidth) : { width: 1, height: 1 };
    pattern.setTransform(new DOMMatrix().scale(repeat.width / canvas.width, repeat.height / canvas.height));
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
  if(reader.paper){target.fillStyle=reader.paper;target.fillRect(0,0,width,height);}
  for (let i=0;i<=reader.layers.length;i++) {
    for(const plane of reader.images??[]){
      if(plane.at!==i)continue;
      const bitmap=images?.get(plane.id);
      if(!bitmap)throw Error("An image layer did not finish loading. Retry to show the full map.");
      const {cx,cy,radians,sx,sy}=imageTransform(plane);
      for(const {offset,bounds} of sections){
        target.save();
        target.beginPath();
        const left=Math.round((bounds.x0+offset-area.x0)*unit);
        target.rect(left,0,Math.round((bounds.x1+offset-area.x0)*unit)-left,height);
        target.clip();
        target.globalAlpha=plane.opacity;
        target.imageSmoothingEnabled=plane.sampling==="smooth";
        target.setTransform(unit,0,0,unit,(cx+offset-area.x0)*unit,(cy-area.y0)*unit);
        target.rotate(radians);target.scale(sx,sy);
        target.drawImage(bitmap,-plane.width/2,-plane.height/2,plane.width,plane.height);
        target.restore();
      }
    }
    const layer=reader.layers[i];
    if(!layer)break;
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
      const background = layer.background && stamp(layer.background,undefined,!!planSummary);
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(bounds.x0 - 1 / unit, bounds.y0, bounds.x1 - bounds.x0 + 2 / unit, bounds.y1 - bounds.y0 + 1 / unit);
      }
      for (const feature of reader.geography ?? []) {
        if (!feature.visible || feature.layer !== layer.id || (feature.kind !== "terrain" && feature.kind !== "route")) continue;
        if(joinsWalls&&feature.kind==="route"&&feature.floorPlan?.role==="wall"&&stockWallMaterial(feature.tile,starterVersion))continue;
        const box = featureBounds(feature), margin = illustrated ? 5 / unit : 1;
        if (box.y1 + margin < bounds.y0 || box.y0 - margin > bounds.y1) continue;
        const version = artwork.get(feature.tile.artwork)?.definition.version;
        const rail=feature.kind==="route"&&feature.transition&&stockRailSurface(feature.tile,version);
        if(planDetail&&reader.planConnectedCells&&feature.kind==="route"&&feature.width===1&&feature.transition&&(rail?railUsesConnectedTiles(feature):reader.planOverview))continue;
        const kind = illustrated && feature.kind === "terrain" && version !== undefined
          ? terrainIllustrationFor(feature.tile as MapTile, version, feature) : undefined;
        const planWater=reader.planOverview&&feature.kind==="terrain"&&!feature.floorPlan&&planWaterSurface(feature.tile,version);
        const portal=feature.kind==="terrain"&&(feature.floorPlan?.role==="window"||feature.floorPlan?.role==="door");
        const portalTile=portal?reader.planPortalTile?.(layer.id,Math.floor(box.x0),Math.floor(box.y0)):undefined;
        const roadTile=feature.kind==="route"?wideRoadSurface(feature,version):undefined;
        const pattern = planWater?terrainStamp(planWater,true):stamp(portalTile??roadTile??feature.tile as MapTile,kind,!!planSummary&&!portal&&(!feature.floorPlan||feature.floorPlan.role==="room"||feature.floorPlan.role==="corridor"));
        if (!pattern) continue;
        const edges = illustrated && illustratedAreaEdge(kind, feature.classification);
        const biome = illustrated && illustratedBiomeEdge(kind);
        const route = feature.kind === "route" && (rail || illustrated && version !== undefined && illustratedRoute(feature.tile as MapTile, version, feature.classification)
          || planSummary&&planRouteSurface(feature.tile));
        const points = terrainOutline(feature);
        for (const shift of offsets) {
          if (box.x1 + shift + margin < bounds.x0 || box.x0 + shift - margin > bounds.x1) continue;
          const center = feature.kind === "route" ? .5 : 0;
          const path=new Path2D();
          for (const [n, point] of points.entries()) {
            const x = point.x + shift + center, y = point.y + center;
            if (n) path.lineTo(x, y);
            else path.moveTo(x, y);
          }
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          if (feature.kind === "terrain") {
            path.closePath();
            if (edges) for (const edge of edges) {
              ctx.strokeStyle = edge.color;
              ctx.lineWidth = edge.pixels / unit;
              ctx.stroke(path);
            }
            if(biome)paintBiome(path,pattern,box,shift,biome);
            else{
              ctx.fillStyle = pattern;
              ctx.fill(path,"evenodd");
            }
          } else {
            if (route) {
              for(const {color,width} of routeSurfaceStrokes(feature.width,unit,route)){
                ctx.strokeStyle=color;
                ctx.lineWidth=width;
                ctx.stroke(path);
              }
            } else {
              ctx.strokeStyle=pattern;
              ctx.lineWidth=feature.width;
              ctx.stroke(path);
            }
          }
        }
        if (performance.now() > deadline) { await nextFrame(); if (!isCurrent()) return false; }
      }
      for(const {x,y,tile} of reader.planConnectedCells?.(layer.id,bounds,planDetail)??[]){
        const pattern=stamp(tile);
        if(pattern){ctx.fillStyle=pattern;ctx.fillRect(x,y,1,1);}
        if(performance.now()>deadline){await nextFrame();if(!isCurrent())return false;}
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
