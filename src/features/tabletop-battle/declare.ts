import "server-only";
import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {startFirearmPreparationInTransaction} from "@/features/tabletop-operations/firearm-readiness-service";
import {declareFirearmAttackInTransaction} from "@/features/tabletop-operations/firearm-attack-service";
import {linkPlayerCombatRulingOutcomeInTransaction} from "@/features/tabletop-operations/player-combat-ruling-service";
import {createActionDeclarationDraftInTransaction,lockActionDeclarationInTransaction,commitActionDeclarationInTransaction} from "@/features/tabletop-operations/action-declaration-service";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {readOpenDeclarationCheckpoint,finishDeclarationCheckpointChoiceInTransaction} from "@/features/tabletop-operations/declaration-checkpoint-service";
import {ensure,one,type Tx,type Context} from "@/features/tabletop-session/authority";
import {actor,ordinary,type Battle,type Entry,type Locked} from "./state";
import {seal} from "./flow";
import {handle} from "./inventory";
import {prepareSources} from "./source";
import {prepareContests} from "./grapple";
import {planRoutes} from "./path-service";
import {pendingId,persistClock,runtime} from "./clock";

export async function choose(tx:Tx,c:Context,b:Battle,d:Locked):Promise<Entry[]>{
  const remaining=ordinary(b);
  if(!remaining.includes(d.actor)){
    ensure(d.pick.source==="pass"&&!d.pick.use);
    return seal(b,d);
  }
  const group=[...b.sealed,d];
  const pending=remaining.length>1;
  const check=pending?[d]:group;
  await planRoutes(tx,c,b,check);
  await prepareContests(tx,c,b,check);
  // Every actor in a sealed group is rechecked against the original point
  // and their own live membership. Preparing the draft spends nothing.
  const queue=await prepareSources(tx,c,{...b,sealed:[]},check);
  const immediate=queue.find(q=>q.handling&&q.review.cost===0);
  if(immediate?.handling){
    ensure(d.actor===immediate.id&&!b.responding);
    const result=await handle(tx,immediate.context,immediate.who,immediate.handling);
    ensure(!result);
    b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
    return [{summary:actor(b,d.actor).name+" · "+immediate.review.name,actors:[d.actor],evidence:immediate.review}];
  }
  const instant=queue.find(q=>q.preparation&&q.review.cost===0);
  if(instant?.preparation){
    ensure(instant.id===d.actor&&!b.responding,"Finish the other decisions before instant handling.");
    const result=await startFirearmPreparationInTransaction(tx,instant.context,instant.who,instant.preparation);
    ensure(result.status==="completed"&&!result.reused);
    b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
    return [{summary:actor(b,d.actor).name+" · "+instant.review.name,actors:[d.actor],evidence:{result,review:instant.review}}];
  }
  if(pending){
    if(d.review){b.sealed.push(d);return [];}
    return seal(b,d);
  }
  const local=group.filter(s=>!s.review);
  const result:Entry[]=[...b.responding?.events??[]];
  b.sealed=[];
  const drafts=[];
  for(const q of queue){
    if(!q.draft)continue;
    const key=await createActionDeclarationDraftInTransaction(tx,q.context,q.who,q.draft);
    await lockActionDeclarationInTransaction(tx,q.context,q.who,key);
    drafts.push({...q,key});
  }
  for(const {handling,context,who,id,review} of queue){
    if(!handling)continue;
    const resultIds=await handle(tx,context,who,handling);
    ensure(resultIds);
    b.work.push({...resultIds,actor:id,source:"authored",label:review.name,gear:true,review});
    result.push({summary:actor(b,id).name+" began "+review.name,actors:[id],evidence:{review,...resultIds}});
  }
  for(const {preparation,context,who,id,review} of queue){
    if(!preparation)continue;
    const {preparationId,pendingActionId,reused}=await startFirearmPreparationInTransaction(tx,context,who,preparation);
    ensure(!reused&&pendingActionId);
    const {key}=await one<{key:number}>(tx,sql`select id as key from campaign_session_encounter_action_declaration
      where encounter_id=${b.encounter} and pending_action_id=${pendingActionId} and actor_character_id=${id}`);
    b.work.push({id:pendingActionId,actor:id,source:"authored",label:review.name,equipment:preparationId,review,declaration:key});
    result.push({summary:actor(b,id).name+" began "+review.name,actors:[id],evidence:{review,preparationId,pendingActionId}});
  }
  for(const {shot,context,who,id,review} of queue){
    if(!shot)continue;
    const {attackId,status}=await declareFirearmAttackInTransaction(tx,context,who,{...shot,idempotencyKey:randomUUID(),
      roll:{method:"random",visibility:who.authority==="player"?"private":"god-only"}});
    const row=await one<{action:number;declaration:number}>(tx,sql`select coalesce(aim_pending_action_id,trigger_pending_action_id) as action,
      coalesce(aim_declaration_id,trigger_declaration_id) as declaration from campaign_session_encounter_firearm_attack
      where encounter_id=${b.encounter} and id=${attackId} and actor_participant_id=${id}`);
    ensure(row.action&&row.declaration);
    const aim=status==="aiming",label=(aim?"Aim · ":"")+review.name;
    b.work.push({id:row.action,actor:id,source:"authored",label,shot:attackId,aim,review,declaration:row.declaration});
    result.push({summary:actor(b,id).name+" began "+label,actors:[id],evidence:{review,attackId,...row}});
  }
  for(const {key,context,who,id,review,draft} of drafts){
    const action=await commitActionDeclarationInTransaction(tx,context,who,key,
      {method:"random",visibility:who.authority==="player"?"private":"god-only"});
    if(review.approval&&draft.sourceKind==="weapon")await linkPlayerCombatRulingOutcomeInTransaction(tx,context,context.ownerUserId,review.approval,{declarationId:key});
    b.work.push({id:action,actor:id,label:review.name,source:"authored",review,declaration:key,cell:review.melee?actor(b,review.target).at:undefined});
    result.push({summary:actor(b,id).name+" began "+review.name,actors:[id],evidence:{review,action,key}});
  }
  if(b.costs)b.costs=b.costs.filter(r=>!group.some(p=>p.actor===r.actor));
  if(b.distances)b.distances=b.distances.filter(r=>!group.some(p=>p.actor===r.actor));
  if(queue.length)b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  const before=b.engine;
  const ids=[];
  for(const pick of local)if(!["pass","hold"].includes(pick.pick.source))ids.push(await pendingId(tx));
  for(const entry of local)result.push(...seal(b,entry,ids));
  // A response at a tied opportunity may already have opened the same
  // checkpoint. Hold, Pass and movement must finish it too, even if no
  // remaining player chose an authored source.
  const checkpoint=await readOpenDeclarationCheckpoint(tx,b.encounter);
  if(queue.length||checkpoint){
    const context=queue[0]?.context??await runtime(tx,c,b.encounter);
    if(local.length){
      ensure(checkpoint);
      await persistClock(tx,c,b,before);
      for(const request of local){
        const source=request.pick.source;
        await finishDeclarationCheckpointChoiceInTransaction(tx,checkpoint.id,{participantId:request.actor,
          kind:source==="hold"?"hold":source==="pass"?"pass":"action",declarationId:null,reactionId:null},context);
      }
    }
    ensure(!await readOpenDeclarationCheckpoint(tx,b.encounter),"Finish the simultaneous decisions first.");
    b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  }
  delete b.responding;
  return result;
}
