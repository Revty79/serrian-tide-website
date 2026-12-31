import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { authorize, ensure, one, rows, type Tx } from "@/features/tabletop-session/authority";
import { requireExploration } from "@/features/tabletop-battle/records";
import { guardPlay, pauseState } from "./state";
import type { LiveIntent,LiveStamp } from "./model";

type Target = {session:number}|{scene:number}|{visit:number;character?:number}|{trade:number}|{source:number}|{character:number}|{campaign:number};

// Resolve the actual parent under the same transaction as the original writer.
// A client cannot evade a pause by borrowing an unpaused Session's version.
export async function scopeFor(tx:Tx,target:Target){
  if ("session" in target) return {session:target.session};
  if ("scene" in target) return one<{session:number;scene:number}>(tx,sql`select session_id as session,id as scene
    from campaign_session_scene where id=${target.scene} and status='active'`);
  if ("visit" in target) return {...await one<{session:number;scene:number}>(tx,sql`select session_id as session,scene_id as scene
    from campaign_session_scene_shop_visit where id=${target.visit}`),character:target.character};
  if ("trade" in target) return one<{session:number;scene:number;character:number}>(tx,sql`select v.session_id as session,v.scene_id as scene,r.character_id as character
    from shop_transaction_request r join campaign_session_scene_shop_visit v on v.id=r.visit_id where r.id=${target.trade}`);
  if ("source" in target) return one<{session:number;character:number}>(tx,sql`select session_id as session,character_id as character
    from tabletop_source_use_request where id=${target.source}`);
  if ("campaign" in target) return one<{session:number}>(tx,sql`select id as session from campaign_session
    where campaign_id=${target.campaign} and status='active'`);
  return one<{session:number;character:number}>(tx,sql`select s.id as session,r.character_id as character
    from campaign_session s join campaign_session_roster r on r.session_id=s.id
    where s.status='active' and r.character_id=${target.character}`);
}

export async function liveAction<T>(tx:Tx,intent:LiveIntent,user:string,role:"god"|"player",target:Target,
  operation:string,payload:unknown,work:()=>Promise<T>):Promise<T>{
  const bound=await scopeFor(tx,target);
  ensure(intent && bound.session===intent.session && /^[a-f0-9]{32}$/.test(intent.key),"This table changed. Refresh before acting.");
  const root=await one<{campaign:number}>(tx,sql`select campaign_id as campaign from campaign_session where id=${bound.session}`);
  const player=role==="player" && "character" in bound ? bound.character : undefined;
  const c=await authorize(tx,{user,campaign:root.campaign,session:bound.session,scene:intent.scene,player},role==="player"?"player":"owner",true);
  if("scene" in bound)ensure(bound.scene===intent.scene);
  ensure(c.status==="active");
  const fingerprint=createHash("sha256").update(JSON.stringify([operation,target,intent,payload])).digest("hex");
  const [prior]=await rows<{fingerprint:string;result:{value:T}}>(tx,sql`select fingerprint,result from tabletop_receipt
    where actor=${user} and request=${intent.key}::uuid`);
  if(prior){
    ensure(prior.fingerprint===fingerprint,"That request is already attached to a different choice.");
    return prior.result.value;
  }
  await guardPlay(tx,bound.session,intent,player);
  if(!("session" in target))await requireExploration(tx,bound.session);
  const value=await work();
  await tx.execute(sql`insert into tabletop_receipt(campaign_id,actor,request,fingerprint,result)
    values(${c.campaign},${user},${intent.key}::uuid,${fingerprint},${JSON.stringify({value})}::jsonb)`);
  return value;
}

// Shared Character editors are also usable between Sessions. In a live game
// serialize equipment changes with the same pause even from the full sheet.
export async function equipmentWindow(tx:Tx,character:number,stamp?:LiveStamp){
  const active=await rows<{session:number}>(tx,sql`select s.id as session from campaign_session s
    join campaign_session_roster r on r.session_id=s.id where s.status='active'
    and r.character_id=${character} for update of s`);
  for(const row of active)await requireExploration(tx,row.session);
  if(stamp){
    ensure(active.length===1);
    await guardPlay(tx,active[0].session,stamp,character);
    return;
  }
  for(const row of active)ensure(!(await pauseState(tx,row.session,character)).paused,"The G.O.D. paused play.");
}
