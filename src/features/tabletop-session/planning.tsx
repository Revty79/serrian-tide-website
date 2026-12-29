"use client";
import Link from "next/link";
import { getCampaignSettingsHref } from "@/features/campaigns/campaign-workflow";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { HostProps } from "./welcome";
import type { Result } from "./commands";
import { Amounts, Choices, Prompt, Task } from "./controls";

export function Opening({scope,data}:HostProps){
  const router=useRouter();
  const after=(r:Result)=>router.push("/convergence/god/prepare?campaign="+scope.campaign+"&session="+scope.session+"&scene="+r.scene+
    (r.encounter?"&workspace=encounters&encounter="+r.encounter:"&workspace=scenes"));
  if(data.status==="completed" || !scope.scene)return null;
  return <section className="stt-flow ct-glass">
    {data.status==="planned" && <Task scope={scope} submit="Save opening" action={d=>({kind:"opening",opening:Number(d.get("opening"))||null,revision:data.opening?.revision??0})}>
      <label className="st-field">Opening Scene<select className="st-control" key={data.opening?.id??0} defaultValue={data.opening?.id??""} name="opening">
        <option value="">Open a Scene manually later</option>{data.sceneNotes.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
      </select></label>
      <small>Starting will open only the chosen Scene. Change the Scene number in its editor to reorder it.</small>
    </Task>}
    {data.sceneStatus==="planned" && <details><summary>Duplicate planned Scene</summary>
      <Task scope={scope} submit="Copy Scene" action={d=>({kind:"duplicate",title:d.get("title")})} after={after}>
        <Prompt label="New Scene name" required/><small>Copies text and membership only. Placements, Encounters and history stay here.</small>
      </Task>
    </details>}
  </section>;
}

export function CopyEncounter({scope,data}:HostProps){
  const router=useRouter();
  const choices=data.encounters.filter(e=>e.scene===scope.scene && e.status==="planned");
  if(!choices.length || data.sceneStatus!=="planned" || data.status==="completed")return null;
  return <section className="stt-flow ct-glass"><details><summary>Duplicate planned Encounter</summary>
    <Task scope={scope} submit="Copy Encounter" action={d=>({kind:"duplicate",title:d.get("title"),encounter:d.get("encounter")})}
      after={r=>router.push("/convergence/god/prepare?campaign="+scope.campaign+"&session="+scope.session+"&scene="+scope.scene+"&workspace=encounters&encounter="+r.encounter)}>
      <label className="st-field">Copy from<select name="encounter" className="st-control">{choices.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
      <Prompt required label="New Encounter name"/><small>Copies notes and Character references. Select Creature quantities again to keep local states independent.</small>
    </Task>
  </details></section>;
}

export function Notebook({data,scope,sessionNotes,people}:{sessionNotes:string;people:{name:string;prepNotes:string}[]}&HostProps){
  const [q,search]=useState("");
  const [topic,choose]=useState("session");
  const notes=[{title:"Session",notes:sessionNotes},...data.sceneNotes,...data.encounters,...people.map(p=>({title:p.name,notes:p.prepNotes})),
    ...data.packs.map(p=>({title:p.title,notes:[p.body,p.instructions,p.details.location].filter(Boolean).join(" · ")}))]
    .filter(p=>p.notes && (p.title+" "+p.notes).toLowerCase().includes(q.toLowerCase()));
  return <section className="stt-flow ct-glass">
    <h3>Private notebook</h3>
    <label className="st-field">Search notes and secrets<input className="st-control" value={q} onChange={e=>search(e.target.value)}/></label>
    <div className="stt-log">{notes.map((p,i)=><details key={i}><summary>{p.title}</summary><p>{p.notes}</p></details>)}</div>
    {data.status!=="completed" && <details><summary>Add private note or secret</summary>
      <Task scope={{campaign:scope.campaign,session:topic==="campaign"?undefined:scope.session,scene:["scene","encounter"].includes(topic)?scope.scene:undefined}}
        action={d=>({kind:"material",type:"note",title:d.get("title"),body:d.get("body"),location:d.get("location")||undefined,
          encounter:d.get("encounter")||undefined,characters:d.getAll("characters")})} reset submit="Save private note">
        <label className="st-field">Attach to<select className="st-control" value={topic} onChange={e=>choose(e.target.value)}>
          <option value="session">Session</option><option value="campaign">Campaign</option>
          {scope.scene && <><option value="scene">Scene in focus</option><option value="encounter">Encounter</option></>}
          <option value="people">Characters or NPCs</option><option value="location">Location</option>
        </select></label>
        {topic==="location" && <Prompt name="location" label="Location name" required/>}
        {topic==="people" && <Choices members={data.available}/>}
        {topic==="encounter" && <PickEncounter data={data} scope={scope}/>}
        <Prompt label="Note title" required/><Prompt label="Private text" name="body" multi required limit={12000}/>
      </Task>
    </details>}
  </section>;
}

function PickEncounter({data,scope}:HostProps){
  return <label className="st-field">Related Encounter<select name="encounter" className="st-control" required>
    <option value="">Choose Encounter</option>{data.encounters.filter(e=>e.scene===scope.scene).map(e=><option key={e.id} value={e.id}>{e.title}</option>)}
  </select></label>;
}

export function Staging({data,scope,rewards=false}:HostProps & {rewards?:boolean}){
  const [term,search]=useState("");
  const [reinforce,set]=useState(false);
  const [link,relate]=useState(false);
  const type=rewards?"reward":reinforce?"reinforcement":"group";
  const match=(name:string)=>name.toLowerCase().includes(term.toLowerCase());
  const packs=data.packs.filter(p=>rewards?p.kind==="reward":["group","reinforcement"].includes(p.kind));
  const editable=data.status!=="completed";
  return <section className="stt-flow ct-glass">
    <h3>{rewards?"Staged rewards":"Prepared groups"}</h3>
    <p>{rewards?"Proposals only. Use reviewed closeout awards or authorized transfers for distribution.":"Save references for this Session. Adding a group never spawns Creatures or moves an active party."}</p>
    {packs.map(p=><details key={p.id}><summary>{p.title} · {p.kind}</summary>
      <p>{p.body}</p><p>{p.instructions}</p>
      <p>{data.available.filter(m=>p.details.characters.includes(m.id)).map(m=>m.name).join(", ")}</p>
      {p.details.encounter && <p>Encounter · {data.encounters.find(e=>e.id===p.details.encounter)?.title || "Unavailable"}</p>}
      {rewards && <p>{p.details.item?data.items.find(i=>i.id===p.details.item)?.name+" × "+p.details.quantity+" · ":""}
        {p.details.credits} credits · {p.details.experience} XP · {p.details.fame} Fame · {p.details.quintessence} Quintessence</p>}
      {p.details.creature && (data.creatures.some(x=>x.id===p.details.creature)
        ? <p>{data.creatures.find(x=>x.id===p.details.creature)?.name} × {p.details.quantity} · add the definition from Encounters when ready.</p>
        : <p>Saved Creature × {p.details.quantity} · unavailable for new use. Existing individuals stay in play.</p>)}
      {!rewards && scope.scene && data.sceneStatus==="planned" && editable && p.details.characters.length>0 &&
        <Task scope={scope} action={{kind:"admit",characters:p.details.characters}} submit="Add group to selected Scene"/>}
    </details>)}
    {editable && <details><summary>{rewards?"Plan treasure or an award":"Prepare a group or reinforcements"}</summary>
      <Task scope={scope} reset submit={rewards?"Save reward proposal":"Save prepared group"} action={d=>({kind:"material",type,
        title:d.get("title"),body:d.get("body"),instructions:d.get("instructions")||"",item:d.get("item")||undefined,creature:d.get("creature")||undefined,
        quantity:d.get("quantity"),encounter:d.get("encounter")||undefined,characters:d.getAll("characters"),
        ...rewards?{credits:d.get("credits"),experience:d.get("experience"),fame:d.get("fame"),quintessence:d.get("quintessence")}:{}})}>
        <Prompt label={rewards?"Reward title":"Group name"} required/>
        {rewards?<><Amounts credits/><label className="st-field">Campaign item<select className="st-control" name="item">
          <option value="">No item</option>{data.items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label></>:<>
          <label className="st-field">Find NPCs or Creature definitions<input className="st-control" value={term} onChange={e=>search(e.target.value)}/></label>
          <p>{!data.creatures.length&&"No Creatures available. "}<Link className="st-button" href={getCampaignSettingsHref(scope.campaign)+"&section=creatures"} target="_blank" rel="noopener">Choose Campaign Creatures (opens a new tab)</Link></p>
          <label className="st-field">Creature definition<select className="st-control" name="creature">
            <option value="">No Creature</option>{data.creatures.filter(x=>match(x.name+" "+x.family)).map(x=><option key={x.id} value={x.id}>{x.name} · {x.family} · {x.size}</option>)}
          </select></label>
        </>}
        <label className="st-field">{rewards?"Reward quantity":"Group quantity"}<input className="st-control" name="quantity" type="number" defaultValue={1} min={1} max={100} required/></label>
        <Choices members={data.available.filter(p=>rewards||match(p.name))} title={rewards?"Intended recipients":"Character and NPC references"}/>
        {scope.scene && <><label className="stt-check"><input type="checkbox" checked={rewards?link:reinforce}
          onChange={e=>rewards?relate(e.target.checked):set(e.target.checked)}/>{rewards?"Associate with Encounter":"Stage as reinforcements"}</label>
          {(rewards?link:reinforce) && <PickEncounter scope={scope} data={data}/>}</>}
        <Prompt name="body" label={rewards?"Treasure notes":"Conditions and intended behavior"} multi limit={12000}/>
        {!rewards && <Prompt name="instructions" label="Private participation notes" multi limit={4000}/>}
      </Task>
    </details>}
  </section>;
}
