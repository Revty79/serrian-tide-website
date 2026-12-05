"use client";

import { useCallback, useEffect, useState } from "react";
import type { MapTransition, MapTransitionCommand, MapTransitionEndpoint } from "@/features/map-rendering/map-transitions";
import type { MapPoint } from "@/features/map-rendering/model";

type CatalogMap = { id: string; name: string; width: number; height: number };
type EndpointInput = { x: string; y: string };
type Form = { name: string; classification: string; destinationId: string; source: EndpointInput; destination: EndpointInput; reciprocal: boolean; protected: boolean };
type Api = <T>(url: string, method?: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
const secondary = "st-button is-secondary";
const newForm = ():Form => ({ name:"",classification:"Door",destinationId:"",source:{x:"",y:""},destination:{x:"",y:""},reciprocal:true,protected:false });
const pointInput = (point:MapPoint):EndpointInput => ({ x:String(point.x),y:String(point.y) });

export function PixelMapTransitionTools({ map, url, request, editable, canHide, currentPoint, onOpen }: {
  map: CatalogMap;
  url: string;
  request: Api;
  editable: boolean;
  canHide: boolean;
  currentPoint: MapPoint;
  onOpen: (point: MapTransitionEndpoint) => void;
}) {
  const [list,setList] = useState<{ records: MapTransition[]; hasMore: boolean }>({ records:[],hasMore:false });
  const [archive,setArchive] = useState(false);
  const [offset,setOffset] = useState(0);
  const [editing,setEditing] = useState<MapTransition>();
  const [form,setForm] = useState(newForm);
  const [formOpen,setFormOpen] = useState(false);
  const [catalog,setCatalog] = useState<{ records: CatalogMap[]; hasMore: boolean }>({ records:[],hasMore:false });
  const [search,setSearch] = useState("");
  const [catalogOffset,setCatalogOffset] = useState(0);
  const [pending,setPending] = useState<MapTransitionCommand>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");

  const loadEntrances = useCallback((signal?: AbortSignal) => request<{ records: MapTransition[]; hasMore: boolean }>(`${url}&entrances=1&id=${map.id}&archived=${archive?1:0}&offset=${offset}`,"GET",undefined,signal), [archive,map.id,offset,request,url]);
  useEffect(() => {
    const controller = new AbortController();
    void loadEntrances(controller.signal)
      .then(result=>{if(!controller.signal.aborted)setList(result);})
      .catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return () => controller.abort();
  }, [loadEntrances]);
  useEffect(() => {
    if(!formOpen)return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      void request<{ records: CatalogMap[]; hasMore: boolean }>(`${url}&q=${encodeURIComponent(search)}&offset=${catalogOffset}`,"GET",undefined,controller.signal)
        .then(result=>{if(!controller.signal.aborted)setCatalog(result);})
        .catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    },150);
    return ()=>{clearTimeout(timeout);controller.abort();};
  },[catalogOffset,formOpen,request,search,url]);

  function openForm(link?:MapTransition){
    setEditing(link);
    setForm(link?{name:link.name,classification:link.classification,destinationId:link.destination.mapId,source:pointInput(link.source),destination:pointInput(link.destination),reciprocal:link.reciprocal,protected:link.protected}:newForm());
    setError("");setNotice("");setCatalogOffset(0);setFormOpen(true);
  }

  async function send(command:MapTransitionCommand){
    if(busy||!editable)return;
    setPending(command);setBusy(true);setError("");setNotice("");
    try{
      await request(`${url}&entrances=1`,"POST",command);
      setPending(undefined);setFormOpen(false);
      setNotice(command.action==="archive"?"Entrance archived.":command.action==="restore"?"Entrance restored.":"Entrance saved.");
      setList(await loadEntrances());
    }catch(error){setError((error as Error).message);}
    finally{setBusy(false);}
  }

  const destination = catalog.records.find(row=>row.id===form.destinationId);
  const validPoint = (p:EndpointInput, target?:CatalogMap) =>
    [p.x,p.y].every(value=>/^\d+$/.test(value)&&Number(value)<=32767)
    && (!target || Number(p.x)<target.width&&Number(p.y)<target.height);
  const canSave = !!form.name.trim()&&!!form.classification.trim()&&!!form.destinationId&&validPoint(form.source,map)&&validPoint(form.destination,destination);
  function save(){
    if(!canSave)return;
    const details={name:form.name.trim(),classification:form.classification.trim(),source:{mapId:map.id,x:Number(form.source.x),y:Number(form.source.y)},destination:{mapId:form.destinationId,x:Number(form.destination.x),y:Number(form.destination.y)},reciprocal:form.reciprocal,protected:form.protected};
    const requestId=crypto.randomUUID();
    void send(editing?{...details,action:"edit",id:editing.id,revision:editing.revision,requestId}:{...details,action:"create",id:crypto.randomUUID(),requestId});
  }

  return <details open className="mt-4">
    <summary>Entrances and passages</summary>
    <p className="text-sm">Connect a door, stairs, or another spot to a square on a different map. Turn on travel in both directions if people should be able to return the same way.</p>
    {list.records.length===0&&<p className="text-sm">{archive?"No archived entrances.":"This map has no entrances yet."}</p>}
    <ul className="space-y-2">
      {list.records.map(link=>{
        const outgoing=link.source.mapId===map.id,point=outgoing?link.destination:link.source;
        return <li key={link.id}>
          <strong>{link.name}</strong><p className="text-sm">{link.classification} · {link.reciprocal?"Two-way":outgoing?"One-way out":"One-way in"}{link.protected?" · Hidden":""}</p>
          {!link.archived&&(outgoing||link.reciprocal)&&<button type="button" className={secondary} onClick={()=>onOpen(point)}>Go to {point.name}</button>}
          {editable&&<div className="flex flex-wrap gap-1">
            {outgoing&&!link.archived&&<button type="button" className={secondary} disabled={busy||!!pending} onClick={()=>openForm(link)}>Edit {link.name}</button>}
            <button type="button" className={secondary} disabled={busy||!!pending} onClick={()=>{if(link.archived||window.confirm(`Archive the entrance “${link.name}”?`))void send({action:link.archived?"restore":"archive",id:link.id,revision:link.revision,requestId:crypto.randomUUID()});}}>{link.archived?"Restore":"Archive"} {link.name}</button>
          </div>}
        </li>;
      })}
    </ul>
    {(offset>0||list.hasMore)&&<div className="flex flex-wrap gap-1">
      <button type="button" className={secondary} disabled={!offset} onClick={()=>setOffset(value=>value-256)}>Previous entrances</button>
      <button type="button" className={secondary} disabled={!list.hasMore} onClick={()=>setOffset(value=>value+256)}>More entrances</button>
    </div>}
    {editable&&<div className="flex flex-wrap gap-1">
      <button type="button" className={secondary} disabled={busy||!!pending} onClick={()=>openForm()}>Add entrance</button>
      <button type="button" className={secondary} disabled={busy||!!pending} onClick={()=>{setArchive(value=>!value);setOffset(0);}}>{archive?"Show active entrances":"Show archived entrances"}</button>
    </div>}
    {formOpen&&<fieldset disabled={!editable||busy||!!pending} className="my-3 space-y-2">
      <legend>{editing?"Edit entrance":"New entrance"}</legend>
      <label>Entrance name<input className="st-control" maxLength={160} value={form.name} onChange={event=>setForm({...form,name:event.target.value})}/></label>
      <label>Entrance type<input className="st-control" maxLength={80} list={`atlas-entrance-kinds-${map.id}`} value={form.classification} onChange={event=>setForm({...form,classification:event.target.value})}/></label>
      <datalist id={`atlas-entrance-kinds-${map.id}`}>{["Door","Stairs","Elevator","Ladder","Hatch","Trapdoor","Tunnel","Portal"].map(kind=><option key={kind} value={kind}/>)}</datalist>
      <button type="button" className={secondary} disabled={currentPoint.x<0||currentPoint.y<0||currentPoint.x>=map.width||currentPoint.y>=map.height} onClick={()=>setForm({...form,source:pointInput(currentPoint)})}>Use last canvas cell</button>
      {(["x","y"] as const).map(axis=><label key={axis}>{axis==="x"?"Start column":"Start row"}<input type="number" min={0} max={(axis==="x"?map.width:map.height)-1} className="st-control" value={form.source[axis]} onChange={event=>setForm({...form,source:{...form.source,[axis]:event.target.value}})}/></label>)}
      <label>Find a destination<input className="st-control" maxLength={160} value={search} onChange={event=>{setSearch(event.target.value);setCatalogOffset(0);}}/></label>
      <label>Destination map<select aria-label="Destination map" className="st-control" value={form.destinationId} onChange={event=>setForm({...form,destinationId:event.target.value,destination:{x:"",y:""}})}><option value="">Choose a map</option>{form.destinationId&&!catalog.records.some(record=>record.id===form.destinationId)&&<option value={form.destinationId}>{editing?.destination.name??"Selected destination"}</option>}{catalog.records.map(record=><option key={record.id} value={record.id}>{record.name}</option>)}</select></label>
      {catalogOffset>0&&<button type="button" className={secondary} onClick={()=>setCatalogOffset(value=>value-50)}>Earlier maps</button>}
      {catalog.hasMore&&<button type="button" className={secondary} onClick={()=>setCatalogOffset(value=>value+50)}>More maps</button>}
      {(["x","y"] as const).map(axis=><label key={axis}>{axis==="x"?"Destination column":"Destination row"}<input type="number" min={0} max={destination?(axis==="x"?destination.width:destination.height)-1:32767} className="st-control" value={form.destination[axis]} onChange={event=>setForm({...form,destination:{...form.destination,[axis]:event.target.value}})}/></label>)}
      <label><input type="checkbox" checked={form.reciprocal} onChange={event=>setForm({...form,reciprocal:event.target.checked})}/> Allow travel in both directions</label>
      {canHide&&<label><input type="checkbox" checked={form.protected} onChange={event=>setForm({...form,protected:event.target.checked})}/> Hide from ordinary view</label>}
      <button type="button" className="st-button" disabled={!canSave} onClick={save}>Save entrance</button>
      <button type="button" className={secondary} onClick={()=>setFormOpen(false)}>Cancel</button>
    </fieldset>}
    {pending&&!busy&&<div className="flex flex-wrap gap-1">
      <button type="button" className={secondary} disabled={!editable} onClick={()=>{void send(pending);}}>Retry entrance save</button>
      <button type="button" className={secondary} onClick={()=>{if(window.confirm("Release the retained request and reload the entrances? A completed save may already appear in the list.")){setPending(undefined);void loadEntrances().then(setList).catch(error=>setError(error.message));}}}>Release retained entrance request</button>
    </div>}
    {busy&&<p role="status">Saving entrance…</p>}
    {notice&&<p role="status">{notice}</p>}
    {error&&<p role="alert">{error}</p>}
  </details>;
}
