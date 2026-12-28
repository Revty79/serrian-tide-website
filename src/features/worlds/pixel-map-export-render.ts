import "server-only";
import {gridSegments} from "@/features/map-rendering/map-grid";
import {imageTransform} from "@/features/map-rendering/map-images";
import sharp from "sharp";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { objectDrawing, PLAN_DETAIL_PIXELS } from "@/features/map-rendering/model";
import type { MapTileValue } from "@/features/map-rendering/map-document";
import { featureBounds, terrainOutline, wideRoadSurface } from "@/features/map-rendering/map-geography";
import { sameTile } from "@/features/map-rendering/map-edit";
import { formatMapDistance } from "@/features/map-rendering/map-scale";
import { starterOverviewColor } from "@/features/map-rendering/starter-artwork";
import { bundledOverviewColor } from "@/features/map-rendering/bundled-artwork";
import { illustratedAreaEdge, illustratedBiomeEdge, illustratedRoute, planRouteSurface, planWaterRepeat, planWaterSurface, railUsesConnectedTiles, routeSurfaceStrokes, stockRailSurface, terrainIllustrationFor, textureRepeat, type TerrainIllustration } from "@/features/map-rendering/geographic-presentation";
import { illustratedTerrainTexture } from "@/features/map-rendering/illustrated-terrain-v1";
import { floorPlanWallArtwork, floorPlanWallPixels, stockWallMaterial } from "@/features/map-rendering/floor-plan-walls";
import { PIXEL_EXPORT_MAX_BYTES, pixelExportSize, planPixelMapPrint, type PixelExportBounds, type PixelMapExportOptions } from "@/features/map-rendering/pixel-map-export";
import type { preparePixelMapExport } from "./pixel-map-export-source";
import { exportXml } from "./atlas-export-image";
import { WorldError } from "./world-errors";

