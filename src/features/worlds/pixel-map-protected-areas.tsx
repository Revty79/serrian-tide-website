"use client";

import { useState } from "react";
import { MAP_EDIT_AREA_LIMIT, type MapEditArea } from "@/features/map-rendering/map-edit-protection";
import type { MapSelection } from "@/features/map-rendering/map-operations";
import type { MapDocument } from "@/features/map-rendering/map-document";

export function PixelMapProtectedAreas({ document, selection, disabled, show, onShow, onChange }: {
  document: MapDocument; selection?: MapSelection; disabled: boolean; show: boolean;
  onShow: (value: boolean) => void; onChange: (areas: MapEditArea[]) => void;
}) {
  const [name, setName] = useState("");
  const areas = document.protectedAreas ?? [];
  function addArea() {
    if (!selection?.cells.length) return;
    let minX = document.width, minY = document.height, maxX = 0, maxY = 0;
    for (const index of selection.cells) {
      const x = index % document.width, y = Math.floor(index / document.width);
      minX = Math.min(x, minX);
      minY = Math.min(y, minY);
      maxX = Math.max(x, maxX);
      maxY = Math.max(y, maxY);
    }
    onChange([...areas, { id: crypto.randomUUID(), layer: selection.layer, name: name.trim(), x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }]);
    onShow(true);
    setName("");
  }
  return <details className="mt-3">
    <summary>Protect map areas</summary>
    <p>Use a selection tool to choose an area. Protection covers the rectangle around the selection on its layer.</p>
    <label><input type="checkbox" checked={show} onChange={event => onShow(event.target.checked)}/> Show protected area outlines</label>
    <fieldset disabled={disabled}>
      <label>Protected area name<input className="st-control" maxLength={80} value={name} onChange={event => setName(event.target.value)}/></label>
      <button className="st-button is-secondary" type="button" disabled={!selection?.cells.length || !name.trim() || areas.length >= MAP_EDIT_AREA_LIMIT} onClick={addArea}>Protect selected area</button>
      {areas.map(area => <div key={area.id}>
        <p>{area.name} · {document.layers.find(layer => layer.id === area.layer)?.name} · {area.width}×{area.height} cells</p>
        <button type="button" className="st-button is-secondary" onClick={() => onChange(areas.filter(other => other.id !== area.id))}>Remove protection for {area.name}</button>
      </div>)}
    </fieldset>
  </details>;
}
