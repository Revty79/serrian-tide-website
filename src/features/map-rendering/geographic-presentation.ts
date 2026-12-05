import { bundledArtworkById } from "./bundled-artwork";
import type { MapTile } from "./model";

export const geographicPresentations = ["illustrated", "cartographic", "political"] as const;
export type GeographicPresentation = typeof geographicPresentations[number];

export const terrainIllustrations = [
  "land", "grassland", "foothills", "mountains", "snowy-peaks", "cliffs", "plateau", "rock",
  "forest", "evergreen", "jungle", "dunes", "wetland", "farmland", "snow", "ice", "ocean", "shallows", "lake", "beach",
] as const;
export type TerrainIllustration = typeof terrainIllustrations[number];
export const terrainIllustrationLabels: Record<TerrainIllustration, string> = {
  land: "Land and coast", grassland: "Grassland", foothills: "Foothills", mountains: "Mountain range",
  "snowy-peaks": "Snowy peaks", cliffs: "Cliffs and canyons", plateau: "Plateau", rock: "Rocky terrain",
  forest: "Broadleaf forest", evergreen: "Evergreen forest", jungle: "Tropical canopy", dunes: "Desert dunes",
  wetland: "Wetland", farmland: "Fields and farms", snow: "Snow and tundra", ice: "Ice", ocean: "Deep ocean",
  shallows: "Coastal shallows", lake: "Lake", beach: "Sand and beaches",
};

const starterGround: readonly (TerrainIllustration | undefined)[] = [
  "grassland", "rock", "beach", "rock", "lake", "ocean", "shallows", "wetland", "beach", "forest", "grassland", "snow", "rock",
];
const terrainPack: readonly (TerrainIllustration | undefined)[] = [
  "rock", "dunes", "farmland", "wetland", "forest", "evergreen", "jungle", "snow", "ocean", "shallows", "beach", "ice", "rock",
];

const starterTerrainFrames: Record<TerrainIllustration, number> = {
  land: 0, grassland: 0, foothills: 0, mountains: 3, "snowy-peaks": 11, cliffs: 3, plateau: 8, rock: 3,
  forest: 9, evergreen: 9, jungle: 9, dunes: 2, wetland: 7, farmland: 10, snow: 11, ice: 11,
  ocean: 5, shallows: 6, lake: 4, beach: 2,
};

export function starterTerrainTile(kind: TerrainIllustration, version: number): MapTile | undefined {
  const frame = starterTerrainFrames[kind];
  if (version === 2) return { artwork: "starter", frame };
  if (version === 1) {
    const coarse = kind === "ocean" || kind === "shallows" ? 4 : kind === "cliffs" || kind === "plateau" || kind === "rock" ? 3 : frame <= 4 ? frame : 0;
    return { artwork: "starter", frame: coarse };
  }
}

/** An explicit area illustration travels with the outline. Existing Atlas maps
 * can also use their saved terrain classification and pinned stock frames. */
export function terrainIllustrationFor(tile: Pick<MapTile, "artwork" | "frame">, version: number, area?: { illustration?: TerrainIllustration; classification: string }) {
  if (area?.illustration) return area.illustration;
  const pack=tile.artwork==="starter"?undefined:bundledArtworkById(tile.artwork);
  if(tile.artwork!=="starter"&&(pack?.slug!=="terrain"||pack.version!==version))return undefined;
  const classification = area?.classification.trim() ?? "";
  if (/\b(?:landmass|islands?|continent)\b/i.test(classification)) return "land";
  if (/\bland ice\b/i.test(classification)) return "ice";
  if (/\b(?:snowy peaks?|snow-covered mountains?|alpine range)\b/i.test(classification)) return "snowy-peaks";
  if (/\b(?:mountains?|cordillera)\b/i.test(classification)) return "mountains";
  if (/\b(?:foothills?|hills?)\b/i.test(classification)) return "foothills";
  if (/\b(?:cliffs?|canyons?|escarpment)\b/i.test(classification)) return "cliffs";
  if (/\bplateau\b/i.test(classification)) return "plateau";
  if (/\b(?:tropical forest|rainforest|jungle)\b/i.test(classification)) return "jungle";
  if (/\b(?:boreal|conifers?|evergreen|taiga)\b/i.test(classification)) return "evergreen";
  if (/\b(?:forest|woodland)\b/i.test(classification)) return "forest";
  if (/\b(?:dunes?|deserts?|arid)\b/i.test(classification)) return "dunes";
  if (/\b(?:wetlands?|marsh|swamp)\b/i.test(classification)) return "wetland";
  if (/\b(?:farmland|agriculture|fields)\b/i.test(classification)) return "farmland";
  if (/\b(?:lakes?|freshwater)\b/i.test(classification)) return "lake";
  if (tile.artwork === "starter") {
    if (version === 2) return starterGround[tile.frame];
    if (version === 1 && tile.frame <= 4) return starterGround[tile.frame];
    return undefined;
  }
  return terrainPack[tile.frame];
}

