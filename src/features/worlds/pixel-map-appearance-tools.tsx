"use client";
import { PixelMapHelp } from "./pixel-map-help";

import { useState } from "react";
import type { MapChunk, MapDocument } from "@/features/map-rendering/map-document";
import type { MapChunkOverview } from "@/features/map-rendering/map-overview";
import type { MapAppearance, MapAppearanceList } from "./pixel-map-appearances";
import { PixelMapHistoricalCanvas } from "./pixel-map-historical-canvas";

type Preview = { id: string; name: string; revision: number; document: MapDocument; bodies: Record<string, MapChunk>; windowed?: boolean; overviews?: Record<string, MapChunkOverview> };
type Read = <T>(url: string, method?: "GET" | "POST", payload?: unknown) => Promise<T>;
type Props = {
  worldId: string; actorId: string; timelineId: string; locationId: string; mapId: string;
  revision: number; disabled: boolean; canEdit: boolean; ordinary: boolean; suffix: string;
  read: Read; onOpen: (mapId: string) => Promise<boolean>;
  historyOptions: { id: string; kind: "era" | "entry"; label: string }[];
};

export function PixelMapAppearanceTools(props: Props) {
  const { worldId, actorId, timelineId, locationId, mapId, revision, disabled, canEdit, ordinary, suffix, read, onOpen, historyOptions } = props;
  const [data, setData] = useState<MapAppearanceList>();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [historyId, setHistoryId] = useState("");
  const [compareId, setCompareId] = useState("");
  const [compared, setCompared] = useState<{ current: Preview; other: Preview }>();
  const [showArchived, setShowArchived] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<Record<string, unknown>>();
  const api = `/api/worlds/${worldId}/pixel-maps?${suffix}`;
  const endpoint = `${api}&appearances=1&timeline=${timelineId}`;
  const activeId = data?.activeId ?? locationId;
  const current = data?.appearances.find(record => record.id === mapId);
  const choices = data?.appearances.filter(record => showArchived || !record.archived || record.id === mapId) ?? [];
  const canChangeThisAppearance = canEdit && !!current && !current.archived;
  const label = (record: MapAppearance) => {
    const history = historyOptions.find(option => option.id === (record.eraId ?? record.entryId));
    return `${record.name}${record.id === locationId ? " (base map)" : ""}${record.id === activeId ? " (active)" : ""}${record.archived ? " (archived)" : ""}${history ? ` — ${history.label}` : ""}`;
  };

  async function load() {
    setData(await read<MapAppearanceList>(`${endpoint}&id=${locationId}`));
  }

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError("");
    try { await action(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setPending(false); }
  }

  async function submit(request: Record<string, unknown>) {
    setRetry(request);
    const result = await read<{ id: string; revision: number }>(endpoint, "POST", request);
    setRetry(undefined);
    setName("");
    setDescription("");
    await load();
    if (request.action === "create") await onOpen(result.id);
  }

  function create() {
    const association = historyOptions.find(option => option.id === historyId);
    return submit({
      action: "create", requestId: crypto.randomUUID(), mapId: crypto.randomUUID(), locationId, timelineId, sourceMapId: mapId, sourceRevision: revision,
      name, description, eraId: association?.kind === "era" ? association.id : null, entryId: association?.kind === "entry" ? association.id : null,
    });
  }

  function activate() {
    return submit({ action: "activate", requestId: crypto.randomUUID(), mapId, locationId, timelineId, revision, expectedMapId: activeId });
  }

  async function compare() {
    const other = choices.find(record => record.id === compareId);
    if (!other) return;
    const loadPreview = (id: string, savedRevision: number) => read<Preview>(
      `${api}&manifest=1&id=${id}${ordinary ? "" : `&revision=${savedRevision}`}`,
    );
    const [current, alternative] = await Promise.all([loadPreview(mapId, revision), loadPreview(other.id, other.revision)]);
    setCompared({ current, other: alternative });
  }

  return <details className="mt-2" onToggle={event => {
    if (event.currentTarget.open && !pending) void run(load);
    if (!event.currentTarget.open) setCompared(undefined);
  }}>
    <summary>Map appearances</summary>
    <PixelMapHelp topic="map appearances">
      <p>Make another version of the same place, such as a town before a flood or a station at night. Each version has its own saved edits.</p>
      <p>Compare versions side by side. Choose <strong>Make this the active appearance</strong> to decide which version opens from the map list for this timeline.</p>
    </PixelMapHelp>
    <p>Open this location in a different era or condition. Each appearance has its own saved revisions.</p>
    {error && <p role="alert">{error}</p>}
    {pending && <p role="status">Working on map appearances…</p>}
    {data && <>
      <div className="flex flex-wrap items-end gap-2">
        <label>Open appearance<select aria-label="Open appearance" className="st-control" value={current?.id ?? ""} disabled={pending || disabled} onChange={event => {
          const target = event.currentTarget.value;
          void run(async () => { if (await onOpen(target)) setCompared(undefined); });
        }}>
          {!current&&<option value="" disabled>Choose a version from this timeline</option>}
          {choices.map(record => <option key={record.id} value={record.id}>{label(record)}</option>)}
        </select></label>
        {!ordinary && <label><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)}/> Include archived appearances</label>}
        {canChangeThisAppearance && mapId !== activeId && <button type="button" className="st-button is-secondary" disabled={pending || disabled || !!retry} onClick={() => void run(activate)}>Make this the active appearance</button>}
      </div>
      {!current && <p>This saved version is outside this timeline. Choose a version from the list to set the default map or create an appearance here.</p>}
      {choices.some(record => record.id !== mapId) && <div className="flex flex-wrap items-end gap-2">
        <label>Compare with<select aria-label="Compare with" className="st-control" value={compareId} disabled={pending || disabled} onChange={event => setCompareId(event.target.value)}>
          <option value="">Choose an appearance</option>
          {choices.filter(record => record.id !== mapId).map(record => <option key={record.id} value={record.id}>{label(record)}</option>)}
        </select></label>
        <button type="button" className="st-button is-secondary" disabled={!compareId || pending || disabled} onClick={() => void run(compare)}>Compare saved appearances</button>
      </div>}
      {canChangeThisAppearance && <details>
        <summary>Create an appearance</summary>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void run(create); }}>
          <p className="w-full">Start with the open map’s saved revision {revision}.</p>
          <label>Appearance name<input className="st-control" required maxLength={160} value={name} onChange={event => setName(event.target.value)}/></label>
          <label>Appearance description<input className="st-control" maxLength={4000} value={description} onChange={event => setDescription(event.target.value)}/></label>
          {historyOptions.length > 0 && <label>Era or historical record<select aria-label="Era or historical record" className="st-control" value={historyId} onChange={event => setHistoryId(event.target.value)}>
            <option value="">No historical association</option>
            {historyOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select></label>}
          <button type="submit" className="st-button" disabled={!name.trim() || pending || disabled || !!retry}>Create from saved revision</button>
        </form>
      </details>}
      {retry && <div className="flex gap-2">
        <button type="button" className="st-button" disabled={pending || disabled} onClick={() => void run(() => submit(retry))}>Retry appearance request</button>
        <button type="button" className="st-button is-secondary" disabled={pending} onClick={() => { setRetry(undefined); void run(load); }}>Review saved appearances</button>
      </div>}
      {compared && <section aria-label="Saved appearance comparison" className="mt-2">
        <button type="button" className="st-button is-secondary mb-2" onClick={() => setCompared(undefined)}>Close comparison</button>
        <div className="grid gap-3 sm:grid-cols-2">
          {[compared.current, compared.other].map(preview => <div key={preview.id}>
            <h4>{preview.name} · saved revision {preview.revision}</h4>
            <div className="h-80"><PixelMapHistoricalCanvas key={`${preview.id}:${preview.revision}`} worldId={worldId} mapId={preview.id} actorId={actorId} suffix={suffix} preview={preview} current={ordinary}/></div>
          </div>)}
        </div>
      </section>}
    </>}
  </details>;
}
