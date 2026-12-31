"use client";
import {Sources,skillSource} from "@/features/tabletop-environment/discovery";
import {Hazards,Risks} from "@/features/tabletop-environment/hazard-controls";
import {Discoveries} from "@/features/tabletop-environment/discovery";
import {useRouter} from "next/navigation";
import {useState,type ReactNode} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {Point,Selection} from "@/features/tabletop-map/model";
import type {Activity} from "./projection";
import {objectTypes,type Target} from "./model";
import "./interaction.css";

type Props={activity:Activity;scope:AtTable;refresh:()=>void;disabled:boolean;stopped?:boolean;party?:{id:number;name:string;npc:boolean}[];
  selection?:Selection;point?:Point;step?:number;select:(id:string)=>void;selected:string};
type Manager=NonNullable<Activity["manager"]>;
type Context=Pick<Props,"scope"|"refresh"|"disabled">;
const titles={person:"NPC",ground:"Loot",search:"Searchable place",entrance:"Linked entrance",object:"Usable object"};
function Action({ctx,submit,command,children,after,guard=false,reset=false}:{ctx:Context;submit:string;children?:ReactNode;after?:()=>void;guard?:boolean;reset?:boolean;
  command:object|((f:FormData)=>object)}){
  return <Task scope={ctx.scope} submit={submit} disabled={ctx.disabled} guard={guard} reset={reset}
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
  const [from,source]=useState("");
  const ref=m.people.records.find(i=>"c"+i.id===from);
  const contact=m.people.contacts.find(i=>"w"+i.id===from);
  const script=ref?.script,person=t?.person??script?.person;
  const point=p.point??t?.where;
  const npc=type==="person";
  const exit=type==="entrance",door=type==="door",box=["chest","container","ground"].includes(type)||npc&&!!t?.person?.npc;
  const linked=m.edges.filter(e=>point&&e.x===point.x&&e.y===point.y);
  function command(f:FormData){
    const text=(key:string)=>String(f.get(key)??"");
    const portrayal=npc?{npc:ref?.id??person?.npc,contact:contact?.id??person?.contact,look:text("look")||undefined,
      role:text("role"),relationships:text("relationships"),handout:Number(text("handout"))||undefined,
      choices:[0,1,2,3,4].map(i=>({prompt:text("prompt"+i),answer:text("answer"+i)})).filter(o=>o.prompt||o.answer)}:undefined;
    return {op:"configure",person:portrayal,prior:t&&{id:t.id,version:t.version},type,name:text("title")||(npc?"Stranger":label(type)),
      where:p.selection&&point?{...p.selection,x:Number(text("x")||point.x),y:Number(text("y")||point.y)}:undefined,
      description:text("description"),contents:text("contents"),notes:text("notes"),visibility:text("visibility"),
      readers:f.getAll("characters").map(Number),control:text("control"),width:Number(f.get("width")||1),height:Number(f.get("height")||1),
      edge:text("link")||undefined,automatic:f.has("automatic"),key:Number(f.get("key"))||undefined,
      locked:f.has("locked"),open:f.has("open"),deposit:f.has("deposit"),take:f.has("take"),discoverAt:text("discoverAt")||undefined};
  }
  return <>
    {t?.person&&<>
      {t.talks?.map(s=>{
        const listener=p.party?.find(m=>m.id===s.actor.id);if(!listener)return null;
        const cmd={op:"speak",id:t.id,version:t.version,listener:s.actor.id};
        return <section key={listener.id}><strong>{listener.name} · private conversation</strong>
          {s.last&&<p>{s.last}</p>}{s.reply&&<small>{t.name} · {s.reply}</small>}
          <Action ctx={p} reset submit={"Speak as "+t.name} command={f=>({...cmd,say:f.get("speech"),returnToScript:false})}>
            {field("speech","Reply or leave blank to speak aloud")}
          </Action>
          {s.manual&&<Action ctx={p} submit="Return to prepared dialogue" command={{...cmd,say:"",returnToScript:true}}/>}
        </section>;
      })}
      <Merchant p={p} m={m} t={t}/>
      <Exchange ctx={p} m={m} t={t}/>
      {!t.saved&&<Action ctx={p} submit="Save NPC to Prep" command={{op:"keep",id:t.id,version:t.version}}/>}
      {t.person.npc&&<a className="st-button" target="_blank" rel="noopener" href={`/worlds/npcs?campaign=${p.scope.campaign}&npc=${t.person.npc}`}>Edit Campaign NPC ↗</a>}
    </>}
    <Action ctx={p} submit={t?"Save changes":"Add to Scene"} command={command} after={()=>p.select("")} guard>
      <h3>{t?"Edit "+t.name:"Quick Add"}{point?" · "+point.x+", "+point.y:""}</h3>
      {!t&&p.selection&&<label className="st-field">Add a<select name="type" className="st-control" value={type} onChange={e=>choose(e.target.value as typeof type)}>
        {objectTypes.filter(k=>k!=="entrance"||linked.length).map(k=><option key={k} value={k}>{label(k)}</option>)}
      </select></label>}
      {npc&&!t&&<label className="st-field">Introduce<select name="source" className="st-control" value={from} onChange={e=>source(e.target.value)}>
        <option value="">Someone new · this Scene only</option>
        <optgroup label="Campaign and Preparation">{m.people.records.map(n=><option key={n.id} value={"c"+n.id}>
          {n.name}{n.prepared?" · prepared":""}{n.script?" · saved dialogue":""}</option>)}</optgroup>
        {!!m.people.contacts.length&&<optgroup label="From this World map">{m.people.contacts.map(n=><option key={n.id} value={"w"+n.id}>{n.name} · {n.place}</option>)}</optgroup>}
      </select></label>}
      <div className="tt-fields" key={from}>
      {field("title","Name",t?.name??ref?.name??contact?.name,100)}
      {npc&&<>
        {field("role","Role",person?.role??ref?.role??contact?.role,80)}
        <label className="st-field">Appearance<select name="look" className="st-control" defaultValue={person?.look}>
          <option value="">Initial only</option>
          {m.people.looks.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
        </select></label>
        {point&&<div className="tt-pair">{(["x","y"] as const).map(key=><label className="st-field" key={key}>Map {key.toUpperCase()}
          <input className="st-control" type="number" min={0} name={key} defaultValue={point[key]} required/></label>)}</div>}
      </>}
      {exit&&<><label className="st-field">Atlas entrance<select className="st-control" required name="link" defaultValue={t?.edge}>
        {linked.map(e=><option value={e.id} key={e.id}>{e.label}</option>)}</select></label>
        {check("automatic","Enter when stepping here",t?.automatic)}</>}
      {field("description","When examined",t?.description??script?.description)}
      {field("contents",npc?"Opening line (optional)":["book","letter","sign"].includes(type)?"Text to read":"What they find",t?.contents??script?.contents)}
      {npc&&<details><summary>Dialogue and relationships</summary>
        {field("relationships","Private relationships",person?.relationships)}
        <label className="st-field">Related handout<select className="st-control" name="handout" defaultValue={person?.handout}>
          <option value="">None</option>
          {m.people.handouts.map(h=><option key={h.id} value={h.id}>{h.title}</option>)}
        </select></label><small>Share the handout with its audience in Handouts. Only those readers will see the link.</small>
        {[0,1,2,3,4].map(i=><details key={i}><summary>Choice {i+1}</summary>
          {field("prompt"+i,"Player question",person?.choices[i]?.prompt,120)}
          {field("answer"+i,"NPC answer",person?.choices[i]?.answer)}
        </details>)}
      </details>}</div>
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
      {(door||exit||box&&!npc)&&<>{check("locked","Locked",t?.locked)}
        <label className="st-field">Key<select className="st-control" name="key" defaultValue={t?.key}>
          <option value="">G.O.D. unlocks</option>
          {m.catalog.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
        </select></label></>}
      {(door||["chest","container","lever","switch"].includes(type))&&check("open",["lever","switch"].includes(type)?"Active":"Open",t?.open)}
      {box&&<>{check("take","Allow pickup",t?.take??!npc)}{check("deposit","Allow deposits",t?.deposit??!npc)}
        {t?.lots.map(l=><small key={l.id}>{l.quantity} × {l.label}</small>)}</>}
      <details><summary>Size, control and private notes</summary>
        {!exit&&<div className="tt-pair">{(["width","height"] as const).map(k=><label key={k} className="st-field">{k==="width"?"Width":"Height"}
          <input className="st-control" name={k} type="number" min="1" max="12" defaultValue={t?.[k]??1}/></label>)}</div>}
        <label className="st-field">Interaction control<select className="st-control" name="control" defaultValue={t?.control}>
          <option value="default">Use Session setting</option><option value="review">Assisted</option><option value="manual">Manual</option><option value="automatic">Automatic</option>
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
    {r.manual?<p>Resolve verbally and use Send ruling to record it.</p>:<Action ctx={p} submit="Approve" command={{op:"rule",request:r.id,result:"allow",note:""}}/>}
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
      <Action ctx={{...p,disabled:false}} submit="Send ruling" command={f=>({op:"rule",request:r.id,result:f.get("result"),note:f.get("note")})}>
        <select className="st-control" aria-label="Decision" name="result"><option value="deny">Deny</option><option value="manual">Resolve verbally</option></select>
        {field("note","Message for this Player")}
      </Action>
    </details></section>)}</>;
}
function Amount({max}:{max:number}){
  return <label className="st-field">Quantity<input name="quantity" className="st-control" type="number" min="1" max={Math.min(max,1000)} defaultValue="1" required/></label>;
}
function Decisions({p,m}:{p:Props;m:Manager}){
  return <>{m.events.map((event,index)=>{
    const h=event.source;
    const canApply=event.trigger==="entry"||event.trigger==="activate";
    const participant=p.party?.find(member=>member.id===event.actor.id)?.name??"Participant "+event.actor.id;
    return <section className="stt-entry stt-flow" key={event.id}>
      <strong>{index+1}. {participant} · {h?.name??"Review event"}</strong>
      <small>{event.trigger==="applied"?"Stopped · effect already applied":event.trigger==="warning"?"Before entering":event.trigger==="activate"?"Activation requested":"Entered"} · {event.at.x}, {event.at.y} · {h?.kind}</small>
      <p>{h?.reason}</p>
      <small>{h?.damage?h.damage+" final damage":"Narrate the consequence"}{event.roll?" · Private roll "+event.roll:""}{event.batch?" · Check requested":""}</small>
      <p>Use Campaign Chat to narrate or invite a reaction. Review rolls in Called Checks.</p>
      <Task scope={p.scope} guard={false} after={p.refresh} submit="Record decision" action={f=>({kind:"hazard",order:{
        op:"adjudicate",event:event.id,choice:f.get("choice"),reason:f.get("reason"),damage:Number(f.get("damage"))||undefined
      }})}>
        <label className="st-field">Decision<select className="st-control" name="choice">
          {canApply?<option value="resolve">Apply prepared effect and release</option>:<option value="resume">Release the hold</option>}
          <option value="reaction">Invite a reaction in chat</option>
          <option value="reveal">Reveal to this Character</option>
          {canApply&&<option value="modify">Change final damage or narrate</option>}
          {canApply&&<option value="resume">Allow continuation without effect</option>}
          <option value="cancel">Cancel the route</option>
          <option value="dismiss">Dismiss</option>
        </select></label>
        <label className="st-field">Ruling or message · shared only on Reveal or Invite<input name="reason" className="st-control" maxLength={500} required/></label>
        {canApply&&<label className="st-field">Changed damage after defenses (optional)<input className="st-control" name="damage" type="number" min={0}/></label>}
      </Task>
      {!event.batch&&<details><summary>Request a private roll</summary>
        <Task scope={p.scope} after={p.refresh} submit="Request check" action={f=>({kind:"hazard",order:{op:"adjudicate",event:event.id,choice:"roll",check:skillSource(f),reason:f.get("purpose")}})}>
          <Sources scope={p.scope}/>{field("purpose","Player-safe purpose","Check your surroundings",500)}
        </Task>
      </details>}
    </section>;
  })}</>;
}

