import "server-only";
import {sql} from "drizzle-orm";
import {declareDefenseInterventionInTransaction,previewDefenseInterventionInTransaction,type DefenseDeclarationInput} from "@/features/tabletop-operations/defense-intervention-service";
import {readAbilityResponseChoicesInTransaction} from "@/features/tabletop-operations/ability-response-service";
import {readOpenDeclarationCheckpoint} from "@/features/tabletop-operations/declaration-checkpoint-service";
import {reconcileResponderOpportunityInTransaction} from "@/features/tabletop-operations/action-declaration-service";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {blocksResponse,castingDefense} from "@/features/tabletop-operations/casting-defense";
import {recordRollInTransaction} from "@/features/tabletop-operations/roll-runtime-service";
import {abandonActionDeclarationInTransaction} from "@/features/tabletop-operations/action-declaration-service";
import {loadCharacterSkillLineageInputInTransaction} from "@/features/items/character-weapon-governance-service";
import {resolveCharacterSkillLineageSelection} from "@/features/items/character-weapon-governance";
import {readCharacterEquipmentStateInTransaction} from "@/features/items/equipment-state-service";
import {ensure,rows,type Tx,type Context} from "@/features/tabletop-session/authority";
import {recognized,actor,initiative,ready,type Battle,type Entry} from "./state";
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
  const reached=pending.flatMap(o=>{
    if(b.responding&&!b.responding.remaining.includes(o.responder))return [];
    const span=b.engine.pendingActions.find(p=>p.id===o.work);
    if(!span||!["active","completed"].includes(span.status))return [];
    const p=initiative(b,o.responder);
    if(p.currentInitiative<b.engine.runtime.timelineInitiative&&span.status!=="completed")return [];
    const a=actor(b,o.responder),w=b.work.find(w=>w.id===o.work);
    if(!w?.review)return [];
    const blocked=blocksResponse(b.engine.pendingActions,a.id)||!ready(a)||
      !["active","holding"].includes(p.participationStatus)||p.currentInitiative<=0;
    const target=w.contact??w.review.target;
    const attacker=actor(b,w.actor);
    const unseen=board&&(!attacker.at||!a.at||!board.vision(a.at,{id:a.id,owner:a.player??""}).has(index(attacker.at,board.area.width)));
    const uncertain=o.confirmation||unseen||!recognized(attacker,a)||target!==o.responder;
    return [{...o,target,opposes:b.oppose?.[o.id],attacker:w.actor,blocked,requiresReview:blocked||uncertain&&!b.aware?.includes(o.id)}];
  });
  return reached.map(o=>({...o,partner:o.target!==o.responder?reached.find(w=>w.work===o.work&&w.responder===o.target&&!w.requiresReview&&!w.opposes)?.id:undefined}));
}
export type Window=Awaited<ReturnType<typeof windows>>[number];

async function alternatives(tx:Tx,b:Battle,response:Window){
  const base={opportunityId:response.id,protectedTargetCharacterId:response.target,...response.opposes?{opposesReactionId:response.opposes}:{}};
  const candidates:{key:string;label:string;input:DefenseDeclarationInput}[]=[
    {key:"decline",label:"No defense",input:{...base,reactionType:"no-reaction"}}
  ];
  const grant=b.interventions?.[response.id];
  if(grant?.actor===response.responder&&grant.input.protectedTargetCharacterId===response.target&&(grant.input.reactionType!=="tackle"||response.partner)){
    const {input}=grant;
    candidates.push({key:"approved",label:(input.reactionType==="tackle"?"Tackle":"Intervene")+" · "+input.manualLabel+
      (input.rollRequired?" · Roll "+input.manualTarget+" or higher":""),input});
  }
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
  const id=response.responder;
  const spell=b.engine.pendingActions.find(p=>p.actorCharacterId===id&&p.status==="active"&&p.actionKind==="spell-cast");
  const work=spell&&b.work.find(w=>w.id===spell.id&&w.actor===id&&w.declaration);
  const level=work?.review?.castingLevel;
  const context={...await runtime(tx,c,b.encounter),castingOpportunity:spell?response.id:undefined};
  const who=controller(actor(b,id),context.ownerUserId);
  let casting;
  if(spell&&work&&level){
    const saved=b.castingChecks?.[response.id];
    let target=saved?.target;
    if(!saved){
      const input=await loadCharacterSkillLineageInputInTransaction(tx,id);
      const matches=input.allocations.filter(x=>input.skillCatalog.some(s=>s.id===x.skillId&&s.name.trim().toLowerCase()==="combat casting"));
      ensure(matches.length<=1,"Review duplicate Combat Casting skills before defending.");
      if(matches.length)target=resolveCharacterSkillLineageSelection(input,{kind:"skill",allocationId:matches[0].id})?.source.originalTarget;
    }else ensure(saved.cast===spell.id);
    casting={...castingDefense(level,target,saved?.face),work,target};
  }
  const choices=[];
  const candidates=await alternatives(tx,b,response);
  const abilities=response.opposes?[]:await readAbilityResponseChoicesInTransaction(tx,context,who,response.responder,response.id);
  for(const ability of abilities){
    if(ability.status==="unavailable")continue;
    candidates.push({label:ability.name,key:"react-"+ability.kind+"-"+ability.ref,input:{opportunityId:response.id,
      protectedTargetCharacterId:response.target,reactionType:"intervention",intendedMechanicalPurpose:ability.name,
      sourceKind:ability.kind,sourceRef:ability.ref,derivedAbilityId:ability.kind==="derived-ability"?Number(ability.ref.split(":")[1]):undefined}});
  }
  if(spell){
    const decline=candidates[0];
    decline.label="Continue casting without defending";
    if(!casting?.allowed)candidates.splice(1);
    if(casting?.needsCheck)choices.push({...decline,key:"casting-roll",label:"Roll Combat Casting · "+casting.target+" or higher",cost:0});
    if(casting?.canAbandon)choices.push({...decline,key:"abandon-cast",label:"Abandon the spell to choose a defense",cost:0});
  }
  for(const item of candidates){
    if(casting?.bonus&&["dodge","block","parry"].includes(item.input.reactionType)){
      item.input={...item.input,explicitModifiers:[...(item.input.explicitModifiers??[]),{kind:"bonus",label:"Combat Casting",magnitude:casting.bonus}]};
      item.label+=" · Combat Casting +"+casting.bonus+"%";
    }
    try{
      const checked=await previewDefenseInterventionInTransaction(tx,context,who,item.input);
      choices.push({...item,cost:checked.initiativeCost});
    }catch(error){
      if(item.key==="decline"||!(error instanceof Error)||"query" in error)throw error;
      // An incomplete or unavailable defense is never a free roll.
    }
  }
  return {context,who,choices,casting};
}

