"use client";

import { useState } from "react";
import { bundledArtwork, bundledArtworkDownload, type BundledArtworkPack } from "@/features/map-rendering/bundled-artwork";
import type { MapFamily } from "@/features/map-rendering/map-family";

export function PixelBundledArtwork({ family, disabled, onSelect }: {
  family: MapFamily;
  disabled: boolean;
  onSelect: (pack: BundledArtworkPack) => void;
}) {
  const [all,setAll]=useState(false), [search,setSearch]=useState(""), [genre,setGenre]=useState("");
  const genres=[...new Set(bundledArtwork.flatMap(pack=>pack.asset.genres))].sort();
  const choices=bundledArtwork.filter(pack=>(all||pack.asset.families.includes(family))&&(!genre||pack.asset.genres.includes(genre))
    && (!search.trim() || [pack.name, ...pack.asset.frames.flatMap(frame=>[frame.name,frame.category,frame.subcategory])].some(value=>value.toLowerCase().includes(search.trim().toLowerCase()))));
  return <details className="my-2">
    <summary>Built-in starter artwork</summary>
    <label><input type="checkbox" checked={all} onChange={event=>setAll(event.target.checked)}/> Show all collections</label>
    <label>Find built-in artwork<input className="st-control" value={search} onChange={event=>setSearch(event.target.value)}/></label>
    <label>Built-in genre<select aria-label="Built-in genre" className="st-control" value={genre} onChange={event=>setGenre(event.target.value)}><option value="">All genres</option>{genres.map(value=><option key={value}>{value}</option>)}</select></label>
    <a className="block my-2" href="/atlas-v2/reference.html" target="_blank" rel="noopener">Browse the starter artwork reference</a>
    {!choices.length&&<p>No collections match these filters.</p>}
    <ul className="space-y-2">
      {choices.map(pack=><li key={pack.id}>
        <button type="button" className="st-button is-secondary" disabled={disabled} onClick={()=>onSelect(pack)}>Use {pack.name}</button>
        <a className="block text-sm" href={bundledArtworkDownload(pack)} download={`${pack.slug}-starter-v${pack.version}.zip`}>Download {pack.name}</a>
      </li>)}
    </ul>
  </details>;
}
