import "server-only";
import {access} from "@/features/tabletop-interaction/records";
import {queue} from "./adjudication";
import {sql} from "drizzle-orm";
import {applyDirectCreatureHealthInTransaction} from "@/features/tabletop-operations/direct-creature-health-service";
import {applyLocalizedDamageInTransaction,damageFullBodyInTransaction} from "@/features/active-state/active-health-service";
import {publishCharacterStateInvalidationInTransaction} from "@/features/tabletop-operations/tabletop-live-events";
import {ensure,one,type Context,type Tx} from "@/features/tabletop-session/authority";
import {includes,type Audience,type Scene} from "@/features/tabletop-interaction/model";
import {logEvent} from "@/features/tabletop-interaction/records";
import {ownerOf} from "@/features/tabletop-map/records";
import {type Point} from "@/features/tabletop-map/model";
import {type Hazard} from "./hazard-model";

import type {Battle} from "@/features/tabletop-battle/state";
import {runtime} from "@/features/tabletop-battle/clock";
import {syncConditions} from "@/features/tabletop-battle/conditions";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {recordCombatDamageOutcomeInTransaction} from "@/features/tabletop-operations/combat-damage-outcome-service";
import {grant,overlap,battleOccupants,sceneOccupants} from "./hazard-policy";

// Resolve conditions after the step or Round's clock write, in the same
// transaction. A stale in-memory balance must never undo suspension.
type Injury = Parameters<typeof recordCombatDamageOutcomeInTransaction>[2];
const pending = new WeakMap<Battle, Injury[]>();
export async function settleHazards(tx:Tx,c:Context,b:Battle) {
  const injuries = pending.get(b);
  if (!injuries?.length) return;
  const context = await runtime(tx,c,b.encounter);
  for (const injury of injuries) await recordCombatDamageOutcomeInTransaction(tx,context,injury,{});
  pending.delete(b);
  b.engine = await loadInitiativeEngineInTransaction(tx,b.encounter);
  await syncConditions(tx,b);
}

export async function fire(tx:Tx,c:Context,h:Hazard,people:Audience[],cause:string,battle?:Battle){
  const encounter=battle?.encounter;
  ensure(h.state==="Armed"&&h.by===await ownerOf(tx,c.campaign));
  const exposed=people.filter(m=>!includes(h.bypassed,m));
  if(!exposed.length)return false;
  h.hits++;h.version++;
  if(h.once||h.limit&&h.hits>=h.limit)h.state="Triggered";
  for(const m of exposed){
    if(h.reveal)grant(h.readers,m);
    let applied=false;
    let evidence="G.O.D. resolves the effect";
    if(h.damage&&m.id>0){
      const record=await one<{kind:string}>(tx,sql`select npc_kind kind from campaign_character
        where id=${m.id} and campaign_id=${c.campaign} and archived_at is null
        and (is_npc or player_user_id=${m.owner}) for update`);
      // Amounts are explicitly adjudicated final amounts, never raw attacks.
      // Keep anatomy validation and the same Character combat-writer guard.
      try{
        await tx.transaction(async t=>{
          if(h.location!==undefined)await applyLocalizedDamageInTransaction(t,{characterId:m.id,amount:h.damage!,hitLocationNumber:h.location,
            injuryName:h.publicName,injuryNotes:"Environmental injury"},record.kind);
          else await damageFullBodyInTransaction(t,m.id,record.kind,h.damage!);
        });
        applied=true;
        evidence=h.damage+" damage · "+(h.location!==undefined?"hit location "+h.location:"full body");
        await publishCharacterStateInvalidationInTransaction(tx,m.id);
      }catch(error){
        if(!(error instanceof Error)||!/is not part of this anatomy|has no .*anatomy/i.test(error.message))throw error;
        evidence="No damage applied. G.O.D. must review the active anatomy.";
      }
    }
    if(h.damage&&m.id<0){
      ensure(c.scene&&c.session&&encounter);
      await applyDirectCreatureHealthInTransaction(tx,{encounterId:encounter,sceneId:c.scene,sessionId:c.session,campaignId:c.campaign,
        participantId:m.id,effectKind:"health.damage",amount:h.damage,application:h.location!==undefined?"area":"full-body",hitLocationNumber:h.location});
      applied=true;
      evidence="Creature "+m.id+" · "+h.damage+" damage";
    }
    if (applied && battle) {
      const queue=pending.get(battle)??[];
      queue.push({id:`hazard:${h.id}:${h.version}:${m.id}`,targetParticipantId:m.id,
        finalValueJson:{effect:{kind:"health.damage",amount:h.damage},application:{hitLocationNumber:h.location}}});
      pending.set(battle,queue);
    }
    await logEvent(tx,c,h.kind+" · "+h.name,cause+" · "+evidence+" · "+h.reason,m.id>0?m.id:undefined);
  }
  return true;
}

export async function enterHazards(tx:Tx,c:Context,data:Scene,who:Audience,map:string,to:Point,from?:Point,battle?:Battle,footprint={width:1,height:1},exploration?:{party:Audience[];room:import("@/features/tabletop-map/model").Room},triggered?:Set<string>,destination?:Point){
  let changed=false,stop=false;
  for(const h of data.hazards??[]){
    if(h.field?.map!==map||h.trigger!=="entry")continue;
    const inArea=(p:Point)=>overlap(h,p,footprint);
    if(!inArea(to)||from&&inArea(from))continue;
    if(includes(h.bypassed,who))continue;
    if(triggered?.has(h.id)){
      if(h.stop){
        await queue(tx,c,data,h,who,to,"applied",{destination,encounter:battle?.encounter});
        changed=true;stop=true;
      }
      continue;
    }
    if(h.state!=="Armed")continue;
    const mode=h.control&&h.control!=="default"?h.control:(await access(tx,c)).mode;
    if(mode==="manual")continue;
    if(mode==="review"){
      await queue(tx,c,data,h,who,to,"entry",{destination,encounter:battle?.encounter});
      changed=true;stop=true;
      continue;
    }
    const targets=battle?battleOccupants(h,battle):exploration?sceneOccupants(h,exploration.party,data,exploration.room):[who];
    if(await fire(tx,c,h,targets,"Entered at "+to.x+", "+to.y,battle)){
      triggered?.add(h.id);
      changed=true;
      if(h.stop){
        // The effect has already been charged. A second click cannot
        // continue the route until the facilitator releases this actor.
        await queue(tx,c,data,h,who,to,"applied",{destination,encounter:battle?.encounter});
        stop=true;
      }
    }
  }
  return {changed,stop};
}
