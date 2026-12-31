import "server-only";
import { sql } from "drizzle-orm";
import { ensure, notify, one, roster, rows, type Context, type Tx } from "@/features/tabletop-session/authority";
import { recordParticipation } from "@/features/tabletop-session/chronicle";
import type { Operation } from "@/features/tabletop-session/commands";
import { admit } from "@/features/tabletop-session/launch";
import { decide } from "./rolls";
import { append, restrictions, held, heldMessage } from "./state";
import {shareSheet} from "./sheets";
import { setAudience } from "./audience";
import { withdraw } from "./departure";

export async function control(tx:Tx,c:Context,a:Extract<Operation,{kind:"sheetAccess"|"sheetPolicy"|"result"|"pause"|"physical"|"review"|"transfer"}>){
  const {session,campaign,scene}=c;
  ensure(session && c.status==="active");
  if(a.kind==="sheetAccess"||a.kind==="sheetPolicy")return shareSheet(tx,c,a);
  if(a.kind==="result")return setAudience(tx,c,a);
  ensure(!c.player);
  if(a.kind==="review")return decide(tx,c,a.key,a.accept);
  if(a.kind==="pause"){
    const state=await restrictions(tx,session);
    const target=a.target??"table";
    ensure(state.revision===a.revision,"This table changed. Check the current pause before continuing.");
    let paused=state.table;
    if(target==="table"){
      ensure(paused!==a.paused);
      paused=a.paused;
    }else{
      const id=target==="scene"?scene:a.character;
      const list=target==="scene"?state.scenes:state.characters;
      ensure(id&&a.paused!==list.includes(id));
      if(a.paused){
        if(target==="scene")ensure(c.sceneStatus==="active");
        else ensure((await roster(tx,c)).some(m=>m.id===id&&!m.npc));
        list.push(id);
      }else list.splice(list.indexOf(id),1);
    }
    await append(tx,c,"pause","table",a.revision,{paused,scenes:state.scenes,characters:state.characters});
    await notify(tx,c);
    return {message:target!=="table"?(a.paused?"Paused. Other controls are unchanged.":"Resumed this selection. Other holds remain in effect."):a.paused?"Play paused across this Session.":"Play resumed. Pending choices are still open."};
  }
  if(a.kind==="physical"){
    const group=await roster(tx,c);
    const selected=group.find(p=>p.id===a.character && !p.npc);
    ensure(a.character ? selected : a.mode!=="inherit");
    await append(tx,c,"physical",selected?"player:"+selected.owner:"table",a.revision,{mode:a.mode});
    await notify(tx,c,selected?group.filter(m=>m.owner===selected.owner).map(m=>m.id):[]);
    return {message:"Physical roll setting saved."};
  }
  ensure(scene && scene!==a.destination && c.sceneStatus==="active");
  await one(tx,sql`select 1 from campaign_session_scene where id=${a.destination} and campaign_id=${campaign}
    and session_id=${session} and status='active' for update`);
  ensure((await roster(tx,c,scene)).some(m=>!m.npc && m.id===a.character));
  const waiting=await rows(tx,sql`select 1 from campaign_session_called_check_request
    where session_id=${session} and scene_id=${scene} and recipient_character_id=${a.character} and status='pending'
    union all select 1 from campaign_session_high_low_request where session_id=${session} and scene_id=${scene}
      and participant_character_id=${a.character} and status='pending'
    union all select 1 from tabletop_live_decision d where session_id=${session} and kind='submission'
      and details->>'player'=${String(a.character)} and details->>'scene'=${String(scene)}
      and not exists(select 1 from tabletop_live_decision r where r.session_id=d.session_id and r.kind='review' and r.subject=d.subject)`);
  ensure(!waiting.length,"Resolve open Scene checks and confirmations before transferring this Character.");
  ensure(!await held(tx,session,a.character),heldMessage);
  await withdraw(tx,{campaignId:campaign,sessionId:session},scene,a.character);
  await recordParticipation(tx,campaign,session,c.user,a.character,"Removed from Scene",scene);
  await admit(tx,{...c,scene:a.destination},[a.character]);
  await notify(tx,c,[a.character]);
  return {message:"Participant transferred. Your focus stays here."};
}
