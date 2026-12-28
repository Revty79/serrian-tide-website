"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ArtworkPackage, PackageAsset } from "@/features/map-rendering/artwork-package";
import type { ConstructionDefinition, ConstructionPin } from "@/features/map-rendering/map-construction-library";
import type { MapFamily } from "@/features/map-rendering/map-family";
import { artworkApi } from "./artwork-client";
import { ContextArtworkUpload } from "./context-artwork-upload";
import { atlasArtworkCategories } from "./artwork-intake";
import { AtlasPortableUpload } from "./atlas-portable-upload";

type Collection = { id: string; manifest: ArtworkPackage; canUse: boolean; canExportSources?: boolean; archived?:boolean; retiredSpriteIds?: string[]; archivedAssetIds?:string[] };
export function PixelArtworkLibrary({ actorId, family, disabled, onAdd, onConstruction }: {
  actorId:string; family:MapFamily; disabled:boolean; onAdd:(asset:PackageAsset,direct?:boolean)=>Promise<void>;
  onConstruction?:(definition:ConstructionDefinition,pin:ConstructionPin)=>void;
}) {
  const [collections,setCollections]=useState<Collection[]>([]);
  const [selected,setSelected]=useState<Collection>();
  const [offset,setOffset]=useState(0), [more,setMore]=useState(false), [refresh,setRefresh]=useState(0);
  const [completedRefresh,setCompletedRefresh]=useState(0);
  const [search,setSearch]=useState(""), [filter,setFilter]=useState(""), [genre,setGenre]=useState(""), [category,setCategory]=useState("");
  const [allFamilies,setAllFamilies]=useState(true), [page,setPage]=useState(0), [error,setError]=useState("");
  const [choice,setChoice]=useState("");
  const [uploadType,setUploadType]=useState<"object"|"tiles"|"connected">("object");
  const [uploadCategory,setUploadCategory]=useState<string>("Objects");
  const uploadDialog=useRef<HTMLDialogElement>(null);
  const uploadHeading=useId();
  const [uploadNotice,setUploadNotice]=useState("");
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
  const collection=completedRefresh===refresh&&savedSelection===choice&&!selected?.archived?selected?.manifest:undefined;
  const allAssets=collection?.assets.filter(asset=>!asset.mapImage&&!asset.illustration&&!selected?.retiredSpriteIds?.includes(asset.id)&&!selected?.archivedAssetIds?.includes(asset.id))??[];
  const constructions=collection?.version===2?collection.constructions.filter(definition=>
    !definition.document.artwork.some(pin=>selected?.archivedAssetIds?.includes(pin.id))):[];
  const genres=[...new Set(allAssets.flatMap(asset=>asset.genres))].sort();
  const categories=[...new Set(allAssets.flatMap(asset=>asset.frames.map(frame=>frame.category)))].sort();
  const assets=allAssets.filter(asset=>(allFamilies||asset.families.includes(family))&&(!genre||asset.genres.includes(genre))
    && (!category||asset.frames.some(frame=>frame.category===category))
    && `${asset.name} ${asset.genres.join(" ")} ${asset.tags.join(" ")} ${asset.frames.map(frame=>`${frame.name} ${frame.category} ${frame.subcategory}`).join(" ")}`.toLowerCase().includes(filter.trim().toLowerCase()));
  function showUpload(id:string, version:number, notice:string) {
    setChoice(`${id}:${version}`);
    setOffset(0); setPage(0); setSearch(""); setFilter(""); setGenre(""); setCategory(""); setError("");
    setRefresh(value=>value+1);
    setUploadNotice(notice);
    uploadDialog.current?.close();
  }
  return <details className="mt-3">
    <summary>Artwork library</summary>
    <p className="text-sm">Add exact artwork versions that you own or are allowed to use.</p>
    <button type="button" className="st-button is-secondary" disabled={disabled} onClick={()=>uploadDialog.current?.showModal()}>Add artwork to this map</button>
    {uploadNotice&&<p role="status" className="text-sm">{uploadNotice}</p>}
    <dialog ref={uploadDialog} aria-labelledby={uploadHeading}
      className="m-auto max-h-[88vh] w-[min(40rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-[var(--st-border)] bg-[var(--st-surface)] p-4 text-[var(--st-text)] backdrop:bg-black/70">
      <header className="flex items-center justify-between gap-3">
        <h3 id={uploadHeading} className="text-lg font-semibold">Artwork for this map</h3>
        <button type="button" className="st-button is-secondary" onClick={()=>uploadDialog.current?.close()}>Close</button>
      </header>
      <div className="grid gap-2 py-2">
        <label>Artwork type <select aria-label="Artwork type" className="st-control" value={uploadType} disabled={disabled} onChange={event=>setUploadType(event.target.value as typeof uploadType)}>
          <option value="object">One object such as a tree or chair</option><option value="tiles">A sheet of tiles</option><option value="connected">Connecting tiles such as roads or walls</option>
        </select></label>
        <label>Artwork category <select aria-label="Artwork category" className="st-control" value={uploadCategory} disabled={disabled} onChange={event=>setUploadCategory(event.target.value)}>
          {atlasArtworkCategories.map(value=><option key={value}>{value}</option>)}
        </select></label>
        <ContextArtworkUpload key={uploadType} actorId={actorId} action="Upload map artwork" destination="Artwork for this map" disabled={disabled} embedded
          purpose={{kind:"map",family,category:uploadCategory,use:uploadType}} onUploaded={async ({asset,ref})=>{
            await onAdd(asset,true);
            showUpload(ref.collectionId,ref.collectionVersion,`${asset.name} is ready to ${asset.kind==="object-sheet"?"place":"draw"}.`);
          }}/>
      </div>
      <AtlasPortableUpload actorId={actorId} disabled={disabled} onSaved={(collection,packageFile)=>{
        showUpload(collection.id,collection.version,`${packageFile.collection.name} is ready in the artwork library.`);
      }}/>
    </dialog>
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
      {constructions.map(definition=><button type="button" className="st-button is-secondary my-1" key={definition.id}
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
