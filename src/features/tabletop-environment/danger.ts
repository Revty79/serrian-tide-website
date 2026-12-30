import "server-only";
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

import {grant,overlap} from "./hazard-policy";

export async function fire(tx:Tx,c:Context,h:Hazard,people:Audience[],cause:string,encounter?:number){
  ensure(h.state==="Armed"&&h.by===await ownerOf(tx,c.campaign));
  const exposed=people.filter(m=>!includes(h.bypassed,m));
  if(!exposed.length)return false;
  h.hits++;h.version++;
  if(h.once||h.limit&&h.hits>=h.limit)h.state="Triggered";
  for(const m of exposed){
    if(h.reveal)grant(h.readers,m);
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
      evidence="Creature "+m.id+" · "+h.damage+" damage";
    }
    await logEvent(tx,c,h.kind+" · "+h.name,cause+" · "+evidence+" · "+h.reason,m.id>0?m.id:undefined);
  }
  return true;
}

export async function enterHazards(tx:Tx,c:Context,data:Scene,who:Audience,map:string,to:Point,from?:Point,encounter?:number,footprint={width:1,height:1}){
  let changed=false,stop=false;
  for(const h of data.hazards??[]){
    if(h.field?.map!==map||h.trigger!=="entry"||h.state!=="Armed")continue;
    const inArea=(p:Point)=>overlap(h,p,footprint);
    if(!inArea(to)||from&&inArea(from))continue;
    if(await fire(tx,c,h,[who],"Entered at "+to.x+", "+to.y,encounter)){
      changed=true;
      if(h.stop)stop=true;
    }
  }
  return {changed,stop};
}
