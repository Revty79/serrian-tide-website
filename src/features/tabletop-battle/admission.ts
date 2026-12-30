import "server-only";
import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {one,rows,ensure,roster,type Tx,type Context} from "@/features/tabletop-session/authority";
import {recordTransition} from "@/features/tabletop-session/chronicle";
import {assertCampaignCreature} from "@/features/campaigns/campaign-creature-service";
import {admit} from "@/features/tabletop-session/launch";
import {aligned,combatLocked,selected} from "@/features/tabletop-map/binding";
import {room} from "@/features/tabletop-map/records";
import {interactions} from "@/features/tabletop-interaction/records";
import {prepareTabletopLifecycleMutationInTransaction} from "@/features/lifecycle/tabletop-lifecycle-service";
import {calculateNormalTotalInitiative} from "@/features/tabletop-operations/initiative-runtime";
import {resolveInitiativeCapacityInTransaction,type ResolvedInitiativeCapacity} from "@/features/tabletop-operations/initiative-capacity-service";
import {spawnEncounterCreaturesInTransaction} from "@/features/tabletop-operations/creature-spawn-service";
import {lockOwnedEncounterRuntimeInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import type {Entrant,Order} from "./model";
import {add,start,type Field,type Actor,type Battle} from "./state";

type Opening=Extract<Order,{op:"start"}>;

export function squareFeet(scale:{x:number;y:number;unit:string}|null){
  if(!scale||scale.x!==scale.y)return;
  if(scale.unit==="ft")return scale.x;
  if(scale.unit==="m")return scale.x/0.3048;
}

export async function site(tx:Tx,c:Context,choice?:Pick<Opening,"map"|"pin"|"feet"|"scaleReason">){
  const table=await room(tx,c);
  if(!table){
    ensure(!choice?.map&&!choice?.pin&&!choice?.feet,"Choose a mapless encounter for this Scene.");
    return;
  }
  ensure(choice?.map&&choice.pin,"Select the active map for this fight.");
  const {map,pin}=choice;
  const {data,revision:interactionsRevision}=await interactions(tx,c);
  const board=await selected(tx,c,{map,pin},data);
  ensure(aligned(board.source.document),"Use an aligned square grid for tactical play.");
  const measured=squareFeet(board.source.document.calibration);
  const feet=choice.feet??measured;
  ensure(feet&&(feet===measured||choice.scaleReason),"Confirm the square size in feet and explain any correction.");
  const field:Field={map,pin,feet,scaleReason:choice.scaleReason};
  return {field,table:table.data,revision:table.revision,...board,wrap:!!board.source.document.wrapEastWest,scene:data,interactionsRevision};
}
export type Site=Awaited<ReturnType<typeof site>>;
export function occupies(a:Actor,x:number,y:number){
  return !!a.at&&!a.absent&&x>=a.at.x&&x<a.at.x+a.width&&y>=a.at.y&&y<a.at.y+a.height;
}
export function placement(s:Site,people:Actor[],a:Actor){
  if(!s){ensure(!a.at);return;}
  ensure(a.at,"Choose a starting square for "+a.name+".");
  for(let x=a.at.x;x<a.at.x+a.width;x++)for(let y=a.at.y;y<a.at.y+a.height;y++){
    ensure(s.area.cell({x,y}).clear&&!people.some(p=>p.id!==a.id&&occupies(p,x,y))&&
      !Object.entries(s.table.locations).some(([id,p])=>Number(id)!==a.id&&p.map===s.field.map&&p.x===x&&p.y===y),
      "Choose open space for the whole footprint of "+a.name+".");
  }
}

async function capacity(tx:Tx,c:Context,id:number,e:Entrant,name:string,player?:string):Promise<ResolvedInitiativeCapacity>{
  try{
    const result=await resolveInitiativeCapacityInTransaction(tx,id,c.campaign,e.mode);
    ensure(result.normalTotalInitiative>0&&result.baseMovement>0,"Check the active modifiers on "+name+".");
    ensure(!e.ruling,"Remove the ruling for "+name+". A calculated allocation is available.");
    return result;
  }catch(error){
    if(!(error instanceof Error)||!/has no (usable|Race Movement)/.test(error.message))throw error;
    ensure(e.ruling,"Complete "+name+"’s Dexterity and movement or enter an encounter ruling.");
    const {dexterity,movement}=e.ruling;
    return {characterId:id,dexterity,baseMovement:movement,movementMode:e.mode??"Ruled",
      normalTotalInitiative:calculateNormalTotalInitiative(dexterity,movement),sourceKind:id<0?"creature-npc":player?"player-character":"race-npc"};
  }
}

async function enroll(tx:Tx,c:Context,encounter:number,entry:Entrant,order:number,s:Site,people:Actor[]){
  ensure(!c.player&&c.scene&&c.session);
  let id=entry.character;
  let player:string|undefined,name:string;
  let at=entry.at;
  let knownBy:Actor["knownBy"];
  if(entry.creature){
    const context=await lockOwnedEncounterRuntimeInTransaction(tx,encounter,c.user);
    ensure(context.sessionId===c.session&&context.sceneId===c.scene&&context.encounterStatus==="active");
    const spawned=await spawnEncounterCreaturesInTransaction(tx,context,c.user,
      {creatureId:entry.creature,quantity:1,joinInitiative:false,requestKey:randomUUID()});
    id=spawned.created[0].runtimeParticipantKey;
    name=spawned.created[0].name;
  }else{
    ensure(id&&id>0&&!people.some(p=>p.id===id),"Choose each Character only once.");
    const record=await one<{name:string;owner:string;npc:boolean;kind:string}>(tx,sql`select name,player_user_id as owner,is_npc as npc,npc_kind as kind
      from campaign_character where campaign_id=${c.campaign} and id=${id} and archived_at is null for update`);
    name=record.name;
    const present=(await roster(tx,c,c.scene)).find(m=>m.id===id);
    if(record.npc){
      if(record.kind==="creature"){
        const profile=await one<{creature:number}>(tx,sql`select creature_id creature from campaign_creature_npc_profile where character_id=${id} for share`);
        await assertCampaignCreature(tx,c.campaign,profile.creature);
      }
      if(!present)await admit(tx,c,[id]);
      const placed=s?.scene.targets.find(t=>t.type==="person"&&(t.person?.npc===id||t.saved===id));
      if(entry.hidden&&placed?.visibility==="discoverable")knownBy=placed.readers;
      if(placed?.where){
        ensure(placed.where.map===s?.field.map,"This NPC is in another location.");
        at={x:placed.where.x,y:placed.where.y};
      }
      ensure(!placed||placed.visibility==="public"||entry.hidden,"Keep this private NPC hidden at entry.");
    }else{
      ensure(present?.owner===record.owner,"Add the Character to this Scene before combat.");
      player=record.owner;
      if(s){
        const actual=s.table.locations[id];
        ensure(actual?.map===s.field.map&&actual.owner===player,"Bring "+name+" to this map before joining.");
        at={x:actual.x,y:actual.y};
      }
      ensure(!entry.hidden,"Player token visibility follows their map.");
    }
    await tx.execute(sql`insert into campaign_session_encounter_participant
      (campaign_id,session_id,scene_id,encounter_id,character_id,sort_order)
      values(${c.campaign},${c.session},${c.scene},${encounter},${id},${order})`);
  }
  const a:Actor={id,name,player,at,knownBy,width:entry.width,height:entry.height,hidden:entry.hidden,side:entry.side,
    capacity:await capacity(tx,c,id,entry,name,player),ruling:entry.ruling?.reason};
  placement(s,people,a);
  return a;
}

export async function initiate(tx:Tx,c:Context,op:Opening){
  const {campaign,scene,session,user}=c;
  ensure(scene&&session&&!c.player);
  ensure(!await combatLocked(tx,session),"Resolve the active encounter before starting another.");
  ensure(!(await rows(tx,sql`select 1 from campaign_session_encounter where scene_id=${scene} and status='active'`)).length,
    "Finish this Scene’s active encounter first.");
  await prepareTabletopLifecycleMutationInTransaction(tx,{entityKind:"scene",entityId:scene},{userId:user,roles:["god"]});
  const field=await site(tx,c,op);
  // Use the template as preparation only. Every activation gets fresh
  // occurrences, history and an exact selected roster. Never reopen a fight.
  const template=op.prepared?await one<{notes:string;description:string}>(tx,sql`select god_notes as notes,description
    from campaign_session_encounter where id=${op.prepared} and scene_id=${scene} and session_id=${session}
      and campaign_id=${campaign} and encounter_type='combat' and status='planned' for share`):undefined;
  const {id}=await one<{id:number}>(tx,sql`insert into campaign_session_encounter
    (campaign_id,session_id,scene_id,title,sequence_number,encounter_type,status,started_at,description,god_notes)
    select ${campaign},${session},${scene},${op.title},coalesce(max(sequence_number),0)+1,'combat','active',now(),
      ${template?.description??""},${template?.notes??""} from campaign_session_encounter where scene_id=${scene} returning id`);
  const people:Actor[]=[];
  for(const e of op.people)people.push(await enroll(tx,c,id,e,people.length,field,people));
  await recordTransition(tx,campaign,session,user,"Encounter",id,op.title,"start");
  return start(id,scene,op.title,people,randomUUID(),field?.field,op.prepared);
}

export async function reinforce(tx:Tx,c:Context,b:Battle,cmd:Extract<Order,{op:"join"}>){
  const member=await enroll(tx,c,b.encounter,cmd.person,b.actors.length,await site(tx,c,b.field),b.actors);
  add(b,member,cmd.nextRound);
  return member;
}
