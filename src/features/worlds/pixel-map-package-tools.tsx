"use client";

import { useRef, useState } from "react";
import { PIXEL_PORTABLE_BYTES } from "@/features/map-rendering/pixel-map-portable";
import { worldEditorHeaders, worldRequestActor } from "./world-editor-credentials";

async function packageRequest(url: string, actorId: string, file?: File) {
  if (worldRequestActor(url)!==actorId) throw Error("The signed-in account changed. Reopen this map workspace.");
  const response = await fetch(url,{
    method:file?"POST":"GET",body:file,credentials:"same-origin",cache:"no-store",
    headers:{...worldEditorHeaders(url),"X-World-Actor":actorId,...(file?{"Content-Type":"application/zip"}:{})},
  });
  if (!response.ok) throw Error((await response.json()).error??"Atlas could not open this map package.");
  if (response.headers.get("X-World-Actor")!==actorId||worldRequestActor(url)!==actorId) throw Error("This response belongs to a different signed-in account.");
  return response;
}

type Preview={name:string;family:string;width:number;height:number;origin:"saved-location"|"saved-appearance";sha256:string;missingArtwork:{id:string;version:number}[]};
type Apply={mapId:string;requestId:string;name:string;sha256:string};

export function PixelMapPackageImport({ worldId,actorId,suffix,disabled,onOpen }: {
  worldId:string;actorId:string;suffix:string;disabled:boolean;onOpen:(id:string)=>Promise<boolean>;
}) {
  const picker=useRef<HTMLInputElement>(null);
  const [file,setFile]=useState<File>(), [preview,setPreview]=useState<Preview>(), [name,setName]=useState("");
  const [busy,setBusy]=useState(false), [error,setError]=useState(""), [original,setOriginal]=useState<Apply>();
  const api=`/api/worlds/${worldId}/pixel-maps/portable?${suffix}`;
  function select(next?: File) {
    if (!next||original||busy) return;
    setError("");
    setPreview(undefined);
    if (!next.name.toLowerCase().endsWith(".zip")||next.size>PIXEL_PORTABLE_BYTES) {
      setFile(undefined);
      setError("Choose a ZIP created by Atlas’s editable map export and within its 2 MiB allowance.");
      return;
    }
    setFile(next);
  }
  async function run(apply: boolean) {
    if (!file||busy) return;
    setBusy(true);setError("");
    try {
      if (!apply) {
        const result:Preview=await (await packageRequest(api,actorId,file)).json();
        setPreview(result);setName(result.name);
      } else if (preview) {
        const command=original??{ mapId:crypto.randomUUID(),requestId:crypto.randomUUID(),name,sha256:preview.sha256 };
        setOriginal(command);
        const result:{id:string}=await (await packageRequest(`${api}&import=${encodeURIComponent(JSON.stringify(command))}`,actorId,file)).json();
        setOriginal(undefined);setPreview(undefined);setFile(undefined);
        if (!await onOpen(result.id)) setError("The import was saved. Choose the new map in the map switcher.");
      }
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  return <details className="mt-3">
    <summary>Import editable map</summary>
    <p>Bring in a saved Atlas map ZIP. Add exact artwork dependencies through your library first. This creates an independent map in the current World.</p>
    <div className="rounded-xl border border-dashed border-white/30 p-3" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault(); if(!disabled)select(event.dataTransfer.files[0]);}}>
      <input ref={picker} className="sr-only" type="file" accept=".zip,application/zip" aria-label="Editable map package" onChange={event=>{select(event.target.files?.[0]);event.target.value="";}}/>
      <button type="button" className="st-button is-secondary" disabled={disabled||busy||!!original} onClick={()=>picker.current?.click()}>Browse map packages</button>
      <p>{file?file.name:"Drop a map ZIP here or browse for one"}</p>
    </div>
    <button type="button" className="st-button is-secondary" disabled={!file||busy||disabled||!!original} onClick={()=>void run(false)}>Preview map import</button>
    {preview&&<>
      <p>{preview.width}×{preview.height} cells · {preview.family} · {preview.origin==="saved-appearance"?"Copied historical or alternate appearance":"Copied saved location"}</p>
      {preview.missingArtwork.length>0&&<p role="status">Missing artwork {preview.missingArtwork.map(pin=>`${pin.id} v${pin.version}`).join(", ")}. Import the exact versions or have the creator share them, then preview again.</p>}
      <label>Imported map name<input className="st-control" maxLength={160} disabled={busy||!!original} value={name} onChange={event=>setName(event.target.value)}/></label>
      <button type="button" className="st-button" disabled={disabled||busy||!name.trim()||!!preview.missingArtwork.length} onClick={()=>void run(true)}>{original?"Retry original map import":"Import as a new map"}</button>
    </>}
    {busy&&<p role="status">Reading the editable package…</p>}
    {error&&<p role="alert">{error}</p>}
  </details>;
}

export function PixelMapPackageExport({worldId,actorId,mapId,revision,suffix}:{
  worldId:string;actorId:string;mapId:string;revision:number;suffix:string;
}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
  async function download() {
    setBusy(true);setError("");setMessage("");
    try {
      const url=`/api/worlds/${worldId}/pixel-maps/portable?${suffix}&id=${mapId}&revision=${revision}`;
      const response=await packageRequest(url,actorId);
      const file=URL.createObjectURL(await response.blob());
      const a=document.createElement("a");a.href=file;a.download=`atlas-map-r${revision}.zip`;a.click();
      setTimeout(()=>URL.revokeObjectURL(file),1_000);
      setMessage("Editable map downloaded.");
    } catch(failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  return <details className="mt-2">
    <summary>Download editable map</summary>
    <p>Copy visible artwork placements, painted cells and physical scale from saved revision {revision}. Import artwork dependencies separately and reconnect floors or locations in the destination World.</p>
    <button type="button" className="st-button is-secondary" disabled={busy} onClick={()=>void download()}>Download map ZIP</button>
    {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  </details>;
}
