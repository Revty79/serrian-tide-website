"use client";

import { useId, useMemo, useRef, useState } from "react";
import { bundledArtwork, bundledArtworkDownload, bundledArtworkImage, type BundledArtworkPack } from "@/features/map-rendering/bundled-artwork";
import type { MapFamily } from "@/features/map-rendering/map-family";
import { starterFrame, starterNamesV1, starterNamesV2 } from "@/features/map-rendering/starter-artwork";

const frameSize = 40;
const pageSize = 24;
const normalized = (words: string) => words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const collectionAliases: Record<string, string> = {
  railway: "train railroad passenger freight carriage",
  "rail-track": "train railroad rails sleepers",
  decks: "ship boat spacecraft spaceship starship station",
  "utility-pipes": "sewer plumbing water cables utility",
};
type FramePreview = {
  index: number; name: string; category: string; collection: string; collectionId: string;
  genres: readonly string[]; families?: readonly MapFamily[]; search: string;
  image: string; columns: number; rows: number; pack?: BundledArtworkPack;
};
const environmentFrames: FramePreview[] = bundledArtwork.flatMap(pack => pack.asset.frames.map(frame => ({
  index: frame.index, name: frame.name, category: frame.category,
  collection: pack.name, collectionId: pack.id, families: pack.asset.families, genres: pack.asset.genres,
  search: normalized([frame.name, frame.category, frame.subcategory, ...frame.tags, pack.name, ...pack.asset.genres, collectionAliases[pack.slug]].join(" ")),
  image: bundledArtworkImage(pack, 64), columns: pack.asset.slicing.columns, rows: pack.asset.slicing.rows, pack,
})));
const starterFrames = ([1, 2] as const).map(version => {
  const names = version === 1 ? starterNamesV1 : starterNamesV2;
  const edge = version === 1 ? 4 : 8;
  return names.map((_, index): FramePreview => {
    const frame = starterFrame(version, index);
    return {
      index, name: frame.name, category: frame.category, collection: "Village and wilderness", collectionId: "starter",
      genres: ["fantasy"], search: normalized(`${frame.name} ${frame.category} village wilderness fantasy`),
      image: `/atlas-v2/starter/v${version}/tiles-64.png`, columns: edge, rows: edge,
    };
  });
});
export function PixelBundledArtwork({ family, starterVersion, installed, activeArtwork, activeFrame, canSelect, onSelect, onFrame }: {
  family: MapFamily;
  starterVersion: 1 | 2;
  installed: readonly string[];
  activeArtwork: string;
  activeFrame: number;
  canSelect: (artwork: string) => boolean;
  onSelect: (pack: BundledArtworkPack) => void;
  onFrame: (index: number, pack?: BundledArtworkPack) => void;
}) {
  const [all,setAll]=useState(true), [search,setSearch]=useState(""), [genre,setGenre]=useState("");
  const [collection,setCollection]=useState(""), [category,setCategory]=useState(""), [page,setPage]=useState(0);
  const [expanded,setExpanded]=useState(false);
  const details=useRef<HTMLDetailsElement>(null);
  const resultsId=useId();
  const frames=useMemo(()=>[...starterFrames[starterVersion-1],...environmentFrames.filter(frame=>
    frame.pack&&installed.includes(`${frame.pack.asset.id}:${frame.pack.asset.version}`))],[installed,starterVersion]);
  const genres=[...new Set(frames.flatMap(frame=>frame.genres))].sort();
  const categories=[...new Set(frames.map(frame=>frame.category))].sort();
  const matches=useMemo(()=>{
    if(!expanded)return [];
    const terms=normalized(search).split(" ").filter(Boolean);
    return frames.filter(frame=>(all||!frame.families||frame.families.includes(family))
      &&(!collection||collection===frame.collectionId)&&(!category||category===frame.category)
      &&(!genre||frame.genres.includes(genre))&&terms.every(term=>frame.search.includes(term)));
  },[all,category,collection,expanded,family,frames,genre,search]);
  const installedPacks=bundledArtwork.filter(pack=>installed.includes(`${pack.asset.id}:${pack.asset.version}`));
  const choices=installedPacks.filter(pack=>(all||pack.asset.families.includes(family))&&(!collection||collection===pack.id)
    &&(!genre||pack.asset.genres.includes(genre)));
  const first=page*pageSize;
  return <div className="my-2">
    <label>Search all built-in artwork<input className="st-control" type="search" maxLength={100} value={search} aria-controls={resultsId}
      onChange={event=>{setSearch(event.target.value);setPage(0);if(details.current)details.current.open=true;}}/></label>
    <p className="my-1 text-sm">{frames.length} built-in pieces</p>
    <details ref={details} className="my-2" onToggle={event=>setExpanded(event.currentTarget.open)}>
      <summary>Built-in starter artwork</summary>
      <details className="my-1">
        <summary>Filter artwork</summary>
        <label><input type="checkbox" checked={all} onChange={event=>{setAll(event.target.checked);setPage(0);}}/> Show all collections</label>
        <label>Built-in collection<select className="st-control" value={collection} onChange={event=>{setCollection(event.target.value);setPage(0);}}>
          <option value="">All collections</option><option value="starter">Village and wilderness</option>{installedPacks.map(pack=><option key={pack.id} value={pack.id}>{pack.name}</option>)}
        </select></label>
        <label>Built-in category<select className="st-control" value={category} onChange={event=>{setCategory(event.target.value);setPage(0);}}><option value="">All categories</option>{categories.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Built-in genre<select aria-label="Built-in genre" className="st-control" value={genre} onChange={event=>{setGenre(event.target.value);setPage(0);}}><option value="">All genres</option>{genres.map(value=><option key={value}>{value}</option>)}</select></label>
        {(collection||category||genre||!all)&&<button type="button" className="st-button is-secondary my-1" onClick={()=>{
          setCollection("");setCategory("");setGenre("");setAll(true);setPage(0);
        }}>Clear artwork filters</button>}
      </details>
      <div id={resultsId} aria-label="Built-in artwork results">
        {expanded&&<>
          <p role="status" className="my-1 text-sm">{matches.length>1?`Showing ${first+1}–${Math.min(first+pageSize,matches.length)} of ${matches.length} pieces` : matches.length===1?"1 piece":"No artwork matches these filters."}</p>
          <ul className="grid grid-cols-2 gap-1">
            {matches.slice(first,first+pageSize).map(frame=><li key={`${frame.collectionId}:${frame.index}`} className="min-w-0">
              <button type="button" className="st-button is-secondary h-full w-full min-w-0 flex-col p-2 text-center aria-pressed:border-amber-300" disabled={!canSelect(frame.pack?.asset.id??"starter")}
                aria-pressed={activeArtwork===(frame.pack?.asset.id??"starter")&&activeFrame===frame.index}
                aria-label={`Select ${frame.name} from ${frame.collection}`} onClick={()=>onFrame(frame.index,frame.pack)}>
                <span aria-hidden="true" className="mx-auto block size-10 shrink-0 rounded-sm bg-black/40" style={{
                  backgroundImage:`url(${frame.image})`,backgroundSize:`${frame.columns*frameSize}px ${frame.rows*frameSize}px`,
                  backgroundPosition:`${-(frame.index%frame.columns)*frameSize}px ${-Math.floor(frame.index/frame.columns)*frameSize}px`,imageRendering:"pixelated",
                }}/>
                <span className="mt-1 block break-words text-xs">{frame.name}</span>
                <span className="block break-words text-[11px] opacity-80">{frame.collection}</span>
              </button>
            </li>)}
          </ul>
          {matches.length>pageSize&&<div className="my-2 flex flex-wrap gap-1">
            <button type="button" className="st-button is-secondary" disabled={page===0} onClick={()=>setPage(value=>value-1)}>Previous frames</button>
            <button type="button" className="st-button is-secondary" disabled={first+pageSize>=matches.length} onClick={()=>setPage(value=>value+1)}>Next frames</button>
          </div>}
        </>}
      </div>
      <p className="mt-3 font-medium">Collection shortcuts and downloads</p>
      <a className="block my-2" href="/atlas-v2/reference.html" target="_blank" rel="noopener">Browse the full artwork reference</a>
      <a className="block text-sm" href="/atlas-v2/packages/serrian-starter-v2.zip" download>Download the optional modern and science-fiction examples</a>
      <ul className="space-y-2">
      {choices.map(pack=><li key={pack.id}>
        <button type="button" className="st-button is-secondary" disabled={!canSelect(pack.asset.id)} onClick={()=>onSelect(pack)}>Use {pack.name}</button>
        <a className="block text-sm" href={bundledArtworkDownload(pack)} download={`${pack.slug}-starter-v${pack.version}.zip`}>Download {pack.name}</a>
      </li>)}
      </ul>
    </details>
  </div>;
}
