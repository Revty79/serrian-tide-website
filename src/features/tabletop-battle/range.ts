import "server-only";
import {randomBytes} from "node:crypto";
import {createPlayerCombatRulingRequestInTransaction,ruleOnPlayerCombatRequestInTransaction} from "@/features/tabletop-operations/player-combat-ruling-service";
import {ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {runtime} from "./clock";
import {candidate,matching} from "./source";
import {ordinary,type Entry,type Battle} from "./state";
import type {Order} from "./model";

export async function distanceRequest(tx:Tx,c:Context,b:Battle,o:Extract<Order,{op:"range"|"distance"}>):Promise<Entry[]>{
  if(o.op==="range"){
    ensure(o.actor===c.player);
    const {context,measure,who,source}=await candidate(tx,c,b,o.actor,o.selection);
    ensure(measure&&who.authority==="player"&&who.userId===c.user&&!matching(b,measure)?.accepted);
    const previous=matching(b,measure);
    ensure(!previous||previous.accepted===false,"Already waiting for the G.O.D.");
    const {requestId}=await createPlayerCombatRulingRequestInTransaction(tx,context,who,{
      requestType:"weapon-distance",targetParticipantId:measure.target,sourceKind:source.kind,sourceRef:source.ref,sourceInstanceId:source.instanceId,
      intent:"Use "+measure.name,blockedReason:"Confirm the range for this attack.",idempotencyKey:randomBytes(16).toString("hex"),
      frozenRequest:{attackMode:"ranged",distance:measure.distance,unit:measure.unit,firingModeId:measure.firingMode??null}
    });
    (b.distances??=[]).push({...measure,id:requestId});
    return [{summary:"Distance confirmation requested.",actors:[o.actor],evidence:{requestId,measure},private:true}];
  }
  const r=b.distances?.find(r=>r.id===o.request);
  ensure(!c.player&&r&&r.accepted===undefined&&ordinary(b).includes(r.actor));
  await ruleOnPlayerCombatRequestInTransaction(tx,await runtime(tx,c,b.encounter),c.user,r.id,{
    status:o.accept?"approved":"rejected",response:o.reason,ruling:{distance:r.distance,unit:r.unit,
      beyondLongModifier:o.modifier??null,beyondLongReason:o.modifier===undefined?"":o.reason}
  });
  r.accepted=o.accept;r.reason=o.reason;r.modifier=o.modifier;
  return [{summary:o.accept?"Distance confirmed.":"Distance rejected.",actors:[r.actor],evidence:o,private:true}];
}
