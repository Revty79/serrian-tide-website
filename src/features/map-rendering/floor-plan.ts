import { z } from "zod";
import type { MapDocument } from "./map-document";
import type { GeographicPoint } from "./map-geography";

const floorPlanRole = z.enum(["room", "corridor", "wall", "door", "window", "opening", "stairs"]);
export type FloorPlanRole = z.infer<typeof floorPlanRole>;

export const FLOOR_PLAN_TOOLS: Record<FloorPlanRole, string> = {
  room: "Draw room",
  corridor: "Draw corridor",
  wall: "Draw wall",
  door: "Place door",
  window: "Place window",
  opening: "Place opening",
  stairs: "Place stairs",
};

export const floorPlanDetails = z.object({
  role: floorPlanRole,
  description: z.string().max(2000).optional(),
  refereeNotes: z.string().max(4000).optional(),
}).strict();

export const floorPlanStroke = floorPlanRole.extract(["room", "corridor", "wall"]);
export type FloorPlanTool = `plan-${FloorPlanRole}` | "plan-secret-door" | "plan-secret-passage";

export function floorPlanToolIsHidden(tool: string) {
  return tool === "plan-secret-door" || tool === "plan-secret-passage";
}

export function floorPlanRoleFor(tool: string): FloorPlanRole | undefined {
  if (tool === "plan-secret-door") return "door";
  if (tool === "plan-secret-passage") return "corridor";
  if (!tool.startsWith("plan-")) return;
  const parsed = floorPlanRole.safeParse(tool.slice(5));
  return parsed.success ? parsed.data : undefined;
}

export function supportsFloorPlans(family: MapDocument["family"]) {
  return ["building", "interior", "underground", "mobile", "local", "tactical", "settlement"].includes(family);
}

export function floorRectangle(a: GeographicPoint, b: GeographicPoint): GeographicPoint[] {
  const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x) + 1;
  const top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y) + 1;
  return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
}

export function openingRectangle(start: GeographicPoint, end: GeographicPoint): GeographicPoint[] {
  const horizontal = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  return floorRectangle(start, horizontal ? { x: end.x, y: start.y } : { x: start.x, y: end.y });
}

/** Keep hand-drawn corners on cell lines and allow an L turn in one gesture. */
export function extendFloorPath(points: readonly GeographicPoint[], end: GeographicPoint) {
  const start = points.at(-1);
  if (!start) return [end];
  if (start.x === end.x && start.y === end.y) return [...points];
  if (start.x === end.x || start.y === end.y) return [...points, end];
  const corner = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
    ? { x: end.x, y: start.y }
    : { x: start.x, y: end.y };
  return [...points, corner, end];
}

export function floorPlanName(role: FloorPlanRole) {
  return role === "stairs" ? "Stairs" : role[0].toUpperCase() + role.slice(1);
}
