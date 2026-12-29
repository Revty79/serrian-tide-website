import "server-only";
import { sql } from "drizzle-orm";
import { ensure, notify, one, rows, type Context, type Tx } from "./authority";
import { bookmarkLabel, type Operation } from "./commands";

export type Entry={key:string;at:string;category:string;character:number|null;actor:string|null;detail:string;anchor:string|null};

// This union is only for the Campaign-owning G.O.D. The Player read path has
// its own source projections. Direct and Campaign messages never enter it.
export async function chronicle(tx:Tx,c:Context):Promise<Entry[]>{
  if(!c.session)return [];
  ensure(!c.player);
  const id=c.session;
  return rows<Entry>(tx,sql`with events as (
    select 'start:'||id as key,started_at as happened,'Session' as category,null::integer as character,null::text as author,
      'Started · '||title as detail,null::text as anchor from campaign_session where id=${id}
    union all select 'finish:'||id,completed_at,'Session',null,null,'Completed · '||title,null from campaign_session where id=${id}
    union all select 'scene:'||id,started_at,'Scene',null,null,'Opened · '||title,null from campaign_session_scene where session_id=${id}
    union all select 'scene-end:'||id,completed_at,'Scene',null,null,'Completed · '||title,null from campaign_session_scene where session_id=${id}
    union all select 'encounter:'||id,started_at,'Encounter',null,null,'Began · '||title,null from campaign_session_encounter where session_id=${id}
    union all select 'encounter-end:'||id,completed_at,'Encounter',null,null,'Completed · '||title,null from campaign_session_encounter where session_id=${id}
    union all select 'message:'||id,created_at,case kind when 'npc' then 'NPC dialogue' when 'narration' then 'Narration' else 'Session Chat' end,
      character_id,actor,speaker||' · '||content,'scene:'||scene_id from session_chat_message where session_id=${id}
    union all select 'roll:'||id,created_at,'Roll',roller_character_id,recorded_by_user_id,
      concat(label,' · ',result_total,' · ',visibility,' · ',status),null from campaign_session_roll where session_id=${id}
    union all select 'amendment:'||id,created_at,'Ruling',null,created_by_user_id,concat(kind,' · ',reason,' ',ruling_text),'roll:'||roll_id
      from campaign_session_roll_amendment where session_id=${id}
    union all select 'check:'||r.id,r.issued_at,'Called Check',r.recipient_character_id,b.issued_by_user_id,
      concat(b.purpose,' · ',b.visibility,' · ',r.status,' ',r.ruling_text),'roll:'||r.roll_id
      from campaign_session_called_check_request r join campaign_session_called_check_batch b on b.id=r.batch_id where r.session_id=${id}
    union all select 'ruling:'||id,resolved_at,'Ruling',character_id,resolved_by_user_id,
      concat(intent,' · ',god_response),null from campaign_session_player_ruling_request where session_id=${id}
    union all select 'use:'||id,coalesce(completed_at,ruled_at,created_at),'Item or spell',character_id,coalesce(ruled_by_user_id,requested_by_user_id),
      concat(intent,' · ',status,' ',ruling),null from tabletop_source_use_request where session_id=${id}
    union all select 'purchase:'||t.id,t.completed_at,'Shop',t.character_id,t.completed_by_user_id,
      concat(t.kind,' · ',t.total_credits,' credits · ',(select string_agg(concat(l.item_name_snapshot,' × ',l.quantity),', ' order by l.sort_order)
        from shop_transaction_request_line l where l.request_id=t.request_id)),null from shop_transaction t
      join shop_transaction_request r on r.id=t.request_id join campaign_session_scene_shop_visit v on v.id=r.visit_id where v.session_id=${id}
    union all select 'award:'||a.id,d.awarded_at,'Award',a.character_id,d.awarded_by_user_id,
      concat(a.character_name,' · ',a.experience,' XP · ',a.fame,' Fame · ',a.quintessence,' Quintessence · ',d.note),null
      from tabletop_closeout_award a join tabletop_closeout_award_decision d on d.id=a.decision_id where d.session_id=${id}
    union all select 'supplement:'||id,created_at,'Award correction',character_id,actor,
      concat(experience,' XP · ',fame,' Fame · ',quintessence,' Quintessence · ',reason),null from tabletop_award_supplement where session_id=${id}
    union all select 'note:'||id,created_at,'Private note',null,actor,concat(title,' · ',body),null from tabletop_preparation where session_id=${id} and kind='note'
    union all select 'moment:'||id,created_at,category,character_id,actor,concat_ws(' · ',caption,nullif(body,'')),anchor from tabletop_moment where session_id=${id}
    union all select 'session-note:'||id,updated_at,'Private note',null,null,title||' · '||god_notes,null from campaign_session where id=${id} and god_notes<>''
    union all select 'scene-note:'||id,updated_at,'Private note',null,null,title||' · '||god_notes,'scene:'||id from campaign_session_scene where session_id=${id} and god_notes<>''
    union all select 'encounter-note:'||id,updated_at,'Private note',null,null,title||' · '||god_notes,'encounter:'||id from campaign_session_encounter where session_id=${id} and god_notes<>''
    union all select 'prep-note:'||id,updated_at,'Private note',null,actor,title||' · '||body,'scene:'||scene_id from tabletop_preparation where session_id=${id} and kind='note'
  ) select e.key,e.happened::text as at,e.category,e.character,coalesce(u.username,u.name) as actor,e.detail,e.anchor
    from events e left join "user" u on u.id=e.author where e.happened is not null and not exists (
      select 1 from tabletop_moment m where m.session_id=${id} and m.category=e.category
        and m.category in ('Session','Scene','Encounter') and m.anchor=e.key
    ) order by e.happened,split_part(e.key,':',1),split_part(e.key,':',2)::bigint`);
}