export async function answer(tx:Tx,c:Context,b:Battle,pending:Window[],o:Extract<Order,{op:"awareness"|"respond"}>):Promise<Entry[]>{
  const window=pending.find(w=>w.id===o.opportunity);
  ensure(window,"That response has already closed.");
  const a=actor(b,window.responder);
  if(o.op==="awareness"){
    ensure(!c.player&&!window.opposes&&(!o.allow||!window.blocked));
    const ctx=await runtime(tx,c,b.encounter);
    await reconcileResponderOpportunityInTransaction(tx,ctx,{authority:"god-owner",userId:c.user},o.opportunity,
      o.allow?{decision:"allow"}:{decision:"ineligible",reason:o.reason});
    if(o.allow)(b.aware??=[]).push(o.opportunity);
    return [{summary:a.name+(o.allow?" can respond.":" is ineligible to respond."),actors:[a.id],evidence:o,private:true}];
  }
  ensure(a.id===o.actor&&!window.requiresReview&&(a.player?c.player===a.id&&a.player===c.user:!c.player));
  const {context,who,choices,casting}=await prepareResponses(tx,c,b,window);
  const choice=choices.find(item=>item.key===o.choice);
  ensure(choice,"That response is no longer available.");
  if(o.choice==="casting-roll"){
    ensure(casting?.needsCheck&&casting.target!==undefined&&c.session&&!b.castingChecks?.[window.id]);
    const saved=await recordRollInTransaction(tx,{campaignId:c.campaign,userId:c.user,readAs:c.player?"player":"god-owner",
      characterId:c.player,canRecordGodOnly:!c.player},{sessionId:c.session,sceneId:b.scene,encounterId:b.encounter,
      rollerCharacterId:a.id,method:"random",purposeKind:"other",visibility:a.player?"private":"god-only",label:"Combat Casting",targetNumber:casting.target});
    (b.castingChecks??={})[window.id]={cast:casting.work.id,target:casting.target,face:saved.resultTotal,roll:saved.id};
    return [{actors:[a.id],personal:true,summary:a.name+" attempted Combat Casting.",evidence:{roll:saved.id}}];
  }
  if(o.choice==="abandon-cast"){
    ensure(casting?.canAbandon&&casting.work.declaration);
    await abandonActionDeclarationInTransaction(tx,context,{authority:"god-owner",userId:context.ownerUserId},
      casting.work.declaration,"Abandoned by the caster to defend.");
    casting.work.settled=true;
    b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
    return [{actors:[a.id],summary:a.name+" abandoned the spell to defend.",evidence:{declaration:casting.work.declaration}}];
  }
  const before=initiative(b,a.id).currentInitiative;
  const reaction=await declareDefenseInterventionInTransaction(tx,context,who,choice.input,
    {method:"random",visibility:a.player?"private":"god-only"});
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  if(choice.input.reactionType==="tackle"){
    ensure(window.partner,"A Tackle needs an open response for the target.");
    (b.oppose??={})[window.partner]=reaction;
  }
  if(b.oppose)delete b.oppose[window.id];
  if(b.interventions)delete b.interventions[window.id];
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

export async function permit(tx:Tx,c:Context,b:Battle,pending:Window[],o:Extract<Order,{op:"permit"}>):Promise<Entry[]>{
  const window=pending.find(w=>w.id===o.opportunity);
  ensure(window&&!window.blocked&&!window.requiresReview&&!c.player&&window.target!==window.responder,
    "Confirm that this participant can intervene first.");
  const entry=actor(b,window.responder);
  const w=b.work.find(w=>w.id===window.work);
  ensure(w&&!w.aim&&w.review&&!w.review.areas?.length&&w.review.targets?.length!==0);
  const target=actor(b,window.target);
  ensure(!target.absent&&!target.waiting);
  const tackle=o.mode==="tackle";
  ensure(!tackle||window.partner,"A Tackle needs an open response for the target.");
  ensure(tackle?o.target!==undefined&&o.cost===undefined:o.cost!==undefined);
  const input:DefenseDeclarationInput={opportunityId:window.id,protectedTargetCharacterId:window.target,
    reactionType:o.mode,manualLabel:o.label,sourceKind:"manual",intendedMechanicalPurpose:o.label,
    godApprovalReason:o.reason,rollRequired:o.target!==undefined,manualTarget:o.target??null,initiativeCost:tackle?3:o.cost!};
  const context=await runtime(tx,c,b.encounter);
  const who={authority:"god-owner" as const,userId:c.user};
  ensure(who.userId===context.ownerUserId);
  (b.interventions??={})[window.id]={actor:entry.id,input};
  return [{actors:[entry.id],private:true,summary:"G.O.D. offered an intervention to "+entry.name,evidence:{input}}];
}
