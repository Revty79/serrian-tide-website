"use client";
import {useLive} from "@/features/tabletop-multiplayer/connection";
import {useState} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {Activity} from "@/features/tabletop-interaction/projection";
import type {Point,Selection} from "@/features/tabletop-map/model";
import type {MapChoice} from "@/features/tabletop-map/publication";
import {categories,verbs,type Hazard} from "./hazard-model";
import {Sources,skillSource} from "./discovery";
import "./hazard.css";

type Common={scope:AtTable;disabled?:boolean;refresh?:()=>void;selection?:Selection};
type Props=Common&{maps?:MapChoice[];party?:{id:number;name:string;npc:boolean}[];point?:Point;
  items:{id:number;name:string}[];hazards:Hazard[]};
const command=(order:object)=>({kind:"hazard",order});

export function Risks({scope,selection,step,disabled,refresh,risks}:Common&{step?:number;risks:Activity["risks"]}){
  const others=useLive()?.people.filter(p=>p.id!==scope.player)??[];
  return <>{risks.map(h=><section key={h.id}>
    <strong>{h.name} · {h.state}</strong>
    {h.safe?<small>You have safe passage.</small>:h.blocked&&<small>Blocks movement</small>}
    {h.detail&&<p>{h.detail}</p>}
    {selection&&<Task scope={scope} after={refresh} disabled={disabled} submit={h.marked?"Remove my mark":"Mark danger on my map"} action={command({op:"share",id:h.id,version:h.version,activate:false,mark:!h.marked})}/>}
    {selection&&<details><summary>Warn someone or activate</summary>
      {others.length>0&&<Task scope={scope} after={refresh} disabled={disabled} submit="Warn Character" action={f=>command({op:"share",id:h.id,version:h.version,with:Number(f.get("who")),activate:false})}>
        <label className="st-field">Tell only<select className="st-control" required name="who">{others.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      </Task>}
      {h.state==="Armed"&&<Task scope={scope} after={refresh} disabled={disabled} submit="Ask to activate" action={command({op:"share",id:h.id,version:h.version,activate:true})}/>}
    </details>}
    {h.decisions.map(d=><small key={d.verb}>{d.verb} · {d.status==="Review"?"Awaiting ruling":d.status}</small>)}
    <div className="tt-verbs">{h.actions.map(verb=><Task key={verb} scope={scope} after={refresh} disabled={disabled}
      submit={verb} action={command({op:"attempt",id:h.id,version:h.version,step:step??0,pin:selection?.pin??0,verb})}/>)}</div>
  </section>)}</>;
}
function Configure({item:h,context:p}:{item:Hazard;context:Props}){
  const {scope,refresh,disabled,party,maps}=p;
  const [mode,choose]=useState("Expose");
  const single=["Approve","Decline","Allow retry"].includes(mode);
  const names=party?.filter(p=>!p.npc)??[];
  const map=h.field&&maps?.find(m=>m.map===h.field?.map);
  return <details>
    <summary>{h.name} · {h.state} {h.attempts.some(a=>a.status==="Review")?"· Needs review":""}</summary>
    <p>{h.kind} · {h.trigger} · Triggered {h.hits} times</p>
    {h.field&&<small>{map?.name} ({h.field.from.x}, {h.field.from.y}) to ({h.field.to.x}, {h.field.to.y})</small>}
    <small>{h.publicName} · {h.hidden?"Hidden until found":"Visible nearby"} · {h.damage?
      h.damage+" damage to "+(h.location!==undefined?"location "+h.location:"full body"):"Manual consequence"}</small>
    <p>{h.reason}</p>
    {h.attempts.map(a=><small key={a.actor.id+":"+a.verb}>{names.find(m=>m.id===a.actor.id)?.name??"Character "+a.actor.id}
      {" · "}{a.verb} · {a.status}{a.roll?" · Roll "+a.roll:""}</small>)}
    {maps?<Task scope={scope} submit="Remove preparation"
      action={command({op:"manage",id:h.id,version:h.version,decision:"Retire",reason:"Removed in Preparation"})}/>:
    <Task scope={scope} after={refresh} disabled={disabled} submit="Apply ruling" action={f=>command({op:"manage",id:h.id,version:h.version,
      decision:mode,character:Number(f.get("who"))||undefined,reason:f.get("reason")})}>
      <>
      <label className="st-field">Decision<select className="st-control" value={mode} onChange={e=>choose(e.target.value)}>
        {["Expose","Trigger","Approve","Decline","Allow retry","Disarm","Reset","Destroy","Retire","Tick"].map(k=>
          <option key={k} value={k}>{k==="Tick"?"Advance one effect in exploration":k==="Expose"?"Reveal":k==="Retire"?"Remove from play":k}</option>)}
      </select></label>
      {mode==="Trigger"&&h.field&&<p>Everyone in the area will be affected, including NPCs and creatures. Bypasses still apply.</p>}
      {(single||mode==="Expose"||mode==="Trigger"&&!h.field)&&<label className="st-field">Character<select className="st-control" name="who" required={single}>
        <option value="">{single?"Choose a Character":mode==="Trigger"?"Everyone in the area":"Everyone in the Scene"}</option>
        {names.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
      </select></label>}
      <label className="st-field">Reason<input className="st-control" name="reason" maxLength={500} required/></label>
      </>
    </Task>}
  </details>;
}

export function Hazards(p:Props){
  const {scope,items,maps,selection,point,hazards,disabled,refresh}=p;
  const [map,choose]=useState(""),[roll,check]=useState(false),[damage,deal]=useState(false);
  const active=maps?.find(m=>m.map===map&&m.data?.active);
  const field=selection??(active&&{map,pin:active.pin});
  const [area,expand]=useState(false);
  const [nonce,reset]=useState(0);
  const pair=(key:string,label:string,at?:Point)=><div className="tt-pair">{(["x","y"] as const).map(k=><label key={k} className="st-field">
    {label} {k}<input className="st-control" name={key+k} type="number" required min={0} defaultValue={at?.[k]}/></label>)}</div>;
  const pos=(f:FormData,k:string)=>({x:Number(f.get(k+"x")),y:Number(f.get(k+"y"))});
  return <details className="tt-hazards">
    <summary>Traps and hazards · {hazards.length}</summary>
    {maps&&<p>Prepare an effect for this Scene. Open its approved map during play to use a placed hazard.</p>}
    {hazards.map(h=><Configure key={h.id} item={h} context={p}/>)}
    <details key={nonce}><summary>Add a hazard</summary>
      <Task scope={scope} disabled={disabled} after={refresh?()=>{reset(n=>n+1);refresh();}:undefined}
        submit={maps?"Prepare hazard":"Place hazard"} action={f=>command({op:"add",name:f.get("name"),kind:f.get("kind"),control:f.get("control"),
          publicName:f.get("publicName"),detail:f.get("detail"),reason:f.get("reason"),trigger:f.get("trigger"),
          hidden:f.has("hidden"),stop:f.has("stop"),blocked:f.has("blocked"),once:f.has("once"),reveal:f.has("reveal"),
          automatic:f.getAll("automatic"),check:roll?skillSource(f):undefined,tool:Number(f.get("tool"))||undefined,
          damage:damage?Number(f.get("damage")):undefined,location:damage&&f.get("location")!==""?Number(f.get("location")):undefined,
          limit:Number(f.get("limit"))||undefined,field:field&&{...field,from:pos(f,"a"),to:pos(f,area?"b":"a")}})}>
        <>
        <label className="st-field">Type<select className="st-control" name="kind">{categories.map(k=><option key={k}>{k}</option>)}</select></label>
        <label className="st-field">On entry<select className="st-control" name="control"><option value="default">Use table setting</option><option value="review">Assisted</option><option value="manual">Manual</option><option value="automatic">Automatic</option></select></label>
        <label className="st-field">Private source<input className="st-control" name="name" maxLength={100} required/></label>
        <label className="st-field">Name after discovery<input className="st-control" name="publicName" maxLength={100} required/></label>
        <label className="st-field">What examination reveals<textarea className="st-control" name="detail" maxLength={500} required/></label>
        {maps&&<label className="st-field">Where<select className="st-control" value={map} onChange={e=>choose(e.target.value)}>
          <option value="">Mapless Scene</option>
          {maps.filter(m=>m.data?.active).map(m=><option key={m.map} value={m.map}>{m.data?.label}</option>)}
        </select></label>}
        {field&&<>{pair("a",area?"Top left":"Square",point)}
          <label><input type="checkbox" checked={area} onChange={e=>expand(e.target.checked)}/> Cover an area</label>
          {area&&pair("b","Bottom right",point)}</>}
        <label className="st-field">When to trigger<select className="st-control" name="trigger">
          <option value="manual">When I choose</option>{field&&<option value="entry">On entering the area</option>}
          <option value="round">On each new combat Round</option>
        </select></label>
        <label><input type="checkbox" name="once" defaultChecked/> Single use until reset</label>
        <label><input type="checkbox" name="hidden" defaultChecked/> Hidden until found</label>
        <label><input type="checkbox" name="reveal" defaultChecked/> Reveal to anyone affected</label>
        {field&&<><label><input type="checkbox" name="stop" defaultChecked/> Stop movement on entry</label>
          <label><input type="checkbox" name="blocked"/> Block entry while armed (visible areas only)</label></>}
        <label><input type="checkbox" checked={damage} onChange={e=>deal(e.target.checked)}/> Apply final damage</label>
        {damage&&<><label className="st-field">Damage after defenses<input className="st-control" name="damage" type="number" min="1" required/></label>
          <label className="st-field">Hit location number (blank for full body)<input className="st-control" name="location" type="number" min="0" max="9"/></label>
          <small>Full body damages all pools. Leave damage off if a check, defense or ruling is needed.</small></>}
        <details><summary>Repeated effects, tools and actions</summary>
          <label className="st-field">Stop after this many triggers (repeating only)<input name="limit" className="st-control" type="number" min="1" max="10000"/></label>
          <label className="st-field">Loose tool for disarm, bypass or reset<select className="st-control" name="tool">
            <option value="">No tool required</option>{items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
          </select></label>
          <small>Choose which actions can succeed automatically. You rule on every other action. Detect runs when someone searches nearby.</small>
          {verbs.map(v=><label key={v}><input type="checkbox" name="automatic" value={v} defaultChecked={v==="Examine"}/> {v}</label>)}
          <label><input type="checkbox" checked={roll} onChange={e=>check(e.target.checked)}/> Require a secret check for checked actions</label>
          {roll&&<Sources scope={scope}/>}
        </details>
        <label className="st-field">Rule or ruling<textarea className="st-control" name="reason" maxLength={500} required/></label>
        </>
      </Task>
    </details>
  </details>;
}
