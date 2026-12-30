"use server";
import {z} from "zod";
import {db} from "@/db";
import {requireSession} from "@/lib/server-access";
import {envelope} from "@/features/tabletop-session/commands";
import {authorize,ensure,Refusal} from "@/features/tabletop-session/authority";
import {current} from "./records";
import {windows,prepareResponses} from "./response";
import {candidate,matching,list,inspectSource} from "./source";
import {selection} from "./model";

const query=envelope.pick({campaign:true,session:true,scene:true,player:true,playRevision:true}).extend({
  token:z.uuid(),actor:z.int(),opportunity:z.int().positive().optional(),choice:selection.optional()
}).strict();
export async function reviewAction(input:unknown){
  const {user}=await requireSession();
  try{
    const {token,actor:id,choice,opportunity,...scope}=query.parse(input);
    return await db.transaction(async tx=>{
      const c=await authorize(tx,{user:user.id,...scope},scope.player?"player":"owner",true);
      const b=(await current(tx,c,true))?.data;
      ensure(b&&b.token===token&&c.scene===b.scene&&c.status==="active"&&c.sceneStatus==="active"&&!b.reconciled);
      const a=b.actors.find(a=>a.id===id);
      ensure(a&&(c.player?c.player===id&&a.player===c.user:!a.player));
      const pending=await windows(tx,b,c);
      if(opportunity){
        const response=pending.find(w=>w.id===opportunity&&w.responder===id&&!w.requiresReview);
        ensure(response&&!b.paused);
        const {choices}=await prepareResponses(tx,c,b,response);
        return {kind:"responses" as const,choices:choices.map(({key,label,cost})=>({key,label,cost}))};
      }
      ensure(!b.ended&&!pending.length);
      if(choice){
        if(a.player){
          const {measure}=await candidate(tx,c,b,id,choice);
          const record=measure&&matching(b,measure);
          if(measure&&!record?.accepted)return {kind:"measure" as const,measure,waiting:!!record&&record.accepted===undefined,rejection:record?.reason};
        }
        const {review}=await inspectSource(tx,c,b,id,choice);
        return {kind:"review" as const,review};
      }
      const {options}=await list(tx,c,b,id);
      return {kind:"options" as const,options:options.map(({key,kind,name,instanceId,rangeMode,modes,distanceUnit,handedness,unavailable,preparation})=>
        ({key,kind,name,instanceId,rangeMode,handedness,unavailable,modes,distanceUnit,preparation:preparation?{stock:preparation.stock,max:preparation.single}:undefined}))};
    });
  }catch(error){
    return {kind:"error" as const,message:error instanceof Refusal?error.message:"Unable to prepare this action. Review the active equipment, timing and check with the G.O.D."};
  }
}
