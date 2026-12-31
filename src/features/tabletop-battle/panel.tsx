"use client";
import {useState} from "react";
import {CardPanel} from "@/components/cards";
import {Prompt,Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {TableView} from "@/features/tabletop-map/read";
import {History,Archive} from "./history-panel";
import {Rewards} from "./reward-panel";
import {Automation} from "./automation-panel";
import {Gear,CostDecisions} from "./gear";
import {Corrections} from "./correct-panel";
import {SourceRules} from "./source-rules";
import {ActionPicker,Response,Outcomes,Distances} from "./action-picker";
import type {Planner} from "./planner";
import type {BattleView} from "./read";
import type {Entrant,Order} from "./model";
import "./panel.css";

type Active=Extract<BattleView,{kind:"battle"}>;
type Setup=Extract<BattleView,{kind:"setup"}>["setup"];
type Person=Active["participants"][number];
type Table=Exclude<TableView,{kind:"waiting"}>;
type Controls={scope:AtTable;refresh:()=>void;token?:string};
const number=(data:FormData,key:string)=>Number(data.get(key));
const value=(data:FormData,key:string)=>String(data.get(key)??"").trim();
function command(token:string|undefined,order:Order){return {kind:"battle",token,order};}
function Action({ctx,order,label,disabled}:{ctx:Controls;order:Order;label:string;disabled?:boolean}){
  const [paid,lock]=useState<string>();
  const waiting=order.op==="step"&&!!paid&&paid===ctx.token;
  return <Task scope={ctx.scope} submit={label} disabled={disabled||waiting} action={command(ctx.token,order)}
    after={()=>{if(order.op==="step")lock(ctx.token);ctx.refresh();}}/>;
}
function Explanation(){return <Prompt label="Reason for the record" name="reason" limit={600} required/>;}
type Row={id:number;kind:"player"|"npc"|"creature";name:string};
function key(row:Row){return row.kind+row.id;}
function admission(row:Row,data:FormData,index:number):Entrant{
  const id=key(row),cell=index?id+"-"+index+"-":id;
  return {character:row.kind==="creature"?undefined:row.id,creature:row.kind==="creature"?row.id:undefined,
    side:value(data,id+"side") as Entrant["side"],hidden:data.has(id+"hidden"),
    width:number(data,id+"width"),height:number(data,id+"height"),mode:value(data,id+"mode")||undefined,
    at:data.has(cell+"x")&&value(data,cell+"x")&&value(data,cell+"y")?{x:number(data,cell+"x"),y:number(data,cell+"y")}:undefined,
    ruling:value(data,id+"why")?{dexterity:number(data,id+"dex"),movement:number(data,id+"move"),reason:value(data,id+"why")}:undefined};
}
function Choice({row,mapped,count,groups,matched}:{matched:boolean;row:Row;mapped:boolean;count:number;groups?:Setup["groups"]}){
  const id=key(row);
  const [chosen,choose]=useState(count>0);
  const [amount,setAmount]=useState(String(count||1));
  const copies=groups&&chosen?Math.min(100,Math.max(1,Math.floor(Number(amount)||1))):1;
  return <div className="tb-person" hidden={!chosen&&!matched} style={!chosen&&!matched?{display:"none"}:undefined}>
    <label><input type="checkbox" value={id} name="members" checked={chosen} onChange={e=>choose(e.target.checked)}/> {row.name}</label>
    {groups?.map(g=><button type="button" key={g.id} className="st-button" onClick={()=>{choose(true);setAmount(String(g.quantity));}}>
      Use {g.title} × {g.quantity}
    </button>)}
    {chosen&&<>
      {groups&&<label className="st-field">Quantity of {row.name}
        <input className="st-control" type="number" min={1} max={100} step={1} required name={id+"quantity"} value={amount} onChange={e=>setAmount(e.target.value)}/>
      </label>}
      <div className="tb-line">
        <select aria-label={row.name+" side"} className="st-control" name={id+"side"} defaultValue={row.kind==="player"?"ally":row.kind==="creature"?"enemy":"neutral"}>
          <option value="ally">Ally</option><option value="enemy">Enemy</option><option value="neutral">Neutral</option></select>
        {row.kind!=="player"&&<label><input type="checkbox" name={id+"hidden"}/> Hidden</label>}
      </div>
      {mapped&&row.kind!=="player"&&Array.from({length:copies},(_,i)=>
        <div className="tb-line" key={i}>{["x","y"].map(k=>
          <label className="st-field" key={k}>{copies>1?"#"+(i+1)+" ":""}{k.toUpperCase()}
            <input className="st-control" type="number" name={(i?id+"-"+i+"-":id)+k} required={row.kind==="creature"} min={0}/>
          </label>)}</div>)}
      <details><summary>Size, movement or missing statistics</summary>
        <div className="tb-line">{["width","height"].map(k=><label className="st-field" key={k}>{k}<input name={id+k} type="number" min={1} max={32} defaultValue={1} className="st-control"/></label>)}</div>
        <label className="st-field">Movement mode<input name={id+"mode"} className="st-control" placeholder="First available"/></label>
        <p>Only if the saved statistics are incomplete, rule on both values for this encounter.</p>
        <div className="tb-line">{["dex","move"].map(k=><label className="st-field" key={k}>{k==="dex"?"Dexterity":"Movement"}<input name={id+k} type="number" step="any" min={0} className="st-control"/></label>)}</div>
        <label className="st-field">Ruling<input name={id+"why"} className="st-control"/></label>
      </details>
    </>}
  </div>;
}

function Roster({data,setup,ctx,b}:{data:Table;setup:Setup;ctx:Controls;b?:Active}){
  const [draft,select]=useState(0);
  const [search,filter]=useState("");
  const prepared=setup.prepared.find(e=>e.id===draft);
  const mapped=data.kind==="map";
  const rows:Row[]=[...setup.people.map(p=>({...p,kind:"player" as const})),
    ...(data.activity?.manager?.people.records??[]).map(p=>({...p,kind:"npc" as const})),
    ...setup.creatures.map(p=>({...p,kind:"creature" as const}))].filter(p=>p.kind==="creature"||!b?.participants.some(a=>a.id===p.id));
  return <div>
    {!b&&setup.prepared.length>0&&<label className="st-field">Start from<select className="st-control" value={draft} onChange={e=>select(+e.target.value)}>
      <option value={0}>Improvise</option>{setup.prepared.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>}
    <Task key={draft} scope={ctx.scope} after={ctx.refresh} submit={b?"Bring in participant":"Start combat"} action={f=>{
      const people=rows.filter(p=>f.getAll("members").includes(key(p))).flatMap(p=>
        Array.from({length:Math.min(100,number(f,key(p)+"quantity")||1)},(_,i)=>admission(p,f,i)));
      if(b)return {kind:"battle",token:ctx.token,order:{op:"join",person:people.length===1?people[0]:undefined,nextRound:f.has("next"),reason:value(f,"reason")}};
      return command(ctx.token,{op:"start",title:value(f,"title"),people,prepared:prepared?.id,
        ...mapped?data.selection:{},feet:number(f,"feet")||undefined,scaleReason:value(f,"why")||undefined});
    }}>
      {!b&&<Prompt label="Encounter name" initial={prepared?.title??"Unexpected encounter"} required limit={120}/>}
      <p>{b?"Choose one arrival.":"Choose who’s involved. Everyone else keeps their place while exploration waits."}</p>
      {mapped&&<p>Players keep their positions. Give each new opponent a clear starting square.</p>}
      {!b&&<p>Choose a Creature to set its quantity. A prepared group fills in the number. Review up to 100 participants in total.</p>}
      <label className="st-field">Find a participant<input type="search" className="st-control" value={search} onChange={e=>filter(e.target.value)}/></label>
      <div className="tb-roster">{rows.map(row=><div key={key(row)}>
        <Choice row={row} mapped={mapped} matched={row.name.toLowerCase().includes(search.trim().toLowerCase())} count={prepared?(row.kind==="creature"?prepared.creatures:prepared.characters).filter(id=>id===row.id).length:0}
          groups={!b&&row.kind==="creature"?setup.groups.filter(g=>g.creature===row.id):undefined}/>
      </div>)}</div>
      {mapped&&!b&&<details><summary>Set or correct map scale</summary>
        <label className="st-field">Feet per square<input name="feet" type="number" step="any" min="0" className="st-control"/></label>
        <Prompt label="Reason for correction" name="why"/></details>}
      {b&&<><label><input type="checkbox" name="next"/> Arrive next Round</label><Explanation/></>}
    </Task>
  </div>;
}

function Movement({ctx,p,plan}:{ctx:Controls;p:Person;plan:Planner}){
  const {preview,path}=plan;
  const left=(p.initiative??0)-(preview?.cost??0);
  return <div className="tb-inspect">
    <strong>Move · {p.name}</strong>
    <span>Click the map to add steps, or use the arrows. The server checks terrain as you move.</span>
    <div className="tb-line">{[[-1,0,"←"],[0,-1,"↑"],[0,1,"↓"],[1,0,"→"]].map(([x,y,label])=>
      <button key={label} className="st-button" onClick={()=>plan.nudge(+x,+y)}>{label}</button>)}</div>
    {preview?<div role="status">{Number(preview.feet.toFixed(6))} ft · {preview.cost} Initiative · {left} left
      {preview.injury&&<p>{preview.injury} Each step rounds up.</p>}
      <details><summary>Review {path.length} {path.length===1?"step":"steps"}</summary>{preview.steps.map((s,i)=>
        <div key={i}>{s.to.x}, {s.to.y} · {s.feet} ft · {s.cost} Initiative</div>)}</details></div>:
      !!path.length&&<span role="alert">Choose clear, visible squares that fit the whole token.</span>}
    <div className="tb-line">
      <Action ctx={{...ctx,refresh:()=>{plan.cancel();ctx.refresh();}}} label="Confirm move"
        disabled={!preview||left<0} order={{op:"choose",actor:p.id,pick:{source:"move",path}}}/>
      <button className="st-button" disabled={!path.length} onClick={plan.undo}>Undo step</button>
      <button className="st-button" onClick={plan.cancel}>Cancel</button>
    </div>
  </div>;
}

function Inspect({ctx,p,b,plan}:{ctx:Controls;p:Person;b:Active;plan:Planner}){
  const [pick,select]=useState("");
  const [target,aim]=useState(0);
  const selected=p.options.find(o=>o.source===pick);
  if(plan.actor===p.id)return <Movement ctx={ctx} p={p} plan={plan}/>;
  return <div className="tb-inspect">
    <h3>{p.name} · {p.state}{p.held?" · Grappled":""}</h3>
    {p.detail?.loadNotice&&<small>{p.detail.loadNotice}</small>}
    {p.detail&&<p>{p.detail.movement} · {p.detail.speed} ft per point · +{p.detail.allocation} per Round</p>}
    {p.detail?.pending&&<p>{p.detail.pending.label} · {p.detail.pending.spent} spent · {p.detail.pending.left} left</p>}
    {p.detail?.locked&&<p>Locked. Waiting for the other choices.</p>}
    {p.decide&&<div className="tb-line">{[true,false].map(resume=><Action key={String(resume)} ctx={ctx} label={resume?"Continue":"Abandon"} order={{op:"disposition",actor:p.id,resume}}/>)}</div>}
    {!selected?<div className="tb-line">{p.options.map(o=><button className="st-button" key={o.source} disabled={o.cost<0} onClick={()=>{aim(0);if(o.source==="move")plan.start(p.id);else select(o.source);}}>{o.label}</button>)}</div>:
      <div><strong>{selected.label}</strong><p>{selected.cost} Initiative · {(p.initiative??0)-selected.cost} left</p>
        {selected.source==="Grapple"&&<>
          <label className="st-field">Choose a target<select className="st-control" value={target} onChange={e=>aim(+e.target.value)}>
            <option value={0}>Select a participant</option>
            {b.participants.filter(a=>a.id!==p.id&&a.state&&!["Away","Arriving"].includes(a.state)).map(a=>
              <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <small>The G.O.D. checks contact and resolves the hold at the table.</small></>}
        {["Strength","Grappling"].includes(selected.source)&&<p>Opposed {selected.source} · a failed escape still costs Initiative.</p>}
        {selected.source==="hold"&&<p>Keep your balance and stay ready to intervene.</p>}
        {selected.source==="pass"&&<p>Finish your choices for this Round. Keep unused Initiative.</p>}
        <div className="tb-line"><Action ctx={{...ctx,refresh:()=>{select("");ctx.refresh();}}} order={{op:"choose",actor:p.id,pick:{source:selected.source,target:selected.source==="Grapple"?target:undefined}}} disabled={selected.cost<0||selected.cost>(p.initiative??0)||selected.source==="Grapple"&&!target} label={"Confirm "+selected.label}/>
          <button className="st-button" onClick={()=>select("")}>Cancel</button></div></div>}
    {!selected&&p.options.some(o=>o.source==="hold")&&<ActionPicker key={b.token} table={b} actor={p} scope={ctx.scope} refresh={ctx.refresh}/>}
    {!selected&&p.id>0&&p.options.some(o=>o.source==="hold")&&<Gear key={b.token+"-gear"} table={b} actor={p} scope={ctx.scope} refresh={ctx.refresh}/>}
    {b.setup&&p.detail?.pending?.moving&&<details><summary>Interrupt movement</summary>
      <Task scope={ctx.scope} submit="Stop movement" after={ctx.refresh} action={f=>command(ctx.token,{op:"stop",actor:p.id,reason:value(f,"reason")})}>
        <p>Charge the current step. Keep the last reached square.</p><Explanation/></Task></details>}
    {b.setup&&!b.paused&&(!b.ended||p.state==="Paralyzed"||p.held)&&p.state!=="Arriving"&&<Ruling ctx={ctx} p={p} table={b}/>}
  </div>;
}

function Ruling({ctx,p,table}:{ctx:Controls;p:Person;table:Extract<BattleView,{kind:"battle"}>}){
  const active=table.exposures?.filter(e=>e.character===p.id)??[];
  const [option,choose]=useState("");
  const [sent,mark]=useState<string>();
  const waiting=!!sent&&sent===ctx.token;
  function saved(){mark(ctx.token);choose("");ctx.refresh();}
  return <details><summary>Manage participant</summary>
    {waiting&&<small role="status">Saved. Updating the table…</small>}
    <label className="st-field">Change<select className="st-control" disabled={waiting} value={option} onChange={e=>choose(e.target.value)}>
      <option value="">Choose a change</option><option value="offer">Offer a ruled action</option>
      <option value="sourceRule">Set missing costs or checks</option>
      <option value="grappling">Supply missing Grappling target</option>
      <option value="exposure">Apply poison or venom</option>
      {!!active.length&&<option value="antidote">End a poison or venom effect</option>}
      <option value="load">Review uncertain carried weight</option>
      <option value="hands">Review grappling hands</option>
      {p.held&&<option value="release">Release hold</option>}
      {p.state!=="Away"&&<option value="condition">Record incapacity, death or recovery</option>}
      {p.id>0&&p.state!=="Away"&&<option value="correct">Correct damage, Mana or conditions</option>}
      <option value="balance">Correct Initiative</option><option value="freeze">Paralyze</option>
      <option value="recover">Recover from paralysis</option><option value="leave">Confirm departure</option>
      <option value="return">Return to combat</option></select></label>
    {option==="correct"?<Corrections key={ctx.token} {...ctx} actor={p.id} refresh={saved}/>:option==="sourceRule"?<SourceRules key={ctx.token} {...ctx} actor={p.id}/>:option&&<Task key={option} scope={ctx.scope} after={saved} submit="Record change" action={f=>({kind:"battle",token:ctx.token,order:{actor:p.id,op:option,reason:value(f,"reason"),
      ...option==="exposure"?{source:number(f,"source"),kind:value(f,"substance"),name:value(f,"name"),damage:number(f,"damage"),
        location:value(f,"location")===""?undefined:number(f,"location"),interval:value(f,"interval"),count:number(f,"count"),
        immediate:f.has("immediate"),overlap:f.has("overlap")}:option==="antidote"?{effect:number(f,"effect")}:option==="condition"?{status:value(f,"condition"),treatment:value(f,"condition")==="incapacitated"?value(f,"treatment"):undefined}:option==="hands"?{hands:value(f,"hands")}:option==="freeze"?{aware:f.has("aware")}:option==="recover"?{mayStop:f.has("stop")}:
        option==="balance"||option==="load"||option==="grappling"?{value:number(f,"value")}:option==="offer"?{label:value(f,"label"),cost:number(f,"cost")}:{}}})}>
      {option==="offer"&&<><Prompt label="What can they do?" name="label" required/><label className="st-field">Initiative cost<input className="st-control" type="number" min="0" step="any" name="cost" required/></label></>}
      {option==="condition"&&<>
        <label className="st-field">Condition<select name="condition" required defaultValue="" className="st-control">
          <option value="">Choose an outcome</option><option value="incapacitated">Incapacitated</option>
          <option value="able">Recovered from incapacity</option><option value="dead">Confirmed dead</option></select></label>
        <label className="st-field">If incapacitated<select name="treatment" defaultValue="" className="st-control">
          <option value="">Choose how to treat Initiative</option>
          <option value="preserve">Keep current balance</option><option value="zero">Clear positive Initiative and retain debt</option>
        </select></label>
        <small>Incapacity ends unfinished work. Use Paralyze to suspend it. When the causes of unconsciousness clear, resolve the recovery roll or record your ruling. Waking grants half normal Initiative. Death requires revival.</small>
      </>}
      {option==="hands"&&<label className="st-field">Hands required<select name="hands" className="st-control" required defaultValue="">
        <option value="">Choose</option><option value="one-handed">One</option><option value="two-handed">Two</option></select></label>}
      {option==="exposure"&&<>
        <p>Review resistance, immunity and the effect wording first. The Rattlesnake has no preset dose. Supply the final damage only after a ruling.</p>
        <label className="st-field">Source<select className="st-control" name="source" required defaultValue=""><option value="">Choose participant</option>
          {table.participants.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="st-field">Type<select name="substance" className="st-control"><option value="poison">Poison</option><option value="venom">Venom</option></select></label>
        <Prompt label="Effect name" name="name" required/>
        <label className="st-field">Final damage per part<input className="st-control" name="damage" type="number" min="1" required/></label>
        <label className="st-field">Hit location (0–9, blank for every part)<input className="st-control" name="location" type="number" min="0" max="9"/></label>
        <label className="st-field">Apply once per<select className="st-control" name="interval" required defaultValue=""><option value="">Choose interval</option>
          <option value="combat-steps">Step</option><option value="combat-rounds">Round</option></select></label>
        <label className="st-field">Total applications<input className="st-control" name="count" type="number" min="1" required/></label>
        <label><input type="checkbox" name="immediate"/> Apply the first dose now</label>
        {!!active.length&&<label><input type="checkbox" name="overlap" required/> Allow this alongside {active.length} existing exposure(s)</label>}
      </>}
      {option==="antidote"&&<label className="st-field">End effect<select className="st-control" name="effect" required defaultValue="">
        <option value="">Choose exposure</option>{active.map(t=><option key={t.id} value={t.id}>#{t.id} · {t.source} · {t.kind} · {t.remaining} remaining</option>)}</select></label>}
      {option==="load"&&<label className="st-field">Movement remaining this Round (%)<input name="value" type="number" min="0" max="100" step="any" className="st-control" required/><small>Only for missing weights, unavailable capacity or a partial increment. Review again if the load changes.</small></label>}
      {option==="grappling"&&<label className="st-field">Grappling roll target<input name="value" type="number" step="any" className="st-control" required/></label>}
      {option==="balance"&&<label className="st-field">New balance<input className="st-control" name="value" type="number" step="any" required/></label>}
      {option==="freeze"&&<label><input type="checkbox" name="aware"/> Conscious and aware</label>}
      {option==="recover"&&<><small>Resume the frozen balance. A new Round grants half normal Initiative once.</small>
        <label><input type="checkbox" name="stop"/> Physically able to stop</label></>}
      <Explanation/>
    </Task>}
    {!p.player&&<Action ctx={ctx} label={p.hidden?"Reveal":"Conceal"} order={{op:"reveal",actor:p.id,visible:!!p.hidden}}/>}
  </details>;
}

export function BattlePanel({scope,data,refresh,preview,plan,follow}:{follow:(id:number)=>void;plan:Planner;scope:AtTable;data:Table;refresh:()=>void;preview:boolean}){
  const [opened,open]=useState<boolean>();
  const [focus,inspect]=useState<number>();
  const b=data.battle;
  if(!b)return !preview&&scope.player?<Archive scope={scope}/>:null;
  if(b.kind==="waiting"){
    if(scope.player||preview)return <small>Exploration is on hold. Your place is saved.</small>;
    const id=b.resume;
    return id?<button type="button" className="st-button" onClick={()=>follow(id)}>Return to combat</button>:
      <small>Combat is elsewhere. Check the active Scenes and map focus.</small>;
  }
  const ctx={scope,token:b.token,refresh};
  const p=b.kind==="battle"?(b.participants.find(a=>a.id===focus)??b.participants.find(a=>a.own)??b.participants.find(a=>a.current)??b.participants[0]):undefined;
  const expanded=opened??b.kind==="battle";
  return <>
    {b.kind==="setup"&&!expanded&&!preview&&<Archive scope={scope}/>}
    <button className="st-button" aria-expanded={expanded} onClick={()=>open(!expanded)}>{b.kind==="setup"?"Start a fight":"Combat · Round "+b.round}</button>
    {expanded&&<CardPanel className="tb-panel" aria-label="Combat controls" onKeyDown={e=>{if(e.key==="Escape")open(false);}}>
      <div className="tb-line"><strong>{b.kind==="setup"?"New encounter":b.title}</strong>
        <button className="st-button" onClick={()=>open(false)}>Minimize</button></div>
      {b.kind==="setup"?<Roster data={data} ctx={ctx} setup={b.setup}/>:<>
        <div className="tb-line"><strong>Round {b.round} · Initiative {b.point}</strong>{b.paused&&<b>Paused</b>}
          {b.setup&&<Action ctx={ctx} order={{op:"pause",paused:!b.paused}} label={b.paused?"Resume fight":"Pause fight"}/>}</div>
        <div className="tb-list">{b.participants.map(a=><button className="st-button" key={a.id} onClick={()=>{plan.cancel();inspect(a.id);}} aria-pressed={p?.id===a.id}>
          <span>{a.current?"▶ ":""}{a.name}{a.hidden?" · hidden":""}</span><strong>{a.initiative??a.state}</strong></button>)}</div>
        {!preview&&!b.ended&&b.dice.length>0&&<details><summary>Combat roll visibility</summary>
          <p>The G.O.D. sees every roll. Changes apply to future results in this fight.</p>
          {b.dice.map(d=><Task key={b.token+d.id+"roll"} scope={scope} after={refresh} submit="Save roll visibility"
            disabled={!b.setup&&!!d.enforced} action={f=>({kind:"battle",token:b.token,order:{op:"rollAudience",actor:d.id,
              mode:f.get("mode"),people:f.get("mode")==="selected"?f.getAll("reader").map(Number):[]}})}>
            <label className="st-field">{d.name}
              {b.setup?<select name="mode" className="st-control" defaultValue={d.enforced??"player-choice"}>
                <option value="player-choice">Player chooses</option><option value="enforce-public">Require public</option><option value="enforce-private">Require private</option>
              </select>:d.enforced?<span>{d.enforced==="enforce-public"?"Public":"Private"} by G.O.D. rule</span>:
              <select name="mode" className="st-control" defaultValue={d.mode}>
                <option value="private">Private</option><option value="public">Public to participating players</option><option value="selected">Selected players below</option>
              </select>}
            </label>
            {!b.setup&&!d.enforced&&b.participants.filter(p=>p.player&&!p.own).map(p=><label key={p.id}>
              <input type="checkbox" name="reader" value={p.id} defaultChecked={d.selected.includes(p.id)}/> {p.name}
            </label>)}
          </Task>)}
        </details>}
        {!preview&&!b.ended&&<Automation table={b} refresh={refresh} scope={scope}/>}
        {!preview&&!b.paused&&b.responses.map(r=><Response key={b.token+r.id} table={b} request={r} scope={scope} refresh={refresh}/>)}
        {b.setup&&!b.paused&&<CostDecisions scope={scope} table={b} refresh={refresh}/>}
        {b.setup&&!b.paused&&<Distances scope={scope} table={b} refresh={refresh}/>}
        {b.setup&&!b.paused&&<Outcomes scope={scope} table={b} refresh={refresh}/>}
        {p&&<fieldset disabled={preview||b.paused} key={p.id}><Inspect plan={plan} ctx={ctx} p={p} b={b}/></fieldset>}
        {b.setup&&!b.paused&&<>
          {b.rulings?.map(r=><Task key={r.work} scope={scope} submit="Record outcome" after={refresh}
            action={f=>command(ctx.token,{op:"grip",work:r.work,success:value(f,"outcome")==="yes",reason:value(f,"reason")})}>
            <strong>{r.action} · {b.participants.find(p=>p.id===r.by)?.name} against {b.participants.find(p=>p.id===r.against)?.name}</strong>
            <p>{r.reason}</p><label className="st-field">Outcome<select aria-label="Outcome" className="st-control" name="outcome" required defaultValue="">
              <option value="">Choose the result</option><option value="yes">Succeeded</option><option value="no">Failed</option></select></label>
            <Explanation/></Task>)}
          {b.locked&&<details><summary>Reopen simultaneous choices</summary>
            <Task scope={scope} submit="Reopen choices" after={refresh} action={f=>command(ctx.token,{op:"reset",reason:value(f,"reason")})}>
              <p>Discard the sealed choices without revealing or spending them.</p><Explanation/></Task></details>}
          {b.conflict&&<Task scope={scope} submit="Resolve tie" after={refresh} action={f=>command(ctx.token,{op:"award",actor:number(f,"actor"),reason:value(f,"reason")})}>
            <label className="st-field">Tied claim · who takes the square?<select name="actor" className="st-control" required defaultValue="">
              <option value="">Choose a participant</option>
              {b.participants.filter(a=>b.conflict?.includes(a.id)).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            <Explanation/></Task>}
          {!b.ended&&<><div className="tb-line">
            <Action ctx={ctx} label="Advance Initiative" order={{op:"step"}} disabled={b.next!=="Advance"}/>
            <Action ctx={ctx} label="Next Round" order={{op:"round"}} disabled={b.next!=="Round"}/></div>
            <details><summary>Quick Add participant</summary><Roster data={data} setup={b.setup} b={b} ctx={ctx}/></details></>}
          {b.ended&&b.next==="Choose"&&<p>Resolve outstanding actions before returning to exploration.</p>}
          {b.ended&&b.next==="Advance"&&<Action ctx={ctx} label="Advance continued actions" order={{op:"step"}}/>}
          {b.ended&&b.next==="Reconcile"&&<Rewards settings={b.automation!.settings} scope={scope} token={b.token} key={b.token} refresh={refresh}/>}
          <details key={b.ended?"reconcile":"finish"}><summary>{b.ended?"Reconcile and return to exploration":"End encounter"}</summary>
            <Task scope={scope} disabled={b.ended&&b.next!=="Reconcile"} after={()=>{if(b.ended)open(false);refresh();}} submit={b.ended?"Resume exploration":"End combat"}
              action={f=>command(b.token,{op:b.ended?"reconcile":"finish",reason:value(f,"reason")})}>
              <p>{b.ended?"Finish any awards first. Resume everyone together, keeping positions, items and injuries.":"Stop new actions. Review unfinished actions, rewards and loot before returning to exploration."}</p>
              <Explanation/></Task></details>
        </>}
        <details><summary>Play by play</summary><History events={b.events}/></details>
      </>}
    </CardPanel>}
  </>;
}
