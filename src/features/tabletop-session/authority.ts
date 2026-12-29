import "server-only";
import { createHash } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import type { db } from "@/db";
import { publishTabletopInvalidationInTransaction } from "@/features/tabletop-operations/tabletop-live-events";
import type { AtTable } from "./commands";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Principal = AtTable & { user:string };
export type State = "planned"|"active"|"completed";
export type Context = Principal & { status?:State; sceneStatus?:State; sessionTitle?:string; version?:string };
export class Refusal extends Error {}
export function ensure(ok:unknown, reason="This selection has changed or is unavailable. Refresh and choose again."): asserts ok {
  if (!ok) throw new Refusal(reason);
}
export async function rows<T>(tx:Tx, query:SQL) {
  return (await tx.execute(query)).rows as T[];
}
export async function one<T>(tx:Tx, query:SQL) {
  const found=await rows<T>(tx,query);
  ensure(found.length===1);
  return found[0];
}
export function members(campaign:number) {
  return sql`select c.id,c.name,c.is_npc as npc,c.player_user_id as owner,u.name as account
    from campaign_character c join "user" u on u.id=c.player_user_id
    where c.campaign_id=${campaign} and c.archived_at is null and (c.is_npc or exists(
      select 1 from campaign_player p join user_role r on r.user_id=p.user_id and r.role='player'
      where p.campaign_id=c.campaign_id and p.user_id=c.player_user_id and not p.is_npc_controller))`;
}
export type Member = {id:number; name:string; npc:boolean; owner:string; account:string};
export async function roster(tx:Tx, c:AtTable, scene?:number) {
  return rows<Member>(tx,sql`select m.* from (${members(c.campaign)}) m join campaign_session_roster r on r.character_id=m.id
    where r.session_id=${c.session} and (${scene??null}::int is null or exists(select 1 from campaign_session_scene_member s
      where s.scene_id=${scene??null} and s.session_id=r.session_id and s.character_id=r.character_id)) order by r.sort_order,m.id`);
}

// Bind the confirmation to the roster and selected opening, including changes
// made in a second tab that do not update campaign_session.updated_at.
export async function launchVersion(tx:Tx, c:Context) {
  if(!c.session || c.status!=="planned")return c.version;
  const people=await roster(tx,c);
  const first=await rows(tx,sql`select s.id,s.title,s.status,s.updated_at::text,p.revision,
    array(select m.character_id from campaign_session_scene_member m where m.scene_id=s.id order by m.character_id) as participants
    from tabletop_preparation p join campaign_session_scene s on p.scene_id=s.id and p.session_id=s.session_id
    where p.kind='opening' and p.session_id=${c.session}`);
  return createHash("sha256").update(JSON.stringify([c.version,people,first])).digest("hex");
}

export async function authorize(tx:Tx,c:Principal, mode:"owner"|"player"|"recipient", write=false):Promise<Context>{
  const {user,campaign,session,scene,player}=c;
  const lock=write?sql`for update`:sql``;
  ensure(mode==="player" ? !!player : !player);
  await one(tx,sql`select 1 from campaign a where a.id=${campaign} and archived_at is null
    and (${mode!=="owner"} or a.created_by_user_id=${user}) ${lock}`);
  await one(tx,sql`select 1 from user_role where user_id=${user} and role=${mode==="owner"?"god":"player"} ${write?sql`for share`:sql``}`);
  if(mode==="player"){
    await one(tx,sql`select 1 from campaign_character c join campaign_player p on p.user_id=c.player_user_id and p.campaign_id=c.campaign_id
      where c.id=${player} and c.campaign_id=${campaign} and c.player_user_id=${user} and c.archived_at is null and not c.is_npc and not p.is_npc_controller ${write?sql`for share`:sql``}`);
  }
  if (!session) { ensure(!scene); return c; }
  ensure(mode!=="recipient");
  const state=await one<{status:State;sessionTitle:string;version:string}>(tx,sql`select status,title as "sessionTitle",updated_at::text as version
    from campaign_session where id=${session} and campaign_id=${campaign} ${lock}`);
  const focus=scene ? await one<{sceneStatus:State}>(tx,sql`select status as "sceneStatus" from campaign_session_scene
    where id=${scene} and session_id=${session} and campaign_id=${campaign} ${lock}`) : {};
  if(player){
    await one(tx,sql`select 1 from campaign_session_roster where session_id=${session} and character_id=${player} ${write?sql`for share`:sql``}`);
    if(scene && state.status==="active") await one(tx,sql`select 1 from campaign_session_scene_member where scene_id=${scene} and character_id=${player} ${write?sql`for share`:sql``}`);
  }
  return {...c,...state,...focus};
}

export async function notify(tx:Tx,c:AtTable,characters:number[]=[],privateOnly=false) {
  if(c.session) await publishTabletopInvalidationInTransaction(tx,{campaignId:c.campaign,sessionId:c.session,
    sceneId:c.scene??null,encounterId:null,characterIds:characters,category:"hierarchy",audience:privateOnly?"god-only":"all"});
}
