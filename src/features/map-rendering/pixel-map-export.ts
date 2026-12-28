import { z } from "zod";
import { isGeographicOverview, type MapFamily } from "./map-family";

const positive = z.number().int().min(1).max(32768);
export const pixelExportBounds = z.object({
  x: z.number().int().min(0).max(32767), y: z.number().int().min(0).max(16383),
  width: positive, height: positive,
}).strict();
export type PixelExportBounds = z.infer<typeof pixelExportBounds>;
export const pixelMapExportOptions = z.object({
  mapId: z.uuid(), revision: z.number().int().positive(),
  audience: z.enum(["player", "referee"]),
  area: pixelExportBounds, rendering: z.enum(["detail", "overview"]),
  format: z.enum(["png", "jpeg", "svg", "pdf"]),
  layers: z.array(z.uuid()).max(16), information:z.boolean().optional(), longEdge: z.number().int().min(256).max(4096),
  quality: z.number().int().min(55).max(100), grid: z.boolean(), labels: z.boolean(),
  title: z.boolean(), scale: z.boolean(), legend: z.boolean(),
  background: z.enum(["transparent", "white", "dark"]),
  paper: z.enum(["Letter", "Legal", "A4", "A3"]),
  orientation: z.enum(["portrait", "landscape"]), marginsMm: z.number().min(5).max(35),
  print: z.enum(["fit", "tiled"]), cellMm: z.number().min(5).max(50),
}).strict();
export type PixelMapExportOptions = z.infer<typeof pixelMapExportOptions>;
export const PIXEL_EXPORT_DETAIL_SIDE = 512;
export const PIXEL_EXPORT_DETAIL_CELLS = 65_536;
export const PIXEL_EXPORT_MAX_BYTES = 32 * 1024 * 1024;
export const PIXEL_EXPORT_MAX_PAGES = 24;

export function pixelExportDetailFits(area: PixelExportBounds) {
  return Math.max(area.width, area.height) <= PIXEL_EXPORT_DETAIL_SIDE && area.width * area.height <= PIXEL_EXPORT_DETAIL_CELLS;
}

export function defaultPixelExportRendering(family: MapFamily, area: PixelExportBounds): PixelMapExportOptions["rendering"] {
  return isGeographicOverview(family) || !pixelExportDetailFits(area) ? "overview" : "detail";
}

export function pixelExportViewBounds(
  map: { width: number; height: number; wrapEastWest?: boolean },
  view: { x0: number; y0: number; x1: number; y1: number },
): PixelExportBounds {
  const x0 = Math.floor(view.x0), x1 = Math.ceil(view.x1);
  const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));
  const wraps = map.wrapEastWest && (x0 < 0 || x1 > map.width);
  if (wraps && view.x1 - view.x0 < map.width) {
    throw Error("This view crosses the east–west map seam. Pan away from the seam, export the entire map, or set separate cell bounds for each side.");
  }
  const x = wraps ? 0 : clamp(x0, map.width - 1);
  const right = wraps ? map.width : clamp(x1, map.width);
  const y = clamp(Math.floor(view.y0), map.height - 1);
  const bottom = clamp(Math.ceil(view.y1), map.height);
  if (right <= x || bottom <= y || view.x0 >= map.width || view.y0 >= map.height) {
    throw Error("Pan the canvas to show map cells before capturing this view.");
  }
  return { x, y, width: right - x, height: bottom - y };
}

export function pixelExportSize(bounds: PixelExportBounds, longEdge: number) {
  const scale = longEdge / Math.max(bounds.width, bounds.height);
  return { width: Math.max(1, Math.round(bounds.width * scale)), height: Math.max(1, Math.round(bounds.height * scale)) };
}

const millimetres = 72 / 25.4;
const paperMm = { Letter: [215.9, 279.4], Legal: [215.9, 355.6], A4: [210, 297], A3: [297, 420] } as const;

export function planPixelMapPrint(options: PixelMapExportOptions, header: number, footer: number) {
  const [short, long] = paperMm[options.paper].map(value => value * millimetres);
  const width = options.orientation === "landscape" ? long : short;
  const height = options.orientation === "landscape" ? short : long;
  const margin = options.marginsMm * millimetres;
  const insideWidth = width - 2 * margin, insideHeight = height - 2 * margin - header - footer;
  if (insideWidth < 24 || insideHeight < 24) throw Error("The selected margins and credits exceed this paper size.");
  const area = options.area;
  const cell = options.print === "tiled" ? options.cellMm * millimetres : Math.min(insideWidth / area.width, insideHeight / area.height);
  const across = options.print === "tiled" ? Math.floor(insideWidth / cell) : area.width;
  const down = options.print === "tiled" ? Math.floor(insideHeight / cell) : area.height;
  if (!across || !down) throw Error("The selected cell does not fit the page. Use larger paper or a smaller printed cell.");
  const columns = Math.ceil(area.width / across), rows = Math.ceil(area.height / down);
  if (columns * rows > PIXEL_EXPORT_MAX_PAGES) throw Error("The exact print scale would require more than 24 pages. Choose a smaller area, larger paper or smaller printed cells.");
  const pages: (PixelExportBounds & { column: number; row: number })[] = [];
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const dx = column * across, dy = row * down;
    pages.push({ x: area.x + dx, y: area.y + dy, width: Math.min(across, area.width - dx),
      height: Math.min(down, area.height - dy), column: column + 1, row: row + 1 });
  }
  return { width, height, margin, cell, pages };
}
