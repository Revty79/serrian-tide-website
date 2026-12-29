import "server-only";
import { sql } from "drizzle-orm";
import { ensure, one, rows, type Context, type Tx } from "@/features/tabletop-session/authority";
import { canCommit, physicalMode, type Channel, type Channels, type Decision, type LiveStamp } from "./model";

export async function latest<K extends Channel>(tx:Tx, session:number, kind:K, subject:string) {
  const [value] = await rows<Decision<K>>(tx,sql`select revision,details,actor,subject,created_at::text as at
    from tabletop_live_decision where session_id=${session} and kind=${kind} and subject=${subject}
    order by revision desc limit 1`);
  return value as Decision<K> | undefined;
}

export async function append<K extends Channel>(tx:Tx,c:Context,kind:K,subject:string,expected:number,details:Channels[K]){
  ensure(c.session && c.status==="active");
  const before=await latest(tx,c.session,kind,subject);
  ensure((before?.revision??0)===expected,"Another window changed this choice. Refresh and review it before saving.");
  await tx.execute(sql`insert into tabletop_live_decision(campaign_id,session_id,actor,kind,subject,revision,details)
    values(${c.campaign},${c.session},${c.user},${kind},${subject},${expected+1},${JSON.stringify(details)}::jsonb)`);
}

export async function physical(tx:Tx,session:number,user:string){
  const base=await latest(tx,session,"physical","table");
  const personal=await latest(tx,session,"physical","player:"+user);
  return physicalMode(base?.details.mode,personal?.details.mode);
}

export async function pauseState(tx:Tx,session:number){
  const entry=await latest(tx,session,"pause","table");
  return {paused:entry?.details.paused??false,revision:entry?.revision??0};
}

// The same parent row serializes a pause, a resume and the whole game action.
// Read the version in a second statement after a possible lock wait.
export async function guardPlay(tx:Tx,session:number,stamp:LiveStamp){
  ensure(stamp && stamp.session===session,"The Session changed. Refresh before acting.");
  await one(tx,sql`select 1 from campaign_session where id=${session} and status='active' for update`);
  const {paused,revision}=await pauseState(tx,session);
  ensure(canCommit(paused,revision,stamp.revision),paused ? "The G.O.D. paused play. Chat and inspection remain available." :
    "Play changed while this request was open. Review the table before trying again.");
}

export async function checkCloseout(tx:Tx,session:number,scene?:number){
  await one(tx,sql`select id from campaign_session where id=${session} for update`);
  ensure(!(await pauseState(tx,session)).paused,"Resume play before closing a Scene or Session.");
  const pending=await rows(tx,sql`select 1 from tabletop_live_decision d
    where d.session_id=${session} and d.kind='submission'
      and (${scene??null}::int is null or d.details->>'scene'=${String(scene)})
      and not exists(select 1 from tabletop_live_decision r where r.session_id=d.session_id
        and r.kind='review' and r.subject=d.subject) limit 1`);
  ensure(!pending.length,"Confirm or decline the waiting physical entries before closing play.");
}
