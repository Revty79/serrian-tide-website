"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {prepareSessionTown,prepareSessionShop} from "@/app/heavens/tabletop/location-actions";
import type {LocationPlacementWorkspace} from "@/features/tabletop-operations/location-placement-service";
import {reviewWorldMap} from "./review";
import {useEffect,useImperativeHandle,useRef,useState,type RefObject} from "react";
import type {MapChoice} from "./publication";
import {Task} from "@/features/tabletop-session/controls";

export function MapSelection({maps,value,onChange}:{maps:MapChoice[];value:string;onChange:(map:string)=>void}){
  const active=maps.filter(m=>m.data?.active);
  const selected=active.find(m=>m.map===value);
  return <label className="st-field">Opening map
    <select className="st-control" value={value} onChange={e=>onChange(e.target.value)}>
      <option value="">Mapless · use narration</option>
      {active.map(m=><option value={m.map} key={m.map}>{m.data!.label} · v{m.data!.revision}</option>)}
      {value&&!selected&&<option value={value}>Unavailable</option>}
    </select>
    {selected?<small>Entrance at {selected.data!.entry.x}, {selected.data!.entry.y}. Others join on nearby free cells.</small>:
      !active.length?<small>Choose Add World map in Prepare → Maps.</small>:null}
  </label>;
}
function MapStatus({m}:{m:MapChoice}){
  const prior=m.data;
  return <>
    <p>Atlas revision {m.revision}. {prior?.active?"Campaign uses revision "+prior.revision+".":"Ready to review."}</p>
    {prior?.blocked&&<p role="alert">Update {prior.blocked} needs review. The previous version remains in play. Check positions in Run Active or restore compatible geometry in Atlas before republishing.</p>}
    {m.newSource&&<p>A newer source release is available. <a className="st-button" href={"/worlds/"+m.world+"?tab=updates"}>Review source changes</a></p>}
    <a className="st-button" href={"/worlds/"+m.world+"?tab=atlas&pixelMapExact=1&pixelMap="+m.map} target="_blank" rel="noopener">Inspect in Atlas</a>
  </>;
}
function Setup({m,campaign,suggestion}:{m:MapChoice;campaign:number;suggestion:Review["suggestion"]}){
  const prior=m.data;
  const scope={campaign};
  return <>
    <Task scope={scope} action={d=>({kind:"atlas",operation:{op:"approve",expected:m.pin??0,confirm:d.has("confirm"),
      settings:{world:m.world,map:m.map,revision:m.revision,label:d.get("label"),entry:{x:Number(d.get("x")),y:Number(d.get("y"))},
      floor:d.get("floor"),sight:Number(d.get("sight")),camera:d.get("camera")}}})} submit={prior?.active?"Approve reviewed update":"Approve for this Campaign"}>
      <label className="st-field">Name Players will see<input className="st-control" required name="label" maxLength={80} defaultValue={prior?.label??m.name.slice(0,80)}/></label>
      {!suggestion.found&&<p role="alert">We couldn’t find a safe starting cell nearby. Choose an entrance in the settings below.</p>}
      <details open={!suggestion.found}>
        <summary>Entrance, sight and camera</summary>
        {suggestion.found&&<small>Suggested entrance at {suggestion.entry.x}, {suggestion.entry.y}</small>}
        <div className="stt-row">
        {(["x","y"] as const).map(axis=><label key={axis} className="st-field">Entrance {axis.toUpperCase()}
          <input className="st-control" type="number" name={axis} min={0} required max={(axis==="x"?m.width:m.height)-1}
            defaultValue={suggestion.entry[axis]}/></label>)}
        <label className="st-field">Sight in cells<input className="st-control" type="number" name="sight" min={1} max={32} defaultValue={prior?.sight??6} required/></label>
      </div>
      <small>Coordinates start at zero in the upper left. Sight is the limit you choose for this exploration map.</small>
      <label className="st-field">Player camera<select name="camera" defaultValue={prior?.camera??"follow"} className="st-control">
        <option value="follow">Follow Character</option><option value="explore">Allow panning over explored ground</option></select></label>
      </details>
      <label className="st-field">Where can Players walk?<select className="st-control" name="floor" defaultValue={suggestion.floor}>
        <option value="marked">Only cells marked open</option><option value="open">Allow unmarked ground too</option></select></label>
      <small>Walls, closed doors and blocked cells still stop movement. Adding a map won’t start play.</small>
      <label><input type="checkbox" name="confirm" required/> I reviewed revision {m.revision}, its public layers and artwork for Players. The entrance and walking surface are safe.</label>
    </Task>
  </>;
}
type Review=Extract<Awaited<ReturnType<typeof reviewWorldMap>>,{ok:true}>;
type Props={campaign:number;maps:MapChoice[]};
export type MapLaunch={open:(id?:string)=>void};
type Handle=RefObject<MapLaunch|null>;
type Locations={locations?:LocationPlacementWorkspace|null};
function PreparePlace({place,locations}:{place:Review["info"]["places"][number]}&Locations){
  const [pending,busy]=useState(false);
  const [error,report]=useState("");
  const router=useRouter();
  if(!locations?.sessionEditable)return null;
  const id=place.town??place.shop;
  const item=(place.town?locations.towns:locations.shops).find(t=>t.id===id&&!t.archived);
  if(!id||!item)return null;
  if((place.town?locations.preparedTownIds:locations.preparedShopIds).includes(id))return <small>Prepared for this Session</small>;
  return <>
    <button type="button" className="st-button" disabled={pending} onClick={async()=>{
      busy(true);report("");
      try{
        await (place.town?prepareSessionTown:prepareSessionShop)(locations.sessionId,id);
        router.refresh();
      }catch{report("Couldn’t prepare this location. Refresh and check the Session.");}
      finally{busy(false);}
    }}>{pending?"Preparing…":"Prepare "+item.name+" for this Session"}</button>
    {error&&<span role="alert">{error}</span>}
  </>;
}
function FromWorld({review,maps,locations,world}:{review:Review;maps:MapChoice[];world:string}&Locations){
  const {info,routes,local}=review;
  const {scale,layers,level}=info;
  const parent=maps.find(m=>m.map===info.parent);
  return <section className="stt-callout">
    <strong>From Worlds · {info.family} map{level!=null?" · level "+level:""}</strong>
    <p>{review.width} × {review.height} cells · {scale?`${scale.x} × ${scale.y} ${scale.unit} per cell`:"No physical scale set"}
      {parent&&<> · Part of {parent.name}</>}</p>
    <p>{layers} visible {layers===1?"layer":"layers"} · {info.artwork} artwork {info.artwork===1?"set":"sets"}
      {info.images>0&&` · ${info.images} images`}{info.features>0&&` · ${info.features} terrain and route features`}</p>
    {(info.places.length>0||info.structures.length>0)&&<details>
      <summary>Places and people · G.O.D. only</summary>
      <ul className="stt-log">{info.places.map((place,i)=><li key={"p"+i}>{place.kind} · {place.name} <PreparePlace place={place} locations={locations}/></li>)}
        {info.contacts.map((person,i)=><li key={"c"+i}>{person.name} · {person.place}{person.role&&" · "+person.role}</li>)}
        {info.structures.map((s,i)=><li key={"s"+i}>{s.name} · {s.kind} ({s.x}, {s.y})</li>)}</ul>
      <small>{info.more&&"Showing the first 300 places and contacts. "}Names and roles come from Worlds. Adding the map leaves Campaign stock, money and Characters unchanged.</small>
      <a className="st-button" target="_blank" rel="noopener" href={"/worlds/"+world+(local?"?tab=gameplay":"")}>{local?"Review Campaign records":"Open World"}</a>
    </details>}
    {routes.length>0&&<details><summary>Travel links ({routes.length})</summary>
      <ul className="stt-log">{routes.map((edge,i)=>{
        const next=maps.find(m=>m.map===edge.destination);
        return <li key={i}>{edge.name} → {next?.name??"Unavailable"}{next&&!next.data?.active&&" · Add this map to allow travel"}</li>;
      })}</ul></details>}
    <small>{local?"Publishing compatible changes in this Campaign’s World updates this map.":"You choose when to use a newer version from this World."}</small>
  </section>;
}