function Search({p,target}:{p:Props;target?:string}){
  const [kind,set]=useState("tile");
  const position={pin:p.selection?.pin??0,step:p.step??0};
  if(!p.selection)return null;
  if(target)return <Action ctx={p} submit="Check for traps" command={{op:"discovery",order:{act:"search",...position,target}}}/>;
  return <details><summary>Search for traps or proceed cautiously</summary>
    <Action ctx={p} submit="Search before moving" command={f=>{
      const at=(prefix:string)=>({x:Number(f.get(prefix+"x")),y:Number(f.get(prefix+"y"))});
      const from=at("a");
      return {op:"discovery",order:{act:"search",...position,...(kind==="path"?{ahead:from}:{area:{from,to:kind==="tile"?from:at("b")}})}};
    }}>
      <label className="st-field">Search<select className="st-control" value={kind} onChange={event=>set(event.target.value)}>
        <option value="tile">One square</option><option value="area">Visible area</option><option value="path">Path ahead</option>
      </select></label>
      {(kind==="area"?["a","b"]:["a"]).map(k=><div key={k} className="tt-pair">{["x","y"].map(axis=><label className="st-field" key={axis}>
        {kind==="area"?(k==="a"?"Top left ":"Bottom right "):"Target "}{axis}<input name={k+axis} type="number" required min={0} className="st-control"/>
      </label>)}</div>)}
      <small>Check visible squares first. Move separately when ready. No finding guarantees safety.</small>
    </Action>
  </details>;
}

