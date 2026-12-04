/** Logical cells, independent of artwork pixels and physical calibration. */
export const MAP_FAMILY_BOUNDS = Object.freeze({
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
export function isGeographicOverview(family: MapFamily | undefined) {
  return family === "world" || family === "continental" || family === "regional";
}

export function assertMapDimensions(family: MapFamily, width: number, height: number) {
  const limit = MAP_FAMILY_BOUNDS[family];
  if (![width, height].every(n => Number.isInteger(n) && n > 0) || width > limit.width || height > limit.height) throw Error(`${family} maps support 1–${limit.width} columns and 1–${limit.height} rows.`);
}
