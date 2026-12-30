import "server-only";
import {recordRollInTransaction} from "@/features/tabletop-operations/roll-runtime-service";
import {ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {actor,type Battle} from "./state";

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
