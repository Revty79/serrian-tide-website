"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createCharacterForPlayer } from "@/app/characters/actions";
import {MapSelection} from "@/features/tabletop-map/prepare";
import type { Director } from "./read";
import type { AtTable } from "./commands";
import type { Invitation } from "./membership";
import { Choices, Prompt, Task, when } from "./controls";

export type HostProps={scope:AtTable; data:Director};
export function Launch({scope,data,quick,disabled=false,initial=false,campaignName}:HostProps & {
  quick?:boolean;disabled?:boolean;initial?:boolean;campaignName:string
}){
  const modal=useRef<HTMLDialogElement>(null);
  const router=useRouter();
  const [review,set]=useState<{characters:number[];title:string;body:string}|null>(null);
  const [open,show]=useState(initial);
  const [map,selectMap]=useState("");
  const openingMap=data.maps.find(m=>m.map===map&&m.data?.active);
  const choice=openingMap?{map,pin:openingMap.pin}:undefined;
  useEffect(()=>{
    if(open && modal.current && !modal.current.open)modal.current.showModal();
  },[open]);
  function cancel(){
    show(false);set(null);selectMap("");
    const url=new URL(location.href);
    if(url.searchParams.has("quick") || url.hash==="#quick"){
      url.searchParams.delete("quick");
      if(url.hash==="#quick") url.hash="";
      history.replaceState(history.state,"",url);
    }
  }
  const roster=data.participants.map(p=>p.id);
  const prepared=!quick;
  const players=review?.characters??roster;
  const run=quick?{campaign:scope.campaign}:{campaign:scope.campaign,session:scope.session};
  return <>
    <button type="button" className="st-button is-primary" disabled={disabled} onClick={()=>show(true)}>{quick?"Quick Start":"Start Session"}</button>
    {open && <dialog className="stt-modal" ref={modal} aria-label={quick?"Quick Start":"Start prepared Session"} onCancel={e=>{e.preventDefault();cancel();}}>
      <section className="stt-flow">
        <div className="stt-row"><h2>{quick?"Quick Start":"Start Session"}</h2><button type="button" className="st-button" onClick={cancel}>Cancel</button></div>
        <strong>{campaignName}</strong>
        {quick && <form className="stt-stack" hidden={!!review} onSubmit={e=>{
          e.preventDefault();const d=new FormData(e.currentTarget);
          set({title:String(d.get("title")),body:String(d.get("body")),characters:d.getAll("characters").map(Number)});
        }}>
          <p>Create a new opening Scene. You can play alone and admit others later.</p>
          <Prompt label="Session title (optional)"/>
          <Prompt label="Opening description for Players (optional)" name="body" multi limit={12000}/>
          <Choices members={data.available} checked={roster} title="Bring along · starts with the selected roster"/>
          <button className="st-button is-primary">Review Quick Start</button>
        </form>}
        {(prepared || review) && <>
          <p className="stt-callout">{quick?review?.title||"Automatically numbered Session":data.sessionTitle}<br/>
            {quick?"New opening Scene":data.opening?"Open "+data.opening.title:"Start without opening a Scene"}<br/>{review?.body}</p>
          <p>{players.length?data.available.filter(p=>players.includes(p.id)).map(p=>p.name).join(", "):"Start alone"}</p>
          {data.mapAccess&&(quick||data.opening)&&<MapSelection maps={data.maps} value={map} onChange={selectMap}/>}
          {map&&!choice&&<p role="alert">Map unavailable. Choose another map or select mapless.</p>}
          <p>Other Scenes and all Encounters stay staged. Leaving the table keeps the Session running.</p>
          {review && <button className="st-button" onClick={()=>set(null)}>Edit setup</button>}
          <Task scope={run} action={quick?{kind:"quick",...review,map:choice,confirmed:"yes"}:
            {kind:"start",map:choice,opening:data.opening?.id??null,version:data.version,confirmed:"yes"}}
            disabled={disabled||!!map&&!choice} submit={quick?(choice?"Start mapped Session":"Start mapless Session"):"Confirm start"}
            after={result=>{cancel();router.push("/convergence/god/run-active?campaign="+scope.campaign+"&session="+result.session+(result.scene?"&scene="+result.scene:""));}}/>
        </>}
      </section>
    </dialog>}
  </>;
}

