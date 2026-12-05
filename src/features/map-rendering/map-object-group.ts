import { mapDocument, type MapDocument, type MapObject } from "./map-document";
import { structureBounds } from "./map-structures";
import { requireUnprotectedArea } from "./map-edit-protection";

export const MAP_OBJECT_GROUP_LIMIT = 128;

export function reviewMapObjectMove(document: MapDocument, ids: readonly string[], dx: number, dy: number, destinationLayer?: string) {
  const selected = new Set(ids);
  if (!selected.size || selected.size > MAP_OBJECT_GROUP_LIMIT) throw Error("Choose between 1 and 128 objects.");
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) throw Error("Enter offsets in whole map cells.");
  const layers = new Set(document.layers.filter(layer => layer.visible && !layer.locked).map(layer => layer.id));
  if (destinationLayer && !layers.has(destinationLayer)) throw Error("Choose a visible, unlocked layer to move the objects to.");
  const moving = document.objects.filter(object => selected.has(object.id));
  if (moving.length !== selected.size || moving.some(object => !layers.has(object.layer) || object.structure?.mobile || object.structure?.protected)) {
    throw Error("Move only visible, unlocked objects. Use the individual editing tools for protected structures and vehicles.");
  }
  if (!dx && !dy && (!destinationLayer || moving.every(object => object.layer === destinationLayer))) {
    throw Error("Choose a different layer or a nonzero offset in whole map cells.");
  }
  const stationary = document.objects.filter(object => !selected.has(object.id)).map(object => ({ object, bounds: structureBounds(object) }));
  const positions = moving.map(object => {
    requireUnprotectedArea(document, object.layer, structureBounds(object));
    const x = object.x + dx;
    return { ...object, layer: destinationLayer ?? object.layer, x: document.wrapEastWest ? (x % document.width + document.width) % document.width : x, y: object.y + dy };
  });
  const originalLayers = new Map(moving.map(object => [object.id, object.layer]));
  const candidates = destinationLayer ? [...stationary, ...positions.map(object => ({object, bounds:structureBounds(object)}))] : stationary;
  const overlaps = new Set<string>();
  for (const object of positions) {
    // Group moves keep its internal spacing. Report overlaps with other
    // authored object footprints, including ordinary decorations.
    const bounds = structureBounds(object);
    requireUnprotectedArea(document, object.layer, bounds);
    if (bounds.y0 < 0 || bounds.y1 > document.height ||
        (document.wrapEastWest ? bounds.x1 - bounds.x0 > document.width : bounds.x0 < 0 || bounds.x1 > document.width)) {
      throw Error("The complete arrangement must fit inside the map.");
    }
    for (const { object: other, bounds: candidate } of candidates) {
      if (other.layer !== object.layer) continue;
      if (originalLayers.has(other.id) && originalLayers.get(other.id) === originalLayers.get(object.id)) continue;
      if (bounds.y0 >= candidate.y1 || bounds.y1 <= candidate.y0) continue;
      const offsets = document.wrapEastWest ? [-document.width, 0, document.width] : [0];
      if (offsets.some(offset => bounds.x0 < candidate.x1 + offset && bounds.x1 > candidate.x0 + offset)) overlaps.add(other.id);
    }
  }
  const moves = new Map<string, MapObject>(positions.map(object => [object.id, object]));
  const updated = mapDocument.parse({ ...document, objects: document.objects.map(object => moves.get(object.id) ?? object) });
  return { document: updated, positions, overlapCount: overlaps.size };
}
