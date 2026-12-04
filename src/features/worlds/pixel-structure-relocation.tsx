"use client";

import { useEffect, useState } from "react";
import type { MapDocument } from "@/features/map-rendering/map-document";
import type { PixelMapCommand } from "@/features/map-rendering/map-commands";

type MapChoice = { id: string; name: string };
type Destination = { id: string; revision: number; document: MapDocument };
type Command = Extract<PixelMapCommand,{action:"relocate-structure"}>;
type Api = <T>(url: string, method?: string, body?: unknown, signal?: AbortSignal) => Promise<T>;

export function PixelStructureRelocation({objectId,mapId,revision,url,request,disabled,onMove}: {
  objectId:string;mapId:string;revision:number;url:string;request:Api;disabled:boolean;onMove:(command:Command)=>void;
}){
  const [open,setOpen]=useState(false),[search,setSearch]=useState(""),[catalog,setCatalog]=useState<{records:MapChoice[];hasMore:boolean}>({records:[],hasMore:false}),[offset,setOffset]=useState(0);
  const [destinationId,setDestinationId]=useState(""),[destination,setDestination]=useState<Destination>(),[layer,setLayer]=useState(""),[x,setX]=useState(""),[y,setY]=useState(""),[error,setError]=useState("");
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{void request<{records:MapChoice[];hasMore:boolean}>(`${url}&q=${encodeURIComponent(search)}&offset=${offset}`,"GET",undefined,controller.signal).then(result=>{if(!controller.signal.aborted)setCatalog(result);}).catch(error=>{if(!controller.signal.aborted)setError(error.message);});},150);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[open,search,offset,request,url]);
  useEffect(()=>{
    if(!open||!destinationId)return;
    const controller=new AbortController();
    void request<Destination>(`${url}&manifest=1&id=${destinationId}`,"GET",undefined,controller.signal).then(result=>{
      if(controller.signal.aborted)return;
      setDestination(result);setLayer(result.document.layers.find(entry=>entry.visible&&!entry.locked)?.id??"");setError("");
    }).catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return ()=>controller.abort();
  },[destinationId,open,request,url]);
  const loaded=destination&&destination.id===destinationId?destination:undefined;
  const valid=loaded&&layer&&/^\d+$/.test(x)&&/^\d+$/.test(y)&&Number(x)<loaded.document.width&&Number(y)<loaded.document.height;
  return <details className="mt-2" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Relocate mobile structure</summary>
    <p className="text-sm">Choose a saved destination and placement. The decks and their attached entrances follow the structure.</p>
    <fieldset className="space-y-2" disabled={disabled}>
      <label>Find destination map<input className="st-control" maxLength={160} value={search} onChange={event=>{setSearch(event.target.value);setOffset(0);}}/></label>
      <label>Relocation map<select aria-label="Relocation map" className="st-control" value={destinationId} onChange={event=>{setDestinationId(event.target.value);setDestination(undefined);setX("");setY("");}}><option value="">Choose a map</option><option value={mapId}>This map</option>{destinationId&&destinationId!==mapId&&!catalog.records.some(record=>record.id===destinationId)&&<option value={destinationId}>Selected map</option>}{catalog.records.filter(record=>record.id!==mapId).map(record=><option key={record.id} value={record.id}>{record.name}</option>)}</select></label>
      {offset>0&&<button type="button" className="st-button is-secondary" onClick={()=>setOffset(value=>value-50)}>Earlier destination maps</button>}
      {catalog.hasMore&&<button type="button" className="st-button is-secondary" onClick={()=>setOffset(value=>value+50)}>More destination maps</button>}
      {loaded&&<>
        <label>Destination layer<select aria-label="Destination layer" className="st-control" value={layer} onChange={event=>setLayer(event.target.value)}><option value="">Choose a layer</option>{loaded.document.layers.filter(entry=>entry.visible&&!entry.locked).map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
        <label>Relocation column<input className="st-control" type="number" min={0} max={loaded.document.width-1} value={x} onChange={event=>setX(event.target.value)}/></label>
        <label>Relocation row<input className="st-control" type="number" min={0} max={loaded.document.height-1} value={y} onChange={event=>setY(event.target.value)}/></label>
        <button type="button" className="st-button" disabled={!valid} onClick={()=>{if(valid)onMove({action:"relocate-structure",requestId:crypto.randomUUID(),mapId,revision,objectId,targetMapId:loaded.id,targetRevision:loaded.revision,targetLayer:layer,x:Number(x),y:Number(y)});}}>Move structure to this map</button>
      </>}
    </fieldset>
    {error&&<p role="alert">{error}</p>}
  </details>;
}
