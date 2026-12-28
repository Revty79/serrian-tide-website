import { MAP_FAMILY_BOUNDS, type MapFamily } from "./map-family";

type Size = readonly [width: number, height: number];
const square = (...sizes: number[]): Size[] => sizes.map(size => [size, size]);
const choices: Record<MapFamily, Size[]> = {
  tactical: square(24, 40, 80), building: square(24, 48, 96), interior: square(24, 48, 96),
  mobile: square(24, 48, 96), underground: square(64, 128, 256), local: square(32, 64, 128),
  settlement: square(128, 256, 512), regional: square(256, 512, 1024),
  continental: square(512, 1024, 2048), world: [[1024, 512], [2048, 1024], [4096, 2048]],
  galaxy: square(256, 512, 1024), "star-system": square(128, 256, 512),
  constellation: square(64, 128, 256), "sky-chart": square(128, 256, 512),
};

export function startingSizes(family: MapFamily, largeMaps = true) {
  const bounds = largeMaps ? MAP_FAMILY_BOUNDS[family] : { width: 1024, height: 1024 };
  return choices[family].filter(([w,h]) => w <= bounds.width && h <= bounds.height);
}

export function recommendedSize(family: MapFamily, largeMaps = true): Size {
  const sizes = startingSizes(family, largeMaps);
  return sizes[1] ?? sizes[0];
}