function ReviewMap({campaign,m,maps,inUse=false,locations}:{campaign:number;m:MapChoice;maps:MapChoice[];inUse?:boolean}&Locations){
  const [reply,set]=useState<Awaited<ReturnType<typeof reviewWorldMap>>>();
  const {world,map}=m;
  const revision=inUse?m.data!.revision:m.revision;
  useEffect(()=>{
    let current=true;
    reviewWorldMap({campaign,world,map,revision,inUse})
      .then(result=>{if(current)set(result);})
      .catch(()=>{if(current)set({ok:false,message:"Couldn’t load this World. Reopen the map to try again."});});
    return ()=>{current=false;};
  },[campaign,world,map,revision,inUse]);
  if(!reply)return <p role="status">Reading the saved map from Worlds…</p>;
  if(!reply.ok)return <p role="alert">{reply.message}</p>;
  return <>
    <FromWorld review={reply} maps={maps} locations={locations} world={world}/>
    {!inUse&&<Setup campaign={campaign} m={m} suggestion={reply.suggestion}/>}
  </>;
}

export function WorldMapPanel({maps,campaign,library,ready,locations}:{library:Handle;ready:boolean}&Props&Locations){
  const [details,show]=useState("");
  const approved=maps.filter(m=>m.data?.active);
  const unused=maps.find(m=>!m.data?.active);
  return <section className="stt-flow" aria-label="World maps">
    <header className="stt-row"><h3>World maps</h3>
      {ready&&<button type="button" className="st-button is-primary" onClick={()=>library.current?.open(unused?.map??"")}>Add World map</button>}
    </header>
    {!ready?<p role="status">World maps need a database update. You can still prepare and run a Session without a map.</p>:<>
      {approved.length?<p>Choose an opening map when starting a Session, or open Map in Run Active.</p>:
        <p>Pick a saved map from Worlds. Its scale, terrain, artwork, buildings and travel links come with it.</p>}
      {approved.map(m=><article className="stt-entry" key={m.map}>
        <div className="stt-row"><strong>{m.data!.label}</strong><small>{m.worldName} · revision {m.data!.revision}</small>
          <button className="st-button" type="button" aria-expanded={details===m.map} onClick={()=>show(details===m.map?"":m.map)}>Map details</button>
          <button className="st-button" type="button" onClick={()=>library.current?.open(m.map)}>{m.newSource||m.data!.blocked||m.revision!==m.data!.revision?"Review update":"Manage map"}</button>
        </div>
        {details===m.map&&<ReviewMap key={m.pin} campaign={campaign} maps={maps} m={m} inUse locations={locations}/>}
      </article>)}
    </>}
  </section>;
}

