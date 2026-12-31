"use client";
import {useEffect,useRef,useState} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {BattleView} from "./read";
import type {Review} from "./state";
import type {Selection} from "./model";
import {reviewAction} from "./actions";

function SpellFootprint({name}:{name:string}){
  const [count,setCount]=useState(1);
  return <>
    <p>Mark the affected squares. Include extra rows or rectangles for irregular shapes. All overlapping participants are affected once.</p>
    {Array.from({length:count},(_,i)=><div className="tb-line" key={i}>
      {["Left X","Top Y","Right X","Bottom Y"].map((field,n)=><label className="st-field" key={field}>{field}
        <input className="st-control" type="number" min={0} step={1} name={name+n} required/>
      </label>)}
    </div>)}
    <button className="st-button" type="button" disabled={count>=100} onClick={()=>setCount(count+1)}>Add rectangle</button>
    {count>1&&<button className="st-button" type="button" onClick={()=>setCount(count-1)}>Remove last rectangle</button>}
  </>;
}
function marked(f:FormData,name:string){
  const [left,top,right,bottom]=[0,1,2,3].map(n=>f.getAll(name+n).map(Number));
  return {regions:left.map((x,i)=>({from:{x,y:top[i]},to:{x:right[i],y:bottom[i]}}))};
}

type Table=Extract<BattleView,{kind:"battle"}>;
type Result=Awaited<ReturnType<typeof reviewAction>>;
const groupLabel=(g:{label:string})=>g.label==="AoE container"?"Affected area":g.label==="Target container"?"Choose a target":g.label;
type Source=Extract<Result,{kind:"options"}>["options"][number];

