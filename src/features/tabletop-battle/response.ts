import "server-only";
import {sql} from "drizzle-orm";
import {declareDefenseInterventionInTransaction,previewDefenseInterventionInTransaction,type DefenseDeclarationInput} from "@/features/tabletop-operations/defense-intervention-service";
import {readOpenDeclarationCheckpoint} from "@/features/tabletop-operations/declaration-checkpoint-service";
import {reconcileResponderOpportunityInTransaction} from "@/features/tabletop-operations/action-declaration-service";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {hasUnfinishedInitiativeAction} from "@/features/tabletop-operations/initiative-runtime";
import {readCharacterEquipmentStateInTransaction} from "@/features/items/equipment-state-service";
import {ensure,rows,type Tx,type Context} from "@/features/tabletop-session/authority";
import {actor,initiative,ready,type Battle,type Entry} from "./state";
import {runtime} from "./clock";
import {index} from "@/features/tabletop-map/model";
import {site} from "./admission";
import {controller} from "./source";
import type {Order} from "./model";

type Opportunity={id:number;responder:number;work:number;confirmation:boolean;at:number};
export async function windows(tx:Tx,b:Battle,c:Context){
  if(!b.work.some(w=>w.declaration&&!w.settled))return [];
  const pending=await rows<Opportunity>(tx,sql`select id,responder_character_id responder,pending_action_id work,
    requires_god_confirmation confirmation,reached_at_initiative as "at"
    from campaign_session_encounter_responder_opportunity where encounter_id=${b.encounter}
    and status='pending' and reaction_id is null order by id`);
  const board=pending.length&&b.field?await site(tx,c,b.field):undefined;
  return pending.flatMap(o=>{
    if(b.responding&&!b.responding.remaining.includes(o.responder))return [];
    const span=b.engine.pendingActions.find(p=>p.id===o.work);
    if(!span||!["active","completed"].includes(span.status))return [];
    const p=initiative(b,o.responder);
    if(p.currentInitiative<b.engine.runtime.timelineInitiative&&span.status!=="completed")return [];
    const a=actor(b,o.responder),w=b.work.find(w=>w.id===o.work);
    if(!w?.review)return [];
    const blocked=hasUnfinishedInitiativeAction(b.engine.pendingActions,a.id)||!ready(a)||
      !["active","holding"].includes(p.participationStatus)||p.currentInitiative<=0;
    const target=w.contact??w.review.target;
    const attacker=actor(b,w.actor);
    const unseen=board&&(!attacker.at||!a.at||!board.area.visible(a.at).has(index(attacker.at,board.area.width)));
    const uncertain=o.confirmation||unseen||attacker.hidden||target!==o.responder;
    return [{...o,target,attacker:w.actor,blocked,requiresReview:blocked||uncertain&&!b.aware?.includes(o.id)}];
  });
}
export type Window=Awaited<ReturnType<typeof windows>>[number];

async function alternatives(tx:Tx,b:Battle,response:Window){
  const base={opportunityId:response.id,protectedTargetCharacterId:response.target};
  const candidates:{key:string;label:string;input:DefenseDeclarationInput}[]=[
    {key:"decline",label:"No defense",input:{...base,reactionType:"no-reaction"}}
  ];
  if(response.target!==response.responder||b.work.find(w=>w.id===response.work)?.aim)return candidates;
  candidates.push({key:"dodge",label:"Dodge",input:{...base,reactionType:"dodge"}});
  if(response.responder>0){
    const gear=await readCharacterEquipmentStateInTransaction(tx,response.responder);
    for(const w of gear.wieldedWeapons)for(const reactionType of ["block","parry"] as const){
      candidates.push({key:reactionType+"-"+w.ownershipKey,label:(reactionType==="block"?"Block":"Parry")+" · "+w.itemName,
        input:{...base,reactionType,itemId:w.itemId,instanceId:w.instanceId}});
    }
  }else{
    const [creature]=await rows<{attacks:{canonicalId:string;attackName:string}[]}>(tx,sql`select creature_snapshot_json->'attacks' as attacks
      from campaign_session_encounter_participant where encounter_id=${b.encounter} and character_id=${response.responder}`);
    for(const attack of creature?.attacks??[])for(const reactionType of ["block","parry"] as const)
      candidates.push({key:reactionType+"-"+attack.canonicalId,label:(reactionType==="block"?"Block":"Parry")+" · "+attack.attackName,
        input:{...base,reactionType,sourceRef:String(attack.canonicalId)}});
  }
  return candidates;
}

export async function prepareResponses(tx:Tx,c:Context,b:Battle,response:Window){
  const context=await runtime(tx,c,b.encounter);
  const who=controller(actor(b,response.responder),context.ownerUserId);
  const choices=[];
  for(const item of await alternatives(tx,b,response)){
    try{
      const checked=await previewDefenseInterventionInTransaction(tx,context,who,item.input);
      choices.push({...item,cost:checked.initiativeCost});
    }catch(error){
      if(item.key==="decline"||!(error instanceof Error)||"query" in error)throw error;
      // An incomplete or unavailable defense is never a free roll.
    }
  }
  return {context,who,choices};
}

export async function answer(tx:Tx,c:Context,b:Battle,pending:Window[],o:Extract<Order,{op:"awareness"|"respond"}>):Promise<Entry[]>{
  const window=pending.find(w=>w.id===o.opportunity);
  ensure(window,"That response has already closed.");
  const a=actor(b,window.responder);
  if(o.op==="awareness"){
    ensure(!c.player&&(!o.allow||!window.blocked));
    const ctx=await runtime(tx,c,b.encounter);
    await reconcileResponderOpportunityInTransaction(tx,ctx,{authority:"god-owner",userId:c.user},o.opportunity,
      o.allow?{decision:"allow"}:{decision:"ineligible",reason:o.reason});
    if(o.allow)(b.aware??=[]).push(o.opportunity);
    return [{summary:a.name+(o.allow?" can respond.":" is ineligible to respond."),actors:[a.id],evidence:o,private:true}];
  }
  ensure(a.id===o.actor&&!window.requiresReview&&(a.player?c.player===a.id&&a.player===c.user:!c.player));
  const {context,who,choices}=await prepareResponses(tx,c,b,window);
  const choice=choices.find(item=>item.key===o.choice);
  ensure(choice,"That response is no longer available.");
  const before=initiative(b,a.id).currentInitiative;
  const reaction=await declareDefenseInterventionInTransaction(tx,context,who,choice.input,
    {method:"random",visibility:a.player?"private":"god-only"});
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  const events=[...b.responding?.events??[],{summary:a.name+" · "+choice.label,actors:[a.id],
    evidence:{reaction,before,after:initiative(b,a.id).currentInitiative,cost:choice.cost}}];
  const checkpoint=await readOpenDeclarationCheckpoint(tx,b.encounter);
  if(checkpoint){
    const remaining=checkpoint.participantIdsJson.filter(id=>!checkpoint.choicesJson.some(e=>e.participantId===id));
    b.responding={remaining,events,prior:{...b.responding?.prior,[a.id]:before}};
    return [];
  }
  delete b.responding;
  return events;
}
