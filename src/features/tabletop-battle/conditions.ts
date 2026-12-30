import "server-only";
import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {ensure,rows,type Tx,type Context} from "@/features/tabletop-session/authority";
import {combatConditionState} from "@/features/tabletop-operations/combat-condition-state";
import {ruleCombatConditionInTransaction} from "@/features/tabletop-operations/combat-condition-service";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {resolveInitiativeCapacityInTransaction} from "@/features/tabletop-operations/initiative-capacity-service";
import {setInitiativeParticipationStatus} from "@/features/tabletop-operations/initiative-runtime";
import {actor,initiative,type Actor,type Battle,type Entry} from "./state";
import type {Order} from "./model";

// The relational encounter owns incapacitation, including effects that
// mature during a clock transition after the Scene marker was written.
export async function syncConditions(tx:Tx,b:Battle){
  const facts=await rows<{id:number;local:unknown}>(tx,sql`select character_id id,
    jsonb_build_object('combatCondition',local_state_json->'combatCondition','defeat',local_state_json->'defeat') as local
    from campaign_session_encounter_participant where encounter_id=${b.encounter}`);
  for(const {id,local} of facts){
    const a=b.actors.find(p=>p.id===id);
    if(!a)continue;
    const condition=combatConditionState(local);
    if(condition.status==="able"){delete a.unable;continue;}
    a.unable=condition.status;
    delete a.disposition;
    if(a.frozen?.action)delete a.frozen.action;
    for(const other of b.actors)if(other.heldBy===id)delete other.heldBy;
  }
  return facts;
}

export async function movement(tx:Tx,c:Context,a:Actor,b:Battle){
  if(a.ruling||a.waiting)return a.capacity;
  const p=initiative(b,a.id);
  return resolveInitiativeCapacityInTransaction(tx,a.id,c.campaign,p.movementMode);
}

export async function ruleCondition(tx:Tx,c:Context,b:Battle,o:Extract<Order,{op:"condition"}>):Promise<Entry[]>{
  const a=actor(b,o.actor);
  ensure(!c.player&&!a.absent&&!a.waiting);
  const member=(await syncConditions(tx,b)).find(p=>p.id===a.id);
  ensure(member);
  const previous=combatConditionState(member.local);
  ensure(previous.status!==o.status&&previous.status!=="dead"&&previous.status!=="defeated",
    "Death or defeat requires source-linked recovery. Check the character’s current condition.");
  ensure(o.status==="incapacitated"?o.treatment!==undefined:o.treatment===undefined);
  const before=initiative(b,a.id).currentInitiative;
  const ruling=await ruleCombatConditionInTransaction(tx,b.encounter,{authority:"god-owner",userId:c.user},{
    participantId:a.id,expectedRevision:previous.revision,status:o.status,reason:o.reason,
    requestKey:randomUUID(),initiativeTreatment:o.treatment});
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  await syncConditions(tx,b);
  if(!a.unable&&!a.frozen)b.engine=setInitiativeParticipationStatus(b.engine,a.id,"active");
  return [{actors:[a.id],summary:a.name+" · "+ruling.status,evidence:{before,after:initiative(b,a.id).currentInitiative,previous,ruling}}];
}
