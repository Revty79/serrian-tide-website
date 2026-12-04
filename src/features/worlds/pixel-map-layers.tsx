"use client";

import { useId, useState } from "react";
import { MAP_LIMITS, type MapDocument } from "@/features/map-rendering/map-document";
import type { changeLayer } from "@/features/map-rendering/map-operations";

const secondary = "st-button is-secondary";

export function PixelMapLayers({ layers, activeId, disabled, onSelect, onChange }: {
  layers: MapDocument["layers"];
  activeId: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  onChange: (action: Parameters<typeof changeLayer>[2], name?: string) => void;
}) {
  const [name, setName] = useState("");
  const heading = useId();
  const index = layers.findIndex(layer => layer.id === activeId);
  const active = layers[index];
  const full = layers.length >= MAP_LIMITS.layers;
  const entered = name.trim();

  return <section className="mb-4 border-b border-current/25 pb-3" aria-labelledby={heading}>
    <h4 id={heading} className="font-semibold">Layers</h4>
    <label>Active layer
      <select aria-label="Active layer" title={active?.name} className="st-control" value={activeId} onChange={event => { setName(""); onSelect(event.target.value); }}>
        {layers.slice().reverse().map(layer => <option key={layer.id} value={layer.id}>{layer.name}{layer.locked ? " · locked" : ""}{layer.visible ? "" : " · hidden"}</option>)}
      </select>
    </label>
    <fieldset disabled={disabled || !active} className="space-y-2">
      <div className="flex flex-wrap gap-1">
        <button type="button" className={secondary} disabled={full} onClick={() => { onChange("add", entered || `Layer ${layers.length + 1}`); setName(""); }}>Add layer</button>
        <button type="button" className={secondary} onClick={() => onChange("visibility")}>{active?.visible ? "Hide layer" : "Show layer"}</button>
        <button type="button" className={secondary} onClick={() => onChange("lock")}>{active?.locked ? "Unlock layer" : "Lock layer"}</button>
      </div>
      {layers.length > 1 && <div role="group" aria-label="Layer order">
        <p className="mb-1 text-sm" aria-live="polite">Layer {layers.length - index} of {layers.length} from the top</p>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={secondary} aria-label="Move layer up" disabled={index === layers.length - 1} onClick={() => onChange("up")}>↑ Move up</button>
          <button type="button" className={secondary} aria-label="Move layer down" disabled={index <= 0} onClick={() => onChange("down")}>↓ Move down</button>
        </div>
      </div>}
      <details>
        <summary>Rename or manage layer</summary>
        <div className="max-h-24 overflow-y-auto overscroll-contain">
        <label>Layer name<input className="st-control" maxLength={80} value={name} placeholder={active?.name} onChange={event => setName(event.target.value)}/></label>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={secondary} disabled={!entered} onClick={() => { onChange("rename", entered); setName(""); }}>Rename layer</button>
          <button type="button" className={secondary} disabled={full} onClick={() => { onChange("duplicate", entered || `${active?.name.slice(0,75)} copy`); setName(""); }}>Duplicate layer</button>
          <button type="button" className={secondary} disabled={layers.length <= 1 || active?.locked} onClick={() => onChange("remove")}>Remove layer</button>
        </div>
        <p className="text-sm">Layers at the top draw over layers below.</p>
        </div>
      </details>
    </fieldset>
    {active && (!active.visible || active.locked) && !disabled && <p className="mt-2 text-sm" role="status">{!active.visible ? "Show this layer to draw on it." : "Unlock this layer to draw on it."}</p>}
  </section>;
}
