"use client";
import {useState} from "react";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import {reviewAction} from "./actions";

type Rules=Extract<Awaited<ReturnType<typeof reviewAction>>,{kind:"rulings"}>;
export function SourceRules({scope,refresh,actor,token}:{scope:AtTable;refresh:()=>void;actor:number;token?:string}){
  const [rules,set]=useState<Rules>();
  const [error,warn]=useState("");
  const [key,choose]=useState("");
  const [roll,select]=useState("");
  const [busy,wait]=useState(false);
  const option=rules?.options.find(r=>r.key===key);
  const {existing,check}=option?.missing??{};
  const method=existing??(check==="automatic"?"automatic":check==="opposed"?"target":roll);
  async function load(){
    warn("");wait(true);
    try{
      const r=await reviewAction({...scope,actor,token,rulings:true});
      if(r.kind==="rulings")set(r);
      else warn("Finish outstanding choices before reviewing sources.");
    }catch{warn("Reconnect and try again.");}
    finally{wait(false);}
  }
  return <div className="tb-inspect">
    {error&&<p role="alert">{error}</p>}
    {!rules?<button type="button" disabled={busy} className="st-button" onClick={()=>void load()}>Check equipment and abilities</button>:
      !rules.options.length?<p>No missing costs or checks here.</p>:<>
        <label className="st-field">What needs a ruling?
          <select className="st-control" value={key} onChange={e=>{choose(e.target.value);select("");}}>
            <option value="">Choose an action</option>
            {rules.options.map(r=><option key={r.key} value={r.key}>{r.name}</option>)}
          </select>
        </label>
        {option&&<Task key={option.key} scope={scope} after={refresh} submit="Record ruling" action={f=>({kind:"battle",token,
          order:{actor,op:"sourceRule",foe:f.has("foe")?Number(f.get("foe")):undefined,method,key,reason:f.get("reason"),usable:f.has("usable"),cost:f.has("cost")?Number(f.get("cost")):undefined,
            target:method==="target"?option.target??Number(f.get("target")):undefined}})}>
          <small>This applies to future uses in this encounter. It won’t take an action.</small>
          {option.missing.cost&&<label className="st-field">Missing Initiative cost<input className="st-control" name="cost" type="number" min="0" step="any" required/></label>}
          {existing?<p>Current check · {rules.checks.find(r=>r.key===existing)?.name}</p>:
            check==="automatic"?<p>No roll required.</p>:check!=="opposed"&&<label className="st-field">How is this resolved?
              <select className="st-control" value={roll} onChange={e=>select(e.target.value)} required>
                <option value="">Choose a check</option>
                {check==="choice"&&<option value="automatic">No roll</option>}
                <option value="target">Set a roll target</option>
                {rules.checks.map(r=><option key={r.key} value={r.key}>{r.name}</option>)}
              </select>
            </label>}
          {method==="target"&&(option.target!=null?<p>Recorded target · {option.target}</p>:<label className="st-field">Roll target
            <input name="target" type="number" step="any" className="st-control" required/></label>)}
          {option.missing.unarmed&&<label className="st-field">Confirm who is within reach
            <select name="foe" className="st-control" required defaultValue="">
              <option value="">Choose a nearby opponent</option>
              {rules.opponents.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <small>Check the limb is free and usable. This applies only to the current positions.</small>
          </label>}
          {option.missing.anatomy&&<label><input type="checkbox" required name="usable"/> The injured body part can be used for this attack.</label>}
          <label className="st-field">Reason for the record<input className="st-control" name="reason" required maxLength={600}/></label>
        </Task>}
      </>}
  </div>;
}
