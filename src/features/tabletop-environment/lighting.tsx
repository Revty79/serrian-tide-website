"use client";
import {useState} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {Board} from "@/features/tabletop-map/roaming";
import type {Point} from "@/features/tabletop-map/model";
import type {Lamp,EnvironmentAction} from "./model";

type Props={data:Board;scope:AtTable;refresh:(result:{message:string})=>void;at:Point};
export function Lighting({data,scope,refresh,at}:Props){
  const [edit,set]=useState(""),[id,choose]=useState(0);
  if(!data.environment)return null;
  const {state,party,range,npcs}=data.environment;
  const sources=state.lamps??[];
  const item=sources.find(l=>l.id===edit);
  const people=party.concat(npcs);
  const who=people.find(p=>p.id===id)??people[0];
  const sense=who&&state.senses?.[who.id];
  const common={scope,disabled:data.stopped,after:refresh};
  const command=(order:EnvironmentAction["order"])=>({kind:"environment",...data.selection,revision:state.revision,order});
  return <>
    <Task {...common} submit={state.dark?"Restore daylight":"Make surroundings dark"} action={command({op:"ambient",dark:!state.dark})}/>
    <small>In darkness only lit ground and personal dark sight restore vision. Walls block light. Darkness effects cover overlapping light until removed.</small>
    <details>
      <summary>Character and Creature sight</summary>
      {who?<><label className="st-field">Observer
        <select className="st-control" value={who.id} onChange={e=>choose(Number(e.target.value))}>
          {people.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
        </select></label>
        <Task {...common} key={who.id+":"+state.revision} submit="Set sight" action={f=>command({op:"senses",character:who.id,
          range:Number(f.get("range")),night:Number(f.get("night")),reason:String(f.get("reason"))})}>
          <><label className="st-field">Maximum sight in squares<input className="st-control" type="number" name="range" min="0" max="32" defaultValue={sense?.range??range} required/></label>
          <label className="st-field">Sight in darkness<input className="st-control" type="number" name="night" min="0" max="32" defaultValue={sense?.night??0} required/></label>
          <label className="st-field">Sense or ruling<input className="st-control" name="reason" maxLength={240} defaultValue={sense?.reason} required/></label></>
        </Task>
        {sense&&<Task {...common} submit="Use map sight" action={command({op:"ordinary",character:who.id})}/>}</>:<p>No observers here.</p>}
    </details>
    {sources.map(l=><div className="tt-source" key={l.id}>
      <strong>{l.label} · {l.on?"On":"Off"}</strong>
      <small>{l.source} · {l.range} squares · {l.at?l.at.x+", "+l.at.y:party.find(p=>p.id===l.carrier?.id)?.name??"Away"}</small>
      <Task {...common} submit={(l.on?"Extinguish ":"Activate ")+l.label} action={command({op:"toggle",id:l.id,version:l.version,on:!l.on})}/>
      <button className="st-button" onClick={()=>set(l.id)}>Edit or move</button>
    </div>)}
    <details key={edit} open={!!item}>
      <summary>{item?"Edit "+item.label:"Add a light or darkness"}</summary>
      <Task {...common} after={r=>{refresh(r);set("");}} key={state.revision} submit={item?"Update source":"Add source"}
        action={f=>command({op:"lamp",id:item?.id,label:String(f.get("label")),source:String(f.get("source")) as Lamp["source"],
          range:Number(f.get("range")),on:f.has("on"),reason:String(f.get("reason")),
          ...f.get("carrier")?{carrier:Number(f.get("carrier"))}:{at:{x:Number(f.get("x")),y:Number(f.get("y"))}}})}>
        <><label className="st-field">Source
          <select name="source" className="st-control" defaultValue={item?.source}>
            {["Torch","Lantern","Light","Magical light","Darkness"].map(k=><option key={k}>{k}</option>)}
          </select>
        </label>
        <label className="st-field">Name for the carrier<input name="label" className="st-control" maxLength={60} defaultValue={item?.label} required/></label>
        <label className="st-field">Radius in squares<input name="range" className="st-control" type="number" min="0" max="32" defaultValue={item?.range} required/></label>
        <label className="st-field">Position
          <select className="st-control" name="carrier" defaultValue={item?.carrier?.id??""}>
            <option value="">On the map</option>
            {party.map(p=><option key={p.id} value={p.id}>Carried by {p.name}</option>)}
          </select>
        </label>
        <div className="tt-coords">{(["x","y"] as const).map(k=>
          <label key={k+":"+at.x+","+at.y} className="st-field">Map {k}<input className="st-control" name={k} type="number" min="0"
            max={(k==="x"?data.terrain.width:data.terrain.height)-1} defaultValue={item?.at?.[k]??at[k]} required/></label>)}</div>
        <label><input type="checkbox" name="on" defaultChecked={item?.on??true}/> Active</label>
        <label className="st-field">Effect or ruling<input name="reason" className="st-control" maxLength={240} defaultValue={item?.reason} required/></label>
        <small>Applies visibility here. Confirm any item use or spell cost separately. A carrier can switch the source while exploring.</small></>
      </Task>
      {item&&<><button className="st-button" onClick={()=>set("")}>Cancel edit</button>
        <Task {...common} after={r=>{set("");refresh(r);}} submit="Remove source" action={command({op:"unlight",id:item.id})}/></>}
    </details>
  </>;
}
