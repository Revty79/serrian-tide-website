"use client";
import {Lighting} from "./lighting";
import {useState} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {Board} from "@/features/tabletop-map/roaming";
import type {Point} from "@/features/tabletop-map/model";
import type {EnvironmentAction} from "./model";

type Props={data:Board;scope:AtTable;refresh:()=>void;points:Point[];close:()=>void};
export function Visibility({data,scope,refresh,points,close}:Props){
  const [light,page]=useState(false);
  const [id,choose]=useState(0);
  const [notice,say]=useState("");
  if(!data.environment||scope.player)return null;
  const {state,party}=data.environment;
  const individual=party.find(p=>p.id===id);
  const own=individual&&state.personal[id];
  const fog=own?.fog??state.fog;
  const from=points[0]??data.center,to=points[1]??from;
  const target=individual?{character:id}:{};
  const command=(order:EnvironmentAction["order"])=>({kind:"environment",...data.selection,revision:state.revision,order});
  const common={scope,after:(reply:{message:string})=>{say(reply.message);refresh();},disabled:!!id&&!individual||data.stopped};
  return <section aria-label="Visibility" className="tt-placement tt-sight" data-version={state.revision}>
    <header><strong>Visibility</strong><button className="st-button" onClick={close}>Close</button></header>
    <nav><button className="st-button" aria-pressed={!light} onClick={()=>page(false)}>Fog</button>
      <button className="st-button" aria-pressed={light} onClick={()=>page(true)}>Lighting</button></nav>
    <small role="status">{notice}</small>
    {light?<Lighting data={data} scope={scope} at={points.at(-1)??data.center} refresh={common.after}/>:<>
    <label className="st-field">Who sees this?
      <select className="st-control" value={id} onChange={e=>{choose(Number(e.target.value));say("");}}>
        <option value={0}>Everyone on this map</option>
        {party.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
    <div key={id+":"+state.revision}>
      <Task {...common} submit="Save visibility" action={f=>command({op:"fog",...target,mode:f.get("mode")==="manual"?"manual":"automatic",
        share:f.has("share"),markers:f.has("markers")})}>
        <label className="st-field">Fog
          <select className="st-control" name="mode" defaultValue={fog.mode}>
            <option value="automatic">Automatic · follow sight</option>
            <option value="manual">Manual · reveal by hand</option>
          </select>
        </label>
        <label><input name="share" type="checkbox" defaultChecked={fog.share}/> Share visible ground with the party</label>
        <label><input name="markers" type="checkbox" defaultChecked={fog.markers}/> Mark where NPCs were last seen</label>
      </Task>
      <small>Shared ground and manual reveals show terrain. Each Character still needs a clear view to act.</small>
      <details open={!!points.length||fog.mode==="manual"}>
        <summary>Reveal or conceal an area</summary>
        <p>Pick one square or two opposite corners on the map, or enter their coordinates here.</p>
        <Task {...common} submit="Apply area" action={f=>command({op:"area",...target,
          action:f.get("action")==="hide"?"hide":f.get("action")==="clear"?"clear":"show",
          from:{x:Number(f.get("ax")),y:Number(f.get("ay"))},to:{x:Number(f.get("bx")),y:Number(f.get("by"))}})}>
          <><div className="tt-coords" key={[from.x,from.y,to.x,to.y].join(",")}>
            {[from,to].map((p,i)=>(["x","y"] as const).map(axis=><label key={i+axis} className="st-field">{i?"B":"A"} {axis}
              <input className="st-control" type="number" name={(i?"b":"a")+axis} defaultValue={p[axis]} required min={0}
                max={(axis==="x"?data.terrain.width:data.terrain.height)-1}/></label>))}
          </div>
          <select className="st-control" name="action" aria-label="Area action">
            <option value="show">Reveal terrain</option><option value="hide">Conceal, including memory</option>
            <option value="clear">Return area to normal</option>
          </select></>
        </Task>
      </details>
      {own&&<Task {...common} submit="Use Scene fog and clear personal areas" action={command({op:"inherit",character:id})}/>}
    </div></>}
  </section>;
}
