"use client";

import type { MapConstructionSketch } from "@/features/map-rendering/map-geography";
import { FLOOR_PLAN_TOOLS, floorPlanName, type FloorPlanRole, type FloorPlanTool } from "@/features/map-rendering/floor-plan";
import { mapToolGuidance } from "./pixel-map-tool-guidance";

export function PixelFloorPlanTools({ tool, onTool, disabled, canHide, sketch, onFinish, onRemoveCorner, onCancel }: {
  tool: string;
  onTool: (tool: FloorPlanTool) => void;
  disabled: boolean;
  canHide: boolean;
  sketch?: MapConstructionSketch;
  onFinish: () => void;
  onRemoveCorner: () => void;
  onCancel: () => void;
}) {
  return <details open className="mt-4">
    <summary>Floor plan</summary>
    <p className="text-sm">Choose a floor in Artwork, then drag a room or click two opposite corners. Draw the perimeter with a stone or timber wall piece. The wall joins at corners and junctions on this layer. Doors and windows placed beside one straight wall snap into it. Drag along a wall for a wide opening.</p>
    <div role="toolbar" aria-label="Floor-plan tools" className="flex flex-wrap gap-2">
      {(Object.entries(FLOOR_PLAN_TOOLS) as [FloorPlanRole, string][]).map(([role, label]) => {
        const value = `plan-${role}` as const;
        return <button key={role} type="button" className="st-button is-secondary" title={mapToolGuidance[value]} disabled={disabled || !!sketch && (sketch.floorPlan !== role || !!sketch.hiddenFloorPlan)} aria-pressed={tool === value} onClick={() => onTool(value)}>{label}</button>;
      })}
      {canHide && <>
        <button type="button" className="st-button is-secondary" title={mapToolGuidance["plan-secret-door"]} disabled={disabled || !!sketch} aria-pressed={tool === "plan-secret-door"} onClick={() => onTool("plan-secret-door")}>Place secret door</button>
        <button type="button" className="st-button is-secondary" title={mapToolGuidance["plan-secret-passage"]} disabled={disabled || !!sketch && !sketch.hiddenFloorPlan} aria-pressed={tool === "plan-secret-passage"} onClick={() => onTool("plan-secret-passage")}>Draw secret passage</button>
      </>}
    </div>
    {sketch?.floorPlan && <>
      <p role="status">{sketch.hiddenFloorPlan ? "Secret passage" : floorPlanName(sketch.floorPlan)} draft retained. {sketch.floorPlan === "room" ? "Choose the opposite corner on the map." : "Add more corners or finish the path."}</p>
      <div className="flex flex-wrap gap-2">
        {sketch.floorPlan !== "room" && <>
          <button type="button" className="st-button" disabled={disabled || sketch.points.length < 2} onClick={onFinish}>Finish path</button>
          <button type="button" className="st-button is-secondary" disabled={disabled || sketch.points.length < 2} onClick={onRemoveCorner}>Remove last path corner</button>
        </>}
        <button type="button" className="st-button is-secondary" disabled={disabled} onClick={onCancel}>Cancel floor plan outline</button>
      </div>
    </>}
  </details>;
}
