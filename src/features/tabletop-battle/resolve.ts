import "server-only";
import {sql} from "drizzle-orm";
import {ensure,rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {resolveDeclaredDefensesIfReadyInTransaction,ruleOnDefenseInterventionInTransaction} from "@/features/tabletop-operations/defense-intervention-service";
import {generateActionEffectPlanInTransaction,applyRoutineCombatConsequencesInTransaction,approveActionEffectPlanInTransaction,
  applyActionEffectPlanInTransaction,declineActionEffectPlanInTransaction,resolveManualActionEffectInTransaction} from "@/features/tabletop-operations/action-effect-plan-service";
import {resolveActionDeclarationInTransaction} from "@/features/tabletop-operations/action-declaration-service";
import {runtime} from "./clock";
import {actor,unresolved,type Battle,type Entry,type Work} from "./state";
import type {Order} from "./model";

async function effects(tx:Tx,b:Battle,plan:number){
  return rows<{id:number;kind:string;status:string;target:number;amount:unknown;result:unknown}>(tx,sql`select id,effect_type kind,status,
    target_participant_id target,coalesce(final_value_json,calculated_value_json) amount,applied_result_json result
    from campaign_session_encounter_effect where plan_id=${plan} and encounter_id=${b.encounter} order by id`);
}
export async function decisions(tx:Tx,b:Battle){
  const results=[];
  for(const w of unresolved(b)){
    const plan=w.plan;
    results.push({work:w.id,label:actor(b,w.actor).name+" · "+w.label,defense:w.defense,plan,effects:plan?await effects(tx,b,plan):[]});
  }
  return results;
}
async function report(tx:Tx,b:Battle,w:Work,status:string,reason?:string):Promise<Entry>{
  const result=w.plan&&await effects(tx,b,w.plan);
  w.settled=status==="applied"||status==="declined";
  const rolls=await rows(tx,sql`select id,result_total as result,label from campaign_session_roll
    where encounter_id=${b.encounter} and pending_action_id=${w.id} order by id`);
  return {summary:actor(b,w.actor).name+" · "+w.label+" · "+(w.settled?status:"G.O.D. review needed"),
    actors:[w.actor],evidence:{review:w.review,declaration:w.declaration,plan:w.plan,result,rolls,status,reason}};
}
export async function resolve(tx:Tx,c:Context,b:Battle,order:Extract<Order,{op:"resolve"|"ruleDefense"|"ruleEffect"}>){
  ensure(!c.player);
  const ctx=await runtime(tx,c,b.encounter);
  const god={authority:"god-owner" as const,userId:c.user};
  const due=unresolved(b);
  ensure(due.length,"No actions are awaiting resolution.");
  const logs:Entry[]=[];
  if(order.op==="ruleDefense"){
    const w=due.find(w=>w.id===order.work);
    ensure(w&&w.defense&&w.defense.includes(order.reaction));
    await ruleOnDefenseInterventionInTransaction(tx,ctx,god,order.reaction,{disposition:order.success?"cancel":"continue",
      defenseSucceeded:order.success,reason:order.reason});
    w.defense=w.defense.filter(id=>id!==order.reaction);
    logs.push({summary:"G.O.D. resolved a defense.",actors:[w.actor],evidence:order});
  }else if(order.op==="ruleEffect"){
    const w=due.find(w=>w.id===order.work);
    ensure(w&&w.plan&&w.declaration);
    if(order.decision==="decline"){
      await declineActionEffectPlanInTransaction(tx,ctx,god,w.plan,order.reason);
      await resolveActionDeclarationInTransaction(tx,ctx,god,w.declaration,order.reason);
      logs.push(await report(tx,b,w,"declined",order.reason));
    }else if(order.decision==="record"){
      ensure(order.effect&&order.outcome);
      await resolveManualActionEffectInTransaction(tx,ctx,god,w.plan,order.effect,order.outcome,order.reason);
      const [row]=await rows<{status:string}>(tx,sql`select status from campaign_session_encounter_effect_plan where id=${w.plan}`);
      logs.push(await report(tx,b,w,row.status,order.reason));
    }else{
      await approveActionEffectPlanInTransaction(tx,ctx,god,w.plan,order.reason);
      logs.push(await report(tx,b,w,await applyActionEffectPlanInTransaction(tx,ctx,god,w.plan),order.reason));
    }
  }else{
    ensure(due.some(w=>!w.plan&&!w.defense?.length),"Resolve the outstanding rulings first.");
    for(const w of due){
      if(w.plan||w.defense?.length)continue;
      const result=await resolveDeclaredDefensesIfReadyInTransaction(tx,ctx,god,w.declaration!);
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
      const pending=unresolved(b).filter(w=>!w.plan);
      for(const w of pending)w.plan=await generateActionEffectPlanInTransaction(tx,ctx,god,w.declaration!);
      for(const w of pending){
        const result=await applyRoutineCombatConsequencesInTransaction(tx,ctx,god,w.declaration!,w.plan);
        logs.push(await report(tx,b,w,result.status));
      }
    }
  }
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  return logs;
}
