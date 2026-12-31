import "server-only";
import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {issueCalledCheckInTransaction,answerCalledCheckInTransaction} from "@/features/tabletop-operations/called-check-service";
import {ensure,one,type Context,type Tx} from "@/features/tabletop-session/authority";
import {access,logEvent} from "@/features/tabletop-interaction/records";
import {includes,type Audience,type Scene} from "@/features/tabletop-interaction/model";
import {ownerOf} from "@/features/tabletop-map/records";
import {index,type Room} from "@/features/tabletop-map/model";
import {stepVector} from "@/features/tabletop-map/travel";
import type {Field} from "./memory";
import {conditions,perspective} from "./sight";
import type {Attempt,Detection,Secret} from "./discovery-model";

const samePerson=(a:Audience,b:Audience)=>a.id===b.id&&a.owner===b.owner;
const recipient=({id,owner}:Audience)=>({id,owner});
const attempt=(s:Secret,a:Audience)=>s.attempts.find(v=>samePerson(v.actor,a));
function replace(s:Secret,a:Attempt){
  s.attempts=s.attempts.filter(v=>!samePerson(v.actor,a.actor));
  s.attempts.push(a);s.version++;
}
function give(data:Scene,s:Secret,list:Audience[]){
  const t=data.targets.find(t=>t.id===s.target);
  const veil=s.field&&data.environment?.[s.field.map]?.veils?.find(v=>v.id===s.id);
  for(const m of list){
    const who=recipient(m);
    replace(s,{...attempt(s,m),actor:who,status:"Found"});
    if(t&&t.visibility==="discoverable"&&!includes(t.readers,m))t.readers.push(who);
    if(veil&&!includes(veil.allowed,m))veil.allowed.push(who);
  }
}

export async function secretCheck(tx:Tx,c:Context,by:string,actor:Audience,source:NonNullable<Secret["check"]>,purpose:string):Promise<Attempt>{
  const person=recipient(actor);
  // A previously configured passive test can be crossed by a Player. Check
  // its author again, keep all evidence in the existing private ledger and
  // never send the caller a Roll ID, question or reason for an absent result.
  ensure(c.session&&by===await ownerOf(tx,c.campaign));
  const sessionId=c.session;
  try{
    return await tx.transaction(async inner=>{
      const key=randomUUID();
      const batch=await issueCalledCheckInTransaction(inner,by,{sessionId,sceneId:c.scene,source,purpose,visibility:"god-only",
        recipientScope:"one",recipientCharacterIds:[actor.id],idempotencyKey:"perception-"+key});
      const req=await one<{id:number;status:string}>(inner,sql`select id,status from campaign_session_called_check_request
        where batch_id=${batch} and recipient_character_id=${actor.id}`);
      if(req.status!=="pending")return {actor:person,batch,status:"Review" as const};
      const roll=await answerCalledCheckInTransaction(inner,{kind:"god",userId:by},{requestId:req.id,idempotencyKey:key});
      const result=await one<{status:string;success:boolean}>(inner,sql`select status,(resolution_json->>'succeeded')::boolean success
        from campaign_session_called_check_request where id=${req.id} and roll_id=${roll}`);
      const status:Attempt["status"]=result.status!=="resolved"||typeof result.success!=="boolean"?"Review":result.success?"Found":"Missed";
      return {actor:person,status,batch,roll};
    });
  }catch(error){
    if(error instanceof Error&&("code" in error||"query" in error))throw error;
    return {actor:person,status:"Review"};
  }
}

type Place={room?:Room;field?:Field;party:Audience[]};
function eligible(data:Scene,s:Secret,m:Audience,{field,room,party}:Place){
  if(!s.field)return !room;
  if(!field||!room||s.field.map!==field.pin.data.map)return false;
  const p=room.locations[m.id];
  if(p?.owner!==m.owner||p.map!==s.field.map)return false;
  const t=data.targets.find(t=>t.id===s.target);
  const at=t?.where??s.field.at;
  const offset=stepVector(p,at,field.area.width,!!field.source.document.wrapEastWest);
  if(Math.hypot(offset.x,offset.y)>s.field.radius)return false;
  // The G.O.D. supplies the audible radius. A clue grants no target identity.
  if(s.trigger==="sound")return true;
  const sight=perspective(field.area,room,m,party,conditions(data,p.map));
  return sight.direct.has(index(at,field.area.width));
}
async function check(tx:Tx,c:Context,data:Scene,s:Secret,who:Audience,place:Place,source=s.check){
  let result:Attempt={actor:recipient(who),status:"Review"};
  if(s.policy==="grant"&&!source)result.status="Found";
  if(source)result=await secretCheck(tx,c,s.by,who,source,s.label);
  replace(s,result);
  if(result.status==="Found")give(data,s,s.share?place.party:[who]);
  await logEvent(tx,c,"Discovery · "+result.status,s.label+(result.roll?" · Roll "+result.roll:""),who.id);
}
export async function detect(tx:Tx,c:Context,data:Scene,place:Place,search?:Audience){
  let changed=false;
  const passive=!search&&data.secrets?.some(s=>s.trigger==="passive")&&(await access(tx,c)).passive;
  for(const s of data.secrets??[]){
    if(s.trigger==="passive"&&!passive)continue;
    if((s.trigger==="search")!==!!search)continue;
    for(const who of search?[search]:place.party){
      if(attempt(s,who)||!eligible(data,s,who,place))continue;
      if(s.by!==await ownerOf(tx,c.campaign))continue;
      await check(tx,c,data,s,who,place);
      changed=true;
    }
  }
  return changed;
}

