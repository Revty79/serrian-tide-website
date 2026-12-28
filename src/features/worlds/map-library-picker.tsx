"use client";

import { useEffect, useState } from "react";
import type { ArtworkPackage } from "@/features/map-rendering/artwork-package";
import { artworkApi } from "./artwork-client";

type Collection = { id: string; manifest: ArtworkPackage; canUse: boolean; archivedAssetIds?: string[] };
export function MapLibraryPicker({actorId, purpose, children}: {
  actorId: string; purpose: "kits" | "maps";
  children: (collection: Collection) => React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<{collections: Collection[]; hasMore: boolean}>();
  const [selected, setSelected] = useState<Collection>();
  const [error, setError] = useState("");
  const [choice, setChoice] = useState("");
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const url = "/api/artwork/collections?purpose=" + purpose + "&offset=" + offset + "&q=" + encodeURIComponent(query);
      void artworkApi<NonNullable<typeof page>>(actorId, url)
        .then(result => { if (active) setPage(result); })
        .catch(err => { if (active) setError(err.message); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [actorId, offset, query, purpose]);
  useEffect(() => {
    if (!choice) return;
    let active = true;
    const [id, version] = choice.split(":");
    void artworkApi<Collection>(actorId, "/api/artwork/collections?id=" + id + "&version=" + version)
      .then(item => { if (active) setSelected(item); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [actorId, choice]);
  function choose(id: string) { setChoice(id); setSelected(undefined); setError(""); }
  function browse(n: number) { choose(""); setPage(undefined); setOffset(n); }
  return <section className="space-y-2">
    <label>Search collections<input className="st-control" type="search" maxLength={120} value={query} onChange={e => { setQuery(e.target.value); browse(0); }}/></label>
    {error && <p role="alert">{error}</p>}
    {page && (page.collections.length ? <label>Choose collection<select className="st-control" value={choice} onChange={e => choose(e.target.value)}>
      <option value="">Select a collection</option>
      {page.collections.map(({id, manifest, canUse}) => <option key={id} disabled={!canUse} value={id+":"+manifest.collection.version}>{manifest.collection.name}{canUse ? "" : " (view only)"}</option>)}
    </select></label> : <p>No matching collection. {purpose === "kits" ? "Save a template in My artwork & tilesets or choose Start from scratch." : "Upload a map image to begin."}</p>)}
    {offset > 0 && <button type="button" className="st-button" onClick={()=>browse(offset-24)}>Previous collections</button>}
    {page?.hasMore && <button type="button" className="st-button" onClick={()=>browse(offset+24)}>Next collections</button>}
    {selected?.canUse && children(selected)}
  </section>;
}
