"use client";
import Link from "next/link";
import {useRef,useState} from "react";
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
      !active.length?<small>Use Campaign maps in Prepare to approve an Atlas map.</small>:null}
  </label>;
}
function Setup({m,campaign}:{m:MapChoice;campaign:number}){
  const prior=m.data;
  const scope={campaign};
  return <>
    <p>{m.width} × {m.height} cells · Atlas revision {m.revision}. {prior?.active?"Campaign uses revision "+prior.revision+".":"No active publication."}</p>
    {prior?.blocked&&<p role="alert">Update {prior.blocked} needs review. The previous version remains in play. Check positions in Run Active or restore compatible geometry in Atlas before republishing.</p>}
    {m.newSource&&<p>A newer source release is available. <a className="st-button" href={"/worlds/"+m.world+"?tab=updates"}>Review source changes</a></p>}
    <a className="st-button" href={"/worlds/"+m.world+"?tab=atlas&pixelMapExact=1&pixelMap="+m.map} target="_blank" rel="noopener">Inspect in Atlas</a>
    <Task scope={scope} action={d=>({kind:"atlas",operation:{op:"approve",expected:m.pin??0,confirm:d.has("confirm"),
      settings:{world:m.world,map:m.map,revision:m.revision,label:d.get("label"),entry:{x:Number(d.get("x")),y:Number(d.get("y"))},
      floor:d.get("floor"),sight:Number(d.get("sight")),camera:d.get("camera")}}})} submit={prior?.active?"Approve reviewed update":"Approve for this Campaign"}>
      <label className="st-field">Player-facing title<input className="st-control" required name="label" maxLength={80} defaultValue={prior?.label??m.name.slice(0,80)}/></label>
      <div className="stt-row">
        {(["x","y"] as const).map(axis=><label key={axis} className="st-field">Entrance {axis.toUpperCase()}
          <input className="st-control" type="number" name={axis} min={0} required max={(axis==="x"?m.width:m.height)-1}
            defaultValue={prior?.entry[axis]??Math.floor((axis==="x"?m.width:m.height)/2)}/></label>)}
        <label className="st-field">Sight in cells<input className="st-control" type="number" name="sight" min={1} max={32} defaultValue={prior?.sight??6} required/></label>
      </div>
      <small>Coordinates start at zero in the upper left. Sight is the limit you choose for this exploration map.</small>
      <label className="st-field">Walking surface<select className="st-control" name="floor" defaultValue={prior?.floor??"marked"}>
        <option value="marked">Only cells marked open</option><option value="open">Allow unmarked ground too</option></select></label>
      <label className="st-field">Player camera<select name="camera" defaultValue={prior?.camera??"follow"} className="st-control">
        <option value="follow">Follow Character</option><option value="explore">Allow panning over explored ground</option></select></label>
      <label><input type="checkbox" name="confirm" required/> I reviewed revision {m.revision}, its public layers and artwork for Players. The entrance and walking surface are safe.</label>
    </Task>
    {prior?.active&&<Task scope={scope} action={{kind:"atlas",operation:{op:"withdraw",map:m.map,pin:m.pin}}} submit="Withdraw map access">
      <label><input type="checkbox" required/> Stop further viewing and movement here. Keep positions for later.</label>
    </Task>}
  </>;
}
export function MapLibrary({campaign,maps}:{campaign:number;maps:MapChoice[]}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [epoch,reset]=useState(0);
  const [id,select]=useState("");
  const chosen=maps.find(m=>m.map===id)??maps[0];
  return <>
    <button className="st-button" type="button" onClick={()=>dialog.current?.showModal()}>Campaign maps{maps.some(m=>m.newSource||m.data?.blocked||m.data?.active&&m.revision!==m.data.revision)?" · Review":""}</button>
    <dialog className="stt-modal" aria-label="Campaign maps" ref={dialog} onClose={()=>reset(n=>n+1)}>
      <section className="stt-flow"><header className="stt-row"><h2>Campaign maps</h2><button type="button" className="st-button" onClick={()=>dialog.current?.close()}>Close</button></header>
      <p>Author in Worlds. Approve a saved map here, then select it when starting a Session. Publish later Campaign World edits from Atlas. External changes wait for your review.</p>
      {!chosen?<p>Choose a map visible to World readers in a World you own or a linked Campaign World. <Link href="/worlds" className="st-button">Open Worlds</Link></p>:<>
        <label className="st-field">Atlas map<select className="st-control" value={chosen.map} onChange={e=>select(e.target.value)}>
          {maps.map(m=><option key={m.map} value={m.map}>{m.worldName} · {m.name}{m.data?.active?" · approved":""}</option>)}</select></label>
        <Setup key={epoch+":"+chosen.map+":"+chosen.pin+":"+chosen.revision} campaign={campaign} m={chosen}/>
      </>}
      </section>
    </dialog>
  </>;
}
