"use client";

import { useState } from "react";
import { CardPanel } from "@/components/cards";
import { MAP_FAMILY_BOUNDS } from "@/features/map-rendering/map-family";
import type { MapDraft } from "@/features/map-rendering/map-edit";
import type { ResizeAnchor } from "@/features/map-rendering/map-operations";

export function PixelMapAdvanced({ draft, disabled, onResize }: {
  draft: MapDraft;
  disabled: boolean;
  onResize: (width: number, height: number, anchor: ResizeAnchor) => void;
}) {
  const [width, setWidth] = useState(draft.document.width);
  const [height, setHeight] = useState(draft.document.height);
  const [anchor, setAnchor] = useState<ResizeAnchor>("north-west");

  return <CardPanel><fieldset disabled={disabled}>
 <details className="mt-4"><summary>Resize map</summary><p>Current: {draft.document.width}×{draft.document.height}. Review the exact crop and shift before confirming. Locked layers must be unlocked for a move/crop.</p><div className="flex flex-wrap items-end gap-3"><label>Proposed width<input className="st-control w-24" type="number" min={1} max={MAP_FAMILY_BOUNDS[draft.document.family].width} value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label>Proposed height<input className="st-control w-24" type="number" min={1} max={MAP_FAMILY_BOUNDS[draft.document.family].height} value={height} onChange={e=>setHeight(Number(e.target.value))}/></label><label>Resize anchor<select aria-label="Resize anchor" className="st-control" value={anchor} onChange={e=>setAnchor(e.target.value as ResizeAnchor)}>{["north","center","south"].flatMap(y=>["west","center","east"].map(x=><option key={`${y}-${x}`}>{`${y}-${x}`}</option>))}</select></label><button className="st-button" onClick={()=>onResize(width,height,anchor)}>Review resize</button></div></details></fieldset><p className="text-sm">Undo retains up to 100 actions within a 32 MiB encoded history budget. Saving creates a separate immutable database revision.</p></CardPanel>;
}
