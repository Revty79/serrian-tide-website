"use client";

import { useState } from "react";
import type { MapDocument, MapObject } from "@/features/map-rendering/map-document";
import { MAP_OBJECT_GROUP_LIMIT, reviewMapObjectMove } from "@/features/map-rendering/map-object-group";

export function PixelMapObjectGroup({ document, disabled, onPreview, onMove, onExport }: {
  document: MapDocument; disabled: boolean; onPreview: (objects: MapObject[]) => void;
  onMove: (document: MapDocument) => void; onExport: (ids: string[], name: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [dx, setDx] = useState(0), [dy, setDy] = useState(0);
  const [destination, setDestination] = useState("");
  const [query, setQuery] = useState(""), [page, setPage] = useState(0);
  const [preview, setPreview] = useState<ReturnType<typeof reviewMapObjectMove> & { source: MapDocument }>();
  const [kitName, setKitName] = useState("");
  const [error, setError] = useState("");
  const editableLayers = document.layers.filter(layer => layer.visible && !layer.locked);
  const available = document.objects.filter(object => editableLayers.some(layer => layer.id === object.layer)
    && !object.structure?.mobile && !object.structure?.protected);
  const ids = selected.filter(id => available.some(object => object.id === id));
  const layerChanges = editableLayers.filter(layer => available.some(object => ids.includes(object.id) && object.layer !== layer.id));
  const target = layerChanges.find(layer => layer.id === destination);
  const label = (object: MapObject) => object.structure?.name ?? `Object at column ${object.x}, row ${object.y}`;
  const matches = available.filter(object => label(object).toLowerCase().includes(query.trim().toLowerCase()));
  const ready = preview?.source === document ? preview : undefined;
  function resetPreview() {
    setPreview(undefined);
    onPreview([]);
    setError("");
  }

  return <details onToggle={event => { if (!event.currentTarget.open) resetPreview(); }}>
    <summary>Select and move objects</summary>
    <p className="text-sm">Choose objects to move them together or put them on another layer. Leave the offsets at zero to keep them in the same place on the map.</p>
    <fieldset disabled={disabled}>
      <label>Find objects<input className="st-control" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }}/></label>
      <p>{ids.length} of {MAP_OBJECT_GROUP_LIMIT} objects selected</p>
      <ul className="max-h-48 overflow-auto">
        {matches.slice(page * 24, (page + 1) * 24).map(object => <li key={object.id}>
          <label><input type="checkbox" checked={ids.includes(object.id)} disabled={!ids.includes(object.id) && ids.length >= MAP_OBJECT_GROUP_LIMIT} onChange={event => {
            const next = event.target.checked ? [...ids, object.id] : ids.filter(id => id !== object.id);
            resetPreview();
            setSelected(next);
            onPreview(available.filter(candidate => next.includes(candidate.id)));
          }}/> {label(object)}</label>
        </li>)}
      </ul>
      {matches.length > 24 && <div className="flex gap-2">
        <button type="button" className="st-button is-secondary" disabled={!page} onClick={() => setPage(page - 1)}>Previous objects</button>
        <button type="button" className="st-button is-secondary" disabled={(page + 1) * 24 >= matches.length} onClick={() => setPage(page + 1)}>More objects</button>
      </div>}
      {ids.length > 0 && <>
        <div className="flex flex-wrap items-end gap-2">
          <label>Move columns<input className="st-control w-24" type="number" value={dx} onChange={event => { setDx(Number(event.target.value)); resetPreview(); }}/></label>
          <label>Move rows<input className="st-control w-24" type="number" value={dy} onChange={event => { setDy(Number(event.target.value)); resetPreview(); }}/></label>
          {layerChanges.length > 0 && <label>Move to layer<select className="st-control" value={target?.id ?? ""} onChange={event => { setDestination(event.target.value); resetPreview(); }}>
            <option value="">Keep current layers</option>
            {layerChanges.map(layer => <option key={layer.id} value={layer.id}>{layer.name}</option>)}
          </select></label>}
          <button type="button" className="st-button is-secondary" disabled={!dx && !dy && !target} onClick={() => {
            resetPreview();
            try {
              const result = reviewMapObjectMove(document, ids, dx, dy, target?.id);
              setPreview({ ...result, source: document });
              onPreview(result.positions);
            } catch (failure) { setError((failure as Error).message); }
          }}>Preview object move</button>
        </div>
        {ready && <div>
          <p role="status">{ready.overlapCount ? `Review ${ready.overlapCount} overlapping ${ready.overlapCount === 1 ? "object" : "objects"} before applying.` : "The arrangement fits at the previewed positions."}</p>
          {target && <p>When applied, these objects will draw on {target.name}.</p>}
          <button type="button" className="st-button" onClick={() => { onMove(ready.document); setDestination(""); resetPreview(); }}>Apply object move</button>
          <button type="button" className="st-button is-secondary" onClick={resetPreview}>Cancel preview</button>
        </div>}
        <label>Selected kit name<input className="st-control" maxLength={160} value={kitName} onChange={event => setKitName(event.target.value)}/></label>
        <button type="button" className="st-button is-secondary" disabled={!kitName.trim()} onClick={() => onExport(ids, kitName.trim())}>Export selected objects as kit</button>
      </>}
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </details>;
}
