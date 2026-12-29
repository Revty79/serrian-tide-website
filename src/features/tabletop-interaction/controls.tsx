"use client";
import {useState,type ReactNode} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {Point,Selection} from "@/features/tabletop-map/model";
import type {Activity} from "./projection";
import {objectTypes,type Target} from "./model";
import "./interaction.css";

type Props={activity:Activity;scope:AtTable;refresh:()=>void;disabled:boolean;party?:{id:number;name:string;npc:boolean}[];
  selection?:Selection;point?:Point;step?:number;select:(id:string)=>void;selected:string};
type Manager=NonNullable<Activity["manager"]>;
type Context=Pick<Props,"scope"|"refresh"|"disabled">;
const titles={person:"NPC",ground:"Loot",search:"Searchable place",entrance:"Linked entrance",object:"Usable object"};
function Action({ctx,submit,command,children,after,guard=false}:{ctx:Context;submit:string;children?:ReactNode;after?:()=>void;guard?:boolean;
  command:object|((f:FormData)=>object)}){
  return <Task scope={ctx.scope} submit={submit} disabled={ctx.disabled} guard={guard}
    action={form=>({kind:"interact",operation:typeof command==="function"?command(form):command})}
    after={()=>{ctx.refresh();after?.();}}>{children}</Task>;
}
function label(type:Target["type"]){
  return type in titles?titles[type as keyof typeof titles]:type[0].toUpperCase()+type.slice(1);
}
const field=(key:string,title:string,value?:string,max=1000)=><label className="st-field">{title}
  <input className="st-control" name={key} maxLength={max} defaultValue={value}/></label>;