export async function discover(tx:Tx,c:Context,data:Scene,o:Detection,place:Place){
  const {field,party,room}=place;
  const secrets=data.secrets??=[];
  if(o.act==="search"){
    const who=party.find(m=>m.id===c.player&&m.owner===c.user);
    ensure(who);
    const pos=room?.locations[who.id];
    ensure(room?pos&&pos.owner===who.owner&&pos.step===o.step&&field?.pin.revision===o.pin:o.pin===0&&o.step===0);
    if(!o.area&&!o.ahead&&!o.target)await detect(tx,c,data,place,who);
    return "You search the area. Check your discoveries for anything new.";
  }
  ensure(!c.player);
  if(o.act==="set"){
    ensure(secrets.length<64,"Review the existing discoveries before adding more.");
    ensure(!!field===!!o.field&&!!room===!!o.field&&(!o.field||field?.area.inside(o.field.at)));
    ensure((o.policy==="check")===!!o.check);
    const t=data.targets.find(t=>t.id===o.target);
    if(o.target)ensure(o.trigger!=="sound"&&t&&t.visibility==="discoverable"&&!t.discoverAt&&t.where?.map===o.field?.map&&
      !secrets.some(s=>s.target===t.id),"Choose an unlinked, discoverable object or person.");
    const s:Secret={...o,by:c.user,id:randomUUID(),version:1,attempts:[]};
    secrets.push(s);
    if(o.room){
      const {from,to}=o.room;
      ensure(o.trigger!=="sound"&&o.field&&field?.area.inside(from)&&field.area.inside(to)&&from.x<=to.x&&from.y<=to.y,
        "Choose the top left and bottom right inside the map.");
      const inside=(p:{x:number;y:number})=>p.x>=from.x&&p.x<=to.x&&p.y>=from.y&&p.y<=to.y;
      ensure(!inside(t?.where??o.field.at)&&!Object.values(room?.locations??{}).some(p=>p.map===o.field?.map&&inside(p)),
        "Keep the clue and current party outside the hidden room.");
      const state=conditions(data,o.field.map);
      (state.veils??=[]).push({id:s.id,from,to,allowed:[]});
      state.revision++;
      (data.environment??={})[o.field.map]=state;
    }
    await logEvent(tx,c,"Prepared discovery",s.label);
    await detect(tx,c,data,place);
    return "Discovery saved.";
  }
  const s=secrets.find(s=>s.id===o.id&&s.version===o.version);
  ensure(s&&s.field?.map===field?.pin.data.map);
  const who=party.find(m=>m.id===o.character);
  if(o.choice==="remove"){
    if(s.field){
      const state=conditions(data,s.field.map);
      state.veils=state.veils?.filter(v=>v.id!==s.id);
      state.revision++;
    }
    data.secrets=secrets.filter(x=>x.id!==o.id);
  }else{
    ensure(who);
    const old=attempt(s,who);
    if(o.choice==="grant"||o.choice==="share")give(data,s,o.choice==="share"?party:[who]);
    else{
      ensure(old?.status!=="Found","Already discovered.");
      if(o.choice==="miss")replace(s,{actor:recipient(who),status:"Missed"});
      else if(o.choice==="retry"){
        ensure(old,"There is no prior attempt.");
        s.attempts=s.attempts.filter(x=>x!==old);s.version++;
        if(s.trigger!=="search"&&eligible(data,s,who,place))await check(tx,c,data,s,who,place);
      }else{
        ensure(o.check);
        await check(tx,c,data,s,who,place,o.check);
      }
    }
  }
  await logEvent(tx,c,"Discovery · "+o.choice,s.label+" · "+o.reason,who?.id);
  return "Discovery decision saved.";
}
