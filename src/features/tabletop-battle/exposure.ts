import "server-only";
import {and,eq,inArray} from "drizzle-orm";
import {campaignSessionPeriodicHealthEffect as periodic} from "@/db/tabletop-operations-schema";
import {campaignCharacter} from "@/db/realm-schema";
import {bindPeriodicHealthEffectInTransaction} from "@/features/tabletop-operations/duration-lifecycle-service";
import {recordCombatDamageOutcomeInTransaction} from "@/features/tabletop-operations/combat-damage-outcome-service";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {ensure,type Context,type Tx} from "@/features/tabletop-session/authority";
import {syncConditions} from "./conditions";
import {runtime} from "./clock";
import {actor,type Battle,type Entry} from "./state";
import type {Order} from "./model";

export async function exposures(tx:Tx,b:Battle){
  return tx.select({id:periodic.id,character:periodic.characterId,source:periodic.sourceId,kind:periodic.sourceKind,
    remaining:periodic.remainingApplications,interval:periodic.frequency,amount:periodic.amount})
    .from(periodic).where(and(eq(periodic.encounterId,b.encounter),eq(periodic.status,"active"),inArray(periodic.sourceKind,["poison","venom"])));
}

// The facilitator supplies the final effect after reviewing protections.
// Species, free-text attack descriptions and CON alone never supply dosage.
export async function adjudicateExposure(tx:Tx,c:Context,b:Battle,o:Extract<Order,{op:"exposure"|"antidote"}>):Promise<Entry[]>{
  const target=actor(b,o.actor);
  ensure(!c.player&&!target.waiting&&!target.absent);
  const context=await runtime(tx,c,b.encounter);
  const current=(await exposures(tx,b)).filter(effect=>effect.character===target.id);
  if(o.op==="antidote"){
    ensure(current.some(entry=>entry.id===o.effect),"This exposure is no longer active.");
    await tx.update(periodic).set({status:"closed",completedAt:new Date(),closeReason:o.reason,updatedAt:new Date()})
      .where(and(eq(periodic.encounterId,b.encounter),eq(periodic.id,o.effect),eq(periodic.status,"active")));
    return [{actors:[target.id],summary:"Ended an exposure for "+target.name,private:true,evidence:o}];
  }
  const source=actor(b,o.source);
  ensure(!source.waiting&&!source.absent);
  ensure(!current.length||o.overlap,"Review the existing exposure before explicitly allowing another.");
  const [profile]=target.id>0?await tx.select({kind:campaignCharacter.npcKind}).from(campaignCharacter).where(and(
    eq(campaignCharacter.id,target.id),eq(campaignCharacter.campaignId,c.campaign))):[];
  const effect=await bindPeriodicHealthEffectInTransaction(tx,{...context,stepNumber:b.engine.runtime.stepNumber,roundNumber:b.engine.runtime.roundNumber},{
    characterId:target.id,sourceKind:o.kind,sourceId:source.id+" · "+o.name,applicationKey:"exposure:"+b.token,
    effectKind:"health.damage",amount:o.damage,application:o.location===undefined?"full-body":"localized",hitLocationNumber:o.location,
    frequency:o.interval,applications:o.count,firstApplication:o.immediate?"immediate":"next-interval",npcKind:profile?.kind??"race",
  });
  if(o.immediate){
    await recordCombatDamageOutcomeInTransaction(tx,context,{id:`hazard:exposure:${effect}`,targetParticipantId:target.id,
      finalValueJson:{effect:{kind:"health.damage",amount:o.damage},application:{hitLocationNumber:o.location}}},{});
    b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
    await syncConditions(tx,b);
  }
  return [{actors:[target.id],summary:source.name+" · "+o.name+" on "+target.name,private:true,evidence:{...o,effect}}];
}
