import {recordCombatDamageOutcomeInTransaction} from "@/features/tabletop-operations/combat-damage-outcome-service";
import {runtime} from "./clock";
import {loadReview} from "./load";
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

// Read persisted injuries when a participant first receives a clock row,
// including delayed reinforcements. Never apply damage or award credit here.
export async function checkEntryHealth(tx:Tx,c:Context,b:Battle,previous:readonly number[]) {
  const arrivals=b.engine.participants.map(p=>p.characterId).filter(id=>id>0&&!previous.includes(id));
  if(!arrivals.length)return;
  const injured=await rows<{id:number}>(tx,sql`select h.character_id id from campaign_character_active_health h
    where h.character_id in (${sql.join(arrivals.map(id=>sql`${id}`),sql`, `)})
      and (h.total_damage>0 or exists(select 1 from campaign_character_active_health_pool p
        where p.character_id=h.character_id and p.damage>0)) order by h.character_id for update`);
  if(!injured.length)return;
  const context=await runtime(tx,c,b.encounter);
  for(const {id} of injured)await recordCombatDamageOutcomeInTransaction(tx,context,{
    id:`admission:${id}`,targetParticipantId:id,finalValueJson:{effect:{kind:"health.damage",amount:0}},
  },{});
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  await syncConditions(tx,b);
}

export async function movement(tx:Tx,c:Context,a:Actor,b:Battle,mode:"locked"|"snapshot"="locked"){
  const normal=a.ruling||a.waiting?a.capacity:await resolveInitiativeCapacityInTransaction(tx,a.id,c.campaign,initiative(b,a.id).movementMode);
  const load=await loadReview(tx,c,a,b,mode);
  return {...normal,baseMovement:normal.baseMovement*(load.percent??0)/100,load};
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
