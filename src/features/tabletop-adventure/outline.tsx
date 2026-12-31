"use client";
import {useState,type ReactNode} from "react";
import {ArrowDown,ArrowUp,Plus} from "lucide-react";
import {ENCOUNTER_TYPES} from "@/features/tabletop-operations/encounter-foundation";
import {newKey,newScene,newCard,kinds,type Draft,type Card,type Scene,type Fact} from "./model";
import type {Library} from "./service";

type Choice=Library["choices"];
type Write=(change:(draft:Draft)=>void)=>void;
export function Field({label,value,onChange,help,multi=false,max=multi?12000:150}:{label:string;value:string;onChange:(v:string)=>void;help?:string;multi?:boolean;max?:number}){
  const props={className:"st-control",value,maxLength:max,onChange:(e:{target:{value:string}})=>onChange(e.target.value)};
  return <label className="st-field">{label}{multi?<textarea {...props} rows={3}/>:<input {...props}/>}
    {help&&<small>{help}</small>}</label>;
}
export function Button({children,onClick,disabled,title,primary}:{children:ReactNode;onClick:()=>void;disabled?:boolean;title?:string;primary?:boolean}){
  return <button type="button" className={"st-button "+(primary?"is-primary":"is-secondary")} title={title} aria-label={title} disabled={disabled} onClick={onClick}>{children}</button>;
}
function Select({label,value,options,onChange,placeholder}:{label:string;value?:string;options:{id:string;title:string}[];onChange:(v:string)=>void;placeholder?:string}){
  return <label className="st-field">{label}<select className="st-control" value={value??""} onChange={e=>onChange(e.target.value)}>
    {placeholder&&<option value="">{placeholder}</option>}
    {options.map(o=><option key={o.id} value={o.id}>{o.title}</option>)}
  </select></label>;
}
function toggle(list:string[],id:string){return list.includes(id)?list.filter(x=>x!==id):[...list,id]}
export function Value({fact,onChange}:{fact:Fact;onChange:(v:Fact["value"])=>void}){
  return typeof fact.value==="boolean"?<label><input type="checkbox" checked={fact.value} onChange={e=>onChange(e.target.checked)}/> {fact.name} · {fact.value?"True":"False"}</label>:
    <label className="st-field">{fact.name}<input className="st-control" type={typeof fact.value==="number"?"number":"text"} maxLength={500} value={fact.value}
      onChange={e=>onChange(typeof fact.value==="number"?Number(e.target.value):e.target.value)}/></label>;
}
function Basics({draft,write}:{draft:Draft;write:Write}){
  const [name,setName]=useState(""),[type,setType]=useState("Yes or no"),[person,setPerson]=useState("");
  return <>
    <Field label="Adventure title" value={draft.title} onChange={v=>write(d=>d.title=v)}/>
    <Field label="Player introduction" multi help="Only this text and your player recommendations appear in the player preview." value={draft.description} onChange={v=>write(d=>d.description=v)}/>
    <Field label="Player recommendations" multi value={draft.players} onChange={v=>write(d=>d.players=v)}/>
    <details><summary>G.O.D. only · Story and outcomes</summary>
      {([["introduction","Opening narration"],["objectives","Objectives"],["endings","Possible endings"],["notes","Private notes"]] as const).map(([key,label])=>
        <Field key={key} label={label} multi value={draft[key]} onChange={v=>write(d=>d[key]=v)}/>)}
    </details>
    <details><summary>Recurring cast · {draft.cast.length}</summary>
      <p>Reuse a role in several Scenes. In play, choose or introduce a local NPC once for that role.</p>
      {draft.cast.map((p,i)=><article key={p.id} className="stt-entry">
        <Field label="Role name" value={p.name} onChange={v=>write(d=>d.cast[i].name=v)}/>
        <Field label="Private portrayal" multi value={p.role} onChange={v=>write(d=>d.cast[i].role=v)}/>
        <Button onClick={()=>{
          const affected=draft.scenes.filter(s=>s.people.includes(p.id)).map(s=>s.title);
          if(confirm("Remove "+p.name+" from the cast and linked Scenes? "+affected.join(", ")))write(d=>{d.cast.splice(i,1);for(const s of d.scenes)s.people=s.people.filter(x=>x!==p.id)});
        }}>Remove role</Button>
      </article>)}
      <Field label="New recurring character" value={person} onChange={setPerson}/>
      <Button disabled={!person.trim()} onClick={()=>{write(d=>d.cast.push({id:newKey(),name:person.trim(),role:""}));setPerson("")}}>Add to cast</Button>
    </details>
    <details><summary>Adventure facts · {draft.facts.length}</summary>
      <p>G.O.D. only. Each playthrough starts with these values. Change them by hand as the story unfolds.</p>
      {draft.facts.map((f,i)=><div className="ad-row" key={f.id}>
        <Value fact={f} onChange={v=>write(d=>d.facts[i].value=v)}/>
        <Button onClick={()=>{if(confirm("Remove "+f.name+" from future playthroughs?"))write(d=>d.facts.splice(i,1))}}>Remove fact</Button>
      </div>)}
      <Field label="Fact name" help="For example, merchantRescued" max={80} value={name} onChange={setName}/>
      <Select label="Type of value" options={["Yes or no","Number","Text"].map(title=>({id:title,title}))} value={type} onChange={setType}/>
      <Button disabled={!name.trim()||draft.facts.some(x=>x.name.toLowerCase()===name.trim().toLowerCase())} onClick={()=>{
        write(d=>d.facts.push({id:newKey(),name:name.trim(),value:type==="Number"?0:type==="Text"?"":false}));setName("");
      }}>Add fact</Button>
    </details>
  </>;
}
const labels={check:"Check",handout:"Handout",shop:"Shop",reward:"Loot or reward",note:"Private note",group:"Creature group",reinforcement:"Reinforcements"};
type Edit=(change:(scene:Scene)=>void)=>void;
function Material({entry,scene,choices,edit,index}:{entry:Card;scene:Scene;choices:Choice;edit:Edit;index:number}){
  const put=(v:Partial<Card>)=>edit(s=>Object.assign(s.cards[index],v));
  const {kind}=entry,creature=kind==="group"||kind==="reinforcement",reward=kind==="reward";
  const [search,find]=useState("");
  const selected=creature?entry.creature:entry.item;
  const catalog=creature?choices.creatures:choices.items;
  return <details open={entry.title===""||undefined}>
    <summary>{labels[kind]} · {entry.title||"Untitled"}</summary>
    <Field label={labels[kind]+" title"} value={entry.title} onChange={title=>put({title})}/>
    {entry.image&&<small>Includes the reviewed illustration.</small>}
    <Field multi label={kind==="handout"?"Handout text":kind==="check"?"Skill or attribute and difficulty":kind==="shop"?"Shop setup":"Description"}
      help={kind==="check"?"A reminder for a Called Check. Select the participants and roll method at the table.":kind==="shop"?"Use this description with a local shop. No stock or purchases are copied.":undefined}
      value={entry.body} onChange={body=>put({body})}/>
    <Field label="Private instructions" multi max={4000} value={entry.instructions} onChange={instructions=>put({instructions})}/>
    {scene.encounters.length>0&&<Select label="Linked Encounter" options={scene.encounters} value={entry.encounter} placeholder="No Encounter" onChange={v=>put({encounter:v||undefined})}/>}
    {(creature||reward)&&<>
      <Field label="Filter available definitions" value={search} onChange={find}/>
      <Select label={creature?"Creature":"Campaign item"} value={selected?.toString()} options={catalog.filter(x=>x.id===selected||x.name.toLowerCase().includes(search.toLowerCase())).map(x=>({id:String(x.id),title:x.name}))}
        placeholder={creature?"Choose a Creature":"No item"} onChange={v=>put(creature?{creature:Number(v)||undefined}:{item:Number(v)||undefined})}/>
      {selected&&!catalog.some(x=>x.id===selected)&&<p role="alert">Unavailable here. Choose a replacement or check the destination Campaign.</p>}
      {(["quantity","credits","experience","fame","quintessence"] as const).filter(k=>reward||k==="quantity").map(k=><label key={k} className="st-field">{k}
        <input className="st-control" type="number" min={k==="quantity"?1:0} max={k==="quantity"?100:2147483647} value={entry[k]} onChange={e=>put({[k]:Number(e.target.value)})}/></label>)}
    </>}
    <Button onClick={()=>{if(confirm("Remove "+entry.title+" from this Scene?"))edit(s=>s.cards.splice(index,1))}}>Remove {labels[kind]}</Button>
  </details>;
}
﻿function ScenePlan({draft,scene,edit,choices}:{draft:Draft;scene:Scene;edit:Edit;choices:Choice}){
  const [name,setName]=useState(""),[kind,setKind]=useState<Card["kind"]>("handout");
  return <>
    <Field label="Scene title" value={scene.title} onChange={v=>edit(s=>s.title=v)}/>
    <div className="ad-grid">
      <Field label="Chapter (optional)" value={scene.chapter} max={120} onChange={v=>edit(s=>s.chapter=v)}/>
      <Field label="Location" value={scene.location} max={500} onChange={v=>edit(s=>s.location=v)}/>
    </div>
    <label><input type="checkbox" checked={scene.optional} onChange={e=>edit(s=>s.optional=e.target.checked)}/> Optional side Scene</label>
    <Field label="Scene description" multi value={scene.description} onChange={v=>edit(s=>s.description=v)}/>
    <Field label="G.O.D. only · Scene notes" multi value={scene.notes} onChange={v=>edit(s=>s.notes=v)}/>
    <Select label="Published map" placeholder="Play without a map" value={scene.map?.map} options={choices.maps.map(m=>({id:m.map,title:m.label+" · v"+m.revision}))}
      onChange={v=>edit(s=>s.map=choices.maps.find(m=>m.map===v))}/>
    {scene.map&&!choices.maps.some(m=>m.map===scene.map?.map&&m.revision===scene.map.revision)&&<p role="alert">{scene.map.label} v{scene.map.revision} is unavailable here.
      <Button onClick={()=>edit(s=>s.map=undefined)}>Remove map link</Button></p>}
    <details><summary>Routes and cast · {scene.routes.length} links · {scene.people.length} roles</summary>
      <p>Suggested next Scenes only. Choose several branches or link back to an earlier location.</p>
      {draft.scenes.filter(x=>x.id!==scene.id).map(s=><label key={s.id}>
        <input type="checkbox" checked={scene.routes.includes(s.id)} onChange={()=>edit(x=>x.routes=toggle(x.routes,s.id))}/> Route to {s.title}</label>)}
      <b>Recurring cast</b>
      {draft.cast.length===0&&<small>Add characters to the story first.</small>}
      {draft.cast.map(p=><label key={p.id}><input type="checkbox" checked={scene.people.includes(p.id)}
        onChange={()=>edit(s=>s.people=toggle(s.people,p.id))}/> {p.name}</label>)}
    </details>
    {scene.encounters.map((e,i)=><details key={e.id}><summary>Encounter · {e.title}</summary>
      <Field label="Encounter title" value={e.title} onChange={v=>edit(s=>s.encounters[i].title=v)}/>
      <Select label="Encounter type" value={e.type} options={ENCOUNTER_TYPES.map(t=>({id:t,title:t}))} onChange={v=>edit(s=>s.encounters[i].type=v as typeof e.type)}/>
      <Field label="Encounter description" multi value={e.description} onChange={v=>edit(s=>s.encounters[i].description=v)}/>
      <Field label="Private Encounter notes" multi value={e.notes} onChange={v=>edit(s=>s.encounters[i].notes=v)}/>
      <Button onClick={()=>{
        const affected=scene.cards.filter(c=>c.encounter===e.id);
        if(confirm("Remove "+e.title+"? Unlinks "+(affected.map(c=>c.title).join(", ")||"no materials")+"."))edit(s=>{
          s.encounters.splice(i,1);for(const card of s.cards)if(card.encounter===e.id)delete card.encounter;
        });
      }}>Remove Encounter</Button>
    </details>)}
    {scene.cards.map((entry,index)=><Material key={entry.id} {...{entry,index,scene,edit,choices}}/>)}
    <div className="ad-grid">
      <Field label="New preparation title" value={name} onChange={setName}/>
      <Select label="What are you adding?" value={kind} options={kinds.map(k=>({id:k,title:labels[k]}))} onChange={v=>setKind(v as Card["kind"])}/>
    </div>
    <div className="ad-row">
      <Button disabled={!name.trim()} onClick={()=>{edit(s=>s.cards.push(newCard(kind,name.trim())));setName("")}}>Add {labels[kind]}</Button>
      <Button disabled={!name.trim()} onClick={()=>{edit(s=>s.encounters.push({id:newKey(),title:name.trim(),type:"combat",description:"",notes:""}));setName("")}}>Add Encounter</Button>
    </div>
  </>;
}
export function Outline({draft,write,choices}:{draft:Draft;write:Write;choices:Choice}){
  const [current,focus]=useState(""),[title,setTitle]=useState("");
  const index=draft.scenes.findIndex(x=>x.id===current),scene=draft.scenes[index];
  function move(offset:number){write(d=>{const [s]=d.scenes.splice(index,1);d.scenes.splice(index+offset,0,s)})}
  return <div className="ad-outline">
    <aside className="stt-flow">
      <button type="button" className="st-button" aria-pressed={!scene} onClick={()=>focus("")}>Story &amp; facts</button>
      <Select label="Starting Scene" options={draft.scenes} placeholder="Choose later" value={draft.start} onChange={v=>write(d=>d.start=v||undefined)}/>
      {draft.scenes.map((s,i)=><button key={s.id} type="button" className="st-button ad-scene" aria-pressed={s.id===current} onClick={()=>focus(s.id)}>
        {s.chapter&&<small>{s.chapter}</small>}{i+1}. {s.title}{s.optional&&" · optional"}{draft.start===s.id&&" · start"}
      </button>)}
      <Field label="New Scene name" value={title} onChange={setTitle}/>
      <Button disabled={!title.trim()} onClick={()=>{const s=newScene(title.trim());write(d=>{d.scenes.push(s);d.start??=s.id});focus(s.id);setTitle("")}}><Plus size={15}/>Add Scene</Button>
    </aside>
    <section className="stt-flow">
      {scene?<><div className="ad-row"><b>Scene {index+1}</b>
        <Button title="Move Scene up" disabled={!index} onClick={()=>move(-1)}><ArrowUp size={15}/></Button>
        <Button title="Move Scene down" disabled={index===draft.scenes.length-1} onClick={()=>move(1)}><ArrowDown size={15}/></Button>
        <Button onClick={()=>{
          const links=draft.scenes.filter(s=>s.routes.includes(current)).map(s=>s.title);
          if(confirm("Remove "+scene.title+" and its "+scene.cards.length+" materials and "+scene.encounters.length+" Encounters? "+
            (draft.start===current?"This clears the starting Scene. ":"")+"Incoming links from "+(links.join(", ")||"no other Scene")+".")){
            write(d=>{d.scenes.splice(index,1);if(d.start===current)delete d.start;for(const s of d.scenes)s.routes=s.routes.filter(r=>r!==current)});focus("");
          }
        }}>Remove Scene</Button></div>
        <ScenePlan key={current} draft={draft} scene={scene} choices={choices} edit={fn=>write(d=>fn(d.scenes[index]))}/>
      </>:<Basics draft={draft} write={write}/>}
    </section>
  </div>;
}
