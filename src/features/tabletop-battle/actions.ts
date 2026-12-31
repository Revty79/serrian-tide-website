"use server";
import {z} from "zod";
import {db} from "@/db";
import {sql} from "drizzle-orm";
import {entries} from "./timeline";
import type {Battle} from "./state";
import {requireSession} from "@/lib/server-access";
import {envelope} from "@/features/tabletop-session/commands";
import {authorize,ensure,one,rows,Refusal} from "@/features/tabletop-session/authority";
import {endReview} from "./rewards";
import {inspectRecords} from "./corrections";
import {current,history} from "./records";
import {windows,prepareResponses} from "./response";
import {inventory,checkHandling} from "./inventory";
import {withBattleRules} from "./authority";
import {optionsForRuling} from "./source-ruling";
import {groups} from "./magic";
import {candidate,matching,list,inspectSource} from "./source";
import {guardPlay} from "@/features/tabletop-multiplayer/state";
import {proposal} from "./automation";
import {selection} from "./model";

const query=envelope.pick({campaign:true,session:true,scene:true,player:true,playRevision:true}).extend({
  token:z.uuid(),records:z.literal(true).optional(),rulings:z.literal(true).optional(),spellKey:selection.shape.key.optional(),gear:z.literal(true).optional(),actor:z.int(),opportunity:z.int().positive().optional(),choice:selection.optional()
}).strict();
export async function reviewAction(input:unknown){
  const {user}=await requireSession();
  try{
    const {token,records,rulings,spellKey,gear,actor:id,choice,opportunity,...scope}=query.parse(input);
    return await db.transaction(async tx=>{
      const c=await authorize(tx,{user:user.id,...scope},scope.player?"player":"owner",true);
      const b=(await current(tx,c,true))?.data;
      ensure(b&&b.token===token&&c.scene===b.scene&&c.status==="active"&&c.sceneStatus==="active"&&!b.reconciled);
      if(records){
        ensure(!c.player&&!b.ended);
        const {data,review}=await inspectRecords(tx,c,b,id);
        return {kind:"records" as const,review,...data};
      }
      if(rulings){
        const {options,opponents,choices}=await optionsForRuling(tx,c,b,id);
        return {kind:"rulings" as const,opponents,options:options.map(({key,name,missing,target})=>({key,name,missing,target})),
          checks:choices.map(({key,name})=>({key,name}))};
      }
      const a=b.actors.find(a=>a.id===id);
      ensure(a&&(c.player?c.player===id&&a.player===c.user:!a.player));
      const pending=await windows(tx,b,c);
      if(opportunity){
        const response=pending.find(w=>w.id===opportunity&&w.responder===id&&!w.requiresReview);
        ensure(response&&!b.paused);
        const {choices}=await withBattleRules(tx,c,b,()=>prepareResponses(tx,c,b,response));
        return {kind:"responses" as const,choices:choices.map(({key,label,cost})=>({key,label,cost}))};
      }
      ensure(!b.ended&&!pending.length);
      if(gear||choice?.gear){
        const {context,who}=await list(tx,c,b,id);
        if(choice?.gear){
          const result=await withBattleRules(tx,c,b,()=>checkHandling(tx,b,context,who,id,choice));
          if(result.kind==="cost")return {kind:"cost" as const,key:result.move.requestKey,name:result.name};
          return {kind:"review" as const,review:result.review};
        }
        const {options,containers}=await inventory(tx,id,who.userId);
        return {kind:"gear" as const,containers:containers.filter(c=>c.open),
          options:options.map(({key,name,details,max,instanceId})=>({key,name,max,instanceId,
            unavailable:details.kind!=="handle"&&details.cost===null,stow:details.kind==="handle"&&details.operation==="stow",fill:details.kind==="fill"}))};
      }
      if(spellKey){
        const {options,who}=await list(tx,c,b,id);
        const source=options.find(s=>s.key===spellKey&&(s.kind==="spell"||s.ref.startsWith("item-power:"))&&!s.unavailable);
        ensure(source);
        return {kind:"spell" as const,groups:await withBattleRules(tx,c,b,()=>groups(tx,id,who.userId,source.ref))};
      }
      if(choice){
        if(a.player&&!choice.spell){
          const {measure}=await candidate(tx,c,b,id,choice);
          const record=measure&&matching(b,measure);
          if(measure&&!record?.accepted)return {kind:"measure" as const,measure,waiting:!!record&&record.accepted===undefined,rejection:record?.reason};
        }
        const {review}=await withBattleRules(tx,c,b,()=>inspectSource(tx,c,b,id,choice));
        return {kind:"review" as const,review};
      }
      const {options}=await list(tx,c,b,id);
      return {kind:"options" as const,options:options.map(({key,kind,ref,position,name,instanceId,rangeMode,modes,distanceUnit,handedness,unavailable,preparation})=>
        ({key,kind,position,grouped:kind==="spell"||ref.startsWith("item-power:"),name,instanceId,rangeMode,handedness,unavailable,modes,distanceUnit,preparation:preparation?{stock:preparation.stock,max:preparation.single}:undefined}))};
    });
  }catch(error){
    return {kind:"error" as const,message:error instanceof Refusal?error.message:"Unable to prepare this action. Review the active equipment, timing and check with the G.O.D."};
  }
}