function Player({p}:{p:Props}){
  const router=useRouter();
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
    {!t&&<><Action ctx={ctx} submit="Search the area" command={{op:"discovery",order:{act:"search",...position}}}/>
      <Search p={ctx}/>
      <Risks {...ctx} step={p.step} selection={p.selection} risks={p.activity.risks}/>
      {p.activity.clues.map((clue,i)=><p key={i}>Discovery · {clue}</p>)}</>}
    {p.activity.reply&&<p role="status">{p.activity.reply}</p>}
    {pending&&<small>{pending.action} · {pending.check?"Check requested":"Awaiting a ruling"}</small>}
    {!t?markers.filter(o=>o.near).map(o=><button key={o.id} className="st-button" onClick={()=>p.select(o.id)}>{o.name}</button>):
      <><h3>{t.name} {t.state&&"· "+t.state}</h3>
        <Search p={ctx} target={t.id}/>
        {t.role&&<small>{t.role}</small>}
        {t.talk&&<>
          <p>Private conversation · {t.talk.manual?"The G.O.D. is speaking":"Speak aloud or write a reply"}</p>
          {t.talk.last&&<small>You · {t.talk.last}</small>}
          {t.talk.reply&&<p>{t.name} · {t.talk.reply}</p>}
          {t.talk.handout&&<small>Shared in Handouts · {t.talk.handout}</small>}
          {t.talk.choices.map((choice,i)=><Action key={i} ctx={ctx} submit={choice} command={{...act,action:"Talk",answer:i}}/>)}
          <Action ctx={ctx} reset submit="Send privately" command={f=>({...act,action:"Talk",say:f.get("speech")})}>
            {field("speech","Reply")}
          </Action>
        </>}
        {!t.near&&<p>Move closer to interact.</p>}
        {t.description&&<p>{t.description}</p>}{t.contents&&<p>{t.contents}</p>}
        <div className="tt-verbs">{t.actions.filter(k=>!["Place","Take"].includes(k)&&!(k==="Talk"&&t.talk)).map(action=>
          <Action key={action} ctx={ctx} submit={ask+action} after={action==="Trade"?()=>{p.select("");router.refresh();}:undefined} command={{...act,action}}/>)}</div>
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
      <Decisions p={p} m={m}/>
      <details><summary>Interaction settings · {m.control.mode==="review"?"Assisted":m.control.mode}</summary>
        <Action ctx={p} submit="Save interaction settings" command={f=>({op:"mode",mode:f.get("mode"),campaign:f.has("campaign"),passive:f.has("passive"),expected:m.control.version,policy:m.control.policy})}>
          <label className="st-field">Handle important actions<select className="st-control" name="mode" defaultValue={m.control.mode}>
            <option value="review">Assisted · pause for my decision</option>
            <option value="automatic">Automatic · use configured rules</option>
            <option value="manual">Manual · I narrate outcomes</option>
          </select></label>
          <label><input type="checkbox" name="passive" defaultChecked={m.control.passive}/> Check for danger before entry</label>
          <label><input type="checkbox" name="campaign"/> Make this the Campaign default</label>
        </Action>
      </details>
      <Requests p={p} m={m}/>
      <Discoveries {...p}/>
      <Hazards {...p} disabled={p.stopped??p.disabled} items={m.catalog} hazards={p.activity.hazards??[]}/>
      <button className="st-button is-primary" onClick={()=>p.select("add")}>Quick Add</button>
      {m.targets.map(o=><button key={o.id} className="st-button" onClick={()=>p.select(o.id)}>{o.name} · {label(o.type)}{o.talks?.length?" · speaking":""}</button>)}
    </>:<Player key={p.selected} p={p}/>}
  </aside>;
}
export function interactionLabel(a:Activity){
  const count=a.manager?a.manager.events.length+a.manager.requests.length:0;
  return a.manager?({review:"Assisted",manual:"Manual",automatic:"Automatic"}[a.manager.control.mode])+" · "+count+(count===1?" request":" requests"):
    a.pending?"Waiting · "+a.pending.action:"Nearby · "+(a.markers.filter(t=>t.near).length+a.risks.length)+" (E)";
}

