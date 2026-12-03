/** Owned browser benchmark inputs, never an owner World or persisted map. */
import type { MapRenderObject, MapRenderReader } from "../src/features/map-rendering/model";
export function rendererFixture(size: number, pixels: 32 | 64 | 128, revision = "fixture-1", layers = 3): MapRenderReader {
  const objects: MapRenderObject[] = [];
  for (let y = 8; y < size; y += 16) for (let x = 8; x < size; x += 16) {
    const n = objects.length;
    objects.push({ id: `object-${n}`, layer: "objects", tile: { artwork: "starter", frame: [8, 9, 10, 11, 12, 13, 14][n % 7] }, x, y, width: n % 7 === 4 ? 3 : 2, height: n % 7 === 4 ? 3 : 2, anchorX: 0.5, anchorY: 0.85, turn: n % 4 as 0 | 1 | 2 | 3, mirrorX: n % 3 === 0, mirrorY: false });
  }
  return {
    width: size, height: size, revision,
    artwork: [{ id: "starter", version: pixels, url: `/atlas-v2/starter/v1/tiles-${pixels}.png`, framePixels: pixels, columns: 4, rows: 4 }],
    layers: [{ id: "ground", visible: true, opacity: 1 }, { id: "details", visible: true, opacity: 0.85 }, { id: "objects", visible: true, opacity: 1 }, ...Array.from({ length: layers - 3 }, (_, i) => ({ id: `extra-${i}`, visible: true, opacity: 0.15 }))], objects,
    tileAt(layer, x, y) {
      if (x < 0 || y < 0 || x >= size || y >= size || layer === "objects") return null;
      if (layer.startsWith("extra-")) return { artwork: "starter", frame: 3 };
      if (layer === "details") return (x * 17 + y * 31) % 211 === 0 ? { artwork: "starter", frame: 10 } : null;
      const frame = x < size / 7 ? 4 : x % 40 === 20 && y % 40 === 20 ? 7 : x % 40 === 20 ? 6 : y % 40 === 20 ? 5 : x > size * 0.8 && y > size * 0.7 ? 2 : (x + y) % 29 === 0 ? 1 : 0;
      return { artwork: "starter", frame };
    },
  };
}