export function ActionPicker({table,actor,scope,refresh}:{table:Table;actor:Table["participants"][number];scope:AtTable;refresh:()=>void}){
  const [list,show]=useState<Source[]>();
  const [error,warn]=useState("");
  const [spell,setSpell]=useState<Extract<Result,{kind:"spell"}>["groups"]>();
  const [chosen,select]=useState<Source>();
  const [measurement,measure]=useState<{choice:Selection;response:Extract<Result,{kind:"measure"}>}>();
  const [mode,changeMode]=useState("melee");
  const [firing,changeFiring]=useState(0);
  const [pending,wait]=useState(false);
  const [review,preview]=useState<{choice:Selection;facts:Review}>();
  const nonce=useRef(0);
  function clear(){measure(undefined);nonce.current++;wait(false);warn("");show(undefined);preview(undefined);select(undefined);}
  async function inspect(choice?:Selection,spellKey?:string){
    const request=++nonce.current;
    wait(true);warn("");
    try{
      const response=await reviewAction({...scope,token:table.token,actor:actor.id,choice,spellKey});
      if(request!==nonce.current)return;
      if(response.kind==="error")warn(response.message);
      if(response.kind==="spell")setSpell(response.groups);
      if(response.kind==="options")show(response.options);
      if(choice&&response.kind==="measure")measure({choice,response});
      if(choice&&response.kind==="review"){measure(undefined);preview({choice,facts:response.review});}
    }catch{if(request===nonce.current)warn("Reconnect and review the action again.");}
    finally{if(request===nonce.current)wait(false);}
  }
  const targets=table.participants.filter(t=>t.state&&t.state!=="Away"&&t.state!=="Arriving"&&
    (t.id!==actor.id||!chosen||!["weapon","creature-attack","race-natural-attack"].includes(chosen.kind)));
  const facts=review?.facts;
  const ranged=chosen?.rangeMode==="ranged"||chosen?.rangeMode==="hybrid"&&mode==="ranged";
  const firingMode=chosen?.modes?.find(m=>m.id===firing);
  const m=measurement?.response.measure;
  const verdict=m&&table.distances?.findLast(r=>r.actor===actor.id&&r.key===m.key&&r.target===m.target&&r.distance===m.distance&&r.firingMode===m.firingMode);
  return <div className="tb-inspect">
    {measurement&&m?<div>
      <strong>{m.name} → {targets.find(t=>t.id===m.target)?.name}</strong>
      <p>Distance · {m.distance} {m.unit}</p>
      {verdict?.reason&&<p>{verdict.accepted?"Approved":"Rejected"} · {verdict.reason}</p>}
      {verdict?.accepted?<button className="st-button" disabled={pending} onClick={()=>void inspect(measurement.choice)}>Review approved shot</button>:
        verdict||measurement.response.waiting?<p role="status">{verdict?.accepted===false?"Choose a different distance or action.":"Waiting for the G.O.D. to confirm distance."}</p>:
        <Task scope={scope} submit="Ask G.O.D. to confirm distance" after={refresh}
          action={{kind:"battle",token:table.token,order:{op:"range",actor:actor.id,selection:measurement.choice}}}/>}
      <button className="st-button" onClick={()=>measure(undefined)}>Back to choices</button>
    </div>:!list?<button className="st-button" disabled={pending} onClick={()=>void inspect()}>Weapons, items & powers</button>:
      !list.length?<p>No equipped weapons, attacks or active powers to choose from.</p>:
      !review?<form className="tb-inspect" onSubmit={e=>{
        e.preventDefault();if(!chosen)return;
        const data=new FormData(e.currentTarget);
        const groups=chosen.grouped?spell?.filter(g=>!g.area).map((g,i)=>g.self?[actor.id]:data.getAll("group"+i).map(Number)):undefined;
        void inspect({key:chosen.key,spell:groups,position:data.has("position")?String(data.get("position")):undefined,target:groups?(groups.flat()[0]??actor.id):chosen.preparation?actor.id:Number(data.get("target")),
          rounds:data.has("rounds")?Number(data.get("rounds")):undefined,hands:data.has("hands")?Number(data.get("hands")) as 1|2:undefined,
          distance:data.has("distance")?Number(data.get("distance")):undefined,
          firingMode:data.has("firingMode")?Number(data.get("firingMode")):undefined,
          aim:data.has("aim")?Number(data.get("aim")):undefined,duration:data.has("duration")?Number(data.get("duration")):undefined,
          mode:data.has("mode")?String(data.get("mode")) as "melee"|"ranged":undefined});
      }}>
        <label className="st-field">Action source<select className="st-control" required disabled={pending} value={chosen?.key??""}
          onChange={e=>{const next=list.find(s=>s.key===e.target.value);select(next);setSpell(undefined);if(next?.grouped)void inspect(undefined,next.key);changeMode("melee");changeFiring(next?.modes?.[0]?.id??0);warn("");}}>
          <option value="">Choose a weapon, item or power</option>
          {list.map(s=><option key={s.key} value={s.key}>{s.name}{s.instanceId?" · copy "+s.instanceId:""}</option>)}
        </select></label>
        {chosen?.unavailable?<p>{chosen.unavailable}</p>:chosen&&<>
          {chosen.position&&<label className="st-field">How is the target within melee reach?
            <input className="st-control" name="position" maxLength={600} required/>
            <small>This older attack has no recorded reach. Confirm the positions before committing.</small></label>}
          {chosen.rangeMode==="hybrid"&&<label className="st-field">Attack mode<select name="mode" value={mode} onChange={e=>changeMode(e.target.value)} className="st-control" disabled={pending}>
            <option value="melee">Melee</option><option value="ranged">Ranged</option></select></label>}
          {ranged&&!table.feet&&<label className="st-field">Distance ({chosen.distanceUnit??"ft"})<input name="distance" className="st-control" type="number" min={0} step="any" required/></label>}
          {ranged&&!!chosen.modes?.length&&<>
            <label className="st-field">Firing mode<select className="st-control" value={firing} name="firingMode" onChange={e=>changeFiring(+e.target.value)}>
              {chosen.modes.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
            </select></label>
            <label className="st-field">Aim (Initiative)<input className="st-control" name="aim" type="number" min={0} defaultValue={0}/></label>
            {firingMode?.sustained&&<label className="st-field">Firing duration (Initiative)<input className="st-control" name="duration" type="number" min={1} defaultValue={1} required/></label>}
          </>}
          {chosen.handedness?.toLowerCase()==="versatile"&&<label className="st-field">Hands<select name="hands" className="st-control" disabled={pending}>
            <option value="1">One</option><option value="2">Two</option></select></label>}
          {chosen.grouped?<>
            {spell?.filter(g=>!g.area).map((g,i)=><fieldset key={g.id}>
              <legend>{groupLabel(g)} {g.range} {g.self?" · Self":g.capacity?" · Up to "+g.capacity:""}</legend>
              {!g.self&&targets.map(t=><label key={t.id}><input type={g.capacity===1?"radio":"checkbox"} name={"group"+i} value={t.id} required={g.capacity===1}/> {t.name} </label>)}
            </fieldset>)}
            {spell?.filter(g=>g.area).map(g=><small key={g.id}>{groupLabel(g)} {g.range} · The G.O.D. confirms who is in this area at resolution.</small>)}
          </>:chosen.preparation?<><span>{chosen.preparation.stock}</span>
            {chosen.preparation.max&&<label className="st-field">Rounds to load<input name="rounds" className="st-control" type="number" min={1} max={chosen.preparation.max} required defaultValue={1}/></label>}
          </>:<label className="st-field">Target<select name="target" key={chosen.key} className="st-control" disabled={pending} required defaultValue="">
            <option value="">Choose a target</option>{targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
          <button disabled={pending||chosen.grouped&&!spell} type="submit" className="st-button">Review action</button>
        </>}
      </form>:facts&&<>
        <strong>{facts.name} → {facts.targets?.length===0?facts.areas?.length?"Area":"Self":(facts.targets??[facts.target]).map(id=>targets.find(t=>t.id===id)?.name).join(", ")}</strong>
        <p>{facts.cost} Initiative · {(actor.initiative??0)-facts.cost} left{facts.range?" · "+facts.range:facts.distance!==undefined?" · "+Number(facts.distance.toFixed(6))+" ft":""}</p>
        {facts.targetNumber!==null&&<span>Roll {facts.targetNumber} or higher</span>}
        {facts.modifiers.map((m,i)=><span key={i}>{m.label} · {m.value}</span>)}
        {facts.resources.map((r,i)=><span key={i}>{r.name} · {r.amount??"Review"}</span>)}
        {facts.position&&<span>Melee reach · {facts.position}</span>}
        {facts.areas?.map(g=><span key={g.id}>{groupLabel(g)} · {g.range??"Confirm with the G.O.D."}</span>)}
        {facts.effects.length>0&&<span>Effects · {facts.effects.join(", ")}</span>}
        <Task scope={scope} submit="Commit action" disabled={facts.cost>(actor.initiative??0)} after={()=>{clear();refresh();}}
          action={{kind:"battle",token:table.token,order:{op:"choose",actor:actor.id,pick:{source:"authored",use:{...review.choice,review:facts.review}}}}}/>
      </>}
    {pending&&<small role="status">Checking the current Character…</small>}
    {error&&<span role="alert">{error}</span>}
    {(list||pending||error)&&<button className="st-button" onClick={clear}>Cancel</button>}
  </div>;
}

type Reaction=Extract<Result,{kind:"responses"}>["choices"][number];
type Controls={scope:AtTable;refresh:()=>void;table:Table};
export function Response({table,scope,refresh,request:r}:Controls&{request:Table["responses"][number]}){
  const [options,set]=useState<Reaction[]>();
  const [chosen,choose]=useState<Reaction>();
  const [error,warn]=useState("");
  async function inspect(){
    try{
      const result=await reviewAction({...scope,token:table.token,actor:r.actor,opportunity:r.id});
      if(result.kind==="responses")set(result.choices);
      else if(result.kind==="error")warn(result.message);
    }catch{warn("Reconnect to review your response.");}
  }
  return <div className="tb-inspect">
    <strong>{r.name} · {r.tackle?"Tackle · Choose No defense to cooperate":r.attacker?"Action by "+r.attacker:"Incoming action"}</strong>
    {r.controls&&!r.review?chosen?<div className="tb-line">
      <Task scope={scope} after={refresh} submit={"Confirm "+chosen.label} action={{kind:"battle",token:table.token,
        order:{op:"respond",actor:r.actor,opportunity:r.id,choice:chosen.key}}}/>
      <button className="st-button" onClick={()=>choose(undefined)}>Back</button></div>:
      options?<>{options.map(o=><button key={o.key} className="st-button" onClick={()=>choose(o)}>{o.label} · {o.cost} Initiative</button>)}
        <small>Only currently available responses are shown. Ask the G.O.D. about exceptions.</small></>:
        <button className="st-button" onClick={()=>void inspect()}>Review responses</button>:
      !r.review&&<p>Waiting for the Player.</p>}
    {error&&<span role="alert">{error}</span>}
    {table.setup&&!r.review&&r.mayHelp&&<details><summary>Offer an intervention</summary>
      <Task scope={scope} after={refresh} submit="Offer response"
        action={f=>({kind:"battle",token:table.token,order:{op:"permit",opportunity:r.id,reason:f.get("reason"),
          mode:f.get("kind"),cost:f.get("kind")==="tackle"?undefined:Number(f.get("cost")),
          target:f.get("target")===""?undefined:Number(f.get("target")),label:f.get("label")}})}>
        <label className="st-field">Response<select name="kind" className="st-control" defaultValue="" required>
          <option value="">Choose</option>{r.canTackle&&<option value="tackle">Tackle · 3 Initiative</option>}
          <option value="intervention">Other intervention</option></select></label>
        <label className="st-field">What can they do?<input className="st-control" name="label" maxLength={120} required/></label>
        <label className="st-field">Initiative for other intervention<input type="number" step="any" min="0" className="st-control" name="cost"/></label>
        <label className="st-field">Roll target (required for Tackle)<input type="number" step="any" className="st-control" name="target"/></label>
        <small>Leave the target empty for a response without a roll. They decide whether to accept.</small>
        <Reason/>
      </Task>
    </details>}
    {table.setup&&!r.tackle&&<details open={r.review}><summary>Check awareness and eligibility</summary>
      <Task scope={scope} after={refresh} submit="Record eligibility"
        action={f=>({kind:"battle",token:table.token,order:{op:"awareness",opportunity:r.id,allow:f.get("answer")==="yes",reason:f.get("reason")}})}>
        <label className="st-field">Can they respond?<select name="answer" required className="st-control" defaultValue="">
          <option value="">Choose</option><option value="yes" disabled={r.blocked}>Aware and eligible</option>
          <option value="no">Unable to respond</option></select></label>
        <Reason/>
      </Task>
    </details>}
  </div>;
}
function Reason(){
  return <label className="st-field">Reason for the record<input className="st-control" required name="reason" maxLength={600}/></label>;
}
type Hit=Table["outcomes"][number]["effects"][number];
function HitRuling({scope,refresh,table,work,effect}:{work:number;effect:Hit}&Controls){
  const [defeated,mark]=useState(false);
  return <details><summary>Review hit location and damage</summary>
    <Task scope={scope} after={refresh} submit="Update hit for review" action={f=>({kind:"battle",token:table.token,
      order:{op:"ruleHit",effect:effect.id,work,reason:f.get("reason"),location:Number(f.get("location")),
        damage:f.get("damage")?Number(f.get("damage")):undefined,injury:f.get("injury")||undefined,
        defeated,xp:defeated&&f.get("xp")?Number(f.get("xp")):undefined}})}>
      <label className="st-field">Hit location{effect.locations?
        <select name="location" className="st-control" required defaultValue={effect.locations.some(l=>l.number===effect.location)?effect.location??"":""}>
          <option value="">Choose a location</option>{effect.locations.map(l=><option key={l.number} value={l.number}>{l.number} · {l.name}</option>)}
        </select>:<input type="number" min={0} max={9} name="location" className="st-control" required defaultValue={effect.location??""}/>}</label>
      <label className="st-field">Final damage after protection<input name="damage" placeholder="Keep calculation" type="number" min={0} step="any" className="st-control"/></label>
      <label className="st-field">Injury, if applicable<input name="injury" className="st-control" maxLength={120}/></label>
      <label><input type="checkbox" checked={defeated} onChange={e=>mark(e.target.checked)}/> Confirm defeat</label>
      {defeated&&<label className="st-field">Defeat value in XP<input name="xp" type="number" min={0} step="any" className="st-control"/></label>}
      <Reason/><small>Review the result before applying the effects below.</small>
    </Task>
  </details>;
}
export function Distances({scope,refresh,table}:Controls){
  return table.distances?.map(r=><Task scope={scope} key={r.id} after={refresh} submit="Record distance decision" action={f=>({
    kind:"battle",token:table.token,order:{op:"distance",request:r.id,accept:f.get("decision")==="yes",
      modifier:f.get("modifier")?Number(f.get("modifier")):undefined,reason:f.get("reason")}})}>
    <strong>{table.participants.find(p=>p.id===r.actor)?.name} · {r.name} → {table.participants.find(p=>p.id===r.target)?.name}</strong>
    <label className="st-field">Confirm {r.distance} {r.unit}?<select name="decision" className="st-control" defaultValue="" required>
      <option value="">Choose</option><option value="yes">Confirm distance</option><option value="no">Reject</option>
    </select></label>
    <details><summary>Beyond long range</summary><label className="st-field">Modifier<input type="number" min={0} step="any" className="st-control" name="modifier"/></label></details>
    <Reason/>
  </Task>);
}
export function Outcomes({scope,refresh,table}:Controls){
  const review=useRef<{token:string;effect:number}|null>(null);
  const results=useRef<HTMLDivElement>(null);
  const reviewed=(effect:number)=>()=>{
    review.current={token:table.token,effect};
    refresh();
  };
  useEffect(()=>{
    const target=review.current;
    if(!target||target.token===table.token)return;
    review.current=null;
    const heading=results.current?.querySelector<HTMLElement>(`[data-effect="${target.effect}"] > summary`);
    if(!heading)return;
    heading.closest("details")!.open=true;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"center",inline:"nearest"});
  },[table.token]);
  if(!table.outcomes.length)return null;
  const pending=table.outcomes.filter(o=>!o.plan&&!o.defense?.length);
  return <div ref={results}>
    {!!pending.length&&!table.outcomes.some(o=>o.defense?.length)&&<Task scope={scope} submit="Resolve actions" after={refresh}
      action={f=>({kind:"battle",token:table.token,order:{op:"resolve",areas:pending.flatMap(o=>o.areas?[{work:o.work,
        groups:o.areas.map((_,i)=>table.feet?marked(f,"area"+o.work+"-"+i):f.getAll("area"+o.work+"-"+i).map(Number))}]:[])}})}>
      {pending.map(o=>o.areas?.map((g,i)=><fieldset key={o.work+"-"+i}>
        <legend>{o.label} · {groupLabel(g)} {g.range}</legend>
        {table.feet?<SpellFootprint name={"area"+o.work+"-"+i}/>:<>{table.participants.filter(t=>t.state&&t.state!=="Away"&&t.state!=="Arriving").map(t=>
          <label key={t.id}><input type="checkbox" name={"area"+o.work+"-"+i} value={t.id}/> {t.name} </label>)}
        <label><input type="checkbox" required/> I confirm the selection. No names means the area is empty.</label></>}
      </fieldset>))}
      <p>{pending.map(o=>o.label).join(", ")}</p>
      <small>Check defenses, then apply confirmed costs and supported effects together.</small>
    </Task>}
    {table.outcomes.map(o=><div key={o.work}>
      {o.defense?.map(reaction=><Task key={reaction} scope={scope} after={refresh} submit="Rule on defense"
        action={f=>({kind:"battle",token:table.token,order:{op:"ruleDefense",work:o.work,reaction,success:f.get("result")==="yes",reason:f.get("reason")}})}>
        <label className="st-field">{o.label} · did the defense succeed?<select className="st-control" name="result" required defaultValue="">
          <option value="">Choose</option><option value="yes">Yes</option><option value="no">No</option></select></label><Reason/>
      </Task>)}
      {o.plan&&<details open><summary>{o.label} · review effects</summary>
        {o.effects.map(e=><details key={e.id} data-effect={e.id}><summary>{e.kind==="health.damage"?"Damage":e.kind==="health.heal"?"Healing":e.kind} · {table.participants.find(a=>a.id===e.target)?.name} · {e.status==="requires-god-ruling"?"Needs a ruling":e.status}</summary>
          {e.final&&["health.damage","health.heal"].includes(e.kind)&&<p>
            {e.location!==null&&e.locations?.some(l=>l.number===e.location)?e.locations.find(l=>l.number===e.location)?.name+" · ":""}
            {e.status==="requires-god-ruling"?"Proposed ":""}{e.kind==="health.damage"?"Damage":"Healing"} {e.final}
            {e.base&&e.base!==e.final?" (base "+e.base+")":""}
          </p>}
          {e.reason&&<p>{e.reason}</p>}
          {e.summary&&<p>{e.summary}</p>}
          <details><summary>Calculation</summary><pre>{JSON.stringify(e.amount,null,2)}</pre></details>
          {e.ordinary&&e.locations?.length!==0&&["requires-god-ruling","calculated","approved"].includes(e.status)&&
            <HitRuling scope={scope} refresh={reviewed(e.id)} table={table} work={o.work} effect={e}/>}
          {!e.ordinary&&e.original&&e.status==="requires-god-ruling"&&<Task scope={scope} after={reviewed(e.id)} submit="Review ruling"
            action={f=>({kind:"battle",token:table.token,order:{op:"incoming",work:o.work,effect:e.id,decision:f.get("decision"),
              location:f.get("location")?Number(f.get("location")):undefined,
              amount:f.get("amount")?Number(f.get("amount")):undefined,reason:f.get("reason")}})}>
            {e.explanation.filter(v=>v!==e.summary&&v!==e.reason).map((v,i)=><small key={i}>{v}</small>)}
            <label className="st-field">How should this affect the recipient?
              <select required name="decision" defaultValue="" className="st-control">
                <option value="">Choose a ruling</option>
                {!!e.locations?.length&&<option value="location">Recalculate at a location</option>}
                {e.original==="health.damage"?<>
                  <option value="damage">Set final damage</option><option value="healing">Convert to healing</option>
                </>:<option value="allow">Allow the effect</option>}
                <option value="prevent">Prevent the effect</option>
              </select>
            </label>
            {!!e.locations?.length&&<label className="st-field">Location<select name="location" defaultValue="" className="st-control">
              <option value="">No change</option>{e.locations.map(l=><option key={l.number} value={l.number}>{l.number} · {l.name}</option>)}
            </select></label>}
            {e.original==="health.damage"&&<label className="st-field">Amount for damage or healing<input className="st-control" type="number" name="amount" step="any" min={0}/></label>}
            <small>Review first, then confirm the remaining effects.</small><Reason/>
          </Task>}
          {!e.supported&&e.status==="requires-god-ruling"&&<Task scope={scope} after={refresh} submit="Record manual effect"
            action={f=>({kind:"battle",token:table.token,order:{op:"ruleEffect",work:o.work,effect:e.id,decision:"record",outcome:f.get("outcome"),reason:f.get("reason")}})}>
            <label className="st-field">Table outcome<input name="outcome" required maxLength={600} className="st-control"/></label><Reason/>
          </Task>}
        </details>)}
        <Task scope={scope} after={refresh} submit="Confirm decision" action={f=>({kind:"battle",token:table.token,
          order:{op:"ruleEffect",work:o.work,decision:f.get("decision"),reason:f.get("reason")}})}>
          <label className="st-field">Remaining effects<select className="st-control" name="decision" defaultValue="" required>
            <option value="">Choose</option><option value="approve">Approve and apply</option><option value="decline">Decline this plan</option>
          </select></label><Reason/>
        </Task></details>}
    </div>)}
  </div>;
}