function Exchange({ctx,m,t}:{ctx:Props;m:Manager;t:Target}){
  const [index,choose]=useState("");
  const inventory=m.targets.find(o=>o.id===t.id)?.inventory;
  if(!inventory)return null;
  const row=inventory.choices.find(i=>i.item+"/"+i.instance===index);
  const who={id:t.id,version:t.version};
  return <details><summary>Give and receive items</summary>
    {t.take&&<Action ctx={{...ctx,disabled:ctx.disabled||!row}} submit="Offer for pickup"
      command={f=>({...who,op:"offer",cargo:{inventory:inventory.version,item:row?.item,instance:row?.instance,amount:Number(f.get("quantity"))}})}>
      <label className="st-field">Offer from inventory<select className="st-control" value={index} onChange={e=>choose(e.target.value)}>
        <option value="">Choose an inactive item</option>
        {inventory.choices.map(i=><option value={i.item+"/"+i.instance} key={i.item+"/"+i.instance}>{i.label} × {i.quantity}</option>)}
      </select></label>
      {row&&<Amount max={row.quantity}/>}
    </Action>}
    {t.lots.map(l=><Action key={l.id} ctx={ctx} submit={"Receive as "+t.name}
      command={f=>({...who,op:"receive",inventory:inventory.version,lot:l.id,amount:Number(f.get("quantity"))})}>
      <span>{l.label} × {l.quantity}</span><Amount max={l.quantity}/>
    </Action>)}
  </details>;
}

