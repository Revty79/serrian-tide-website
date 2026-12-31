import "server-only";
import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {ensure,rows,notify,type Context,type Tx} from "@/features/tabletop-session/authority";
import {issueCalledCheckInTransaction,readGodCalledCheckWorkspaceInTransaction} from "@/features/tabletop-operations/called-check-service";
import {includes,type Audience,type Scene,type PendingEvent} from "@/features/tabletop-interaction/model";
import {access,logEvent} from "@/features/tabletop-interaction/records";
import {index,type Room,type Point} from "@/features/tabletop-map/model";
import {secretCheck} from "./detection";
import {grant,identity,known,overlap} from "./hazard-policy";
import type {Hazard,Order} from "./hazard-model";

export async function perception(tx:Tx,c:Context,by:string,character:number){
  ensure(c.session);
  const owned=await rows<{id:number}>(tx,sql`select a.skill_id id from campaign_character_skill_allocation a
    join skill k on a.skill_id=k.id where character_id=${character} and (a.points>0 or a.special_ability_granted)
    and k.archived_at is null and lower(trim(k.name))='perception'`);
  if(!owned.length)return {kind:"attribute" as const,attributeKey:"WIS" as const};
  const {skillPaths}=await readGodCalledCheckWorkspaceInTransaction(tx,c.session,by);
  const valid=skillPaths.filter(p=>p.valid&&owned.some(k=>k.id===p.endpointSkillId));
  if(valid.length!==1)return;
  const {endpointSkillId,rootToEndpointSkillIds}=valid[0];
  return {kind:"skill" as const,endpointSkillId,rootToEndpointSkillIds:[...rootToEndpointSkillIds]};
}

export async function queue(tx:Tx,c:Context,data:Scene,h:Hazard,who:Audience,at:Point,trigger:PendingEvent["trigger"],extra:Pick<PendingEvent,"roll"|"destination"|"encounter">={}){
  ensure(h.field);
  const list=data.events??=[];
  if(list.some(e=>e.hazard===h.id&&e.actor.id===who.id&&e.trigger===trigger))return;
  list.push({id:randomUUID(),hazard:h.id,actor:identity(who),map:h.field.map,at:{x:at.x,y:at.y},trigger,...extra});
  await notify(tx,c,[],true);
}

// Called only after validating the submitted adjacent step, before moving
// the occupant. Never roll simply because a client refreshes a viewport.
export async function warnBeforeEntry(tx:Tx,c:Context,data:Scene,who:Audience,map:string,from:Point,to:Point,destination?:Point,encounter?:number,footprint={width:1,height:1}){
  const near=data.hazards?.filter(h=>h.field?.map===map&&h.state==="Armed"&&h.trigger==="entry"&&overlap(h,to,footprint)&&!overlap(h,from,footprint)
    &&!known(h,who)&&!includes(h.noticed??[],who)&&!includes(h.bypassed,who));
  if(!near?.length||!(await access(tx,c)).passive)return {checked:false,stop:false};
  let stop=false;
  for(const h of near){
    const check=await perception(tx,c,h.by,who.id);
    const attempt=check?await secretCheck(tx,c,h.by,who,check,"Passive detection"):undefined;
    grant(h.noticed??=[],who);
    if(attempt?.status==="Missed")continue;
    await queue(tx,c,data,h,who,to,"warning",{roll:attempt?.roll,destination,encounter});
    stop=true;
  }
  return {checked:true,stop};
}

export async function adjudicate(tx:Tx,c:Context,data:Scene,o:Extract<Order,{op:"adjudicate"}>,party:Audience[],board:Room|undefined,
  activate:(source:Hazard)=>Promise<void>){
  ensure(!c.player&&c.session&&c.scene&&c.status==="active"&&c.sceneStatus==="active");
  const event=data.events?.find(e=>e.id===o.event);
  ensure(event,"This decision has already changed.");
  const h=data.hazards?.find(v=>v.id===event.hazard);
  ensure(h&&h.by===c.user);
  const member=party.find(m=>includes([m],event.actor));
  const pos=member&&board?.locations[member.id];
  const choice=o.choice;
  ensure(!event.batch||choice==="cancel"||choice==="dismiss"||choice==="reaction"||choice==="reveal"||
    !(await rows(tx,sql`select 1 from campaign_session_called_check_request where batch_id=${event.batch} and status='pending'`)).length,
    "Wait for the requested check or cancel the decision.");
  if(choice==="roll"){
    ensure(member&&o.check&&!event.batch,"Check the participant and any earlier request.");
    event.batch=await issueCalledCheckInTransaction(tx,c.user,{sessionId:c.session,sceneId:c.scene,source:o.check,purpose:o.reason,
      visibility:"private",recipientScope:"one",recipientCharacterIds:[member.id],idempotencyKey:"event-"+event.id});
    return "Private check requested. Review the result before resolving.";
  }
  if(choice==="reveal"||choice==="reaction"){
    ensure(member);
    if(choice==="reveal")grant(h.readers,member);
    else event.reaction=true;
    data.replies=[...(data.replies??[]).filter(r=>r.actor.id!==member.id),{actor:identity(member),note:o.reason}];
    await notify(tx,c,[member.id]);
    return choice==="reaction"?"Waiting for a response in conversation.":"Shared with this Character only.";
  }
  const trigger=choice==="resolve"||choice==="modify";
  ensure(!trigger||event.trigger==="entry"||event.trigger==="activate","Choose whether to release or cancel the held movement.");
  if(trigger){
    ensure(h.state==="Armed"&&h.field?.map===event.map,"The source changed. Dismiss this decision after review.");
    const damage=h.damage;
    if(choice==="modify")h.damage=o.damage;
    await activate(h);
    h.damage=damage;
  }
  data.events=data.events?.filter(e=>e.id!==event.id);
  if(member&&pos?.owner===member.owner&&event.destination&&choice!=="cancel"&&choice!=="dismiss"){
    data.resume=[...(data.resume??[]).filter(r=>r.actor.id!==member.id),{actor:identity(member),map:event.map,to:event.destination,step:pos.step}];
  }
  await logEvent(tx,c,"Decision · "+h.name,choice+" · "+o.reason,member?.id);
  await notify(tx,c,member?[member.id]:[],!member);
  return "Decision recorded. Only legal movement can continue.";
}

export function visiblePoint(p:Point,width:number,sight:Set<number>){
  return p.x>=0&&p.x<width&&p.y>=0&&sight.has(index(p,width));
}