export async function bookmark(tx:Tx,c:Context,a:Extract<Operation,{kind:"moment"}>){
  ensure(c.session && !c.player);
  if(a.anchor)ensure((await chronicle(tx,c)).some(e=>e.key===a.anchor),"Choose an event from this Session.");
  if(a.character)await one(tx,sql`select 1 from campaign_session_roster where session_id=${c.session} and character_id=${a.character}`);
  await tx.execute(sql`insert into tabletop_moment(campaign_id,session_id,actor,character_id,category,caption,body,anchor)
    values(${c.campaign},${c.session},${c.user},${a.character??null},${bookmarkLabel(a.category)},${a.caption},${a.body},${a.anchor??null})`);
  await notify(tx,c,[],true);
  return {message:"Added privately to this Campaign’s Chronicle."};
}

export async function recordParticipation(tx:Tx,campaign:number,session:number,user:string,character:number,caption:string,scene?:number) {
  await tx.execute(sql`insert into tabletop_moment(campaign_id,session_id,actor,character_id,category,caption,anchor)
    select ${campaign},${session},${user},${character},'Participation',${caption},${scene?"scene:"+scene:null}
    where exists(select 1 from campaign_session where id=${session} and status='active')`);
}

// Capture each change before a later reopen can replace its lifecycle timestamp.
// Older records with no event continue to use their original timestamp above.
export async function recordTransition(tx:Tx, campaign:number, session:number, actor:string,
  category:"Session"|"Scene"|"Encounter", id:number, title:string, change:"start"|"complete"|"reopen"){
  if(category==="Session"&&change==="complete"){
    const {retireSessionShops}=await import("@/features/tabletop-interaction/market");
    await retireSessionShops(tx,campaign,session,actor);
  }
  const prefix=category==="Session"?"start":category.toLowerCase();
  const anchor=change==="complete"?(category==="Session"?"finish":prefix+"-end"):change==="reopen"?prefix+"-reopen":prefix;
  const caption={start:"Started",complete:"Completed",reopen:"Reopened"}[change];
  await tx.execute(sql`insert into tabletop_moment(campaign_id,session_id,actor,category,caption,body,anchor,created_at)
    values(${campaign},${session},${actor},${category},${caption},${title},${anchor+":"+id},clock_timestamp())`);
  if(category==="Scene") {
    await tx.execute(sql`insert into tabletop_moment(campaign_id,session_id,actor,character_id,category,caption,anchor,created_at)
      select ${campaign},${session},${actor},character_id,'Participation',
      ${change==="complete"?"Left closed Scene":"Entered Scene"},${"scene:"+id},clock_timestamp()
      from campaign_session_scene_member where scene_id=${id} and session_id=${session}`);
  }
}
