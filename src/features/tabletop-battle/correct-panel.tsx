"use client";
import {useState} from "react";
import {Prompt,Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import {reviewAction} from "./actions";

type Records=Extract<Awaited<ReturnType<typeof reviewAction>>,{kind:"records"}>;
export function Corrections({scope,actor,refresh,token}:{scope:AtTable;actor:number;refresh:()=>void;token?:string}){
  const [record,set]=useState<Records>();
  const [error,warn]=useState("");
  const [busy,wait]=useState(false);
  const [index,select]=useState("");
  const [amount,change]=useState("");
  const [both,total]=useState(false);
  async function load(){
    warn("");wait(true);
    try{
      const r=await reviewAction({...scope,actor,token,records:true});
      if(r.kind==="records")set(r);
      else warn(r.kind==="error"?r.message:"Check current records and try again.");
    }catch{warn("Reconnect and try again.");}
    finally{wait(false);}
  }
  if(!record)return <><button className="st-button" disabled={busy} onClick={load}>Review saved records</button>
    {error&&<p role="alert">{error}</p>}</>;
  const options=[
    ...record.damage.map(t=>({kind:"damage" as const,label:t.name+" damage · "+t.damage,...t})),
    ...record.mana.map(m=>({kind:"mana" as const,label:m.system+" Mana spent · "+m.manaSpent,...m})),
    {kind:"condition" as const,label:"Add condition"},
    ...record.conditions.map(c=>({kind:"remove" as const,label:"Remove "+c.name+" · "+c.from,...c}))
  ];
  const selected=index?options[+index]:undefined;
  return <div className="tb-inspect">
    <label className="st-field">What needs correcting?
      <select className="st-control" value={index} onChange={e=>{select(e.target.value);change("");total(false);}}>
        <option value="">Choose a record</option>
        {options.map((o,i)=><option key={i} value={i}>{o.label}</option>)}
      </select>
    </label>
    {selected&&<Task key={index} scope={scope} after={refresh} submit="Save correction" action={f=>({
      kind:"battle",token,order:{op:"correct",actor,review:record.review,reason:f.get("reason"),correction:
        selected.kind==="condition"?{kind:selected.kind,name:f.get("name"),description:f.get("description")}:
        selected.kind==="remove"?{kind:selected.kind,id:selected.id}:
        selected.kind==="mana"?{kind:selected.kind,system:selected.system,spent:Number(amount)}:
        {kind:selected.kind,key:selected.key,value:Number(amount),includeTotal:both}}
    })}>
      {selected.kind==="condition"?<>
        <Prompt label="Condition" name="name" required limit={120}/>
        <Prompt label="Description" name="description" required limit={600}/>
        <small>Remains until removed. Use the separate paralysis and incapacity controls to suspend an actor.</small>
      </>:selected.kind==="remove"?<p>End {selected.name} on this Character. {selected.description}</p>:<>
        <label className="st-field">{selected.kind==="damage"?"Correct damage to":"Correct spent Mana to"}
          <input className="st-control" type="number" required min="0" step="any" value={amount} onChange={e=>change(e.target.value)}/></label>
        {selected.kind==="damage"&&selected.key&&<>
          <label><input type="checkbox" checked={both} onChange={e=>total(e.target.checked)}/> Adjust total damage by the same amount</label>
          <p>Total damage · {record.damage[0].damage}{amount&&both?" → "+(record.damage[0].damage+Number(amount)-selected.damage):" (unchanged)"}</p>
        </>}
        {selected.kind==="mana"&&<p>Available Mana · {selected.currentMana}{amount?" → "+Math.max(0,selected.maximumMana-Number(amount)):""}</p>}
      </>}
      <Prompt name="reason" label="Why is this changing?" required limit={600}/>
      <small>Updates the saved Character. The original entry remains in history.</small>
    </Task>}
  </div>;
}
