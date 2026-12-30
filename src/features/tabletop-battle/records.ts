import "server-only";
import {sql} from "drizzle-orm";
import {rows,ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {readMaturedSustainedFireInTransaction} from "@/features/tabletop-operations/firearm-progress-service";
import {syncConditions} from "./conditions";
import {mapsReady} from "@/features/tabletop-map/records";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import type {Battle,Entry} from "./state";

const head=(session:number)=>"scene:battle:"+session;
const log=(encounter:number)=>"scene:combat-log:"+encounter+":";
export type Log={round:number;point:number;events:Entry[];at:string;by:string};
export async function current(tx:Tx,c:Context,lock=false){
  if(!c.session)return;
  const [item]=await rows<{revision:number;data:Omit<Battle,"engine">}>(tx,sql`select revision,details as data from tabletop_map_state
    where campaign_id=${c.campaign} and session_id=${c.session} and subject=${head(c.session)}`);
  if(!item)return;
  const engine=await loadInitiativeEngineInTransaction(tx,item.data.encounter,item.data.reconciled,lock);
  const data={...item.data,engine};
  if(!data.reconciled){
    await syncConditions(tx,data);
    // The clock can stop for a defense between paid portions. Derive the
    // due portion and its exact plan again on each read, including reload.
    const firing=data.work.filter(w=>w.shot&&!w.aim&&!w.settled&&engine.pendingActions.some(p=>p.id===w.id&&p.status==="active"));
    if(firing.length){
      const due=await readMaturedSustainedFireInTransaction(tx,data.encounter);
      const plans=await rows<{id:number;work:number;declaration:number}>(tx,sql`select id,pending_action_id work,declaration_id declaration
        from campaign_session_encounter_effect_plan where encounter_id=${data.encounter} and firearm_portion>0
        and status not in ('applied','declined','cancelled','superseded') order by firearm_portion`);
      for(const w of firing){
        w.plan=plans.find(p=>p.work===w.id&&p.declaration===w.declaration)?.id;
        w.portion=!!w.plan||due.some(a=>a.id===w.shot&&a.declarationId===w.declaration);
      }
    }
  }
  return {revision:item.revision,data};
}

export async function requireExploration(tx:Tx,session:number){
  if(!await mapsReady(tx))return;
  const active=await rows(tx,sql`select 1 from tabletop_map_state where session_id=${session}
    and subject=${head(session)} and details->>'reconciled'='false' limit 1`);
  ensure(!active.length,"Exploration is on hold. Chat, notes and dice remain available.");
}

export async function history(tx:Tx,c:Context,encounter:number){
  return rows<Log>(tx,sql`select m.created_at::text as at,coalesce(u.username,u.name) as by,
    (m.details->>'round')::int as round,(m.details->>'point')::float8 as point,m.details->'events' as events
    from tabletop_map_state m join "user" u on u.id=m.actor
    where m.campaign_id=${c.campaign} and m.session_id=${c.session} and m.subject like ${log(encounter)+"%"}
    order by m.id`);
}

export async function persist(tx:Tx,c:Context,revision:number,b:Battle){
  ensure(c.session&&c.scene===b.scene);
  const key=head(c.session);
  const body=JSON.stringify({...b,engine:undefined});
  const saved=await rows(tx,revision?
    sql`update tabletop_map_state set revision=revision+1,details=${body}::jsonb,actor=${c.user}
      where campaign_id=${c.campaign} and session_id=${c.session} and subject=${key} and revision=${revision} returning id`:
    sql`insert into tabletop_map_state(campaign_id,session_id,subject,actor,revision,details)
      values(${c.campaign},${c.session},${key},${c.user},1,${body}::jsonb) on conflict do nothing returning id`);
  ensure(saved.length===1,"The encounter changed. Review the current decision.");
}

export async function recordEvents(tx:Tx,c:Context,revision:number,b:Battle,events:Entry[]){
  ensure(c.session&&c.scene===b.scene);
  const {roundNumber:round,timelineInitiative:point}=b.engine.runtime;
  if(events.length){
    const details=JSON.stringify({round,point,events});
    await tx.execute(sql`insert into tabletop_map_state(campaign_id,session_id,subject,actor,revision,details)
      values(${c.campaign},${c.session},${log(b.encounter)+(revision+1)},${c.user},1,${details}::jsonb)`);
    for(const e of events)if(!e.private&&!e.personal)await tx.execute(sql`insert into tabletop_moment
      (campaign_id,session_id,actor,category,caption,body,anchor,created_at)
      values(${c.campaign},${c.session},${c.user},'Combat',${"Round "+round+" · "+point},
      ${e.summary},${"encounter:"+b.encounter},clock_timestamp())`);
  }
  if(!b.reconciled)return;
  const {engine,...record}=b;
  const body=JSON.stringify({...record,finalInitiative:engine.participants});
  await tx.execute(sql`insert into tabletop_map_state(campaign_id,session_id,subject,actor,revision,details)
    values(${c.campaign},${c.session},${"scene:combat-end:"+b.encounter},${c.user},1,${body}::jsonb)`);
}