const check=(key:string,title:string,value?:boolean)=><label><input type="checkbox" name={key} defaultChecked={value}/> {title}</label>;
function Edit({ctx:p,m,t}:{ctx:Props;m:Manager;t?:Target}){
  const [type,choose]=useState<Target["type"]>(t?.type??(p.point?"sign":"person"));
  const point=p.point??t?.where;
  const exit=type==="entrance",door=type==="door",box=["chest","container","ground"].includes(type);
  const linked=m.edges.filter(e=>point&&e.x===point.x&&e.y===point.y);
  function command(f:FormData){
    const text=(key:string)=>String(f.get(key)??"");
    return {op:"configure",prior:t&&{id:t.id,version:t.version},type,name:text("title")||label(type),
      where:p.selection&&point?{...p.selection,x:point.x,y:point.y}:undefined,
      description:text("description"),contents:text("contents"),notes:text("notes"),visibility:text("visibility"),
      readers:f.getAll("characters").map(Number),control:text("control"),width:Number(f.get("width")||1),height:Number(f.get("height")||1),
      edge:text("link")||undefined,automatic:f.has("automatic"),key:Number(f.get("key"))||undefined,
      locked:f.has("locked"),open:f.has("open"),deposit:f.has("deposit"),take:f.has("take"),discoverAt:text("discoverAt")||undefined};
  }
  return <>
    <Action ctx={p} submit={t?"Save changes":"Add to Scene"} command={command} after={()=>p.select("")} guard>
      <h3>{t?"Edit "+t.name:"Quick Add"}{point?" · "+point.x+", "+point.y:""}</h3>
      {!t&&p.selection&&<label className="st-field">Add a<select className="st-control" value={type} onChange={e=>choose(e.target.value as typeof type)}>
        {objectTypes.filter(k=>k!=="entrance"||linked.length).map(k=><option key={k} value={k}>{label(k)}</option>)}
      </select></label>}
      {field("title","Name",t?.name,100)}
      {exit&&<><label className="st-field">Atlas entrance<select className="st-control" required name="link" defaultValue={t?.edge}>
        {linked.map(e=><option value={e.id} key={e.id}>{e.label}</option>)}</select></label>
        {check("automatic","Enter when stepping here",t?.automatic)}</>}
      {field("description","When examined",t?.description)}
      {field("contents",["book","letter","sign"].includes(type)?"Text to read":"What they find",t?.contents)}
      <label className="st-field">Who can see it?<select className="st-control" name="visibility" defaultValue={t?.visibility}>
        <option value="public">Everyone in sight</option><option value="hidden">Hidden until revealed below</option>
        <option value="discoverable">Discoverable</option><option value="selected">Selected Characters</option>
        <option value="private">G.O.D. only</option></select></label>
      <details><summary>Reveal to Characters or link a search</summary>
        {p.party?.filter(a=>!a.npc).map(a=><label key={a.id}><input type="checkbox" value={a.id} name="characters"
          defaultChecked={t?.readers.some(w=>w.id===a.id)}/> {a.name}</label>)}
        <label className="st-field">Discoverable by searching<select className="st-control" name="discoverAt" defaultValue={t?.discoverAt}>
          <option value="">G.O.D. ruling only</option>
          {m.targets.filter(o=>o.id!==t?.id&&["furniture","search","container","chest"].includes(o.type)).map(o=>
            <option key={o.id} value={o.id}>{o.name}</option>)}
        </select></label>
      </details>
      {(door||exit||box)&&<>{check("locked","Locked",t?.locked)}
        <label className="st-field">Key<select className="st-control" name="key" defaultValue={t?.key}>
          <option value="">G.O.D. unlocks</option>
          {m.catalog.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
        </select></label></>}
      {(door||["chest","container","lever","switch"].includes(type))&&check("open",["lever","switch"].includes(type)?"Active":"Open",t?.open)}
      {box&&<>{check("take","Allow pickup",t?.take??true)}{check("deposit","Allow deposits",t?.deposit??true)}
        {t?.lots.map(l=><small key={l.id}>{l.quantity} × {l.label}</small>)}</>}
      <details><summary>Size, control and private notes</summary>
        {!exit&&<div className="tt-pair">{(["width","height"] as const).map(k=><label key={k} className="st-field">{k==="width"?"Width":"Height"}
          <input className="st-control" name={k} type="number" min="1" max="12" defaultValue={t?.[k]??1}/></label>)}</div>}
        <label className="st-field">Interaction control<select className="st-control" name="control" defaultValue={t?.control}>
          <option value="default">Use Session setting</option><option value="review">Ask the G.O.D.</option><option value="automatic">Automatic</option>
        </select></label>{field("notes","G.O.D. only",t?.notes)}
      </details>
    </Action>
    {t&&<details><summary>Remove from this Scene</summary>
      <Action ctx={p} submit="Confirm removal" command={{op:"remove",id:t.id,version:t.version}} after={()=>p.select("")}/>
    </details>}
  </>;
}
function Requests({p,m}:{p:Props;m:Manager}){
  return <>{m.requests.map(r=><section key={r.id}>
    <h3>{p.party?.find(a=>a.id===r.character)?.name??"Former participant"} · {r.action} {r.amount} {r.name}</h3>
    <Action ctx={p} submit="Approve" command={{op:"rule",request:r.id,result:"allow",note:""}}/>
    {!r.check?<details><summary>Request a check</summary>
      <Action ctx={p} submit="Request private check" command={f=>{
        const key=String(f.get("path")),path=key.split(":").map(Number);
        return {op:"check",request:r.id,purpose:f.get("purpose"),source:Number.isInteger(path[0])?
          {kind:"skill",endpointSkillId:path.at(-1),rootToEndpointSkillIds:path}:{kind:"attribute",attributeKey:key}};
      }}>
        {field("purpose","Purpose",r.action,500)}
        <select className="st-control" aria-label="Check source" name="path">
          {["STR","DEX","CON","INT","WIS","CHR"].map(k=><option key={k}>{k}</option>)}
          {m.paths.map(path=><option key={path.rootToEndpointSkillIds.join(":")} value={path.rootToEndpointSkillIds.join(":")}>{path.pathLabel}</option>)}
        </select>
      </Action></details>:<p>Review the private result in Checks before deciding.</p>}
    <details><summary>Deny or resolve by hand</summary>
      <Action ctx={p} submit="Send ruling" command={f=>({op:"rule",request:r.id,result:f.get("result"),note:f.get("note")})}>
        <select className="st-control" aria-label="Decision" name="result"><option value="deny">Deny</option><option value="manual">Resolve verbally</option></select>
        {field("note","Message for this Player")}
      </Action>
    </details></section>)}</>;
}
function Amount({max}:{max:number}){
  return <label className="st-field">Quantity<input name="quantity" className="st-control" type="number" min="1" max={Math.min(max,1000)} defaultValue="1" required/></label>;
}
function Player({p}:{p:Props}){
  const {bag,markers,pending}=p.activity;
  const t=markers.find(o=>o.id===p.selected);
  const position={pin:p.selection?.pin??0,step:p.step??0};
  const act={op:"act",id:t?.id,version:t?.version,...position};
  const [choice,choose]=useState("");
  const find=(i:NonNullable<typeof bag>["choices"][number])=>i.item+"/"+i.instance;
  const row=bag?.choices.find(i=>find(i)===choice);
  const ctx={...p,disabled:p.disabled||!!pending};
  const ask=t?.review?"Request ":"";
  return <>
    {p.activity.reply&&<p role="status">{p.activity.reply}</p>}
    {pending&&<small>{pending.action} · {pending.check?"Check requested":"Awaiting a ruling"}</small>}
    {!t?markers.filter(o=>o.near).map(o=><button key={o.id} className="st-button" onClick={()=>p.select(o.id)}>{o.name}</button>):
      <><h3>{t.name} {t.state&&"· "+t.state}</h3>
        {!t.near&&<p>Move closer to interact.</p>}
        {t.description&&<p>{t.description}</p>}{t.contents&&<p>{t.contents}</p>}
        {t.actions.filter(k=>!["Place","Take"].includes(k)).map(action=>
          <Action key={action} ctx={ctx} submit={ask+action} command={{...act,action}}/>)}
        {t.lots.map(l=><Action key={l.id} ctx={ctx} submit={ask+"Take"} command={f=>({...act,action:"Take",amount:Number(f.get("quantity")),lot:l.id,inventory:bag?.version})}>
          <strong>{l.label} × {l.quantity}</strong><Amount max={l.quantity}/>
        </Action>)}
      </>}
    {bag&&(!t||t.actions.includes("Place"))&&<Action ctx={{...ctx,disabled:ctx.disabled||!row}} submit={t?ask+"Place":p.activity.review?"Request drop":"Drop here"}
      command={f=>{
        const cargo={item:row?.item,instance:row?.instance,amount:Number(f.get("quantity")),inventory:bag.version};
        return t?{...act,action:"Place",cargo}:{op:"drop",...position,...cargo};
      }}>
      <label className="st-field">Loose items<select className="st-control" value={choice} onChange={e=>choose(e.target.value)}>
        <option value="">Choose an inactive item</option>
        {bag.choices.map(i=><option key={find(i)} value={find(i)}>{i.label} {i.instance?"#"+i.instance:"× "+i.quantity}</option>)}
      </select></label>{row&&<Amount key={choice} max={row.quantity}/>}
    </Action>}
  </>;
}
export function InteractionPanel(p:Props){
  const m=p.activity.manager,t=m?.targets.find(o=>o.id===p.selected);
  if(!p.selected||!p.scope.player&&!m)return null;
  return <aside aria-label="Scene interactions" className="tt-actions" onKeyDown={e=>{e.stopPropagation();if(e.key==="Escape")p.select("");}}>
    <div className="tt-bar"><strong>{m?"In this Scene":"Nearby"}</strong>
      <button type="button" className="st-button" onClick={()=>p.select("")}>Close panel</button></div>
    {m?t||p.selected==="add"?<Edit key={t?.id??"new"} ctx={p} m={m} t={t}/>:<>
      <Action ctx={p} command={{op:"mode",mode:m.control.mode==="review"?"automatic":"review",expected:m.control.version}}
        submit={m.control.mode==="review"?"Switch to automatic":"Require G.O.D. approval"}/>
      <Requests p={p} m={m}/>
      <button className="st-button is-primary" onClick={()=>p.select("add")}>Quick Add</button>
      {m.targets.map(o=><button key={o.id} className="st-button" onClick={()=>p.select(o.id)}>{o.name} · {label(o.type)}</button>)}
    </>:<Player key={p.selected} p={p}/>}
  </aside>;
}
export function interactionLabel(a:Activity){
  return a.manager?(a.manager.control.mode==="review"?"G.O.D. control":"Automatic")+" · "+a.manager.requests.length+(a.manager.requests.length===1?" request":" requests"):
    a.pending?"Waiting · "+a.pending.action:"Nearby · "+a.markers.filter(t=>t.near).length+" (E)";
}
