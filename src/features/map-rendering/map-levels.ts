import { z } from "zod";
import { featurePoints, type MapGeographicFeature } from "./map-geography";
import type { MapDocument } from "./map-document";

export const MAP_LEVEL_LIMIT = 128;
export const MAP_LEVEL_ORDER_LIMIT = 10000;

const cell = z.number().int().min(0).max(32767);
export const mapLevel = z.object({
  rootId: z.uuid(),
  order: z.number().int().min(-MAP_LEVEL_ORDER_LIMIT).max(MAP_LEVEL_ORDER_LIMIT),
  reference: z.object({ x: cell, y: cell }).strict(),
}).strict();
export type MapLevel = z.infer<typeof mapLevel>;

export function supportsMapLevels(family: MapDocument["family"]) {
  return family === "building" || family === "interior" || family === "underground" || family === "mobile";
}

export function levelReferenceOutlines(source: MapDocument, target: MapDocument): MapGeographicFeature[] {
  const layer = target.layers.find(entry => entry.visible);
  if (!layer || !source.level || !target.level || source.level.rootId !== target.level.rootId) return [];
  const dx = target.level.reference.x - source.level.reference.x;
  const dy = target.level.reference.y - source.level.reference.y;
  const common = { layer: layer.id, name: "Level reference", classification: "Level reference", geographyId: null, visible: true, protected: true, minZoom: .00001, maxZoom: 8, kind: "boundary" as const, color: "#aab9ef", width: 1 };
  const outlines: MapGeographicFeature[] = [{ ...common, id: "level-reference-border", closed: true, points: [{ x: dx, y: dy }, { x: dx + source.width, y: dy }, { x: dx + source.width, y: dy + source.height }, { x: dx, y: dy + source.height }] }];
  const visible = new Set(source.layers.filter(entry => entry.visible).map(entry => entry.id));
  for (const feature of source.geography ?? []) {
    if (outlines.length >= MAP_LEVEL_LIMIT) break;
    if (!feature.visible || !visible.has(feature.layer) || (feature.floorPlan?.role !== "room" && feature.floorPlan?.role !== "wall")) continue;
    const points = featurePoints(feature).map(point => ({ x: point.x + dx, y: point.y + dy }));
    outlines.push({ ...common, id: `level-reference-${feature.id}`, closed: feature.kind === "terrain", points });
  }
  return outlines;
}
