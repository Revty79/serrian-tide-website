"use client";

import { useState } from "react";
import type { MapDocument } from "@/features/map-rendering/map-document";
import { MAP_FAMILY_BOUNDS } from "@/features/map-rendering/map-family";
import { MAP_LEVEL_ORDER_LIMIT, type MapLevel } from "@/features/map-rendering/map-levels";

export type LevelChoice = { id: string; name: string; level: MapLevel };
export type NewMapLevel = { name: string; order: number; width: number; height: number; duplicate: boolean };

export function PixelMapLevelTools({ mapId, document, levels, disabled, dirty, referenceShown, onChange, onCreate, onOpen, onReference }: {
  mapId: string;
  document: MapDocument;
  levels: readonly LevelChoice[];
  disabled: boolean;
  dirty: boolean;
  referenceShown: boolean;
  onChange: (level: MapLevel) => void;
  onCreate: (level: NewMapLevel) => void;
  onOpen: (id: string) => void;
  onReference: (id: string | null) => void;
}) {
  const level = document.level;
  const [name, setName] = useState("");
  const [order, setOrder] = useState("");
  const [width, setWidth] = useState(String(document.width));
  const [height, setHeight] = useState(String(document.height));
  const [duplicate, setDuplicate] = useState(false);
  const limits = MAP_FAMILY_BOUNDS[document.family];
  const nextOrder = Math.min(MAP_LEVEL_ORDER_LIMIT, (levels.at(-1)?.level.order ?? level?.order ?? 0) + 1);
  const wanted = order.trim() ? Number(order) : nextOrder;
  const available = name.trim() && Number.isInteger(wanted) && Math.abs(wanted) <= MAP_LEVEL_ORDER_LIMIT && levels.every(entry => entry.level.order !== wanted);
  const dimensionsValid = [[Number(width), limits.width], [Number(height), limits.height]].every(([value, max]) => Number.isInteger(value) && value > 0 && value <= max);
  const previous = level && levels.findLast(entry => entry.level.order < level.order);

  return <details open className="mt-4">
    <summary>Floors and decks</summary>
    {!level ? <button type="button" className="st-button is-secondary" disabled={disabled} onClick={() => onChange({ rootId: mapId, order: 0, reference: { x: 0, y: 0 } })}>Set up levels</button> : <>
      {levels.length > 0 && <ol className="my-2 space-y-1" aria-label="Structure levels">
        {levels.map(entry => <li key={entry.id}>
          {entry.id === mapId ? <span aria-current="true">{entry.level.order} · {entry.name}</span> : <button type="button" className="st-button is-secondary" onClick={() => onOpen(entry.id)}><span aria-hidden="true">{entry.level.order} · </span>Open level {entry.name}</button>}
        </li>)}
      </ol>}
      {previous && <button type="button" className="st-button is-secondary" onClick={() => onReference(referenceShown ? null : previous.id)} aria-pressed={referenceShown}>{referenceShown ? "Hide previous level outline" : `Show outline of ${previous.name}`}</button>}
      <fieldset disabled={disabled} className="my-2">
        <label>Level order<input className="st-control" type="number" step={1} min={-MAP_LEVEL_ORDER_LIMIT} max={MAP_LEVEL_ORDER_LIMIT} value={level.order} onChange={event => { const value = event.target.valueAsNumber; if (Number.isInteger(value) && Math.abs(value) <= MAP_LEVEL_ORDER_LIMIT) onChange({ ...level, order: value }); }}/></label>
        <details>
          <summary>Alignment point</summary>
          <p className="text-sm">Match a wall corner or staircase across levels. The outline aligns to this point.</p>
          {(["x", "y"] as const).map(axis => <label key={axis}>{axis === "x" ? "Reference column" : "Reference row"}<input className="st-control" type="number" min={0} max={(axis === "x" ? document.width : document.height) - 1} value={level.reference[axis]} onChange={event => { const value = event.target.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value < (axis === "x" ? document.width : document.height)) onChange({ ...level, reference: { ...level.reference, [axis]: value } }); }}/></label>)}
        </details>
      </fieldset>
      <details>
        <summary>Add a level</summary>
        {dirty && <p>Save this map before adding a level.</p>}
        <fieldset disabled={disabled || dirty || !levels.length} className="my-2">
          <label>New level name<input className="st-control" value={name} maxLength={160} onChange={event => setName(event.target.value)}/></label>
          <label>New level order<input className="st-control" type="number" step={1} min={-MAP_LEVEL_ORDER_LIMIT} max={MAP_LEVEL_ORDER_LIMIT} value={order} placeholder={String(nextOrder)} onChange={event => setOrder(event.target.value)}/></label>
          <label><input type="checkbox" checked={duplicate} onChange={event => setDuplicate(event.target.checked)}/> Copy this level&apos;s layout and artwork</label>
          {!duplicate && <>
            <label>New level width<input className="st-control" type="number" min={1} max={limits.width} value={width} onChange={event => setWidth(event.target.value)}/></label>
            <label>New level height<input className="st-control" type="number" min={1} max={limits.height} value={height} onChange={event => setHeight(event.target.value)}/></label>
          </>}
          <button type="button" className="st-button" disabled={!available || (!duplicate && !dimensionsValid)} onClick={() => onCreate({ name: name.trim(), order: wanted, width: duplicate ? document.width : Number(width), height: duplicate ? document.height : Number(height), duplicate })}>Create level</button>
        </fieldset>
      </details>
    </>}
  </details>;
}
