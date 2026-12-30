"use client";
import {useEffect,useRef,useState} from "react";
import {useLive} from "@/features/tabletop-multiplayer/connection";
import {actAtTable} from "@/features/tabletop-session/actions";
import {newRequest,Prompt,Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import {reviewNext} from "./actions";
import {functions,keys,levels,type FunctionKey,type Level,type Overrides} from "./policy";
import type {BattleView} from "./read";

type Active=Extract<BattleView,{kind:"battle"}>;
type Props={scope:AtTable;refresh:()=>void;table:Active};
type Suggestion=Extract<Awaited<ReturnType<typeof reviewNext>>,{kind:"ready"}>;
const label={manual:"Manual",assisted:"Assisted",automatic:"Automatic"};
const intent={ask:"Ask each time",hold:"Hold",pass:"Pass",approach:"Step toward nearest opponent",strike:"Strike nearest opponent"};
const defense={ask:"Ask each time",dodge:"Dodge",decline:"No defense"};
const local:FunctionKey[]=["actors","route","target","path","attack","response","defense"];
function overrides(data:FormData){
  return Object.fromEntries(keys.flatMap(k=>data.get(k)?[[k,data.get(k)]]:[]));
}
function Reason(){return <Prompt name="reason" label="Reason" required limit={600}/>;}
function Levels(){return levels.map(k=><option value={k} key={k}>{label[k]}</option>);}
function Exceptions({saved={},personal=false}:{saved?:Overrides;personal?:boolean}){
  return <details><summary>Individual settings · {Object.keys(saved).length} changed</summary>
    {(personal?local:keys).map(key=><label className="st-field" key={key}>{functions[key]}
      <select className="st-control" name={key} defaultValue={saved[key]??""}>
        <option value="">Use {personal?"table":"preset"}</option><Levels/>
      </select></label>)}
    {!personal&&<small>Automatic reward review opens the next recorded source. Automatic loot review lists available containers. Confirm awards and transfers yourself. Missing rules and exceptional effects stop the run.</small>}
  </details>;
}
function Reaction({initial="ask"}:{initial?:string}){
  return <label className="st-field">When attacked<select name="reaction" className="st-control" defaultValue={initial}>
    {Object.entries(defense).map(([value,name])=><option key={value} value={value}>{name}</option>)}
  </select></label>;
}
function Instruction({scope,table,refresh}:Props){
  const [behavior,select]=useState("ask");
  const aimed=behavior==="approach"||behavior==="strike";
  const people=table.participants;
  const control=table.automation!;
  const ids=(data:FormData,key:string)=>data.getAll(key).map(Number);
  return <details><summary>NPC and Creature orders</summary>
    {people.filter(a=>control.actors[a.id]).map(a=>{
      const r=control.actors[a.id];
      return <details key={a.id}><summary>{a.name} · {r.manual?"Manual":intent[r.behavior]}</summary>
        <p>{intent[r.behavior]} · {defense[r.reaction]}</p>
        {!!r.foes.length&&<p>Opponents · {people.filter(p=>r.foes.includes(p.id)).map(p=>p.name).join(", ")}</p>}
        {local.map(k=>r.overrides[k]&&<p key={k}>{functions[k]} · {label[r.overrides[k]]}</p>)}
        <Task key={String(r.manual)} scope={scope} after={refresh} submit={r.manual?"Restore orders":"Take manual control"} action={f=>({
          kind:"battle",token:table.token,order:{op:"take",actors:[a.id],manual:!r.manual,reason:f.get("reason")}
        })}><Reason/></Task>
      </details>;
    })}
    <details><summary>Give new orders</summary>
      <Task scope={scope} after={refresh} submit="Assign orders" action={f=>({kind:"battle",token:table.token,order:{
        op:"assign",actors:ids(f,"members"),behavior,reaction:f.get("reaction"),foes:ids(f,"foes"),reason:f.get("reason"),overrides:overrides(f)
      }})}>
        <fieldset className="tb-roster"><legend>Replace orders for</legend>{people.filter(a=>!a.player).map(a=>
          <label key={a.id}><input type="checkbox" name="members" value={a.id}/> {a.name}</label>)}</fieldset>
        <label className="st-field">At their turn<select className="st-control" value={behavior} onChange={e=>select(e.target.value)}>
          {Object.entries(intent).map(([value,name])=><option key={value} value={value} disabled={!table.feet&&["approach","strike"].includes(value)}>{name}</option>)}
        </select></label>
        {aimed&&<><fieldset className="tb-roster"><legend>Known opponents</legend>{people.map(a=>
          <label key={a.id}><input type="checkbox" name="foes" value={a.id}/> {a.name}</label>)}</fieldset>
          <small>Only visible opponents count. Stop if the next step or melee attack is unavailable.</small></>}
        <Reaction/><Exceptions personal/><Reason/>
      </Task>
    </details>
  </details>;
}

function Progress({scope,table,refresh}:Props){
  const live=useLive();
  const revision=table.automation!.revision;
  const [suggestion,set]=useState<{revision:number;item:Suggestion}>();
  const item=suggestion?.revision===revision?suggestion.item:undefined;
  const [message,report]=useState("");
  const [busy,wait]=useState(false);
  const running=useRef<AbortController|null>(null);
  useEffect(()=>()=>running.current?.abort(),[scope.campaign,scope.scene,scope.session,table.paused]);
  async function run(mode:"review"|"one"|"run"){
    if(running.current)return;
    const controller=new AbortController();
    running.current=controller;
    const active=()=>!controller.signal.aborted;
    wait(true);set(undefined);report("Checking the table…");
    const request={...scope,playRevision:live?.stamp.revision};
    let count=0;
    try{
      do{
        const current=mode==="one"&&item?item:await reviewNext({...request,revision:revision+count});
        if(!active())break;
        if(current.kind==="wait"){report(current.reason);return;}
        if(mode==="review"||mode==="run"&&current.level!=="automatic"){
          set({item:current,revision:revision+count});report("Review before continuing.");return;
        }
        report(current.summary);
        const reply=await actAtTable({...request,request:newRequest(),action:{kind:"battle",token:current.token,
          order:{op:"assist",automatic:mode==="run",fingerprint:current.fingerprint}}});
        if(reply.error){report(reply.message);return;}
        count++;
        refresh();
        if(mode==="one"){report("Applied · "+current.summary);return;}
        await new Promise(resolve=>setTimeout(resolve,800));
      }while(active()&&count<8);
      report((active()?"Reached the limit":"Stopped")+" · "+count+" actions completed.");
    }catch{report("No confirmation. Review the history before continuing.");refresh();}
    finally{running.current=null;wait(false);}
  }
  return <>
    <div className="tb-line">{busy?<button className="st-button" onClick={()=>running.current?.abort()}>Stop after this action</button>:
      <><button className="st-button" onClick={()=>run("review")}>Review next</button>
        <button className="st-button" onClick={()=>run("run")}>Run up to 8</button></>}</div>
    {message&&<p role="status">{message}</p>}
    {item&&<><strong>{item.summary}</strong>
      <button className="st-button" onClick={()=>run("one")}>Approve one action</button>
      <button className="st-button" onClick={()=>{set(undefined);report("Choose an action in the participant list.");}}>Choose manually</button></>}
  </>;
}

export function Automation(props:Props){
  const {table,scope,refresh}=props;
  const control=table.automation;
  const mine=table.standing;
  if(!control){
    const a=table.participants.find(p=>p.own);
    if(!a)return null;
    return <details><summary>My standing orders · {mine?"On":"Off"}</summary>
      <p>For this encounter only. Allow these choices even if you disconnect. Choose “Ask each time” for both to turn off.</p>
      <Task scope={scope} after={refresh} submit="Save my orders" key={JSON.stringify(mine)}
        action={f=>({kind:"battle",token:table.token,order:{op:"standing",actor:a.id,ordinary:f.get("ordinary"),reaction:f.get("reaction")}})}>
        <label className="st-field">On my turn<select name="ordinary" className="st-control" defaultValue={mine?.ordinary??"ask"}>
          <option value="ask">Ask each time</option><option value="hold">Hold</option><option value="pass">Pass</option>
        </select></label><Reaction initial={mine?.reaction}/>
      </Task>
    </details>;
  }
  const settings=control.settings;
  return <details><summary>Automation · {label[settings.preset]}</summary>
    {!table.paused&&<Progress {...props}/>}
    <details><summary>How much should run?</summary>
      <p>Manual waits for you. Assisted offers one action to approve. Automatic runs up to eight actions until someone needs to decide.</p>
      <Task scope={scope} submit="Save settings" after={refresh} key={JSON.stringify(settings)} action={f=>({
        kind:"battle",token:table.token,order:{op:"policy",settings:{preset:f.get("preset") as Level,overrides:overrides(f)},reason:f.get("reason")}
      })}>
        <label className="st-field">Preset<select name="preset" className="st-control" defaultValue={settings.preset}><Levels/></select></label>
        <Exceptions saved={settings.overrides}/><Reason/>
      </Task>
    </details>
    {table.participants.some(p=>!p.player)&&<Instruction {...props}/>}
    {control.permissions.map(p=><p key={p.id}>{table.participants.find(a=>a.id===p.id)?.name} · {intent[p.ordinary]} · {defense[p.reaction]}</p>)}
  </details>;
}
