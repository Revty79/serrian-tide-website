"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ARTWORK_LIMITS, type ArtworkPackage } from "@/features/map-rendering/artwork-package";
import { artworkApi } from "./artwork-client";

type Preview = { id:string; stage:{ manifest:ArtworkPackage } | null };
type SavedCollection = { id:string; version:number };

export function AtlasPortableUpload({actorId,disabled,onSaved}:{
  actorId:string; disabled:boolean; onSaved:(collection:SavedCollection,manifest:ArtworkPackage)=>void|Promise<void>;
}) {
  const input=useRef<HTMLInputElement>(null);
  const [file,setFile]=useState<File>();
  const [original,setOriginal]=useState(false);
  const [preview,setPreview]=useState<Preview>();
  const [imported,setImported]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const operation=useRef<{checkId:string;importId:string;saved?:SavedCollection}|undefined>(undefined);
  const manifest=preview?.stage?.manifest;

  async function inspect() {
    if (!file || disabled || busy) return;
    setBusy(true);setError("");setNotice("");
    const run=operation.current ?? {checkId:crypto.randomUUID(),importId:crypto.randomUUID()};
    operation.current=run;
    try {
      const result=await artworkApi<Preview>(actorId,`/api/artwork/imports?requestId=${run.checkId}&original=${original?1:0}`,"POST",file);
      if (!result.stage) throw Error("This package did not return a preview. Keep the original ZIP and try again.");
      if (result.stage.manifest.version===3 || result.stage.manifest.assets.some(asset=>asset.illustration)) {
        await artworkApi(actorId,"/api/artwork/collections","POST",{action:"discard",requestId:crypto.randomUUID(),previewId:result.id});
        throw Error("This package belongs in a character, creature or item appearance editor.");
      }
      setPreview(result);
    } catch(failure) {
      setError(failure instanceof Error?failure.message:"This package could not be opened.");
      operation.current=undefined;
    } finally {setBusy(false);}
  }

  async function save() {
    const run=operation.current;
    if (!preview||!manifest||!run||busy||disabled) return;
    setBusy(true);setError("");
    try {
      run.saved ??= await artworkApi<SavedCollection>(actorId,"/api/artwork/collections","POST",{
        action:"commit",requestId:run.importId,previewId:preview.id,manifest,
      });
      setImported(true);
      await onSaved(run.saved,manifest);
      setNotice("Collection saved. Its artwork and kits are available in this map's library.");
      setPreview(undefined);setFile(undefined);setImported(false);operation.current=undefined;
    } catch(failure) {
      const explanation=failure instanceof Error?failure.message:"Try this action again.";
      setError(run.saved?`The collection is saved in the library. ${explanation}`:explanation);
    } finally {setBusy(false);}
  }

  async function cancel() {
    if (busy||!preview||operation.current?.saved) return;
    setBusy(true);setError("");
    try {
      await artworkApi(actorId,"/api/artwork/collections","POST",{action:"discard",requestId:crypto.randomUUID(),previewId:preview.id});
      setPreview(undefined);operation.current=undefined;
    } catch(failure){setError(failure instanceof Error?failure.message:"This preview is still available in retained uploads.");}
    finally{setBusy(false);}
  }

  return <details className="mt-2 rounded border border-[var(--st-border)] p-2">
    <summary>Import a collection or construction kit</summary>
    <div className="grid gap-2 py-2">
      <p className="text-sm">Use a portable ZIP to bring its tiles, connection rules and kits into the map library.</p>
      <input hidden type="file" accept=".zip" aria-label="Portable Atlas artwork ZIP" ref={input} onChange={event=>{
        const chosen=event.currentTarget.files?.[0];
        event.currentTarget.value="";
        if(!chosen)return;
        setError("");setNotice("");setFile(undefined);
        if(!chosen.name.toLowerCase().endsWith(".zip")||chosen.size>ARTWORK_LIMITS.packageBytes||!chosen.size){setError("Choose a portable artwork ZIP up to 64 MiB.");return;}
        setFile(chosen);operation.current=undefined;
      }}/>
      <button type="button" className="st-button is-secondary" disabled={disabled||busy||!!preview} onClick={()=>input.current?.click()}>Choose artwork ZIP</button>
      {file&&<p className="text-sm break-words">{file.name}</p>}
      {!preview&&file&&<>
        <label><input type="checkbox" disabled={disabled||busy} checked={original} onChange={event=>{setOriginal(event.target.checked);operation.current=undefined;}}/> I created this artwork</label>
        <button type="button" className="st-button is-secondary" disabled={disabled||busy} onClick={()=>void inspect()}>Preview collection</button>
      </>}
      {manifest&&<section>
        <h4 className="font-semibold">{manifest.collection.name}</h4>
        {manifest.version===2&&<ul>{manifest.constructions.map(piece=><li key={piece.id}>{piece.name} · {piece.kind==="kit"?"Construction kit":"Map template"}</li>)}</ul>}
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2">
          {manifest.assets.slice(0,8).map(asset=><li key={asset.id}>
            <Image unoptimized className="h-auto w-full rounded" style={{imageRendering:"pixelated"}} alt={asset.name}
              src={`/api/artwork/image?preview=${preview?.id}&asset=${asset.id}`}
              width={asset.slicing.columns*asset.slicing.framePixels} height={asset.slicing.rows*asset.slicing.framePixels}/>
            <p className="text-sm">{asset.name}{asset.autotiles.length?" · Connects as you draw":""}</p>
          </li>)}
        </ul>
        <div className="my-2 flex flex-wrap gap-2">
          <button type="button" className="st-button" disabled={disabled||busy} onClick={()=>void save()}>Save collection</button>
          <button type="button" className="st-button is-secondary" disabled={busy||imported} onClick={()=>void cancel()}>Cancel preview</button>
        </div>
      </section>}
      {busy&&<p role="status">Working on your artwork…</p>}
      {notice&&<p role="status">{notice}</p>}
      {error&&<p role="alert">{error}</p>}
    </div>
  </details>;
}
