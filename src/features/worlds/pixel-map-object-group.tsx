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
  const [query, setQuery] = useState(""), [page, setPage] = useState(0);
  const [preview, setPreview] = useState<ReturnType<typeof reviewMapObjectMove> & { source: MapDocument }>();
  const [kitName, setKitName] = useState("");
  const [error, setError] = useState("");
  const available = document.objects.filter(object => document.layers.some(layer => layer.id === object.layer && layer.visible && !layer.locked)
    && !object.structure?.mobile && !object.structure?.protected);
  const ids = selected.filter(id => available.some(object => object.id === id));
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
    <p className="text-sm">Choose objects to move them together. Positive columns move right and positive rows move down. Preview the new positions before applying.</p>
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
          <button type="button" className="st-button is-secondary" disabled={!dx && !dy} onClick={() => {
            resetPreview();
            try {
              const result = reviewMapObjectMove(document, ids, dx, dy);
              setPreview({ ...result, source: document });
              onPreview(result.positions);
            } catch (failure) { setError((failure as Error).message); }
          }}>Preview object move</button>
        </div>
        {ready && <div>
          <p role="status">{ready.overlapCount ? `This move overlaps ${ready.overlapCount} existing objects.` : "The arrangement fits at the previewed positions."}</p>
          <button type="button" className="st-button" onClick={() => { onMove(ready.document); resetPreview(); }}>Apply object move</button>
          <button type="button" className="st-button is-secondary" onClick={resetPreview}>Cancel preview</button>
        </div>}
        <label>Selected kit name<input className="st-control" maxLength={160} value={kitName} onChange={event => setKitName(event.target.value)}/></label>
        <button type="button" className="st-button is-secondary" disabled={!kitName.trim()} onClick={() => onExport(ids, kitName.trim())}>Export selected objects as kit</button>
      </>}
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </details>;
}
