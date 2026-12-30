"use client";
import {useState} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {BattleView} from "./read";
import type {Selection} from "./model";
import {reviewAction} from "./actions";

type Table=Extract<BattleView,{kind:"battle"}>;
type Result=Awaited<ReturnType<typeof reviewAction>>;
type Stock=Extract<Result,{kind:"gear"}>;
type Controls={scope:AtTable;refresh:()=>void;table:Table};
function Reason(){
  return <label className="st-field">Reason for the record<input className="st-control" required name="reason" maxLength={600}/></label>;
}

export function CostDecisions({table,scope,refresh}:Controls){
  return table.costs?.map(r=><Task scope={scope} after={refresh} key={r.id} submit="Record cost decision"
    action={f=>({kind:"battle",token:table.token,order:{op:"ruleCost",request:r.id,reason:f.get("reason"),cost:f.get("cost")===""?null:Number(f.get("cost"))}})}>
    <strong>{table.participants.find(a=>a.id===r.actor)?.name} · {r.name} · quantity {r.quantity}</strong>
    <label className="st-field">Initiative cost<input className="st-control" name="cost" min={0} step="any" type="number"/></label>
    <small>Enter zero for a free action. Leave empty to decline.</small><Reason/>
  </Task>);
}

export function Gear({scope,table,refresh,actor}:Controls&{actor:Table["participants"][number]}){
  const [stock,set]=useState<Stock>();
  const [key,select]=useState("");
  const [busy,wait]=useState(false);
  const [error,warn]=useState("");
  const [review,show]=useState<{result:Extract<Result,{kind:"review"|"cost"}>;choice:Selection}>();
  const item=stock?.options.find(o=>o.key===key);
  const decision=review?.result.kind==="cost"?table.costs?.find(c=>c.key===(review.result as Extract<Result,{kind:"cost"}>).key):undefined;
  async function inspect(choice?:Selection){
    wait(true);warn("");
    try{
      const data=await reviewAction({...scope,token:table.token,actor:actor.id,gear:true,choice});
      if(data.kind==="error")warn(data.message);
      if(data.kind==="gear")set(data);
      if(choice&&(data.kind==="cost"||data.kind==="review"))show({choice,result:data});
    }catch{warn("Reconnect to review your gear.");}
    finally{wait(false);}
  }
  return <div className="tb-inspect">
    {!stock?<button className="st-button" disabled={busy} onClick={()=>void inspect()}>Handle gear</button>:
      !stock.options.length?<p>No carried items to handle.</p>:review?.result.kind==="review"?
      <Task scope={scope} after={refresh} submit="Confirm handling" disabled={review.result.review.cost>(actor.initiative??0)} action={{kind:"battle",
        token:table.token,order:{op:"choose",actor:actor.id,pick:{source:"authored",use:{...review.choice,review:review.result.review.review}}}}}>
        <strong>{review.result.review.name} · quantity {review.choice.gear?.quantity}</strong>
        <p>{review.result.review.cost} Initiative · {(actor.initiative??0)-review.result.review.cost} left</p>
        {review.result.review.effects.map(e=><span key={e}>{e}</span>)}
      </Task>:review?.result.kind==="cost"?<>
        <strong>{review.result.name} · quantity {review.choice.gear?.quantity}</strong>
        {table.setup?<form onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          void inspect({...review.choice,gear:{...review.choice.gear!,ruling:{cost:Number(f.get("cost")),reason:String(f.get("reason"))}}});
        }}>
          <label className="st-field">Initiative cost<input className="st-control" name="cost" min={0} type="number" step="any" required/></label>
          <Reason/><button className="st-button" disabled={busy}>Review cost</button>
        </form>:decision?<><p>{decision.reason??"Waiting for the G.O.D. to decide."}</p>
          {decision.approved&&<button className="st-button" disabled={busy} onClick={()=>void inspect(review.choice)}>Review approved cost</button>}</>:
          <Task scope={scope} after={refresh} submit="Ask G.O.D. for a cost" action={{kind:"battle",token:table.token,
            order:{op:"askCost",actor:actor.id,selection:review.choice}}}/>}
      </>:<form className="tb-inspect" onSubmit={e=>{
        e.preventDefault();if(!item)return;
        const f=new FormData(e.currentTarget);
        void inspect({key,target:actor.id,gear:{quantity:Number(f.get("quantity")??1),destination:Number(f.get("destination"))||undefined}});
      }}>
        <label className="st-field">Handling action<select className="st-control" required value={key} onChange={e=>{select(e.target.value);warn("");}}>
          <option value="">Choose an item and action</option>
          {stock.options.map(o=><option key={o.key} value={o.key}>{o.name}</option>)}
        </select></label>
        {item&&item.max>1&&<label key={key} className="st-field">{item.fill?"Rounds":"Quantity"}<input name="quantity" required defaultValue={1}
          className="st-control" type="number" min={1} max={item.max}/></label>}
        {item?.stow&&<label className="st-field">Put in<select className="st-control" name="destination" required>
          {stock.containers.filter(c=>c.id!==item.instanceId).map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
        </select></label>}
        {item?.unavailable&&<small>Set the preparation cost in Heavens before using this item.</small>}
        <button className="st-button" disabled={busy||!item||item.unavailable}>Review handling</button>
      </form>}
    {error&&<small role="alert">{error}</small>}
    {stock&&<button className="st-button" disabled={busy} onClick={()=>{show(undefined);warn("");set(undefined);select("");}}>Cancel handling</button>}
  </div>;
}
