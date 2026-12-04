import { z } from "zod";
import type { MapDocument } from "./map-document";
import type { StructureBounds } from "./map-structures";
import { structureBounds } from "./map-structures";
import { featureBounds } from "./map-geography";

export const mapEditArea = z.object({
  id: z.uuid(), layer: z.uuid(), name: z.string().trim().min(1).max(80),
  x: z.number().int().nonnegative(), y: z.number().int().nonnegative(),
  width: z.number().int().positive(), height: z.number().int().positive(),
}).strict();
export type MapEditArea = z.infer<typeof mapEditArea>;
export const MAP_EDIT_AREA_LIMIT = 32;

export function intersectProtectedArea(document: Pick<MapDocument, "protectedAreas" | "wrapEastWest" | "width">, layer: string, bounds: StructureBounds) {
  const shifts = document.wrapEastWest ? [-document.width, 0, document.width] : [0];
  return document.protectedAreas?.find(area => area.layer === layer && bounds.y0 < area.y + area.height && bounds.y1 > area.y
    && shifts.some(dx => bounds.x0 < area.x + area.width + dx && bounds.x1 > area.x + dx));
}

export function requireUnprotectedArea(document: MapDocument, layer: string, bounds: StructureBounds) {
  const area = intersectProtectedArea(document, layer, bounds);
  if (area) throw Error(`This edit reaches “${area.name}”. Review the protected area before changing it.`);
}

/** Cell edits check their scratch mutation before commit. Geometry edits and
 * background changes use the same area boundaries on their original layer. */
export function reviewProtectedConstruction(previous: MapDocument, next: MapDocument) {
  if (!previous.protectedAreas?.length) return;
  const protectChanges = <T extends { id: string; layer: string }>(old: T[], entries: T[], bounds: (item: T) => StructureBounds) => {
    const before = new Map(old.map(item => [item.id, item]));
    const after = new Map(entries.map(item => [item.id, item]));
    for (const item of old) {
      if (JSON.stringify(item) !== JSON.stringify(after.get(item.id))) requireUnprotectedArea(previous, item.layer, bounds(item));
    }
    for (const item of entries) {
      if (JSON.stringify(item) !== JSON.stringify(before.get(item.id))) requireUnprotectedArea(previous, item.layer, bounds(item));
    }
  };
  for (const area of previous.protectedAreas) {
    const old = previous.layers.find(layer => layer.id === area.layer);
    const current = next.layers.find(layer => layer.id === area.layer);
    if (JSON.stringify(old?.background) !== JSON.stringify(current?.background)) {
      throw Error(`Remove the “${area.name}” editing protection before replacing its layer background.`);
    }
  }
  protectChanges(previous.objects, next.objects, structureBounds);
  protectChanges(previous.geography ?? [], next.geography ?? [], featureBounds);
}