export function Inbox({invitations}:{invitations:Invitation[]}){
  if(!invitations.length)return null;
  return <section className="stt-flow ct-glass" aria-label="Campaign invitations"><h2>Campaign invitations</h2>
    <p>Accept to join the Campaign. Your G.O.D. assigns your Character and invites you into play separately.</p>
    {invitations.map(i=><article key={i.id} className="stt-entry"><strong>{i.name}</strong><time>{when(i.sent)}</time>
      <div className="stt-row">{["accept","decline"].map(answer=><Task key={answer} scope={{campaign:i.campaign}}
        action={{kind:"invitation",invite:i.id,revision:i.revision,answer}} submit={answer==="accept"?"Accept invitation":"Decline invitation"}/>)}</div>
    </article>)}</section>;
}

function AssignNew({campaign,user,name}:{campaign:number;user:string;name:string}){
  const router=useRouter();
  const [busy,wait]=useState(false);
  const [feedback,tell]=useState("");
  return <div>
    <button type="button" className="st-button" disabled={busy} onClick={async()=>{
      if(!window.confirm("Create a new Character assigned to "+name+"?"))return;
      wait(true);
      try{
        await createCharacterForPlayer(campaign,user,true);
        tell("Character assigned. Finish the sheet in Heavens.");
        router.refresh();
      }catch{tell("Could not confirm creation. Refresh the roster before trying again.");wait(false);}
    }}>Create assigned Character</button>
    {feedback && <p role="status">{feedback}</p>}
  </div>;
}

export function Players({data,scope,account}:{account:string}&HostProps){
  const [term,search]=useState("");
  return <section className="stt-flow ct-glass">
    <h3>Campaign membership</h3>
    <p>Players accept in Convergence. Only rostered Characters assigned to a live Scene can join its conversation.</p>
    <Task scope={{campaign:scope.campaign}} action={d=>({kind:"invite",username:d.get("username")})} submit="Invite Player" reset>
      <Prompt label="Registered Player username" name="username" required limit={100}/>
    </Task>
    {data.invites.map(i=><article className="stt-entry" key={i.id}>
      <b>{i.recipient} · {i.status}</b><time>{when(i.sent)}</time>
      {i.status==="pending" && <div className="stt-row">{["resend","revoke"].map(answer=><Task key={answer}
        scope={{campaign:scope.campaign}} action={{kind:"invitation",invite:i.id,revision:i.revision,answer}}
        submit={answer==="resend"?"Resend":"Revoke invitation"}/>)}</div>}
    </article>)}
    <details><summary>Members &amp; assignments · {data.people.length}</summary>
      <label className="st-field">Find a member<input className="st-control" value={term} onChange={e=>search(e.target.value)}/></label>
      {data.people.filter(p=>p.name.toLowerCase().includes(term.toLowerCase())).map(person=>{
        const pcs=data.available.filter(p=>p.owner===person.id&&!p.npc);
        return <article className="stt-entry" key={person.id}><b>{person.name} · member</b>
          {pcs.map(pc=><div key={pc.id}>{pc.name} · {data.participants.some(p=>p.id===pc.id)?"on roster":"available"}
            {pc.owner===account && pc.name==="New Character" && !data.participants.some(p=>p.id===pc.id) &&
              <Task scope={{campaign:scope.campaign}} submit="Change assignment" action={d=>({kind:"assign",character:pc.id,current:account,recipient:d.get("member"),confirmed:d.get("confirm")})}>
                <label className="st-field">Assign your unused Character<select className="st-control" name="member" required>
                  <option value="">Choose member</option>{data.people.filter(p=>p.id!==account).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                <label><input required type="checkbox" name="confirm" value="yes"/> Give control to this member</label>
              </Task>}
          </div>)}
          {!pcs.length && <AssignNew campaign={scope.campaign} user={person.id} name={person.name}/>}
        </article>;
      })}
      <Link className="st-button" href="/heavens">Manage Character sheets in Heavens</Link>
    </details>
    {scope.scene && data.sceneStatus!=="completed" && data.status!=="completed" && <details><summary>Admit to this Scene</summary>
      <Task scope={scope} action={d=>({kind:"admit",characters:d.getAll("characters")})} submit="Admit participants" reset>
        <Choices members={data.available.filter(p=>!data.present.some(m=>m.id===p.id))} title="Add to this roster and Scene"/>
      </Task>
    </details>}
  </section>;
}
