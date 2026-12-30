"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AtTable } from "./commands";
import type { Handout, Material } from "./materials";
import type { Line } from "./conversation";
import type { HostProps } from "./welcome";
import type { Reader } from "./read";
import { Prompt, Task, when } from "./controls";

export function Hand({scope,card}:{scope:AtTable;card:Handout}){
  const url=new URLSearchParams({campaign:String(scope.campaign),session:String(scope.session),id:String(card.id),revision:String(card.revision)});
  if(scope.player)url.set("player",String(scope.player));
  if(scope.scene)url.set("scene",String(scope.scene));
  return <article className="stt-entry">
    <strong>{card.title}</strong>{card.body && <p>{card.body}</p>}
    {card.picture && <a href={"/api/tabletop/handouts?"+url} target="_blank" rel="noopener noreferrer" aria-label={"Open "+card.title}>
      {/* Same-origin private response. Do not pass through the shared image optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" className="stt-art" alt={card.title} src={"/api/tabletop/handouts?"+url}/>
    </a>}
  </article>;
}

function Compose({scope,data,edit}:{edit?:Material}&HostProps){
  return <Task scope={scope} submit={edit?"Save handout":"Save private handout"} reset={!edit} action={d=>({
    kind:"material",type:"handout",title:d.get("title"),body:d.get("body"),instructions:d.get("instructions"),
    picture:d.get("reuse")||undefined,edit:edit?.id,revision:edit?.revision
  })}>
    <Prompt label="Handout title" required initial={edit?.title}/>
    <Prompt label="Player-facing text" multi name="body" limit={12000} initial={edit?.body}/>
    <label className="st-field">Illustration · PNG, JPEG or WebP up to 800 KB
      <input className="st-control" type="file" name="artwork" accept="image/png,image/jpeg,image/webp"/></label>
    <label className="st-field">Or reuse your illustration<select className="st-control" name="reuse"><option value="">No replacement</option>
      {data.packs.filter(p=>p.picture).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
    <Prompt label="Private G.O.D. instructions" multi name="instructions" limit={4000} initial={edit?.instructions}/>
  </Task>;
}

function Share({card,data,scope}:HostProps & {card:Material}){
  const people=(card.scene?data.present:data.participants).filter(p=>!p.npc);
  const [selected,choose]=useState(card.audience);
  const audience=people.filter(p=>selected.includes(p.id));
  const canShare=data.status==="active" && (!card.scene || card.scene===scope.scene && data.sceneStatus==="active");
  return <details>
    <summary>{card.title} · {card.audience.length?"Shared with "+card.audience.length:"G.O.D. only"}</summary>
    <div className="stt-stack">
      <Hand scope={scope} card={card}/>
      {card.instructions && <p>G.O.D. only · {card.instructions}</p>}
      {card.scene && <small>Scene · {data.sceneNotes.find(s=>s.id===card.scene)?.title}</small>}
      {!card.audience.length && data.status!=="completed" && <details><summary>Revise privately</summary><Compose scope={scope} data={data} edit={card}/></details>}
      {canShare && <>
        <button className="st-button" onClick={()=>choose(people.map(p=>p.id))}>Select party</button>
        <fieldset className="stt-list"><legend>Share with these Characters</legend>
          {people.map(p=><label key={p.id}>
            <input type="checkbox" checked={selected.includes(p.id)} onChange={e=>choose(e.target.checked?[...selected,p.id]:selected.filter(v=>v!==p.id))}/>
            {p.name} · {p.account}</label>)}
        </fieldset>
        <p className="stt-callout">Audience · {audience.map(p=>p.name+" ("+p.account+")").join(", ")||"G.O.D. only"}</p>
        <Task scope={scope} action={{kind:"share",handout:card.id,revision:card.revision,characters:audience.map(p=>p.id),confirmed:"yes"}}
          disabled={!audience.length} submit="Share with reviewed audience"/>
      </>}
      {!!card.audience.length && <Task scope={scope} action={{kind:"share",handout:card.id,revision:card.revision,characters:[],confirmed:"yes"}} submit="Withdraw handout">
        <small>Stops future access. A copy already viewed or downloaded cannot be recalled.</small>
      </Task>}
    </div>
  </details>;
}

export function Handouts({scope,data}:HostProps){
  const [here,set]=useState(false);
  return <section className="stt-flow ct-glass"><h3>Handouts</h3>
    <p>Start privately. You choose the audience during play.</p>
    {data.status!=="completed" && <details><summary>Prepare a handout</summary>
      {scope.scene && <label className="stt-check"><input type="checkbox" checked={here} onChange={e=>set(e.target.checked)}/>Restrict to this Scene</label>}
      <Compose scope={here?scope:{...scope,scene:undefined}} data={data}/>
    </details>}
    {data.packs.filter(p=>p.kind==="handout").map(p=><Share scope={scope} data={data} card={p} key={p.id+"-"+p.revision}/>)}
  </section>;
}

export function Transcript({lines}:{lines:Line[]}){
  return <div className="stt-log" role="log" aria-label="Session conversation">
    {lines.map(m=><article className="stt-entry" key={m.id}>
      <strong>{m.speaker}</strong><small>{m.author} · {when(m.at)}</small><p>{m.content}</p>
    </article>)}
    {!lines.length && <p>No messages yet. You can play entirely by voice at your table.</p>}
  </div>;
}

export function Conversation({scope,lines,host}: {scope:AtTable;lines:Line[];host?:HostProps["data"]}){
  const [speaker,set]=useState("god");
  // This component is keyed by Scene. Keep unsent text in the mounted conversation
  // during a live refresh. Never persist it to the browser or send it on reconnect.
  const [message,write]=useState("");
  const router=useRouter();
  if(!scope.scene || !scope.session || host && host.sceneStatus!=="active")return <p>Join an active Scene for Session Chat. Campaign Chat stays available between Sessions.</p>;
  const npcs=host?.present.filter(p=>p.npc)??[];
  return <section className="stt-flow">
    <h3>Session Chat</h3><p>Visible to the G.O.D. and the current Scene. Each message includes your account name.</p>
    <Task scope={scope} action={d=>({kind:"say",speaker:scope.player?"player":speaker,npc:d.get("npc")||undefined,body:d.get("body")})} submit="Send to Scene" reset
      after={()=>{ write(""); router.refresh(); }}>
      {host && <label className="st-field">Speak as<select className="st-control" value={speaker} onChange={e=>set(e.target.value)}>
        <option value="god">G.O.D.</option><option value="narration">Narrator</option>{npcs.length>0 && <option value="npc">Scene NPC</option>}
      </select></label>}
      {host && speaker==="npc" && <label className="st-field">NPC speaker<select className="st-control" name="npc" required>
        {npcs.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label>}
      <label className="st-field">Message to Scene<textarea className="st-control" name="body" required rows={3} maxLength={1000}
        value={message} onChange={event=>write(event.target.value)}/></label>
    </Task>
    <Transcript lines={lines}/>
  </section>;
}

export function PastConversations({reader}:{reader:Reader}){
  return <section className="stt-flow">
    <h3>Completed Session conversations</h3>
    {reader.past.map(s=><details key={s.id}><summary>{s.title} · Session Chat</summary>
      <Transcript lines={reader.archive.filter(m=>m.session===s.id)}/>
    </details>)}
    {reader.adjustments.map(a=><p key={a.id}>{a.title} · award correction · {when(a.at)} · {a.experience} XP · {a.fame} Fame · {a.quintessence} Quintessence</p>)}
  </section>;
}
