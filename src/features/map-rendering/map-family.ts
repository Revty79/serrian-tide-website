/** Logical cells, independent of artwork pixels and physical calibration. */
export const MAP_FAMILY_BOUNDS = Object.freeze({
  galaxy: { width: 2048, height: 2048 },
  "star-system": { width: 2048, height: 2048 },
  constellation: { width: 1024, height: 1024 },
  "sky-chart": { width: 1024, height: 1024 },
  world: { width: 32768, height: 16384 },
  continental: { width: 16384, height: 16384 },
  regional: { width: 8192, height: 8192 },
  settlement: { width: 8192, height: 8192 },
  underground: { width: 4096, height: 4096 },
  building: { width: 1024, height: 1024 },
  interior: { width: 1024, height: 1024 },
  mobile: { width: 1024, height: 1024 },
  local: { width: 8192, height: 8192 },
  tactical: { width: 1024, height: 1024 },
});
export type MapFamily = keyof typeof MAP_FAMILY_BOUNDS;
export const MAP_FAMILIES=Object.keys(MAP_FAMILY_BOUNDS) as MapFamily[];

export const MAP_FAMILY_LABELS:Record<MapFamily,string>={
  galaxy:"Galaxy", "star-system":"Star system", constellation:"Constellation", "sky-chart":"Sky chart",
  world:"Planet or world", continental:"Continent", regional:"Region", settlement:"Settlement", underground:"Underground",
  building:"Building", interior:"Interior", mobile:"Ship, station or vehicle", local:"Local area", tactical:"Tactical map",
};

export function isCelestialFamily(family:MapFamily|undefined){
  return family==="galaxy"||family==="star-system"||family==="constellation"||family==="sky-chart";
}

export function hasGeographicTerrain(family: MapFamily | undefined) {
  return family === "world" || family === "continental" || family === "regional";
}

export function isGeographicOverview(family: MapFamily | undefined) {
  return hasGeographicTerrain(family) || isCelestialFamily(family);
}

export function assertMapDimensions(family: MapFamily, width: number, height: number) {
  const limit = MAP_FAMILY_BOUNDS[family];
  if (![width, height].every(n => Number.isInteger(n) && n > 0) || width > limit.width || height > limit.height) throw Error(`${family} maps support 1–${limit.width} columns and 1–${limit.height} rows.`);
}
