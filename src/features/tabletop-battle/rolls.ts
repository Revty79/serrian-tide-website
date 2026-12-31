import "server-only";
import {recordRollInTransaction} from "@/features/tabletop-operations/roll-runtime-service";
import {sql} from "drizzle-orm";
import {rollReaders} from "./roll-audience";
import {ensure,one,rows,type Tx,type Context} from "@/features/tabletop-session/authority";
import {actor,type Battle,type Entry} from "./state";

// Only the authenticated facilitator advances the clock. A contested
// result is private to the roller and facilitator unless explicitly shared.
export async function roll(tx:Tx,c:Context,b:Battle,id:number,label:string,targetNumber?:number){
  ensure(!c.player&&c.session&&c.scene===b.scene);
  const a=actor(b,id);
  const entry=await recordRollInTransaction(tx,{campaignId:c.campaign,userId:c.user,readAs:"god-owner",canRecordGodOnly:true},
    {sessionId:c.session,sceneId:b.scene,encounterId:b.encounter,rollerCharacterId:id,method:"random",purposeKind:"other",
      visibility:a.player?"private":"god-only",label,targetNumber});
  return {id:entry.id,resultTotal:entry.resultTotal};
}

// Capture only results created by the current serialized encounter command.
// Recipients never receive raw mechanical snapshots, private notes or target IDs.
export async function lastRoll(tx:Tx,encounter:number){
  const row=await one<{id:number}>(tx,sql`select coalesce(max(id),0) id from campaign_session_roll where encounter_id=${encounter}`);
  return row.id;
}
export async function rollReceipts(tx:Tx,c:Context,b:Battle,after:number):Promise<Entry[]>{
  const rolls=await rows<{id:number;roller:number;value:number}>(tx,sql`select id,roller_character_id roller,result_total as value
    from campaign_session_roll where campaign_id=${c.campaign} and session_id=${c.session} and encounter_id=${b.encounter}
    and scene_id=${b.scene} and id>${after} and visibility<>'god-only' order by id`);
  return rolls.flatMap(r=>{
    const a=b.actors.find(member=>member.id===r.roller);
    if(!a?.player)return [];
    return [{summary:a.name+" rolled "+r.value+".",actors:[a.id],private:true,receipt:{roll:r.id,readers:rollReaders(a,b.actors)}}];
  });
}
