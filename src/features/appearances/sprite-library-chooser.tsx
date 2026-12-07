"use client";

import { useEffect, useId, useState } from "react";
import { artworkApi } from "@/features/worlds/artwork-client";
import { spriteAnimationLabel } from "./sprite-artwork";
import { spriteReferenceKey, type ResolvedSpriteArtwork, type SpriteReference } from "./sprite-appearance";
import { SpritePreview } from "./sprite-preview";

export type LibraryAsset = ResolvedSpriteArtwork & { canUse: boolean };

export function libraryImage(ref: SpriteReference) {
  return `/api/artwork/image?collection=${ref.collectionId}&collectionVersion=${ref.collectionVersion}&asset=${ref.assetId}&version=${ref.assetVersion}`;
}
export function LibraryChooser({ actorId, family, kind, alignment, component, gear, filter, choose }: { actorId: string; family?: string; kind: "body" | "layer" | "figure" | "complete"; alignment?: string; component?: string; gear?: boolean; filter?: (asset: LibraryAsset) => boolean; choose: (asset: LibraryAsset) => void }) {
  const descriptionId = useId();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [uploaded, setUploaded] = useState(false);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<{ assets: LibraryAsset[]; hasMore: boolean }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ kind, search: query, offset: String(offset) });
    if (uploaded) params.set("source", "uploaded");
    if (family) params.set("family", family);
    if (alignment) params.set("alignment", alignment);
    if (component) params.set("component", component);
    if (gear !== undefined) params.set("gear", gear ? "yes" : "no");
    void artworkApi<{ assets: LibraryAsset[]; hasMore: boolean }>(actorId, `/api/appearances/library?${params}`).then(next => {
      if (active) setResult(next);
    }, failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [actorId, family, kind, alignment, component, gear, query, offset, uploaded]);
  function show(nextOffset: number) { setResult(undefined); setError(""); setOffset(nextOffset); }
  const options = (filter ? result?.assets.filter(filter) : result?.assets) ?? [];
  return <div className="grid gap-3 rounded-lg border border-[var(--st-border)] p-3" role="group" aria-label="Sprite library">
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); if (search.trim() !== query || offset !== 0) { show(0); setQuery(search.trim()); } }}>
      <label>Search sprite artwork <input type="search" className="st-control" maxLength={120} value={search} onChange={event => setSearch(event.target.value)} /></label>
      <button type="submit" className="st-button is-secondary">Search</button>
    </form>
    <label><input type="checkbox" checked={uploaded} onChange={event => {
      show(0); setUploaded(event.target.checked);
    }} /> Uploaded artwork only</label>
    {error ? <p role="alert">{error}</p> : !result ? <p role="status">Loading sprite artwork…</p> : options.length === 0 && <p>No matching pieces on this page. Try a different search or browse the next page.</p>}
    {!!options.length && <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(8rem,100%),1fr))] gap-2">
      {options.map(asset => <li key={spriteReferenceKey(asset.ref)}>
        <button type="button" className="st-button is-secondary flex h-full w-full flex-col items-center gap-2 text-center" aria-label={asset.name} aria-describedby={`${descriptionId}-${asset.ref.assetId}`} onClick={() => choose(asset)} disabled={!asset.canUse}>
          <SpritePreview layers={[{ ...asset, imageUrl: libraryImage(asset.ref) }]} label="" />
          <span>{asset.name}</span><small id={`${descriptionId}-${asset.ref.assetId}`}>{asset.canUse ? spriteAnimationLabel(asset.sprite) : "View only"}</small>
        </button>
      </li>)}
    </ul>}
    {(offset > 0 || result?.hasMore) && <div className="flex flex-wrap gap-2">
      <button type="button" className="st-button is-secondary" onClick={() => show(offset - 24)} disabled={offset === 0}>Previous artwork</button>
      <button type="button" className="st-button is-secondary" onClick={() => show(offset + 24)} disabled={!result?.hasMore}>More artwork</button>
    </div>}
  </div>;
}
