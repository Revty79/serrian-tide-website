"use client";
import {useState} from "react";
import {CardPanel} from "@/components/cards";
import type {AtTable} from "@/features/tabletop-session/commands";
import {pastFights} from "./actions";
import type {Timeline} from "./timeline";

export function History({events}:{events:Timeline}){
  const [query,search]=useState("");
  const [newest,reverse]=useState(true);
  const [limit,show]=useState(30);
  const term=query.trim().toLowerCase();
  const visible=events.filter(e=>[e.summary,...e.labels,...e.lines,"Round "+e.round].join(" ").toLowerCase().includes(term));
  if(newest)visible.reverse();
  return <div className="tb-inspect">
    <label className="st-field">Find an event<input type="search" className="st-control" placeholder="Name, action or Round" value={query}
      onChange={e=>{search(e.target.value);show(30);}}/></label>
    <button className="st-button" onClick={()=>reverse(!newest)}>{newest?"Newest first":"Oldest first"}</button>
    {!visible.length&&<p>{term?"No matching events.":"No events to show yet."}</p>}
    {visible.slice(0,limit).map((e,i)=><details key={e.at+e.summary+i}>
      <summary>R{e.round} · {e.point} · {e.summary}</summary>
      {e.restricted&&<small>G.O.D. only</small>}
      {e.by&&<p>Recorded by {e.by}</p>}
      {e.lines.map((line,k)=><p key={k}>{line}</p>)}
      <small>{new Date(e.at).toISOString().replace("T"," ").slice(0,19)} UTC</small>
      {e.detail!==undefined&&<details><summary>Full record</summary><pre>{JSON.stringify(e.detail,null,2)}</pre></details>}
    </details>)}
    {visible.length>limit&&<button className="st-button" onClick={()=>show(limit+30)}>Show more</button>}
  </div>;
}

type Result=Awaited<ReturnType<typeof pastFights>>;
export function Archive({scope}:{scope:AtTable}){
  const [data,set]=useState<Result>();
  const [busy,wait]=useState(false);
  async function read(encounter?:number){
    wait(true);
    try{
      set(await pastFights({campaign:scope.campaign,session:scope.session,scene:scope.scene,player:scope.player,encounter}));
    }catch{set({kind:"error",message:"Reconnect to see past fights."});}
    finally{wait(false);}
  }
  return <>
    <button className="st-button" disabled={busy} aria-expanded={!!data} onClick={()=>data?set(undefined):read()}>Past fights</button>
    {data&&<CardPanel className="tb-panel" aria-label="Past fights" onKeyDown={e=>{if(e.key==="Escape")set(undefined);}}>
      <div className="tb-line"><strong>{data.kind==="history"?data.title:"Past fights in this Scene"}</strong>
        <button className="st-button" onClick={()=>set(undefined)}>Close</button></div>
      {data.kind==="error"?<p role="alert">{data.message}</p>:data.kind==="history"?
        <><button className="st-button" disabled={busy} onClick={()=>read()}>Back to list</button><History events={data.events}/></>:
        data.fights.length?data.fights.map(f=><button key={f.id} disabled={busy} className="st-button" onClick={()=>read(f.id)}>{f.title}</button>):
          <p>No completed fights to show.</p>}
    </CardPanel>}
  </>;
}
