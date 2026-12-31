import "server-only";
import {perception,visiblePoint} from "./adjudication";
import {inside} from "./hazard-model";
import type {Detection} from "./discovery-model";
import {line} from "@/features/tabletop-map/travel";
import {canSee,cells} from "@/features/tabletop-interaction/model";
import {ensure,type Context,type Tx} from "@/features/tabletop-session/authority";
import {type Audience,type Scene} from "@/features/tabletop-interaction/model";
import {access,logEvent} from "@/features/tabletop-interaction/records";
import {pack} from "@/features/tabletop-interaction/inventory";
import type {Spot} from "@/features/tabletop-map/model";
import type {Terrain} from "@/features/tabletop-map/terrain";
import {ownerOf} from "@/features/tabletop-map/records";
import {secretCheck} from "./detection";
import {contact,grant,identity,known,canHandle,reset} from "./hazard-policy";
import type {Hazard,Action,Event} from "./hazard-model";

async function tools(tx:Tx,h:Hazard,m:Audience,verb:Action){
  return !h.tool||!["Disarm","Bypass","Reset"].includes(verb)||(await pack(tx,m.id)).choices.some(i=>i.item===h.tool&&i.quantity>0);
}
export async function apply(tx:Tx,h:Hazard,event:Event){
  const m=event.actor;
  ensure(await tools(tx,h,m,event.verb),"The required tool must be in this Character’s loose inventory.");
  event.status="Allowed";
  grant(h.readers,m);
  switch(event.verb){
    case "Avoid":case "Bypass":grant(h.bypassed,m);break;
    case "Disarm":h.state="Disarmed";h.attempts=[];break;
    case "Reset":reset(h);break;
  }
}
export async function handle(tx:Tx,c:Context,h:Hazard,m:Audience,verb:Action){
  ensure(canHandle(h,m,verb)&&h.by===await ownerOf(tx,c.campaign));
  const event:Event={actor:identity(m),verb,status:"Review"};
  ensure(await tools(tx,h,m,verb),"The required tool must be in this Character’s loose inventory.");
  h.attempts.push(event);h.version++;
  if(h.automatic.includes(verb)){
    if(h.check){
      const result=await secretCheck(tx,c,h.by,m,h.check,h.name+" · "+verb);
      event.roll=result.roll;
      if(result.status==="Missed")event.status="Failed";
      if(result.status==="Found")await apply(tx,h,event);
    }else await apply(tx,h,event);
  }
  await logEvent(tx,c,h.kind+" · "+h.name,verb+" · "+event.status+(event.roll?" · Roll "+event.roll:""),m.id);
  return event.status;
}
export async function detectHazards(tx:Tx,c:Context,data:Scene,m:Audience,pos?:Spot,area?:Terrain,sight?:Set<number>,search?:Extract<Detection,{act:"search"}>){
  let points:{x:number;y:number}[]|undefined;
  if(search&&(search.area||search.ahead||search.target)){
    ensure(pos&&area&&sight);
    if(search.target){
      const t=data.targets.find(t=>t.id===search.target&&canSee(t,m)&&t.where?.map===pos.map);
      ensure(t);
      points=cells(t);
    }else if(search.area){
      const {from,to}=search.area;
      ensure(from.x<=to.x&&from.y<=to.y&&(to.x-from.x+1)*(to.y-from.y+1)<=sight.size);
      points=[];
      for(let x=from.x;x<=to.x;x++)for(let y=from.y;y<=to.y;y++)points.push({x,y});
    }else if(search.ahead){
      ensure(area.inside(search.ahead));
      points=line(pos,search.ahead,area.width,area.wrap(-1)!==-1);
    }
    ensure(points?.length&&points.every(p=>area.inside(p)&&visiblePoint(p,area.width,sight)),"Select visible squares.");
  }
  for(const h of data.hazards??[]){
    if(known(h,m)||!canHandle(h,m,"Detect"))continue;
    if(points?(!h.field||h.field.map!==pos?.map||!points.some(p=>inside(h,p))):!contact(h,pos,area,sight))continue;
    const mode=h.control&&h.control!=="default"?h.control:(await access(tx,c)).mode;
    if(mode==="manual"){
      h.attempts.push({actor:identity(m),verb:"Detect",status:"Review"});
      h.version++;
    }else if(h.automatic.includes("Detect"))await handle(tx,c,h,m,"Detect");
    else{
      const source=h.check??await perception(tx,c,h.by,m.id);
      const result=source?await secretCheck(tx,c,h.by,m,source,"Search for danger"):undefined;
      const found=result?.status==="Found";
      if(found)grant(h.readers,m);
      h.attempts.push({actor:identity(m),verb:"Detect",roll:result?.roll,status:found?"Allowed":result?.status==="Missed"?"Failed":"Review"});
      h.version++;
    }
  }
}
