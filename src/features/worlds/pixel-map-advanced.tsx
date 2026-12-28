"use client";

import { useState } from "react";
import { CardPanel } from "@/components/cards";
import { MAP_FAMILY_BOUNDS } from "@/features/map-rendering/map-family";
import type { MapDraft } from "@/features/map-rendering/map-edit";
import { resizeOffset, type ResizeAnchor } from "@/features/map-rendering/map-operations";

const positions = [
  ["north-west","Top left"], ["north-center","Top center"], ["north-east","Top right"],
  ["center-west","Middle left"], ["center-center","Center"], ["center-east","Middle right"],
  ["south-west","Bottom left"], ["south-center","Bottom center"], ["south-east","Bottom right"],
] as const;

export function PixelMapAdvanced({ draft, disabled, onResize }: {
  draft: MapDraft;
  disabled: boolean;
  onResize: (width: number, height: number, anchor: ResizeAnchor) => void;
}) {
  const map=draft.document;
  const [width, setWidth] = useState(map.width);
  const [height, setHeight] = useState(map.height);
  const [anchor, setAnchor] = useState<ResizeAnchor>("north-west");
  const limits=MAP_FAMILY_BOUNDS[map.family];
  const {dx,dy}=resizeOffset(map,width,height,anchor);
  const valid=Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&width<=limits.width&&height<=limits.height;
  const crop=width<map.width||height<map.height;
  const w=Math.max(width,map.width),h=Math.max(height,map.height);
  return <CardPanel><fieldset disabled={disabled}>
    <details className="mt-4"><summary>Resize map</summary>
      <p>Current canvas {map.width} × {map.height}. The anchor stays fixed. Adding space keeps artwork and cell distances at their original size.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label>Proposed width<input className="st-control w-24" type="number" min={1} max={limits.width} value={width||""} onChange={e=>setWidth(Number(e.target.value))}/></label>
        <label>Proposed height<input className="st-control w-24" type="number" min={1} max={limits.height} value={height||""} onChange={e=>setHeight(Number(e.target.value))}/></label>
        <label>Resize anchor<select aria-label="Resize anchor" className="st-control" value={anchor} onChange={e=>setAnchor(e.target.value as ResizeAnchor)}>
          {positions.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        {valid?<div className="w-full text-sm">
          <svg role="img" aria-label="Canvas resize preview" viewBox={`0 0 ${w} ${h}`} className="h-28 w-full bg-black/25">
            <rect x={Math.max(0,dx)} y={Math.max(0,dy)} width={map.width} height={map.height} fill="#c44b54"/>
            <rect x={Math.max(0,-dx)} y={Math.max(0,-dy)} width={width} height={height} fill="#25476e"/>
            <rect x={Math.abs(dx)} y={Math.abs(dy)} width={Math.min(width,map.width)} height={Math.min(height,map.height)} fill="#5db69e"/>
          </svg>
          <p>Green stays · Blue adds space · Red crops</p>
          <p>{width} × {height} cells · Shift {dx} across and {dy} down.</p>
          {crop&&<p role="alert">Shrinking removes content in red, including complete shapes that cross the edge. Save first to keep a recoverable revision. Review the affected content before confirming.</p>}
        </div>:<p role="alert">Use whole numbers from 1 up to {limits.width} wide and {limits.height} high.</p>}
        <button className="st-button" disabled={!valid||width===map.width&&height===map.height} onClick={()=>onResize(width,height,anchor)}>Review resize</button>
      </div>
      <p>Choose Top left to expand without moving linked coordinates. Check locks and protected areas before shifting or cropping.</p>
    </details></fieldset>
    <p className="text-sm">Undo retains up to 100 actions within a 32 MiB history budget. Saving creates a separate database revision.</p>
  </CardPanel>;
}
