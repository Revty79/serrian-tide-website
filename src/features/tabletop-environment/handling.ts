import "server-only";
import {ensure,type Context,type Tx} from "@/features/tabletop-session/authority";
import {type Audience,type Scene} from "@/features/tabletop-interaction/model";
import {logEvent} from "@/features/tabletop-interaction/records";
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
export async function detectHazards(tx:Tx,c:Context,data:Scene,m:Audience,pos?:Spot,area?:Terrain,sight?:Set<number>){
  for(const h of data.hazards??[]){
    if(known(h,m)||!canHandle(h,m,"Detect")||!contact(h,pos,area,sight))continue;
    await handle(tx,c,h,m,"Detect");
  }
}
