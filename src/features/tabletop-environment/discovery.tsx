"use client";
import {useState} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {Activity} from "@/features/tabletop-interaction/projection";
import type {Point,Selection} from "@/features/tabletop-map/model";
import {discoverySkills} from "./skills";

type Props={scope:AtTable;disabled:boolean;refresh:()=>void;selection?:Selection;point?:Point;activity:Activity;
  party?:{id:number;name:string;npc:boolean}[]};
export function skillSource(f:FormData){
  const key=String(f.get("path")),path=key.split(":").map(Number);
  return Number.isInteger(path[0])?{kind:"skill",endpointSkillId:path.at(-1),rootToEndpointSkillIds:path}:{kind:"attribute",attributeKey:key};
}
export function Sources({scope}:{scope:AtTable}){
  const [skills,add]=useState<Awaited<ReturnType<typeof discoverySkills>>>();
  const [error,report]=useState(false);
  return <>
    <label className="st-field">Attribute or Skill
      <select name="path" className="st-control" required defaultValue="">
        <option value="">Choose a source</option>
        {["STR","DEX","CON","INT","WIS","CHR"].map(k=><option key={k}>{k}</option>)}
        {skills?.map(s=><option key={s.path} value={s.path}>{s.label}</option>)}
      </select>
    </label>
    {!skills?<button className="st-button" type="button" onClick={async()=>{
      try{add(await discoverySkills(scope));report(false);}catch{report(true);}
    }}>Load Skills</button>:!skills.length&&<small>No available Skill paths.</small>}
    {error&&<small role="alert">Check access and try again.</small>}
  </>;
}
const command=(order:object)=>({kind:"interact",operation:{op:"discovery",order}});
export function Discoveries({scope,disabled,refresh,selection,point,activity,party}:Props){
  const [trigger,when]=useState("passive"),[policy,how]=useState("rule");
  const [room,hide]=useState(false);
  const m=activity.manager;
  if(!m||scope.player)return null;
  const common={scope,disabled,after:refresh};
  const pos=(f:FormData,key:string)=>({x:Number(f.get(key+"x")),y:Number(f.get(key+"y"))});
  const pair=(key:string,label:string,p?:Point)=><div className="tt-pair">{(["x","y"] as const).map(k=>
    <label key={k} className="st-field">{label} {k}<input className="st-control" type="number" name={key+k} min="0" defaultValue={p?.[k]} required/></label>)}</div>;
  return <details className="tt-discover">
    <summary>Discoveries and sounds</summary>
    {activity.secrets?.map(s=><details key={s.id}>
      <summary>{s.label} · {s.attempts.filter(a=>a.status==="Review").length} to review</summary>
      <small>{s.trigger} · {s.policy} · {s.share?"Share with Scene":"Individual"}</small>
      <p>{s.clue}</p>
      {s.attempts.map(a=><small key={a.actor.id+":"+a.actor.owner}>
        {party?.find(m=>m.id===a.actor.id)?.name??"Former participant"} · {a.status}{a.roll?" · Roll "+a.roll:""}</small>)}
      <Ruling scope={scope} disabled={disabled} refresh={refresh} party={party} id={s.id} version={s.version}/>
    </details>)}
    <details><summary>New discovery</summary>
      <Task {...common} submit="Save discovery" action={f=>command({act:"set",label:f.get("label"),clue:f.get("clue"),trigger,
        policy,share:f.has("share"),target:f.get("target")||undefined,check:policy==="check"?skillSource(f):undefined,
        field:selection&&{...selection,at:pos(f,"a"),radius:Number(f.get("radius"))},
        room:selection&&trigger!=="sound"&&room?{from:pos(f,"b"),to:pos(f,"c")}:undefined})}>
        <>
        <label className="st-field">Private name<input name="label" className="st-control" maxLength={160} required/></label>
        <label className="st-field">Clue to share on success<textarea className="st-control" name="clue" maxLength={500} required/></label>
        <label className="st-field">When to check<select className="st-control" value={trigger} onChange={e=>when(e.target.value)}>
          <option value="passive">On sight</option><option value="search">When someone searches</option><option value="sound">Within hearing</option>
        </select></label>
        {selection?<>{pair("a","Origin",point)}
          <label className="st-field">Range in squares<input className="st-control" type="number" min="0" max="32" name="radius" required/></label>
        </>:<small>Without a map this applies to the Scene.</small>}
        {trigger==="sound"?<small>Only the clue will be shared. Set the audible range after considering obstructions.</small>:<>
          <label className="st-field">Reveal on discovery<select className="st-control" name="target">
            <option value="">Clue only</option>
            {m.targets.filter(t=>t.visibility==="discoverable"&&!t.discoverAt).map(t=><option value={t.id} key={t.id}>{t.name}</option>)}
          </select></label>
          <small>A linked object uses its own position as the origin. Mark it discoverable first.</small>
          {selection&&<><label><input type="checkbox" checked={room} onChange={e=>hide(e.target.checked)}/> Hide a room until found</label>
            {room&&<>{pair("b","Top left")}{pair("c","Bottom right")}</>}</>}
        </>}
        <label className="st-field">Decision<select className="st-control" value={policy} onChange={e=>how(e.target.value)}>
          <option value="rule">Ask me privately</option><option value="check">Secret Called Check</option>
          <option value="grant">Reveal automatically</option>
        </select></label>
        {policy==="check"&&<Sources scope={scope}/>}
        <label><input type="checkbox" name="share"/> Share a success with everyone in this Scene</label>
        <small>Passive and sound checks start immediately. Only the G.O.D. sees attempts. Use a ruling when conditions change.</small>
        </>
      </Task>
    </details>
  </details>;
}
function Ruling({id,version,scope,disabled,refresh,party}:Pick<Props,"scope"|"disabled"|"refresh"|"party">&{id:string;version:number}){
  const [choice,choose]=useState("grant");
  return <Task scope={scope} disabled={disabled} after={refresh} submit="Record decision" action={f=>command({act:"decide",id,version,
    character:Number(f.get("person")),choice,reason:f.get("reason"),check:choice==="roll"?skillSource(f):undefined})}>
    <>
    <label className="st-field">Character<select name="person" className="st-control" required>
      {party?.filter(m=>!m.npc).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
    </select></label>
    <label className="st-field">Ruling<select className="st-control" value={choice} onChange={e=>choose(e.target.value)}>
      <option value="grant">Reveal to this Character</option><option value="miss">Record a miss</option>
      <option value="retry">Allow another attempt</option><option value="roll">Call a secret check now</option>
      <option value="share">Reveal to everyone in the Scene</option><option value="remove">Remove clue and lift room concealment</option>
    </select></label>
    {choice==="roll"&&<Sources scope={scope}/>}
    <label className="st-field">Reason or changed circumstances<input name="reason" className="st-control" required maxLength={160}/></label>
    </>
  </Task>;
}
