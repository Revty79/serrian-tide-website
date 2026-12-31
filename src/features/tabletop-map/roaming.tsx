"use client";
import {useEffect,useRef,useState} from "react";
import {actAtTable} from "@/features/tabletop-session/actions";
import {newRequest,Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import {index,type Point,same} from "./model";
import type {TableView} from "./read";
import {distance,line} from "./travel";

export type Board=Extract<TableView,{kind:"map"}>;
export type Member={id:number;name:string;npc:boolean};
type Exit=Board["doors"][number];
const keys:Record<string,[number,number]>={w:[0,-1],a:[-1,0],s:[0,1],d:[1,0],
  arrowup:[0,-1],arrowleft:[-1,0],arrowdown:[0,1],arrowright:[1,0]};

export function useTravel(data:Board,scope:AtTable,refresh:()=>void,ready:boolean){
  const {play,center,step,selection,terrain:v}=data;
  const [busy,wait]=useState(false),[message,report]=useState("");
  const run=useRef(false),epoch=useRef(0);
  const available=!!scope.player&&ready&&!play.paused&&step!==undefined;
  useEffect(()=>{
    const stop=()=>{epoch.current++;};
    window.addEventListener("pagehide",stop);
    document.addEventListener("visibilitychange",stop);
    return ()=>{stop();window.removeEventListener("pagehide",stop);document.removeEventListener("visibilitychange",stop);};
  },[available,play.revision,selection.pin,scope.player]);
  function cancel(){
    epoch.current++;report("Stopping after the current step.");
  }
  async function go(to:Point,door?:Exit){
    if(!available||run.current||step===undefined)return;
    if(!door&&!data.aligned){report("Ask your G.O.D. for placement on this grid.");return;}
    const steps=door?[to]:line(center,to,v.width,v.wrap);
    if(!steps.length)return;
    if(!door&&steps.some(p=>p.x<0||p.y<0||p.x>=v.width||p.y>=v.height||!v.personal.includes(index(p,v.width)))){
      report("Choose a visible route.");return;
    }
    const id=++epoch.current;
    run.current=true;wait(true);report("");
    let from=center;
    try{
      for(const [i,p] of steps.entries()){
        if(epoch.current!==id)break;
        const motion=door?{op:"cross",edge:door.id,targetPin:door.targetPin}:{op:"move",to:p,destination:to};
        const answer=await actAtTable({...scope,playRevision:play.revision,request:newRequest(),action:{kind:"atlas",
          operation:{...selection,step:step+i,from,...motion}}});
        if(answer.error){report(answer.message);break;}
        from=p;refresh();
        if(answer.interrupted){report(answer.message);break;}
        if(steps.length>i+1)await new Promise(done=>setTimeout(done,175));
      }
    }catch{report("Connection interrupted. Check your position before moving again.");}
    finally{run.current=false;wait(false);refresh();}
  }
  function key(e:React.KeyboardEvent){
    if(e.key==="Escape"&&run.current){cancel();return;}
    if(!scope.player||e.ctrlKey||e.altKey||e.metaKey||e.target instanceof HTMLButtonElement)return;
    const delta=keys[e.key.toLowerCase()];
    if(!delta)return;
    e.preventDefault();e.stopPropagation();
    const x=center.x+delta[0];
    void go({x:v.wrap?(x+v.width)%v.width:x,y:center.y+delta[1]});
  }
  return {available,go,busy,message,key,cancel};
}

export function Placement({data,party,scope,point,refresh,done}:{data:Board;party:Member[];scope:AtTable;
  point:Point;refresh:()=>void;done:()=>void}){
  return <div className="tt-placement">
    <Task scope={scope} guard={false} submit="Confirm placement" disabled={data.play.paused}
      action={form=>({kind:"atlas",operation:{op:"place",...data.selection,character:Number(form.get("actor")),expected:data.revision,at:point}})}
      after={()=>{done();refresh();}}>
      <label className="st-field">Place at {point.x}, {point.y}
        <select className="st-control" name="actor" required defaultValue="">
          <option value="" disabled>Choose Character</option>
          {party.filter(p=>!p.npc).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <small>Pick a clear cell. Placement moves this Character from their current map.</small>
    </Task>
    <button className="st-button" type="button" onClick={done}>Cancel</button>
  </div>;
}
export function ruler(points:Point[],target:Point,data:Board){
  const {terrain:v}=data;
  const a=points[0]??data.center,b=points[1]??target;
  const unit=v.calibration?.unit??"cells";
  const amount=distance(a,b,v.width,v.wrap,v.calibration);
  const w=distance(a,{x:b.x,y:a.y},v.width,v.wrap,v.calibration);
  const height=Math.abs(a.y-b.y)*(v.calibration?.y??1);
  const near=data.tokens.filter(t=>!same(t,a)&&distance(a,t,v.width,v.wrap,v.calibration)<=amount+1e-8);
  return `${+amount.toFixed(3)} ${unit} · ${+(w*height).toFixed(3)} ${unit}² rectangle · ${near.length} in range`;
}
