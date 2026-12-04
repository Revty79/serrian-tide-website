"use client";

import { useState } from "react";
import { bundledArtwork, bundledArtworkDownload, type BundledArtworkPack } from "@/features/map-rendering/bundled-artwork";
import type { MapFamily } from "@/features/map-rendering/map-family";

export function PixelBundledArtwork({ family, disabled, onSelect }: {
  family: MapFamily;
  disabled: boolean;
  onSelect: (pack: BundledArtworkPack) => void;
}) {
  const [all,setAll]=useState(false);
  const choices=bundledArtwork.filter(pack=>all||pack.asset.families.includes(family));
  return <details className="my-2">
    <summary>Built-in starter artwork</summary>
    <label><input type="checkbox" checked={all} onChange={event=>setAll(event.target.checked)}/> Show all collections</label>
    <ul className="space-y-2">
      {choices.map(pack=><li key={pack.id}>
        <button type="button" className="st-button is-secondary" disabled={disabled} onClick={()=>onSelect(pack)}>Use {pack.name}</button>
        <a className="block text-sm" href={bundledArtworkDownload(pack)} download={`${pack.slug}-starter-v${pack.version}.zip`}>Download {pack.name}</a>
      </li>)}
    </ul>
  </details>;
}
