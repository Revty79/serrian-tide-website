import {site} from "./admission";
import "server-only";
import {sql} from "drizzle-orm";
import {ensure,rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {resolveDeclaredDefensesIfReadyInTransaction,ruleOnDefenseInterventionInTransaction} from "@/features/tabletop-operations/defense-intervention-service";
import {generateActionEffectPlanInTransaction,applyRoutineCombatConsequencesInTransaction,ruleOrdinaryAttackConsequenceInTransaction,
  ruleIncomingActionEffectInTransaction,confirmActionEffectRulingInTransaction,declineActionEffectPlanInTransaction,resolveManualActionEffectInTransaction} from "@/features/tabletop-operations/action-effect-plan-service";
import {commitFirearmAttackTriggerInTransaction,fireFirearmAttackInTransaction,finalizeFirearmAttackConsequencesInTransaction} from "@/features/tabletop-operations/firearm-attack-service";
import {reconcileFirearmPreparationAfterResponderInTransaction} from "@/features/tabletop-operations/firearm-readiness-service";
import {controller} from "./source";
import {runtime} from "./clock";
import {areas} from "./magic";
import {actor,unresolved,type Battle,type Entry,type Work} from "./state";
import type {Order} from "./model";

async function effects(tx:Tx,b:Battle,plan:number){
  const result=await rows<{original:string|null;base:string|null;final:string|null;explanation:(string|{message?:string})[]|null;locations:{number:number;name:string;poolKey:string|null}[]|null;id:number;kind:string;status:string;target:number;amount:unknown;result:unknown;summary:string|null;reason:string;ordinary:boolean;location:number|null;supported:boolean}>(tx,sql`select id,effect_type kind,status,
    authored_value_json#>>'{incomingOriginalEffect,kind}' as original,
    authored_value_json#>>'{incomingOriginalEffect,amount}' as base,
    final_value_json#>>'{effect,amount}' as final,
    authored_value_json#>'{incomingEffectResolution,issues}' as explanation,
    target_participant_id target,applied_result_json->>'summary' summary,amendment_reason reason,
    effect_key=('ordinary-attack:target:'||target_participant_id) as ordinary,application_supported as supported,
    authored_value_json#>'{incomingEffectResolution,input,target,applicationLocations}' as locations,
    coalesce(final_value_json,authored_value_json)->'application'->'hitLocationNumber' as location,coalesce(final_value_json,calculated_value_json) amount,applied_result_json result
    from campaign_session_encounter_effect where plan_id=${plan} and encounter_id=${b.encounter} order by id`);
  return result.map(({locations,explanation,...e})=>({...e,
    explanation:Array.isArray(explanation)?explanation.flatMap(v=>typeof v==="string"?[v]:typeof v?.message==="string"?[v.message]:[]):[],
    locations:locations?.filter(l=>!!l.poolKey).map(({number,name})=>({number,name}))??null}));
}
export async function decisions(tx:Tx,b:Battle){
  const results=[];
  for(const w of unresolved(b)){
    const plan=w.plan;
    results.push({work:w.id,label:actor(b,w.actor).name+" · "+w.label,defense:w.defense,areas:w.review?.areas,plan,effects:plan?await effects(tx,b,plan):[]});
  }
  return results;
}
async function report(tx:Tx,b:Battle,w:Work,status:string,reason?:string):Promise<Entry>{
  const result=w.plan&&await effects(tx,b,w.plan);
  const plan=w.plan;
  const done=status==="applied"||status==="declined";
  w.settled=done&&!w.portion;
  if(done&&w.portion){
    delete w.portion;
    delete w.plan;
  }
  const rolls=await rows(tx,sql`select id,result_total as result,label from campaign_session_roll
    where encounter_id=${b.encounter} and pending_action_id=${w.id} order by id`);
  return {summary:actor(b,w.actor).name+" · "+w.label+" · "+(done?status:"G.O.D. review needed"),
    actors:[w.actor],evidence:{review:w.review,declaration:w.declaration,plan,result,rolls,status,reason}};
}
export async function resolve(tx:Tx,c:Context,b:Battle,order:Extract<Order,{op:"resolve"|"incoming"|"ruleDefense"|"ruleEffect"|"ruleHit"}>){
  ensure(!c.player);
  const ctx=await runtime(tx,c,b.encounter);
  const god={authority:"god-owner" as const,userId:c.user};
  const due=unresolved(b);
  ensure(due.length,"No actions are awaiting resolution.");
  const logs:Entry[]=[];
  if(order.op==="ruleDefense"){
    const w=due.find(w=>w.id===order.work);
    ensure(w&&w.defense&&w.defense.includes(order.reaction));
    await ruleOnDefenseInterventionInTransaction(tx,ctx,god,order.reaction,{disposition:order.success?"continue-modified":"continue",
      modifiedOutcome:order.success?"Defense stops impact. Keep elapsed time and any paid costs.":undefined,
      defenseSucceeded:order.success,reason:order.reason});
    // A paid action must still finish its effect plan. Preserve the first
    // comparison and the individual decisions. A stop prevents impact
    // without cancelling an already completed action or refunding it.
    const updated=await rows(tx,sql`update campaign_session_encounter_action_declaration d
      set defense_resolution_json=defense_resolution_json || jsonb_build_object(
        'tableRulings',coalesce(defense_resolution_json->'tableRulings','[]'::jsonb) || ${JSON.stringify([{...order,by:c.user}])}::jsonb,
        'originalActionDisposition',case when exists(select 1 from campaign_session_encounter_reaction r
          where r.encounter_id=d.encounter_id and r.pending_action_id=d.pending_action_id and r.status='needs-ruling')
          then 'awaiting-god-ruling'
          when ${order.success} or defense_resolution_json#>>'{objective,attackStopped}'='true'
            or defense_resolution_json->'tableRulings' @> '[{"success":true}]'::jsonb then 'stopped'
          else 'continue' end)
      where d.id=${w.declaration} and d.encounter_id=${b.encounter} and d.pending_action_id=${w.id}
        and d.defense_resolution_json->>'originalActionDisposition'='awaiting-god-ruling' returning id`);
    ensure(updated.length===1);
    w.defense=w.defense.filter(id=>id!==order.reaction);
    logs.push({summary:"G.O.D. resolved a defense.",actors:[w.actor],evidence:order});
  }else if(order.op==="incoming"){
    const w=due.find(w=>w.id===order.work);
    ensure(w?.plan&&w.declaration);
    const e=(await effects(tx,b,w.plan)).find(item=>item.id===order.effect&&!item.ordinary&&item.original);
    ensure(e&&e.status==="requires-god-ruling","Check which incoming effect still needs a ruling.");
    ensure((order.decision==="damage"||order.decision==="healing")===(order.amount!==undefined),"Specify the amount for this ruling.");
    ensure(order.decision!=="location"||order.location!==undefined,"Choose a location to recheck.");
    if(order.location!==undefined)ensure(e.locations?.some(l=>l.number===order.location),"Choose an available location.");
    await ruleIncomingActionEffectInTransaction(tx,ctx,god,w.plan,e.id,{disposition:order.decision,amount:order.amount,
      hitLocationNumber:order.location,reason:order.reason});
    logs.push({summary:"G.O.D. reviewed the effect on "+actor(b,e.target).name,actors:[e.target],private:true,
      evidence:{prior:e,order,updated:await effects(tx,b,w.plan)}});
  }else if(order.op==="ruleHit"){
    const w=due.find(w=>w.id===order.work);
    ensure(w?.plan&&w.declaration);
    const entry=(await effects(tx,b,w.plan)).find(e=>e.id===order.effect&&e.ordinary);
    ensure(entry&&["calculated","requires-god-ruling","approved"].includes(entry.status),"That hit is no longer open for review.");
    await ruleOrdinaryAttackConsequenceInTransaction(tx,ctx,god,w.plan,{targetParticipantId:entry.target,
      hitLocationNumber:order.location,reason:order.reason,finalDamage:order.damage,injuryName:order.injury,
      defeated:order.defeated,defeatValueXp:order.xp});
    logs.push({summary:"G.O.D. reviewed the hit on "+actor(b,entry.target).name,actors:[entry.target],private:true,
      evidence:{prior:entry,order,updated:await effects(tx,b,w.plan)}});
  }else if(order.op==="ruleEffect"){
    const w=due.find(w=>w.id===order.work);
    ensure(w&&w.plan&&w.declaration);
    if(order.decision==="decline"){
      await declineActionEffectPlanInTransaction(tx,ctx,god,w.plan,order.reason);
      logs.push(await report(tx,b,w,"declined",order.reason));
    }else if(order.decision==="record"){
      ensure(order.effect&&order.outcome);
      await resolveManualActionEffectInTransaction(tx,ctx,god,w.plan,order.effect,order.outcome,order.reason);
      const [row]=await rows<{status:string}>(tx,sql`select status from campaign_session_encounter_effect_plan where id=${w.plan}`);
      logs.push(await report(tx,b,w,row.status,order.reason));
    }else{
      logs.push(await report(tx,b,w,await confirmActionEffectRulingInTransaction(tx,ctx,god,w.plan,order.reason),order.reason));
    }
  }else{
    const board=b.field&&order.areas?.length?await site(tx,c,b.field):undefined;
    const selected=new Map(order.areas?.map(s=>[s.work,s.groups]));
    ensure(selected.size===(order.areas?.length??0)&&[...selected.keys()].every(id=>due.some(w=>w.id===id&&!w.plan&&w.review?.areas?.length)));
    ensure(due.some(w=>!w.plan&&!w.defense?.length),"Resolve the outstanding rulings first.");
    for(const w of due){
      if(w.plan||w.defense?.length||w.aim)continue;
      if(w.gear||w.equipment){
        await reconcileFirearmPreparationAfterResponderInTransaction(tx,w.declaration!,c.user);
        const [row]=await rows<{status:string}>(tx,sql`select status from campaign_session_encounter_action_declaration
          where id=${w.declaration} and pending_action_id=${w.id} and encounter_id=${b.encounter}`);
        ensure(row?.status==="resolved","Review the inventory to complete this action.");
        w.settled=true;
        logs.push({summary:actor(b,w.actor).name+" · "+w.label+" completed",actors:[w.actor],evidence:{preparation:w.equipment}});
        continue;
      }
      const span=w.portion&&b.engine.pendingActions.find(p=>p.id===w.id);
      const result=await resolveDeclaredDefensesIfReadyInTransaction(tx,ctx,god,w.declaration!,
        span?span.expectedCompletionInitiative+span.remainingInitiativeCost:undefined);
      if(result&&result.status!=="resolved"){
        const review=await rows<{id:number}>(tx,sql`select id from campaign_session_encounter_reaction
          where encounter_id=${b.encounter} and pending_action_id=${w.id} and status='needs-ruling'`);
        w.defense=review.map(row=>row.id);
        ensure(w.defense.length,"Resolve the missing response roll first.");
      }
      if(result)logs.push({summary:w.label+" · "+(result.attackStopped?"stopped":result.status),actors:[w.actor],evidence:result});
    }
    b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
    if(!unresolved(b).some(w=>w.defense?.length)){
      // Calculate every same-point result before applying any injury. The
      // first casualty cannot invalidate a second independent commitment.
      const pending=unresolved(b).filter(w=>!w.plan&&!w.aim);
      for(const w of pending){
        if(w.shot){
          const a=actor(b,w.actor);
          const result=await fireFirearmAttackInTransaction(tx,ctx,controller(a,ctx.ownerUserId),w.shot,
            {method:"random",visibility:a.player?"private":"god-only"},true);
          ensure(!result.waitingForDefenseRolls,"Resolve the remaining responses first.");
          if(result.effectPlanId)w.plan=result.effectPlanId;
          else if(result.reused&&result.status==="fired-awaiting-timing")
            w.plan=await finalizeFirearmAttackConsequencesInTransaction(tx,ctx,c.user,w.shot);
          logs.push({summary:w.label+" · "+result.roundsConsumed+" fired",actors:[w.actor],evidence:result});
        }else w.plan=await generateActionEffectPlanInTransaction(tx,ctx,god,w.declaration!,undefined,
          areas(b,w.review?.areas??[],selected.get(w.id)??[],board?.area));
      }
      for(const w of pending){
        if(!w.plan)continue;
        const result=await applyRoutineCombatConsequencesInTransaction(tx,ctx,god,w.declaration!,w.plan);
        logs.push(await report(tx,b,w,result.status));
      }
      for(const w of due.filter(w=>w.shot&&w.aim)){
        const a=actor(b,w.actor);
        const next=await commitFirearmAttackTriggerInTransaction(tx,ctx,controller(a,ctx.ownerUserId),w.shot!,
          {method:"random",visibility:a.player?"private":"god-only"});
        const [declaration]=await rows<{id:number}>(tx,sql`select id from campaign_session_encounter_action_declaration
          where pending_action_id=${next} and encounter_id=${b.encounter}`);
        ensure(declaration&&w.review);
        w.settled=true;
        b.work.push({...w,settled:false,id:next,aim:false,label:w.review.name,declaration:declaration.id});
        logs.push({summary:a.name+" finished aiming.",actors:[w.actor],evidence:{shot:w.shot,next}});
      }
    }
  }
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  return logs;
}
