import "server-only";
import {AsyncLocalStorage} from "node:async_hooks";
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

export async function restrictions(tx:Tx,session:number){
  const row=await latest(tx,session,"pause","table");
  return {scenes:row?.details.scenes??[],characters:row?.details.characters??[],table:row?.details.paused??false,revision:row?.revision??0};
}

// Resolve membership here as well as at the action endpoint. Inventory and
// sheet actions may have no Scene in the submitted request.
export async function held(tx:Tx,session:number,character:number,includeEvents=true){
  const limits=await restrictions(tx,session);
  if(limits.table||limits.characters.includes(character))return true;
  if(!limits.scenes.length&&!includeEvents)return false;
  const match=await rows(tx,sql`select 1 from campaign_session_scene_member m
    join campaign_session_scene s on s.id=m.scene_id and s.session_id=m.session_id
    where m.session_id=${session} and m.character_id=${character} and s.status='active' and
      (${JSON.stringify(limits.scenes)}::jsonb @> to_jsonb(m.scene_id) or (${includeEvents} and exists (
        select 1 from tabletop_map_state t where t.session_id=m.session_id and t.subject='scene:'||m.scene_id||':interactions'
        and t.details->'events' @> ${JSON.stringify([{actor:{id:character}}])}::jsonb))) limit 1`);
  return !!match.length;
}
export const heldMessage="Play is on hold. You can still talk and read your sheet.";
const ruling=new AsyncLocalStorage<{session:number;targets:number[];xid:string}>();
export async function withEnvironmentalRuling<T>(tx:Tx,c:Context,targets:number[],work:()=>Promise<T>){
  ensure(!c.player&&c.session&&c.scene);
  const {xid}=await one<{xid:string}>(tx,sql`select pg_current_xact_id()::text xid from campaign where id=${c.campaign} and created_by_user_id=${c.user}`);
  return ruling.run({session:c.session,targets,xid},work);
}
export async function guardCharacter(tx:Tx,character:number){
  const live=await rows<{id:number}>(tx,sql`select s.id from campaign_session s join campaign_session_roster r on r.session_id=s.id
    where s.status='active' and r.character_id=${character} order by s.id for update of s`);
  for(const row of live){
    const grant=ruling.getStore();
    if(grant?.session===row.id&&grant.targets.includes(character)){
      await one(tx,sql`select 1 where pg_current_xact_id()::text=${grant.xid}`);
      continue;
    }
    ensure(!await held(tx,row.id,character),heldMessage);
  }
}
export async function pauseState(tx:Tx,session:number,player?:number,events=true){
  const entry=await latest(tx,session,"pause","table");
  return {paused:player?await held(tx,session,player,events):entry?.details.paused??false,revision:entry?.revision??0};
}

// The same parent row serializes a pause, a resume and the whole game action.
// Read the version in a second statement after a possible lock wait.
// Owner-only rulings may record a correction during a table pause. They
// still require the exact live revision and an active locked Session.
export async function guardRuling(tx:Tx,c:Context){
  ensure(c.session&&!c.player);
  await one(tx,sql`select 1 from campaign_session where id=${c.session} and campaign_id=${c.campaign} and status='active' for update`);
  ensure((await restrictions(tx,c.session)).revision===(c.playRevision??0),"The pause changed. Refresh before ruling.");
}
export async function guardPlay(tx:Tx,session:number,stamp:LiveStamp,character?:number,allowCheck=false){
  ensure(stamp && stamp.session===session,"The Session changed. Refresh before acting.");
  await one(tx,sql`select 1 from campaign_session where id=${session} and status='active' for update`);
  const {paused,revision}=await pauseState(tx,session);
  if(character)ensure(!await held(tx,session,character,!allowCheck),heldMessage);
  ensure(canCommit(paused,revision,stamp.revision),paused ? "The G.O.D. paused play. Chat and inspection remain available." :
    "Play changed while this request was open. Review the table before trying again.");
}

export async function checkCloseout(tx:Tx,session:number,scene?:number){
  await one(tx,sql`select id from campaign_session where id=${session} for update`);
  const limits=await restrictions(tx,session);
  ensure(!limits.table&&!(scene?limits.scenes.includes(scene):limits.scenes.length)&&!limits.characters.length,"Resume play before closing a Scene or Session.");
  const decisions=await rows(tx,sql`select 1 from tabletop_map_state where session_id=${session}
    and (${scene??null}::int is null or subject=${"scene:"+scene+":interactions"})
    and subject like 'scene:%:interactions' and (jsonb_array_length(coalesce(details->'events','[]'::jsonb))>0 or
      (subject like 'scene:%:interactions' and jsonb_array_length(coalesce(details->'requests','[]'::jsonb))>0)) limit 1`);
  ensure(!decisions.length,"Resolve outstanding interactions before closing play.");
  const pending=await rows(tx,sql`select 1 from tabletop_live_decision d
    where d.session_id=${session} and d.kind='submission'
      and (${scene??null}::int is null or d.details->>'scene'=${String(scene)})
      and not exists(select 1 from tabletop_live_decision r where r.session_id=d.session_id
        and r.kind='review' and r.subject=d.subject) limit 1`);
  ensure(!pending.length,"Confirm or decline the waiting physical entries before closing play.");
}
