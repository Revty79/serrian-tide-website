import "server-only";
import { sql } from "drizzle-orm";
import { CHAT_RATE_WINDOW_MAX_MESSAGES, normalizeChatContent } from "@/features/chat/chat";
import { checkMessageRate, resolveChatActor } from "@/features/chat/chat-service";
import { ensure, notify, rows, roster, type Context, type Tx } from "./authority";
import type { Operation } from "./commands";

export type Line={id:number;author:string;speaker:string;content:string;kind:string;at:string;scene:number;session:number};
export async function lines(tx:Tx,c:Context,history=false){
  if(!c.session || (!history && (!c.scene || c.status!=="active" || c.sceneStatus!=="active")))return [];
  const viewer=c.player ? sql`and audience @> ${JSON.stringify([{id:c.player,owner:c.user}])}::jsonb`:sql``;
  // A later member of the same Scene does not inherit older messages.
  return rows<Line>(tx,sql`select id,author_name as author,speaker,content,kind,created_at::text as at,
    scene_id as scene,session_id as session from session_chat_message
    where campaign_id=${c.campaign} and session_id=${c.session}
      ${history?sql``:sql`and scene_id=${c.scene}`} ${viewer} order by id desc ${history?sql``:sql`limit 50`}`);
}

export async function speak(tx:Tx,c:Context,a:Extract<Operation,{kind:"say"}>){
  ensure(c.session && c.scene && c.sceneStatus==="active" && c.status==="active","Select an active Scene.");
  ensure(!!c.player===(a.speaker==="player") && !!a.npc===(a.speaker==="npc"));
  const characters=await roster(tx,c,c.scene);
  const speaker=characters.find(p=>p.id===(c.player??a.npc));
  if(c.player)ensure(speaker && !speaker.npc && speaker.owner===c.user);
  if(a.npc)ensure(speaker?.npc,"Select an NPC participating in this Scene.");
  const audience=characters.filter(p=>!p.npc).map(({id,owner})=>({id,owner}));
  const name=speaker?.name || (a.speaker==="narration"?"Narrator":"G.O.D.");
  await writeLine(tx,c,{speaker:name,character:speaker?.id,kind:a.speaker,body:a.body},audience);
  return {message:"Sent to the current Scene."};
}
// Callers resolve the speaker and audience from current participation.
// This helper has no client command and accepts no untrusted audience.
export async function writeLine(tx:Tx,c:Context,line:{speaker:string;character?:number;kind:string;body:string},
  audience:{id:number;owner:string}[],prepared?:{speaker:string;character?:number;kind:"npc";body:string}){
  const actor=await resolveChatActor(tx,c.user,true);
  const recent=await rows<{ageMilliseconds:string}>(tx,sql`select extract(epoch from (clock_timestamp()-sent))*1000 as "ageMilliseconds"
    from (select created_at as sent from session_chat_message where actor=${c.user}
      union all select created_at from chat_message where author_user_id=${c.user}) history
    where sent>clock_timestamp()-interval '60 seconds' order by sent desc limit ${CHAT_RATE_WINDOW_MAX_MESSAGES}`);
  // One input may have one server-selected prepared reply. Enforce spacing
  // between inputs and reserve space for both lines in the shared quota.
  checkMessageRate(recent,prepared?2:1);
  for(const entry of prepared?[line,prepared]:[line])await tx.execute(sql`insert into session_chat_message(campaign_id,session_id,scene_id,actor,character_id,author_name,speaker,kind,content,audience,created_at)
    values(${c.campaign},${c.session},${c.scene},${actor.userId},${entry.character??null},${actor.displayName},${entry.speaker},${entry.kind},
      ${normalizeChatContent(entry.body)},${JSON.stringify(audience)}::jsonb,clock_timestamp())`);
  await notify(tx,c,audience.map(p=>p.id),!audience.length);
}
