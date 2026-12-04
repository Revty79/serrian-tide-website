"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {CardPanel} from "@/components/cards";
import {mapDeviceKey,mapScopeKey,listDeviceMapDrafts,listDeviceWorldMapDrafts,readDeviceMapDraft,removeDeviceMapDraft,writeDeviceMapDraft,type DeviceMapDraft,type DeviceMapDraftSummary} from "@/features/map-rendering/map-draft-storage";
import type {MapDraft} from "@/features/map-rendering/map-edit";
import type {PixelMapCommand} from "@/features/map-rendering/map-commands";
import {worldRequestActor} from "./world-editor-credentials";

type RecoveryInput={actorId:string;worldId:string;contextId:string;mapId?:string;baseRevision?:number;draft?:MapDraft;name:string;description:string;geographyId:string|null;protected:boolean;dirty:boolean;busy:boolean;request:PixelMapCommand|null;onRestore:(draft:DeviceMapDraft)=>Promise<void>};
export function usePixelMapRecovery(input:RecoveryInput){
 const [id]=useState(()=>crypto.randomUUID()),[records,setRecords]=useState<DeviceMapDraftSummary[]>([]),[worldRecords,setWorldRecords]=useState<(DeviceMapDraftSummary&{mapId:string})[]>([]),[message,setMessage]=useState(""),[error,setError]=useState(""),[recovered,setRecovered]=useState<string[]>([]);
 const [restoredBase,setRestoredBase]=useState<number>();
 const scope=useMemo(()=>input.mapId?{actorId:input.actorId,worldId:input.worldId,contextId:input.contextId,mapId:input.mapId}:undefined,[input.actorId,input.worldId,input.contextId,input.mapId]);
 const restoreGeneration=useRef(0),restoreSession=useRef<AbortController|null>(null);
 useEffect(()=>{const session=new AbortController();restoreSession.current=session;return()=>session.abort();},[scope]);
 const guard=useCallback(()=>{if(worldRequestActor(`/api/worlds/${input.worldId}/pixel-maps`)!==input.actorId)throw Error("The signed-in account changed. This account's retained map draft cannot be opened, exported or submitted here.");},[input.actorId,input.worldId]);
 useEffect(()=>{if(!scope)return;let live=true;listDeviceMapDrafts(scope).then(rows=>{if(live)setRecords(rows.filter(row=>row.id!==id||!input.dirty&&!input.request));}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[scope,id,input.dirty,input.request]);
 useEffect(()=>{let live=true;try{guard();void listDeviceWorldMapDrafts({actorId:input.actorId,worldId:input.worldId,contextId:input.contextId}).then(rows=>{if(live){guard();setWorldRecords(rows);}}).catch(e=>{if(live)setError(e.message);});}catch(e){queueMicrotask(()=>{if(live)setError((e as Error).message);});}return()=>{live=false;};},[input.actorId,input.worldId,input.contextId,input.mapId,input.request,guard]);
 const capture=useCallback((request:PixelMapCommand|null=input.request):DeviceMapDraft=>{
  guard();const creating=request?.action==="create",mapId=request?.mapId??input.mapId,draft=creating?{document:request.document,bodies:request.bodies,...(request.from&&input.draft?.baseChunks?{baseChunks:input.draft.baseChunks}:{})}:input.draft;if(!mapId||!draft)throw Error("Open or create a map before retaining a draft");const valueScope={actorId:input.actorId,worldId:input.worldId,contextId:input.contextId,mapId};
  return{version:1,id,key:mapDeviceKey(valueScope,id),scope:valueScope,savedAt:Date.now(),baseRevision:creating?1:input.baseRevision!,name:creating?request.name:input.name,description:creating?request.description:input.description,geographyId:creating?request.geographyId:input.geographyId,protected:creating?request.protected:input.protected,draft,request};
 },[guard,id,input.actorId,input.worldId,input.contextId,input.mapId,input.baseRevision,input.draft,input.name,input.description,input.geographyId,input.protected,input.request]);
 useEffect(()=>{if(!scope||!input.draft||!input.dirty&&!input.request)return;let live=true;const timer=window.setTimeout(()=>{try{const value=capture();void writeDeviceMapDraft(value).then(()=>{if(live){setMessage(`Retained on this device at ${new Date(value.savedAt).toLocaleTimeString()} · database revision ${value.baseRevision}`);setError("");}}).catch(e=>{if(live)setError(e.message);});}catch(e){if(live)setError((e as Error).message);}},250);return()=>{live=false;clearTimeout(timer);};},[scope,input.draft,input.dirty,input.request,capture]);
 const retainRequest=async(request:PixelMapCommand)=>{const value=capture(request);await writeDeviceMapDraft(value);setRestoredBase(undefined);setMessage("The exact original request is retained on this device. Awaiting database acknowledgement.");return value;};
 const acknowledged=async(value:DeviceMapDraft,revision:number)=>{await removeDeviceMapDraft(value.scope,value.key,{requestId:value.request?.requestId,revision});for(const key of recovered.filter(key=>key.startsWith(mapScopeKey(value.scope)+":")))await removeDeviceMapDraft(value.scope,key);setRecovered([]);setRecords(rows=>rows.filter(row=>!recovered.includes(row.key)&&row.key!==value.key));setWorldRecords(rows=>rows.filter(row=>!recovered.includes(row.key)&&row.key!==value.key));setMessage("Database acknowledgement received; this request's device recovery cleared.");};
 const restore=async(key:string,targetScope=scope)=>{
  if(!targetScope||input.busy)return;
  const version=++restoreGeneration.current,signal=restoreSession.current?.signal;
  try{
   guard();
   if(input.dirty||input.request){
    if(!window.confirm("Retain the current unfinished work on this device, then open the selected original draft? No automatic save or rebase occurs."))return;
    await writeDeviceMapDraft(capture());
   }
   const value=await readDeviceMapDraft(targetScope,key);
   guard();
   if(signal?.aborted||version!==restoreGeneration.current)throw Error("Another map selection superseded this recovery. Its original device copy is retained.");
   await input.onRestore(value);
   setRecovered(keys=>[...new Set([...keys,key])]);
   setError("");
   setRestoredBase(value.baseRevision);
  }catch(e){setError((e as Error).message);}
 };
 const discard=async(key:string)=>{if(!scope||!window.confirm("Discard this selected device copy? Database history and other drafts remain unchanged."))return;try{guard();await removeDeviceMapDraft(scope,key);setRecords(rows=>rows.filter(row=>row.key!==key));}catch(e){setError((e as Error).message);}};
 const exportDraft=()=>{try{guard();const value=capture(),url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:"application/json"})),link=document.createElement("a");link.href=url;link.download=`serrian-map-draft-${value.scope.mapId}-r${value.baseRevision}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError((e as Error).message);}};
 const retainCurrent=async()=>{const value=capture();await writeDeviceMapDraft(value);guard();return value;};
 const scopeKey=scope&&mapScopeKey(scope);
 const currentRecords=records.filter(row=>row.scope===scopeKey);
 // The restored revision remains visible even after autosave hides this tab's
 // active copy from the list and reports its latest device write.
 const status=restoredBase===undefined
  ?message||"Edits and original requests are retained separately from explicit database saves."
  :`Recovered at original database revision ${restoredBase}. Saving still requires current authority and an unchanged base.`;
 return{
  retainCurrent,retainRequest,acknowledged,exportDraft,clearRestoreNotice:()=>setRestoredBase(undefined),
  worldPanel:worldRecords.some(row=>row.mapId!==input.mapId)?<CardPanel><details><summary>Other retained maps on this device</summary><p>These original drafts belong to this account, World and continuity. They include interrupted creations that may not exist in the database yet.</p>{worldRecords.filter(row=>row.mapId!==input.mapId).map(row=><div key={row.key}><p>{row.name} - original revision {row.baseRevision}{row.hasRequest?" - original request retained":""}</p><button className="st-button is-secondary" disabled={input.busy} onClick={()=>{void restore(row.key,{actorId:input.actorId,worldId:input.worldId,contextId:input.contextId,mapId:row.mapId});}}>Open retained map {row.id.slice(0,8)}</button></div>)}</details></CardPanel>:null,
  panel:<CardPanel>
   <details open={!!currentRecords.length||!!error||restoredBase!==undefined}>
    <summary>Device recovery</summary>
    <p role="status">{status}</p>
    {error&&<p role="alert">{error}</p>}
    <p>Copies are bound to this account, World, continuity and map. Other tabs retain independent copies. A device copy is not a server backup.</p>
    <button className="st-button is-secondary" disabled={!input.draft} onClick={exportDraft}>Export map draft</button>
    {currentRecords.map(row=><div key={row.key}>
     <p>{row.name||"Unnamed map"} · base {row.baseRevision} · {new Date(row.savedAt).toLocaleString()}{row.hasRequest?" · original request retained":""}</p>
     <button className="st-button" disabled={input.busy} onClick={()=>{void restore(row.key);}}>Recover draft {row.id.slice(0,8)}</button>
     <button className="st-button is-secondary" onClick={()=>{void discard(row.key);}}>Discard device copy {row.id.slice(0,8)}</button>
    </div>)}
   </details>
  </CardPanel>,
 };
}