function Merchant({p,m,t}:{p:Props;m:Manager;t:Target}){
  const who={id:t.id,version:t.version};
  const source=m.markets.find(s=>s.id===t.merchant?.id);
  if(!source)return <details><summary>Make a merchant</summary>
    <Action ctx={p} submit="Attach shop" command={f=>({...who,op:"merchant",shop:Number(f.get("shop"))||undefined,name:f.get("name")})}>
      <label className="st-field">Shop<select name="shop" className="st-control">
        <option value="">New for this Session</option>{m.markets.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>
      {field("name","New shop name",t.name,100)}
      <small>A new shop starts closed and empty. It will be archived at Session close unless you keep it.</small>
    </Action>
  </details>;
  const listed=new Set(source.stock.map(o=>o.item));
  const changes=(row?:typeof source.stock[number])=>{
    const money=(form:FormData,k:string)=>form.get(k)===""?null:Number(form.get(k));
    return <Action key={row?row.id+"-"+row.version:"new"} ctx={p} reset={!row} guard submit={row?"Apply adjustment":"Add item"}
      command={f=>({...who,op:"stock",item:row?.item??Number(f.get("item")),offering:row?.id,expected:row?.version??0,
        sell:money(f,"sell"),buy:money(f,"buy"),count:money(f,"count"),enabled:f.has("enabled"),reason:f.get("reason")})}>
      {!row&&<label className="st-field">Campaign item<select className="st-control" name="item" required defaultValue="">
        <option value="">Choose merchandise</option>{m.catalog.filter(i=>!listed.has(i.id)).map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
      </select></label>}
      {row&&<small>Base price · {row.price??"Not set"} credits</small>}
      <label className="st-field">Quantity available<input type="number" className="st-control" min="0" name="count"
        defaultValue={row?row.count??"":1}/></label>
      <small>Blank quantity allows unlimited purchases. Zero holds the listing out of stock.</small>
      <div className="tt-pair">{(["sell","buy"] as const).map(k=><label key={k} className="st-field">{k==="sell"?"Shop sells for":"Shop pays"}
        <input className="st-control" name={k} type="number" step="any" min={0} defaultValue={row?.[k]??""}/></label>)}</div>
      <small>Credits per item. Blank uses the catalog price. Zero is free.</small>
      {check("enabled","Available for trade",row?.enabled??true)}
      {field("reason","Reason for the record",row?"Quantity or price adjustment":"Stocked during play")}
    </Action>;
  };
  return <details><summary>{source.name} · {source.open?"Open":"Closed"} · {source.balance} credits</summary>
    <Action key={source.id+"-"+source.version} ctx={p} guard submit="Update shop"
      command={f=>({...who,op:"storefront",expected:source.version,review:f.has("review"),open:f.has("open"),retain:f.has("retain"),reason:f.get("reason")})}>
      {check("open","Open for trade",source.open)}
      {check("review","Approve each purchase",source.review)}
      {t.merchant?.temporary&&check("retain","Keep shop in the Campaign after this Session")}
      <small>Closing ends current visits and cancels pending requests. Shop settings and stock apply across the Campaign.</small>
      {field("reason","Reason for the record","Storefront change")}
    </Action>
    {source.stock.map(o=><details key={o.id}><summary>{o.name} · {o.enabled?o.count??"Unlimited":"Unavailable"}</summary>{changes(o)}</details>)}
    <details><summary>Add merchandise</summary>{changes()}
    </details>
    <small>Use Shops &amp; Loot to review requests, negotiate terms and check receipts.</small>
  </details>;
}