export const illustratedCoast = [
  { color: "#175f79", pixels: 9.5 }, { color: "#268a92", pixels: 6.5 }, { color: "#84c5b7", pixels: 3.5 }, { color: "#e3cc94", pixels: 1.6 },
] as const;
export const illustratedLake = [
  { color: "#365c46", pixels: 3.3 }, { color: "#6bc4bb", pixels: 1.3 },
] as const;
export const illustratedIceEdge = [
  { color: "#236d88", pixels: 5 }, { color: "#9ad5df", pixels: 2.2 },
] as const;

export function illustratedAreaEdge(kind: TerrainIllustration | undefined, classification: string) {
  return kind === "land" ? illustratedCoast : kind === "lake" ? illustratedLake
    : kind === "ice" && /\bland ice\b/i.test(classification) ? illustratedIceEdge : undefined;
}

const featheredBiomes = new Set<TerrainIllustration>([
  "grassland", "foothills", "mountains", "snowy-peaks", "plateau", "rock", "forest", "evergreen", "jungle", "dunes", "wetland", "farmland", "snow",
]);
const biomeEdge = [
  { pixels: 14, opacity: .22 }, { pixels: 8, opacity: .28 }, { pixels: 4, opacity: .35 }, { pixels: 1.5, opacity: .32 },
] as const;

export function illustratedBiomeEdge(kind: TerrainIllustration | undefined) {
  return kind && featheredBiomes.has(kind) ? biomeEdge : undefined;
}

export function planWaterSurface(tile:Pick<MapTile,"artwork"|"frame">,version?:number):TerrainIllustration|undefined{
  if(tile.artwork!=="starter"||version!==2)return;
  if(tile.frame===4||tile.frame===5)return "lake";
  if(tile.frame===6)return "shallows";
}

export const planWaterRepeat={width:16,height:12};

type RouteSurface = { outline: string; center: string; minimumPixels: number; widthScale?: number; railGap?: number };

export function planRouteSurface(tile: Pick<MapTile, "artwork">): RouteSurface | undefined {
  if (bundledArtworkById(tile.artwork)?.slug === "utility-pipes") {
    // The opaque pipe occupies 18 pixels of a 64-pixel straight tile.
    return { outline: "#244448", center: "#75a4a0", minimumPixels: 1.8, widthScale: 18 / 64 };
  }
}

export function routeSurfaceWidth(width: number, pixelsPerCell: number, surface?: RouteSurface | false) {
  return surface ? Math.max(width * (surface.widthScale ?? 1), surface.minimumPixels / pixelsPerCell) : width;
}

const railSurface:RouteSurface={outline:"#594e43",center:"#c0b7a4",minimumPixels:2.4,widthScale:26/64,railGap:.55};

export function stockRailSurface(tile:Pick<MapTile,"artwork">,version?:number){
  const pack=bundledArtworkById(tile.artwork);
  return pack?.slug==="rail-track"&&pack.version===version?railSurface:undefined;
}

export function railUsesConnectedTiles(route:{width:number;points:readonly {x:number;y:number}[]}){
  return route.width===1&&route.points.slice(1).every((end,index)=>{
    const start=route.points[index];
    return start.x===end.x||start.y===end.y;
  });
}

export function routeSurfaceStrokes(width:number,pixelsPerCell:number,surface:RouteSurface){
  const weight=routeSurfaceWidth(width,pixelsPerCell,surface);
  const strokes=[{color:surface.outline,width:weight+1.15/pixelsPerCell},{color:surface.center,width:weight}];
  // At overview scale two steel edges surround the space between the rails.
  if(surface.railGap)strokes.push({color:surface.outline,width:weight*surface.railGap});
  return strokes;
}

export function illustratedRoute(tile: Pick<MapTile, "artwork" | "frame">, version: number, classification: string): RouteSurface | undefined {
  const kind = terrainIllustrationFor(tile, version);
  if (kind === "lake" || kind === "shallows" || kind === "ocean" || /\b(?:river|canal|stream|waterway)\b/i.test(classification)) {
    return { outline: "#204a61", center: "#70cfe0", minimumPixels: 1.9 };
  }
  if ((tile.artwork === "starter" && version === 2 && (tile.frame === 1 || tile.frame >= 48)) || /\b(?:road|highway|trail)\b/i.test(classification)) {
    return { outline: "#6e5638", center: "#ebd394", minimumPixels: 1.35 };
  }
}

/** World-space repeats use discrete density bands and the same phase in every
 * viewport crop. Wrapped worlds have whole horizontal periods at the seam. */
export function textureRepeat(unit: number, pixels: { width: number; height: number }, wrapWidth?: number) {
  const step = 2 ** Math.round(Math.log2(1 / unit));
  const width = step * pixels.width;
  const height = step * pixels.height;
  return { width: wrapWidth ? wrapWidth / Math.max(1, Math.round(wrapWidth / width)) : width, height };
}
