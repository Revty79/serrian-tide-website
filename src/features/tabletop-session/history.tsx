"use client";
import { useState } from "react";
import type { HostProps } from "./welcome";
import { categories } from "./commands";
import { Amounts, Prompt, Task, when } from "./controls";

export function Chronicle({scope,data}:HostProps){
  const [query,search]=useState("");
  const [category,filter]=useState("");
  const [character,pick]=useState("");
  const [anchor,mark]=useState("");
  const [limit,more]=useState(60);
  const [review,preview]=useState<{character:number;experience:number;fame:number;quintessence:number;reason:string}|null>(null);
  const entries=data.events.filter(e=>(!category||e.category===category)&&(!character||String(e.character)===character)&&
    [e.detail,e.category,e.actor,e.key].join(" ").toLowerCase().includes(query.toLowerCase()));
  const name=(id:number|null)=>data.available.find(p=>p.id===id)?.name;
  return <section className="stt-flow ct-glass">
    <h3>Campaign Chronicle</h3>
    <strong>{data.sessionTitle} · {data.status}</strong>
    <p>Use the Session selector to review another gathering. Original events are read only. Annotations are private to the G.O.D.</p>
    <div className="stt-grid">
      <label className="st-field">Search history<input className="st-control" value={query} onChange={e=>search(e.target.value)}/></label>
      <label className="st-field">Event category<select className="st-control" value={category} onChange={e=>filter(e.target.value)}>
        <option value="">All events</option>{Array.from(new Set(data.events.map(e=>e.category))).sort().map(x=><option key={x}>{x}</option>)}
      </select></label>
      <label className="st-field">Participant<select className="st-control" value={character} onChange={e=>pick(e.target.value)}>
        <option value="">Everyone</option>{data.available.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
    </div>
    <details id="chronicle-bookmark"><summary>Add bookmark or private note</summary>
      <Task scope={scope} submit="Record in Chronicle" reset action={d=>({kind:"moment",category:d.get("category"),caption:d.get("caption"),body:d.get("body"),anchor:anchor||undefined,character:character||undefined})}>
        <p>Campaign canon is a private designation here. It never changes the source World or Official Serrian Tide Canon.</p>
        <label className="st-field">Reference event<select className="st-control" value={anchor} onChange={e=>mark(e.target.value)}>
          <option value="">Current moment</option>{data.events.map(e=><option key={e.key} value={e.key}>{e.key} · {e.detail.slice(0,62)}</option>)}</select></label>
        <label className="st-field">Bookmark category<select className="st-control" name="category">{categories.map(k=><option key={k}>{k}</option>)}</select></label>
        <Prompt label="Bookmark title" name="caption" required/>
        <Prompt label="Private annotation" name="body" multi limit={4000}/>
        {character && <small>For {name(Number(character))}</small>}
      </Task>
    </details>
    {data.status==="completed" && <details><summary>Record missed rewards</summary>
      <p>Only add an overlooked positive award. Original awards stay in history. Negative adjustments and item transfers are unavailable here.</p>
      <form hidden={!!review} className="stt-stack" onSubmit={e=>{
        e.preventDefault();const d=new FormData(e.currentTarget);
        preview({character:Number(d.get("character")),experience:Number(d.get("experience")),fame:Number(d.get("fame")),quintessence:Number(d.get("quintessence")),reason:String(d.get("reason"))});
      }}>
        <label className="st-field">Award recipient<select className="st-control" name="character" required><option value="">Choose Character</option>
          {data.participants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <Amounts/><Prompt name="reason" label="Reason for adjustment" multi required limit={1000}/>
        <button className="st-button">Review correction</button>
      </form>
      {review && <Task scope={scope} submit="Confirm additional award" action={{kind:"award",...review,confirmed:"yes"}}>
        <p className="stt-callout">{data.sessionTitle} · {name(review.character)} · +{review.experience} XP · +{review.fame} Fame · +{review.quintessence} Quintessence<br/>{review.reason}</p>
        <button type="button" className="st-button" onClick={()=>preview(null)}>Edit correction</button>
      </Task>}
    </details>}
    <p>{entries.length} events · oldest first</p>
    <div className="stt-log">
      {entries.slice(0,limit).map(e=><article key={e.key} className="stt-entry">
        <div className="stt-row"><strong>{e.category}</strong><time>{when(e.at)}</time></div>
        <small>{[e.key,e.actor,name(e.character),e.anchor&&"Ref. "+e.anchor].filter(Boolean).join(" · ")}</small>
        <p>{e.detail}</p>
        <button className="st-button" type="button" onClick={event=>{
          mark(e.key);const panel=event.currentTarget.closest("section")?.querySelector("details");
          if(panel){panel.open=true;panel.querySelector("select")?.focus();}
        }}>Bookmark this event</button>
      </article>)}
      {entries.length>limit && <button className="st-button" onClick={()=>more(limit+60)}>Show more events</button>}
    </div>
  </section>;
}
