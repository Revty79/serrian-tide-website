import "server-only";
import {isDeepStrictEqual} from "node:util";
import {sql} from "drizzle-orm";
import {campaignSessionEncounterInitiative} from "@/db/tabletop-operations-schema";
import {one,ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {ownerOf} from "@/features/tabletop-map/records";
import {lockOwnedEncounterRuntimeInTransaction,loadInitiativeEngineInTransaction,
  persistInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import type {InitiativeEngineState} from "@/features/tabletop-operations/initiative-runtime";
import type {Battle} from "./state";

export async function runtime(tx:Tx,c:Context,encounter:number){
  const owner=await ownerOf(tx,c.campaign);
  const context=await lockOwnedEncounterRuntimeInTransaction(tx,encounter,owner);
  ensure(context.campaignId===c.campaign&&context.sessionId===c.session&&context.sceneId===c.scene&&
    context.sessionStatus==="active"&&context.sceneStatus==="active"&&context.encounterStatus==="active");
  return {...context,tabletopBattle:true};
}
export async function pendingId(tx:Tx){
  const {id}=await one<{id:number}>(tx,sql`select nextval(pg_get_serial_sequence('campaign_session_encounter_pending_action','id'))::integer as id`);
  return id;
}

// Gameplay uses the existing relational clock, participant balances and action
// records. Only decision state and its immutable evidence belong to the Scene.
export async function persistClock(tx:Tx,c:Context,b:Battle,before?:InitiativeEngineState){
  ensure(c.session&&c.scene===b.scene);
  if(before&&isDeepStrictEqual(before,b.engine))return;
  const context=await runtime(tx,c,b.encounter);
  if(!before){
    await tx.insert(campaignSessionEncounterInitiative).values({...b.engine.runtime,sceneId:b.scene,sessionId:c.session,campaignId:c.campaign});
    before=await loadInitiativeEngineInTransaction(tx,b.encounter);
  }
  // Only these specific actions can resume. An injury, confirmed departure
  // or explicit abandonment still closes any unfired portions.
  const tabletopSuspensions=new Set(b.actors.flatMap(a=>a.frozen?.action?[a.frozen.action]:a.disposition?[a.disposition]:[]));
  await persistInitiativeEngineInTransaction(tx,{...context,tabletopSuspensions},before,b.engine);
  // Modifier expiry and Form changes can affect capacity during settlement.
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter,b.reconciled);
}
