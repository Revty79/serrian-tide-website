"use client";

import { useEffect, useState } from "react";
import type { ArtworkPackage, PackageAsset } from "@/features/map-rendering/artwork-package";
import type { ConstructionDefinition, ConstructionPin } from "@/features/map-rendering/map-construction-library";
import type { MapFamily } from "@/features/map-rendering/map-family";
import { artworkApi } from "./artwork-client";

type Collection = { id: string; manifest: ArtworkPackage; canUse: boolean; canExportSources?: boolean };
export function PixelArtworkLibrary({ actorId, family, disabled, onAdd, onConstruction }: {
  actorId:string; family:MapFamily; disabled:boolean; onAdd:(asset:PackageAsset)=>Promise<void>;
  onConstruction?:(definition:ConstructionDefinition,pin:ConstructionPin)=>void;
}) {
  const [collections,setCollections]=useState<Collection[]>([]);
  const [selected,setSelected]=useState<Collection>();
  const [offset,setOffset]=useState(0), [more,setMore]=useState(false), [refresh,setRefresh]=useState(0);
  const [completedRefresh,setCompletedRefresh]=useState(0);
  const [search,setSearch]=useState(""), [filter,setFilter]=useState(""), [genre,setGenre]=useState(""), [category,setCategory]=useState("");
  const [allFamilies,setAllFamilies]=useState(true), [page,setPage]=useState(0), [error,setError]=useState("");
  const [choice,setChoice]=useState("");
  useEffect(()=>{
    let active=true;
    const timer=window.setTimeout(()=>{
      void artworkApi<{collections:Collection[];hasMore:boolean}>(actorId,`/api/artwork/collections?offset=${offset}&q=${encodeURIComponent(search)}`)
        .then(result=>{
          if(!active)return;
          setCollections(result.collections);
          setMore(result.hasMore);
          setChoice(current=>{
            const latest=result.collections.find(item=>item.id===current.split(":")[0]);
            return latest?`${latest.id}:${latest.manifest.collection.version}`:current;
          });
          setCompletedRefresh(refresh);
        })
        .catch(failure=>{if(active)setError(failure.message);});
    },200);
    return()=>{active=false;clearTimeout(timer);};
  },[actorId,offset,refresh,search]);
  useEffect(()=>{
    if(!choice||completedRefresh!==refresh)return;
    let active=true;
    const [id,version]=choice.split(":");
    void artworkApi<Collection>(actorId,`/api/artwork/collections?id=${id}&version=${version}`)
      .then(collection=>{if(active)setSelected(collection);})
      .catch(failure=>{if(active){setSelected(undefined);setError(failure.message);}});
    return()=>{active=false;};
  },[actorId,choice,completedRefresh,refresh]);
  const savedSelection=selected?`${selected.id}:${selected.manifest.collection.version}`:"";
  const collection=completedRefresh===refresh&&savedSelection===choice?selected?.manifest:undefined;
  const allAssets=collection?.assets??[];
  const genres=[...new Set(allAssets.flatMap(asset=>asset.genres))].sort();
  const categories=[...new Set(allAssets.flatMap(asset=>asset.frames.map(frame=>frame.category)))].sort();
  const assets=allAssets.filter(asset=>(allFamilies||asset.families.includes(family))&&(!genre||asset.genres.includes(genre))
    && (!category||asset.frames.some(frame=>frame.category===category))
    && `${asset.name} ${asset.genres.join(" ")} ${asset.tags.join(" ")} ${asset.frames.map(frame=>`${frame.name} ${frame.category} ${frame.subcategory}`).join(" ")}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return <details className="mt-3">
    <summary>Artwork library</summary>
    <p className="text-sm">Add exact artwork versions that you own or are allowed to use.</p>
    <label>Find artwork collections<input className="st-control" maxLength={120} value={search} onChange={event=>{setSearch(event.target.value);setOffset(0);}}/></label>
    <label>Collection<select aria-label="Artwork collection" className="st-control" value={choice.split(":")[0]} onChange={event=>{
      const entry=collections.find(item=>item.id===event.target.value);
      setChoice(entry?`${entry.id}:${entry.manifest.collection.version}`:"");setSelected(undefined);setPage(0);setGenre("");setCategory("");setError("");
    }}>
      <option value="">Select a collection</option>
      {selected&&!collections.some(item=>item.id===selected.id)
        &&<option value={selected.id}>{selected.manifest.collection.name}</option>}
      {collections.map(item=><option key={item.id} value={item.id}>{item.manifest.collection.name}{item.canUse?"":" · view only"}</option>)}
    </select></label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="st-button is-secondary" disabled={!offset} onClick={()=>setOffset(value=>Math.max(0,value-24))}>Previous collections</button>
      <button type="button" className="st-button is-secondary" disabled={!more} onClick={()=>setOffset(value=>value+24)}>More collections</button>
      <button type="button" className="st-button is-secondary" onClick={()=>{setError("");setRefresh(value=>value+1);}}>Refresh artwork</button>
    </div>
    {completedRefresh!==refresh&&!error&&<p role="status">Refreshing artwork…</p>}
    {collection&&<>
      <p className="text-sm">Collection version {collection.collection.version}</p>
      {selected?.canExportSources&&<a className="st-button is-secondary" href={`/api/artwork/collections?id=${selected.id}&version=${collection.collection.version}&export=1`}>Download licensed source package</a>}
      <label>Find artwork in this collection<input className="st-control" value={filter} onChange={event=>{setFilter(event.target.value);setPage(0);}}/></label>
      <label>Collection artwork genre<select aria-label="Collection artwork genre" className="st-control" value={genre} onChange={event=>{setGenre(event.target.value);setPage(0);}}>
        <option value="">All genres</option>{genres.map(value=><option key={value}>{value}</option>)}
      </select></label>
      <label>Collection artwork category<select aria-label="Collection artwork category" className="st-control" value={category} onChange={event=>{setCategory(event.target.value);setPage(0);}}>
        <option value="">All categories</option>{categories.map(value=><option key={value}>{value}</option>)}
      </select></label>
      <label><input type="checkbox" checked={!allFamilies} onChange={event=>{setAllFamilies(!event.target.checked);setPage(0);}}/> Match this map family</label>
      {assets.slice(page*12,(page+1)*12).map(asset=><button type="button" className="st-button is-secondary my-1" key={asset.id} disabled={disabled||!selected?.canUse} onClick={()=>{
        setError("");
        void onAdd(asset).catch((failure:Error)=>setError(failure.message));
      }}>{asset.name} · v{asset.version}</button>)}
      {!assets.length&&collection.assets.length>0&&<p>No artwork matches these filters.</p>}
      {collection.version===2&&collection.constructions.map(definition=><button type="button" className="st-button is-secondary my-1" key={definition.id}
        disabled={disabled||!selected?.canUse||!definition.display||!definition.modify}
        onClick={()=>onConstruction?.(definition,{instanceId:crypto.randomUUID(),collectionId:collection.collection.id,collectionVersion:collection.collection.version,definitionId:definition.id,definitionVersion:definition.version,kind:definition.kind})}>
        {definition.kind==="kit"?"Place kit":"Create from template"}: {definition.name} - v{definition.version}
      </button>)}
      {assets.length>12&&<div>
        <button type="button" className="st-button is-secondary" disabled={!page} onClick={()=>setPage(value=>value-1)}>Previous assets</button>
        <button type="button" className="st-button is-secondary" disabled={(page+1)*12>=assets.length} onClick={()=>setPage(value=>value+1)}>More assets</button>
      </div>}
    </>}
    <a className="st-button is-secondary" href="/artwork" target="_blank" rel="noopener">Manage my artwork</a>
    {error&&<p role="alert">{error}</p>}
  </details>;
}