export function MapLibrary({campaign,maps,library,ready,returnToMaps}:Props&{library:Handle;ready:boolean;returnToMaps:()=>void}){
  const fromPanel=useRef(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const [id,select]=useState<string>();
  const chosen=maps.find(m=>m.map===id);
  function open(map?:string){
    fromPanel.current=map!==undefined;
    select(map??maps[0]?.map??"");
    dialog.current?.showModal();
  }
  useImperativeHandle(library,()=>({open}));
  if(!ready)return null;
  return <>
    <button className="st-button" type="button" onClick={()=>open()}>Campaign maps{maps.some(m=>m.newSource||m.data?.blocked||m.data?.active&&m.revision!==m.data.revision)?" · Review":""}</button>
    <dialog className="stt-modal" aria-label="Campaign maps" ref={dialog} onClose={()=>{
      select(undefined);
      // A live refresh can replace the hash while approval is open. Return to
      // its originating tool without navigating away from the mounted draft.
      if(fromPanel.current)returnToMaps();
    }}>
      <section className="stt-flow"><header className="stt-row"><h2>{chosen?.data?.active?"Manage World map":"Add World map"}</h2><button type="button" className="st-button" onClick={()=>dialog.current?.close()}>Close</button></header>
      {id===""&&maps.length>0&&<p>All available maps are already in this Campaign. <Link href="/worlds" className="st-button">Open Worlds</Link></p>}
      {!maps.length?<p>Save a map in a World you own or in this Campaign’s World. Make it visible to World readers, then return to Maps. <Link href="/worlds" className="st-button">Open Worlds</Link></p>:<>
        <label className="st-field">World and map<select className="st-control" value={chosen?.map??""} onChange={e=>select(e.target.value)}>
          {!chosen&&<option value="" disabled>Choose a saved map</option>}
          {maps.map(m=><option key={m.map} value={m.map}>{m.worldName} · {m.name}{m.data?.active?" · approved":""}</option>)}</select></label>
        {chosen&&<div className="stt-stack" key={chosen.map+":"+chosen.pin+":"+chosen.revision}>
          <MapStatus m={chosen}/>
          <ReviewMap campaign={campaign} m={chosen} maps={maps}/>
          {chosen.data?.active&&<Task scope={{campaign}} action={{kind:"atlas",operation:{op:"withdraw",map:chosen.map,pin:chosen.pin}}} submit="Withdraw map access">
            <label><input type="checkbox" required/> Stop further viewing and movement here. Keep positions for later.</label>
          </Task>}
        </div>}
      </>}
      </section>
    </dialog>
  </>;
}
