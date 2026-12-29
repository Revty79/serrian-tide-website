import "server-only";
import { sql } from "drizzle-orm";
import { publishChatDirectoryInvalidationInTransaction } from "@/features/chat/chat-live-events";
import { publishLiveSessionRevocationInTransaction } from "@/features/authorization/live-session-revocation";
import { ensure, one, rows, type Context, type Tx } from "./authority";
import type { Operation, Result } from "./commands";

export type Invitation = {id:number;campaign:number;name:string;recipient:string;status:string;revision:number;sent:string};
export function invitations(tx:Tx, user:string, campaign?:number){
  return rows<Invitation>(tx,sql`select i.id,i.campaign_id as campaign,c.name,coalesce(u.username,u.name) as recipient,i.status,i.revision,i.updated_at::text as sent
    from campaign_invitation i join "user" u on u.id=i.recipient join campaign c on c.id=i.campaign_id
    where c.archived_at is null and c.created_by_user_id=i.actor and ${campaign ?
      sql`i.campaign_id=${campaign} and i.actor=${user}` :
      sql`i.recipient=${user} and i.status='pending' and exists(select 1 from user_role where user_id=${user} and role='player')`}
    order by (i.status='pending') desc,i.updated_at desc,i.id desc`);
}

// All writers below hold the active Campaign row lock and the current role lock.
export async function invite(tx:Tx,c:Context, target:{username:string}|{id:string}):Promise<Result>{
  const people=await rows<{id:string}>(tx,sql`select u.id from "user" u join user_role r on r.user_id=u.id
    where ${"username" in target ? sql`lower(u.username)=lower(${target.username})` : sql`u.id=${target.id}`}
    and r.role='player' for share`);
  ensure(people.length===1,"Choose a registered account with Player access.");
  const recipient=people[0].id;
  const [existing]=await rows(tx,sql`select 1 from campaign_player where campaign_id=${c.campaign} and user_id=${recipient} and not is_npc_controller`);
  ensure(!existing,"This Player is already a member.");
  const inserted=await rows(tx,sql`insert into campaign_invitation(campaign_id,actor,recipient)
    values(${c.campaign},${c.user},${recipient}) on conflict do nothing returning id`);
  ensure(inserted.length,"A pending invitation already exists. Use Resend in Players.");
  return {message:"Invitation sent. Membership begins when the Player accepts."};
}

export async function answer(tx:Tx,c:Context,a:Extract<Operation,{kind:"invitation"}>):Promise<Result>{
  const recipient=a.answer==="accept" || a.answer==="decline";
  const invitation=await one<{recipient:string;actor:string}>(tx,sql`select recipient,actor from campaign_invitation
    where id=${a.invite} and campaign_id=${c.campaign} and status='pending' and revision=${a.revision}
      and ${recipient?sql`recipient=${c.user}`:sql`actor=${c.user}`} for update`);
  if(a.answer==="accept" || a.answer==="resend"){
    await one(tx,sql`select 1 from campaign c join user_role g on g.user_id=c.created_by_user_id and g.role='god'
      join user_role p on p.user_id=${invitation.recipient} and p.role='player'
      where c.id=${c.campaign} and c.created_by_user_id=${invitation.actor} for share`);
    const [exists]=await rows(tx,sql`select 1 from campaign_player where user_id=${invitation.recipient} and campaign_id=${c.campaign} and not is_npc_controller`);
    ensure(!exists,"This account is already a Campaign member.");
  }
  if(a.answer==="accept"){
    await tx.execute(sql`insert into campaign_player(campaign_id,user_id,is_npc_controller) values(${c.campaign},${c.user},false)
      on conflict(campaign_id,user_id) do update set is_npc_controller=false where campaign_player.is_npc_controller`);
    await publishChatDirectoryInvalidationInTransaction(tx);
  }
  const status={accept:"accepted",decline:"declined",revoke:"revoked",resend:"pending"}[a.answer];
  await tx.execute(sql`update campaign_invitation set status=${status},revision=revision+1,updated_at=now() where id=${a.invite}`);
  return {message:a.answer==="resend"?"Invitation renewed in the Player’s inbox.":"Invitation "+status+"."};
}

export async function assign(tx:Tx,c:Context,a:Extract<Operation,{kind:"assign"}>):Promise<Result>{
  ensure(a.current!==a.recipient);
  await one(tx,sql`select 1 from campaign_player p join user_role r on p.user_id=r.user_id and r.role='player'
    where not p.is_npc_controller and p.campaign_id=${c.campaign} and p.user_id=${a.recipient} for share`);
  // Never transfer another Player's work, existing play history or an in-use identity.
  const result=await rows(tx,sql`update campaign_character ch set player_user_id=${a.recipient},updated_at=now()
    where ch.id=${a.character} and ch.campaign_id=${c.campaign} and ch.player_user_id=${a.current} and ch.player_user_id=${c.user}
    and not is_npc and archived_at is null and ch.name='New Character'
    and not exists(select 1 from campaign_session_roster r where r.character_id=ch.id)
    and not exists(select 1 from campaign_session_roll r where ch.id in(r.roller_character_id,r.target_character_id))
    and not exists(select 1 from session_chat_message m where m.character_id=ch.id)
    and not exists(select 1 from tabletop_moment m where m.character_id=ch.id)
    returning id`);
  ensure(result.length,"Only your own unused New Character can be assigned here. Use Character creation for a new record.");
  await publishLiveSessionRevocationInTransaction(tx,a.current);
  return {message:"Character assigned."};
}
