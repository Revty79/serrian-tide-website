import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { authorize, ensure, notify, one, rows, type Context, type Tx } from "@/features/tabletop-session/authority";
import { answerCalledCheckInTransaction, answerHighLowInTransaction } from "@/features/tabletop-operations/called-check-service";
import { readPlayerTabletopRollContextInTransaction, recordPlayerTabletopFreeRollInTransaction } from "@/features/tabletop-operations/player-tabletop-console-service";
import { assertNoncombatEncounterInTransaction } from "@/features/convergence/noncombat-service";
import { append, guardPlay, latest, physical } from "./state";
import type { LiveStamp, ResponseInput, Submission } from "./model";

const fields={
  method:z.enum(["entered","random"]),
  enteredTotal:z.number().int().min(1).max(100).nullish(),
  idempotencyKey:z.string().regex(/^(?:[a-f0-9]{32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/),
};
const inputSchema=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("general"),...fields,visibility:z.enum(["table","private"]),label:z.string().trim().max(160).optional()}),
  z.object({kind:z.enum(["called","high"]),...fields,requestId:z.number().int().positive()}),
]).refine(v=>(v.method==="entered")===(v.enteredTotal!=null));
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
type Outcome = {status:"recorded";rollId:number;resultTotal:number}|{status:"pending"|"declined"};

export async function boundPlayer(tx:Tx,user:string,player:number,stamp:LiveStamp){
  const root=await readPlayerTabletopRollContextInTransaction(tx,player,user);
  ensure(stamp && root.sessionId===stamp.session && root.sceneId===(stamp.scene??null));
  const c=await authorize(tx,{campaign:root.campaignId,user,player,session:stamp.session,scene:stamp.scene},"player",true);
  const fresh=await readPlayerTabletopRollContextInTransaction(tx,player,user);
  ensure(fresh.sessionId===stamp.session && fresh.sceneId===root.sceneId && fresh.encounterId===root.encounterId && c.status==="active");
  return {c,encounter:fresh.encounterId};
}

// The server chooses the request, recipient and visibility, even for an entry awaiting review.
async function openSlot(tx:Tx,c:Context,input:Exclude<ResponseInput,{kind:"general"}>){
  const row=await one<{encounter:number|null}>(tx,input.kind==="called"?sql`
    select r.encounter_id as encounter from campaign_session_called_check_request r
      join campaign_session_called_check_batch b on b.id=r.batch_id and b.session_id=r.session_id
    where r.id=${input.requestId} and r.session_id=${c.session} and r.campaign_id=${c.campaign}
      and r.recipient_character_id=${c.player} and r.recipient_kind='pc' and b.visibility<>'god-only'
      and (r.scene_id is null or r.scene_id=${c.scene??null})
      and r.status='pending' and r.roll_id is null for update of r`:sql`
    select encounter_id as encounter from campaign_session_high_low_request
    where id=${input.requestId} and session_id=${c.session} and campaign_id=${c.campaign}
      and participant_character_id=${c.player} and mode='player-calls-rolls' and visibility<>'god-only'
      and (scene_id is null or scene_id=${c.scene??null}) and called_side is not null
      and status='pending' and roll_id is null for update`);
  await assertNoncombatEncounterInTransaction(tx,row.encounter,{campaignId:c.campaign,sessionId:c.session!});
}

async function commit(tx:Tx,c:Context,input:ResponseInput):Promise<Outcome>{
  const actor={kind:"player" as const,userId:c.user,characterId:c.player!};
  const id=input.kind==="general"
    ? (await recordPlayerTabletopFreeRollInTransaction(tx,{...input,playerUserId:c.user,characterId:c.player!})).rollId
    : input.kind==="called" ? await answerCalledCheckInTransaction(tx,actor,input)
    : await answerHighLowInTransaction(tx,actor,input);
  const roll=await one<{total:number;visibility:string}>(tx,sql`select result_total as total,visibility
    from campaign_session_roll where id=${id} and session_id=${c.session} and recorded_by_user_id=${c.user}
    and roller_character_id=${c.player} and visibility<>'god-only'`);
  await notify(tx,c,roll.visibility==="table"?[]:[c.player!]);
  return {status:"recorded",rollId:id,resultTotal:roll.total};
}

export async function submitResponse(tx:Tx,user:string,player:number,stamp:LiveStamp,raw:ResponseInput):Promise<Outcome>{
  const input=inputSchema.parse(raw);
  const {c,encounter}=await boundPlayer(tx,user,player,stamp);
  const key=hash([user,input.idempotencyKey]);
  const fingerprint=hash([c.campaign,c.session,player,c.scene,encounter,input]);
  const prior=await latest(tx,stamp.session,"submission",key);
  if(prior){
    ensure(prior.actor===user && prior.details.fingerprint===fingerprint,"That submission already names a different result.");
    const review=await latest(tx,stamp.session,"review",key);
    if(!review)return {status:"pending"};
    if(!review.details.accepted)return {status:"declined"};
    const roll=await one<{id:number;total:number}>(tx,sql`select id,result_total as total from campaign_session_roll
      where session_id=${stamp.session} and id=${review.details.roll} and recorded_by_user_id=${user}
      and roller_character_id=${player} and visibility<>'god-only'`);
    return {status:"recorded",rollId:roll.id,resultTotal:roll.total};
  }
  await guardPlay(tx,stamp.session,stamp,player,input.kind!=="general");
  const mode=await physical(tx,stamp.session,user);
  ensure(input.method!=="entered" || mode!=="website","Physical rolls are disabled. Use the website roll.");
  if(input.kind!=="general"){
    await openSlot(tx,c,input);
    const pending=await rows(tx,sql`select 1 from tabletop_live_decision d where d.kind='submission'
      and d.session_id=${stamp.session} and d.details->'input' @> ${JSON.stringify({kind:input.kind,requestId:input.requestId})}::jsonb
      and not exists(select 1 from tabletop_live_decision v where v.session_id=d.session_id and v.kind='review' and v.subject=d.subject)`);
    ensure(!pending.length,"A physical answer is awaiting confirmation.");
  }
  const entry:Submission={player,scene:c.scene,encounter,input,fingerprint};
  await append(tx,c,"submission",key,0,entry);
  if(input.method==="entered" && mode==="confirm"){
    await notify(tx,c,[player]);
    return {status:"pending"};
  }
  const result=await commit(tx,c,input);
  ensure(result.status==="recorded");
  await append(tx,c,"review",key,0,{accepted:true,roll:result.rollId});
  return result;
}

export async function decide(tx:Tx,c:Context,key:string,accepted:boolean){
  ensure(!c.player && c.session && c.status==="active");
  const entry=await latest(tx,c.session,"submission",key);
  ensure(entry && entry.details.input.method==="entered" && !await latest(tx,c.session,"review",key),
    "This physical result is no longer waiting for review.");
  const {player,scene,encounter,input}=entry.details;
  let roll:number|undefined;
  if(accepted){
    const bound=await boundPlayer(tx,entry.actor,player,{session:c.session,revision:0,scene});
    ensure(bound.encounter===encounter && (await physical(tx,c.session,entry.actor))!=="website",
      "The assignment or physical permission changed. Decline the old entry.");
    if(input.kind!=="general")await openSlot(tx,bound.c,input);
    const result=await commit(tx,bound.c,input);
    ensure(result.status==="recorded");
    roll=result.rollId;
  }
  await append(tx,c,"review",key,0,{accepted,roll});
  await notify(tx,c,[player]);
  return {message:accepted?"Confirmed and recorded once.":"Declined. No roll was recorded."};
}