type Source = Awaited<ReturnType<typeof preparePixelMapExport>>;
type Dimensions = { width: number; height: number };
const photo = (bytes: Buffer) => `data:image/png;base64,${bytes.toString("base64")}`;
const svgOpen = (size: Dimensions, viewBox = `0 0 ${size.width} ${size.height}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size.width}" height="${size.height}" viewBox="${viewBox}">`;
const rect = (x: number, y: number, width: number, height: number, fill: string, opacity = 1) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" opacity="${opacity}"/>`;

async function paint(source: Source, options: PixelMapExportOptions, area: PixelExportBounds, size: Dimensions) {
  const { reader } = source,assets=new Map(source.assets);
  const joinedWalls=reader.artwork.some(art=>art.id===floorPlanWallArtwork.id);
  if(joinedWalls){
    const {width,height,pixels}=floorPlanWallPixels();
    assets.set(floorPlanWallArtwork.id,photo(await sharp(pixels,{raw:{width,height,channels:4}}).png().toBuffer()));
  }
  const defs = new Map<string, string>(), pins = new Map(reader.artwork.map((art, n) => [art.id, { ...art, name: `sheet${n}` }]));
  const view = `${area.x} ${area.y} ${area.width} ${area.height}`;
  const unit = Math.max(area.width / size.width, area.height / size.height);
  const wrap = reader.wrapEastWest ? [-reader.width, 0, reader.width] : [0];
  const detail = options.rendering === "detail";
  const illustrated = !detail && reader.geographicPresentation === "illustrated";
  const planDetail = (reader.planOverview || reader.networkOverview) && (detail || unit <= 1 / PLAN_DETAIL_PIXELS);
  const wrapWidth = reader.wrapEastWest ? reader.width : undefined;
  const terrainDefs = new Map<string, Promise<string>>();
  const background = options.background === "dark" ? "#1e2530" : options.background === "white" || options.format === "jpeg" || options.format === "pdf" ? "#ffffff" : "none";
  const layers: string[] = [];
  let drawCount = 0;
  let biomeCount = 0;
  function tileStamp(tile: MapTileValue, x: number, y: number, width: number, height: number) {
    const art = pins.get(tile.artwork), image = assets.get(tile.artwork);
    if (!art || !image) throw new WorldError("A required exact artwork image was unavailable while rendering.", 409);
    const sheet = art.name, frame = `${sheet}f${tile.frame}`, pixels = art.framePixels;
    if (!defs.has(sheet)) defs.set(sheet, `<image id="${sheet}" width="${pixels * art.columns}" height="${pixels * art.rows}" xlink:href="${image}"/>`);
    if (!defs.has(frame)) defs.set(frame, `<symbol id="${frame}" viewBox="${tile.frame % art.columns * pixels} ${Math.floor(tile.frame / art.columns) * pixels} ${pixels} ${pixels}" preserveAspectRatio="none"><use xlink:href="#${sheet}"/></symbol>`);
    return `<use xlink:href="#${frame}" x="${x}" y="${y}" width="${width}" height="${height}" shape-rendering="crispEdges" image-rendering="optimizeSpeed"/>`;
  }
  function fill(tile: MapTileValue, illustration?: TerrainIllustration,planWater=false) {
    const art = pins.get(tile.artwork);
    if (!art) throw new WorldError("A required artwork pin is unavailable.", 409);
    if (illustrated||planWater) {
      const kind = illustration ?? (planWater?planWaterSurface(tile,art.version):terrainIllustrationFor(tile, art.version));
      if (kind) {
        const key = `terrain-${kind}-${planWater?"plan":"geographic"}`;
        if (!terrainDefs.has(key)) {
          const texture = illustratedTerrainTexture(kind);
          const repeat = planWater?planWaterRepeat:textureRepeat(1 / unit, texture, wrapWidth);
          const image = sharp(Buffer.from(texture.pixels), { raw: { width: texture.width, height: texture.height, channels: 4 } }).png().toBuffer();
          terrainDefs.set(key, image.then(bytes => `<pattern id="${key}" width="${repeat.width}" height="${repeat.height}" patternUnits="userSpaceOnUse"><image width="${repeat.width}" height="${repeat.height}" preserveAspectRatio="none" image-rendering="optimizeSpeed" xlink:href="${photo(bytes)}"/></pattern>`));
        }
        return `url(#${key})`;
      }
    } else if (!detail && reader.cartographic) {
      const color = art.id === "starter" ? starterOverviewColor(art.version, tile.frame) : bundledOverviewColor(art.id, art.version, tile.frame);
      if (color) return color;
    }
    const key = `${art.name}p${tile.frame}t${tile.turn ?? 0}x${+!!tile.mirrorX}y${+!!tile.mirrorY}`;
    if (!defs.has(key)) {
      const stamp = tileStamp(tile, -.5, -.5, 1, 1);
      const repeat = illustrated ? textureRepeat(1 / unit, { width: 24, height: 24 }, wrapWidth) : { width: 1, height: 1 };
      defs.set(key, `<pattern id="${key}" width="${repeat.width}" height="${repeat.height}" patternUnits="userSpaceOnUse"><g transform="scale(${repeat.width} ${repeat.height}) translate(.5 .5) rotate(${(tile.turn ?? 0) * 90}) scale(${tile.mirrorX ? -1 : 1} ${tile.mirrorY ? -1 : 1})">${stamp}</g></pattern>`);
    }
    return `url(#${key})`;
  }
  if(reader.paper)layers.push(rect(area.x,area.y,area.width,area.height,reader.paper));
  for(let index=0;index<=reader.layers.length;index++){
    for(const plane of reader.images??[]){
      if(plane.at!==index)continue;
      const image=assets.get(plane.artwork);
      if(!image)throw new WorldError("The selected image layer is unavailable for export.",409);
      const {cx,cy,sx,sy}=imageTransform(plane);
      const id="plane"+plane.artwork;
      if(!defs.has(id))defs.set(id,'<image id="'+id+'" width="1" height="1" preserveAspectRatio="none" xlink:href="'+image+'"/>');
      layers.push('<g opacity="'+plane.opacity+'" transform="translate('+cx+' '+cy+') rotate('+plane.angle+') scale('+sx*plane.width+' '+sy*plane.height+')"><use xlink:href="#'+id+'" x="-.5" y="-.5" image-rendering="'+(plane.sampling==="nearest"?"optimizeSpeed":"optimizeQuality")+'"/></g>');
    }
    const layer=reader.layers[index];
    if(!layer)break;
    const tiles = [], base = [], cutouts = [], drawings = [];
    const features = reader.geography?.filter(feature => feature.layer === layer.id) ?? [];
    // Floor plans use the same wall centers and continuous floor outlines at
    // both scales. A detail export still loads and paints the exact cell bodies.
    if (detail && !reader.planOverview && !reader.networkOverview) {
      for (let y = area.y; y < area.y + area.height; y++) {
        let start = area.x, tile = reader.tileAt(layer.id, start, y);
        for (let x = start + 1; x <= area.x + area.width; x++) {
          const next = x < area.x + area.width ? reader.tileAt(layer.id, x, y) : null;
          if (sameTile(tile, next) && x < area.x + area.width) continue;
          if (tile) tiles.push(rect(start, y, x - start, 1, fill(tile)));
          start = x;
          tile = next;
        }
      }
    } else {
      if (layer.background) base.push(rect(area.x, area.y, area.width, area.height, fill(layer.background)));
      for (const feature of features) if (feature.kind === "terrain" || feature.kind === "route") for (const offset of wrap) {
        if(joinedWalls&&feature.kind==="route"&&feature.floorPlan?.role==="wall"&&stockWallMaterial(feature.tile,pins.get("starter")?.version))continue;
        const center = feature.kind === "route" ? .5 : 0;
        const points = terrainOutline(feature).map(point => `${point.x + offset + center},${point.y + center}`).join(" ");
        const version = pins.get(feature.tile.artwork)?.version;
        const rail=feature.kind==="route"&&feature.transition&&stockRailSurface(feature.tile,version);
        if(planDetail&&reader.planConnectedCells&&feature.kind==="route"&&feature.width===1&&feature.transition&&(rail?railUsesConnectedTiles(feature):reader.planOverview))continue;
        if (feature.kind === "terrain") {
          const kind = illustrated && version !== undefined ? terrainIllustrationFor(feature.tile, version, feature) : undefined;
          const edges = illustrated && illustratedAreaEdge(kind, feature.classification);
          if (edges) for (const edge of edges) base.push(`<polygon points="${points}" fill="none" stroke="${edge.color}" stroke-width="${edge.pixels * unit}" stroke-linejoin="round"/>`);
          const bounds=featureBounds(feature),portal=reader.planPortalTile?.(layer.id,Math.floor(bounds.x0),Math.floor(bounds.y0));
          const tile=feature.floorPlan?.role==="door"||feature.floorPlan?.role==="window"?portal??feature.tile:feature.tile;
          const pattern=fill(tile,kind,!!reader.planOverview&&!feature.floorPlan&&!!planWaterSurface(tile,version));
          const biome=illustrated&&illustratedBiomeEdge(kind);
          if(!biome){
            base.push(`<polygon points="${points}" fill="${pattern}" fill-rule="evenodd"/>`);
          }else{
            const x=Math.max(area.x,bounds.x0+offset),y=Math.max(area.y,bounds.y0);
            const width=Math.min(area.x+area.width,bounds.x1+offset)-x,height=Math.min(area.y+area.height,bounds.y1)-y;
            if(width<=0||height<=0)continue;
            const id=`biome${biomeCount++}`;
            defs.set(id,`<polygon id="${id}" points="${points}" fill-rule="evenodd"/>`);
            const edge=biome.map(({pixels,opacity})=>`<use xlink:href="#${id}" fill="none" stroke="#000000" stroke-width="${pixels*unit}" stroke-opacity="${opacity}" stroke-linejoin="round"/>`).join("");
            defs.set(`${id}mask`,`<mask id="${id}mask" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${width}" height="${height}"><use xlink:href="#${id}" fill="#ffffff"/>${edge}</mask>`);
            base.push(`<use xlink:href="#${id}" fill="${pattern}" mask="url(#${id}mask)"/>`);
            drawCount+=biome.length+1;
          }
        } else {
          const route = rail || illustrated && version !== undefined && illustratedRoute(feature.tile, version, feature.classification)
            || reader.planOverview && !planDetail && planRouteSurface(feature.tile);
          const path = (color: string, weight: number) => `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"/>`;
          if (route) for(const {color,width} of routeSurfaceStrokes(feature.width,1/unit,route))base.push(path(color,width));
          else base.push(path(fill(wideRoadSurface(feature,version)??feature.tile),feature.width));
        }
      }
      for(const {x,y,tile} of reader.planConnectedCells?.(layer.id,{x0:area.x,y0:area.y,x1:area.x+area.width,y1:area.y+area.height},planDetail)??[])base.push(rect(x,y,1,1,fill(tile)));
      for (const span of reader.overviewSpans?.(layer.id, { x0: area.x, y0: area.y, x1: area.x + area.width, y1: area.y + area.height }) ?? []) {
        if (span.clear) cutouts.push(rect(span.x, span.y, span.width, span.height, "#000000", span.opacity));
        if (span.tile) tiles.push(rect(span.x, span.y, span.width, span.height, fill(span.tile), span.opacity));
      }
    }
    for (const object of reader.objects.filter(object => object.layer === layer.id)) for (const offset of wrap) {
      const pose = objectDrawing(object), x = pose.x + offset;
      if (x + pose.width < area.x || x - pose.width > area.x + area.width || pose.y + pose.height < area.y || pose.y - pose.height > area.y + area.height) continue;
      drawings.push(`<g transform="translate(${x} ${pose.y}) rotate(${pose.turn * 90}) scale(${pose.mirrorX ? -1 : 1} ${pose.mirrorY ? -1 : 1})">${tileStamp(object.tile, -pose.width / 2, -pose.height / 2, pose.width, pose.height)}</g>`);
    }
    for (const feature of features) for (const offset of wrap) {
      if (feature.kind === "boundary") {
        if (reader.hideGeographicBoundaries) continue;
        const points = terrainOutline(feature, reader.sky).map(point => `${point.x + offset},${point.y}`).join(" ");
        const tag = feature.closed ? "polygon" : "polyline";
        const weight = reader.geographicPresentation === "political" ? 1.55 : 1;
        drawings.push(`<${tag} points="${points}" fill="none" stroke="${feature.color}" stroke-width="${unit * feature.width * weight}"/>`);
      }
      if (feature.kind === "marker") drawings.push(tileStamp(feature.tile, feature.point.x + offset - feature.size * unit / 2, feature.point.y - feature.size * unit / 2, feature.size * unit, feature.size * unit));
      if (options.labels && (feature.kind === "label" || feature.kind === "marker" && feature.showName)) {
        drawings.push(`<text x="${feature.point.x + offset}" y="${feature.point.y - 6 * unit}" font-family="sans-serif" font-size="${unit * (feature.kind === "label" ? feature.size : 14)}" text-anchor="middle" fill="${feature.kind === "label" ? feature.color : "#ffe3a1"}" stroke="#101722" stroke-width="${unit * .35}">${exportXml(feature.name)}</text>`);
      }
    }
    const id = `cut${index}`;
    if (cutouts.length) defs.set(id, `<mask id="${id}" maskUnits="userSpaceOnUse" x="${area.x}" y="${area.y}" width="${area.width}" height="${area.height}">${rect(area.x, area.y, area.width, area.height, "#ffffff")}${cutouts.join("")}</mask>`);
    layers.push(`<g opacity="${layer.opacity}"><g${cutouts.length ? ` mask="url(#${id})"` : ""}>${base.join("")}</g>${tiles.join("")}${drawings.join("")}</g>`);
    drawCount += tiles.length + base.length + cutouts.length + drawings.length;
    if (drawCount > 120_000) throw new WorldError("This scene is too dense for the selected export. Use a smaller area or fewer layers.", 413);
  }
  let grid = "";
  const box={x0:area.x,y0:area.y,x1:area.x+area.width,y1:area.y+area.height};
  if(options.information&&reader.information){
    const cells=[];
    for(const p of reader.information(box)){
      if(++drawCount>120000)throw new WorldError("Choose a smaller gameplay overlay area.",413);
      cells.push(rect(p.x,p.y,1,1,"#"+p.color.toString(16).padStart(6,"0")));
    }
    layers.push('<g opacity=".54">'+cells.join("")+'</g>');
  }
  if(options.grid&&reader.grid){
    const g=reader.grid;
    gridSegments(g,box,1/unit,(x,y,a,b)=>{grid+="M"+x+" "+y+"L"+a+" "+b;});
    if(!grid)throw new WorldError("Grid spacing is too small or outside this export. Increase resolution, reduce the area or turn off the grid.",413);
    grid='<path d="'+grid+'" stroke="'+g.color+'" fill="none" stroke-opacity="'+g.opacity+'" stroke-width="'+unit*g.thickness+'"/>';
  }else if (options.grid) {
    for (let n = 0; n <= area.width; n++) grid += `M${area.x + n} ${area.y}V${area.y + area.height}`;
    for (let n = 0; n <= area.height; n++) grid += `M${area.x} ${area.y + n}H${area.x + area.width}`;
    grid = `<path d="${grid}" stroke="#687887" stroke-opacity=".74" stroke-width="${unit * .7}"/>`;
  }
  const terrain = await Promise.all(terrainDefs.values());
  return `${svgOpen(size, view)}<defs>${[...defs.values(), ...terrain].join("")}</defs>${rect(area.x, area.y, area.width, area.height, background)}${layers.join("")}${grid}</svg>`;
}

function linesFor(source: Source, options: PixelMapExportOptions) {
  const scale = source.document.calibration;
  const scaleText = scale
    ? `Each map cell represents ${formatMapDistance(scale.x, scale.unit, "en-US")} by ${formatMapDistance(scale.y, scale.unit, "en-US")}.`
    : "Illustrative map. No physical distance is assigned.";
  const range = options.area;
  return [
    ...(options.scale ? [scaleText] : []),
    ...(options.legend ? [`Saved ${options.rendering} · ${range.width} by ${range.height} cells · ${options.grid ? "Grid shows each logical cell" : "Cell grid hidden"}`] : []),
    ...source.credits,
  ];
}

function textBlock(title: string, captions: string[], width: number, font = 13) {
  const maxChars = Math.max(12, Math.floor((width - 24) / (font * .66)));
  const wrap = (line: string, limit: number) => line.match(new RegExp(`.{1,${limit}}(?:\\s|$)|.{1,${limit}}`, "gu")) ?? [];
  const lines = captions.flatMap(line => wrap(line, maxChars));
  const heading = title ? wrap(title, Math.max(8, Math.floor(maxChars / 1.45))) : [];
  const height = heading.length * font * 2.1 + lines.length * font * 1.4 + 16;
  if (height > 1_500) throw new WorldError("The required attribution does not fit this export. Choose a wider output.", 413);
  return {
    height: Math.ceil(height),
    svg: (offset: number) => {
      const position = offset + 13;
      return `${rect(0, offset, width, height, "#f5f2eb")}<text x="12" y="${position}" fill="#18222b" font-family="sans-serif" font-size="${font}">${heading.map((line, index) => `<tspan x="12" dy="${font * (index ? 1.55 : .76)}" font-size="${font * 1.45}" font-weight="bold">${exportXml(line.trim())}</tspan>`).join("")}${lines.map(line => `<tspan x="12" dy="${font * 1.4}">${exportXml(line.trim())}</tspan>`).join("")}</text>`;
    },
  };
}

async function toPng(svg: string) {
  if (Buffer.byteLength(svg) > PIXEL_EXPORT_MAX_BYTES) throw new WorldError("The source scene exceeds the export allowance. Choose fewer layers or a smaller area.", 413);
  return sharp(Buffer.from(svg), { limitInputPixels: 24_000_000 }).timeout({ seconds: 15 }).png().toBuffer();
}

async function raster(source: Source, options: PixelMapExportOptions, area = options.area) {
  const size = pixelExportSize(area, options.longEdge);
  return { size, bytes: await toPng(await paint(source, options, area, size)) };
}

export async function renderPixelMapOutput(source: Source, options: PixelMapExportOptions) {
  const lines = linesFor(source, options);
  const title = options.title ? source.title : "";
  if (options.format === "pdf") {
    const pdf = await PDFDocument.create();
    pdf.setTitle(source.title);
    const marks = await pdf.embedFont(StandardFonts.Helvetica);
    const dimensions = planPixelMapPrint({ ...options, print: "fit" },0,0);
    const available = dimensions.width - 2 * dimensions.margin;
    const heading = textBlock(title, [], Math.round(available * 2), 19);
    const attribution = textBlock("", lines, Math.round(available * 2), 15);
    const header = title ? Math.max(30,heading.height / 2 + 4) : 18;
    const footer = lines.length ? Math.max(80,attribution.height / 2 + 22) : 24;
    const print = planPixelMapPrint(options,header,footer);
    const titleImage = title ? await pdf.embedPng(await toPng(`${svgOpen({ width: Math.round(available * 2), height: heading.height })}${heading.svg(0)}</svg>`)) : undefined;
    const creditImage = lines.length ? await pdf.embedPng(await toPng(`${svgOpen({ width: Math.round(available * 2), height: attribution.height })}${attribution.svg(0)}</svg>`)) : undefined;
    let totalBytes = 0;
    for (const area of print.pages) {
      const page = pdf.addPage([print.width, print.height]);
      const { bytes } = await raster(source, options, area);
      totalBytes += bytes.length;
      if (totalBytes > PIXEL_EXPORT_MAX_BYTES) throw new WorldError("These exact print pages exceed 32 MiB. Choose a smaller map area or lower resolution.", 413);
      const image = await pdf.embedPng(bytes);
      const width = area.width * print.cell, height = area.height * print.cell;
      const left = print.margin, bottom = print.height - print.margin - header - height;
      page.drawImage(image, { x: left, y: bottom, width, height });
      if (titleImage) page.drawImage(titleImage,
        { x: left, y: print.height - print.margin - heading.height / 2, width: available, height: heading.height / 2 });
      if (creditImage) page.drawImage(creditImage,
        { x: left, y: print.margin + 17, width: available, height: attribution.height / 2 });
      const folio = `Tile ${area.row}.${area.column} | Columns ${area.x + 1}-${area.x + area.width}, rows ${area.y + 1}-${area.y + area.height}${options.print === "tiled" ? ` | ${options.cellMm} mm per 3 ft cell | Print at 100%` : ""}`;
      page.drawText(folio, { x: left, y: print.margin + 5, font: marks, size: 8 });
      if (options.print === "tiled") for (const x of [left, left + width]) for (const y of [bottom, bottom + height]) {
        page.drawLine({ start: { x: x - 3, y }, end: { x: x + 3, y }, thickness: .4 });
        page.drawLine({ start: { x, y: y - 3 }, end: { x, y: y + 3 }, thickness: .4 });
      }
    }
    return { bytes: Buffer.from(await pdf.save()), contentType: "application/pdf" };
  }

  const map = await raster(source, options);
  const hasText = !!title || lines.length > 0;
  const width = hasText ? Math.max(256, map.size.width) : map.size.width;
  const block = textBlock(title, lines, width);
  const size = { width, height: map.size.height + (hasText ? block.height : 0) };
  const boxed = `${svgOpen(size)}<title>${exportXml(title || "Saved Atlas map")}</title><desc>Flattened raster map artwork with vector export captions.</desc><image x="${(width - map.size.width) / 2}" y="0" width="${map.size.width}" height="${map.size.height}" xlink:href="${photo(map.bytes)}"/>${hasText ? block.svg(map.size.height) : ""}</svg>`;
  if (options.format === "svg") return { bytes: Buffer.from(boxed), contentType: "image/svg+xml" };
  if (options.format === "png") return { bytes: hasText ? await toPng(boxed) : map.bytes, contentType: "image/png" };
  return { bytes: await sharp(hasText ? await toPng(boxed) : map.bytes).flatten({ background: "#ffffff" }).jpeg({ quality: options.quality }).toBuffer(), contentType: "image/jpeg" };
}
