import "server-only";
import {AsyncLocalStorage} from "node:async_hooks";
import {sql} from "drizzle-orm";
import {assertNoActiveCombatCharacters} from "@/features/convergence/noncombat-service";
import {authorize,one,ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import type {Battle} from "./state";

// Savepoints use different Drizzle objects. Bind nested resource and Form
// writes to the exact outer PostgreSQL transaction and rebuilt encounter.
// An ordinary sheet, legacy action or separate transaction has no grant.
type Grant={xid:string;pid:number;encounter:number;campaign:number;session:number;scene:number};
const writes=new AsyncLocalStorage<Grant>();
export async function withBattleRules<T>(tx:Tx,c:Context,b:Battle,work:()=>Promise<T>){
  ensure(c.session&&c.scene===b.scene&&c.sceneStatus==="active"&&c.status==="active");
  const parent=await authorize(tx,c,c.player?"player":"owner",true);
  ensure(parent.status==="active"&&parent.sceneStatus==="active"&&(!c.player||b.actors.some(a=>a.id===c.player&&a.player===c.user)));
  const {xid,pid}=await one<{xid:string;pid:number}>(tx,sql`select pg_current_xact_id()::text xid, pg_backend_pid() pid
    from tabletop_map_state s join campaign_session_encounter e
      on e.campaign_id=s.campaign_id and e.session_id=s.session_id and e.id=${b.encounter} and e.scene_id=${b.scene}
    where s.subject=${"scene:battle:"+c.session} and s.session_id=${c.session} and s.campaign_id=${c.campaign}
      and s.details->>'encounter'=${String(b.encounter)} and s.details->>'token'=${b.token}
      and e.status='active' and e.frozen_at is null and e.encounter_type='combat' for update of e,s`);
  return writes.run({xid,pid,encounter:b.encounter,campaign:c.campaign,session:c.session,scene:b.scene},work);
}

// Only called by the internal mechanical writers. The public noncombat
// guard, including voluntary Form changes, is unconditional.
export async function assertMechanicalWrite(tx:Tx,ids:readonly number[]){
  const grant=writes.getStore();
  if(!grant)return assertNoActiveCombatCharacters(tx,ids);
  for(const id of [...new Set(ids)].sort((a,b)=>a-b)){
    await one(tx,sql`select 1 from campaign_session_encounter e
      join campaign_session_encounter_participant p on p.encounter_id=e.id and p.character_id=${id}
      join campaign_character c on c.id=p.character_id and c.campaign_id=e.campaign_id and c.archived_at is null
      where e.id=${grant.encounter} and e.scene_id=${grant.scene} and e.session_id=${grant.session}
        and e.campaign_id=${grant.campaign} and e.status='active' and e.encounter_type='combat' and e.frozen_at is null
        and pg_current_xact_id()::text=${grant.xid} and pg_backend_pid()=${grant.pid}
        and not exists(select 1 from campaign_session_encounter other
          where other.campaign_id=e.campaign_id and other.status='active' and other.encounter_type='combat' and other.id<>e.id
            and (exists(select 1 from campaign_session_encounter_participant m where m.encounter_id=other.id and m.character_id=${id})
              or exists(select 1 from campaign_session_scene_member m where m.scene_id=other.scene_id and m.character_id=${id})))
        for update of e,p,c`);
  }
}

// A Player can accept only the exact opportunity and intent that the
// facilitator has already signed off in this encounter. No sheet or old
// combat route has the transaction grant.
export async function approvedResponse(tx:Tx,encounter:number,actor:number,input:import("@/features/tabletop-operations/defense-intervention-service").DefenseDeclarationInput){
  const grant=writes.getStore();
  if(!grant||grant.encounter!==encounter)return false;
  const [row]=await tx.execute(sql`select 1 from tabletop_map_state s
    where s.campaign_id=${grant.campaign} and s.session_id=${grant.session}
      and s.subject=${"scene:battle:"+grant.session} and s.details->>'encounter'=${String(encounter)}
      and s.details->>'paused'='false' and s.details->>'reconciled'='false'
      and pg_current_xact_id()::text=${grant.xid} and pg_backend_pid()=${grant.pid}
      and s.details->'interventions'->${String(input.opportunityId)}::text =
        ${JSON.stringify({actor,input})}::jsonb`).then(r=>r.rows);
  return !!row;
}