const preview=envelope.pick({campaign:true,session:true,scene:true,playRevision:true}).extend({revision:z.int().positive()}).strict();
export async function reviewNext(input:unknown){
  const {user}=await requireSession();
  try{
    const {revision,...scope}=preview.parse(input);
    return await db.transaction(async tx=>{
      const c=await authorize(tx,{user:user.id,...scope},"owner",true);
      ensure(c.session);
      await guardPlay(tx,c.session,{session:c.session,revision:c.playRevision??0});
      const saved=await current(tx,c,true);
      ensure(saved&&saved.revision===revision&&!saved.data.reconciled,"The table changed. Review the current decision.");
      const b=saved.data;
      const p=await withBattleRules(tx,c,b,()=>proposal(tx,c,b,revision));
      if(p.kind==="wait")return p;
      const {kind,level,summary,fingerprint}=p;
      return {kind,level,summary,fingerprint,token:b.token};
    });
  }catch(error){
    return {kind:"wait" as const,reason:error instanceof Refusal?error.message:"Review the current action, conditions and source manually."};
  }
}

export async function reviewEnd(input:unknown){
  const {user}=await requireSession();
  try{
    const {token,...scope}=envelope.pick({campaign:true,session:true,scene:true}).extend({token:z.uuid()}).strict().parse(input);
    return await db.transaction(async tx=>{
      const c=await authorize(tx,{user:user.id,...scope},"owner",true);
      const b=(await current(tx,c,true))?.data;
      ensure(b&&b.token===token&&!b.reconciled&&c.scene===b.scene&&b.ended&&c.sceneStatus==="active"&&c.status==="active");
      return {kind:"review" as const,...await endReview(tx,c,b)};
    });
  }catch(error){
    return {kind:"error" as const,message:error instanceof Refusal?error.message:"Check the encounter before reviewing rewards."};
  }
}

const previous=envelope.pick({campaign:true,session:true,scene:true,player:true}).extend({encounter:z.int().positive().optional()}).strict();
export async function pastFights(input:unknown){
  const {user}=await requireSession();
  try{
    const {encounter,...scope}=previous.parse(input);
    return await db.transaction(async tx=>{
      const c=await authorize(tx,{user:user.id,...scope},scope.player?"player":"owner");
      ensure(c.session&&c.scene&&c.status==="active"&&c.sceneStatus==="active");
      const fights=await rows<{id:number;title:string}>(tx,sql`select e.id,e.title
        from campaign_session_encounter e join tabletop_map_state s on s.subject='scene:combat-end:'||e.id
        and s.session_id=e.session_id and s.campaign_id=e.campaign_id
        where e.status='completed' and e.encounter_type='combat' and e.session_id=${c.session} and e.scene_id=${c.scene}
        and e.campaign_id=${c.campaign} and s.details->>'reconciled'='true'
        ${c.player?sql`and s.details->'actors' @> ${JSON.stringify([{id:c.player,player:c.user}])}::jsonb`:sql``}
        order by e.completed_at desc,e.id desc`);
      if(!encounter)return {kind:"list" as const,fights};
      const selected=fights.find(f=>f.id===encounter);
      ensure(selected);
      const {actors}=await one<{actors:Battle["actors"]}>(tx,sql`select details->'actors' as actors from tabletop_map_state
        where campaign_id=${c.campaign} and session_id=${c.session} and subject=${"scene:combat-end:"+encounter}`);
      const events=entries(await history(tx,c,encounter),actors,c.player,c.user);
      return {kind:"history" as const,events,title:selected.title};
    },{isolationLevel:"repeatable read",accessMode:"read only"});
  }catch{return {kind:"error" as const,message:"Unable to open this record. Review the selected Scene and Character."};}
}
