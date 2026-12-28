"use client";

import { useId, useState } from "react";
import { MAP_LIMITS, type MapDocument } from "@/features/map-rendering/map-document";
import type { changeLayer } from "@/features/map-rendering/map-operations";
import { PixelMapHelp } from "./pixel-map-help";
import styles from "./pixel-map-workspace.module.css";

const secondary = "st-button";

export function PixelMapLayers({ layers, activeId, disabled, onSelect, onChange, onOpacity }: {
  layers: MapDocument["layers"];
  activeId: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  onOpacity?:(opacity:number)=>void;
  onChange: (action: Parameters<typeof changeLayer>[2], name?: string) => void;
}) {
  const [name, setName] = useState("");
  const heading = useId();
  const index = layers.findIndex(layer => layer.id === activeId);
  const active = layers[index];
  const full = layers.length >= MAP_LIMITS.layers;
  const entered = name.trim();

  return <section className="mb-4 border-b border-current/25 pb-3" aria-labelledby={heading}>
    <div className={styles.panelHeading}>
      <h4 id={heading}>Layers</h4>
      <PixelMapHelp topic="layers">
        <p>Layers are like transparent sheets over the same map. Pick the sheet you want to edit under <strong>Active layer</strong>.</p>
        <p><strong>Add layer</strong> makes a new sheet directly above the active one. Give it a name under Rename or manage layer. Use the arrows or move it straight to the top or bottom.</p>
        <p>To move individual pieces without changing their positions, open <strong>Select and move objects</strong> in Properties and choose <strong>Move to layer</strong>.</p>
        <p>If a dungeon is covering your world map, select the dungeon’s layer and choose <strong>Move down</strong>. Hide a layer to take it out of view, or lock it to keep it safe from edits.</p>
      </PixelMapHelp>
    </div>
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
      {full && <p className="text-sm" role="status">This map has the maximum of {MAP_LIMITS.layers} drawing layers. Up to eight image layers are separate.</p>}
      {layers.length > 1 && <div role="group" aria-label="Layer order">
        <p className="mb-1 text-sm" aria-live="polite">Layer {layers.length - index} of {layers.length} from the top</p>
        {index < layers.length - 1 && <p className="mb-1 text-sm">Artwork on higher layers can cover work here.</p>}
        <div className="flex flex-wrap gap-1">
          <button type="button" className={secondary} aria-label="Move layer up" disabled={index === layers.length - 1} onClick={() => onChange("up")}>↑ Move up</button>
          <button type="button" className={secondary} aria-label="Move layer down" disabled={index <= 0} onClick={() => onChange("down")}>↓ Move down</button>
          {layers.length > 2 && <>
            <button type="button" className={secondary} aria-label="Move layer to top" disabled={index === layers.length - 1} onClick={() => onChange("top")}>Move to top</button>
            <button type="button" className={secondary} aria-label="Move layer to bottom" disabled={index <= 0} onClick={() => onChange("bottom")}>Move to bottom</button>
          </>}
        </div>
      </div>}
      <details>
        <summary>Rename or manage layer</summary>
        <div className="max-h-24 overflow-y-auto overscroll-contain">
        {onOpacity&&active&&<label>Drawing opacity {Math.round(100*active.opacity)}%<input aria-label="Drawing opacity" type="range" min={0} max={100} disabled={active.locked||!active.visible} value={Math.round(100*active.opacity)} onChange={e=>onOpacity(Number(e.target.value)/100)}/></label>}
        <datalist id="map-layer-purposes">{["Background","Terrain","Infrastructure","Structures","Objects","Locations","Labels","Custom"].map(name=><option key={name} value={name}/>)}</datalist>
        <label>Layer name<input list="map-layer-purposes" className="st-control" maxLength={80} value={name} placeholder={active?.name} onChange={event => setName(event.target.value)}/></label>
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
