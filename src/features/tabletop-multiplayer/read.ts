import "server-only";
import { sql } from "drizzle-orm";
import { roster, rows, type Context, type Tx } from "@/features/tabletop-session/authority";
import {sharedSheets} from "./sheets";
import { results } from "./audience";
import { latest, pauseState, physical, restrictions } from "./state";
import type { Submission } from "./model";

async function policy(tx:Tx,session:number,owner?:string){
  const row=await latest(tx,session,"physical",owner?"player:"+owner:"table");
  return {revision:row?.revision??0,mode:row?.details.mode??(owner?"inherit" as const:"allow" as const)};
}

export async function readLive(tx:Tx,c:Context) {
  const {session,player,scene}=c;
  if(!session || c.status!=="active")return null;
  const people=(await roster(tx,c)).filter(m=>!m.npc);
  const {paused,revision}=await pauseState(tx,session,player,false);
  const responses=await rows<{subject:string;details:Submission;at:string;accepted:boolean|null}>(tx,sql`
    select d.subject,d.details,d.created_at::text as at,(r.details->>'accepted')::boolean as accepted
    from tabletop_live_decision d left join tabletop_live_decision r on r.session_id=d.session_id
      and r.subject=d.subject and r.kind='review'
    where d.session_id=${session} and d.kind='submission' and d.details->'input'->>'method'='entered'
      and (r.id is null or r.details->>'accepted'='false')
      and (${!player} or (d.actor=${c.user} and d.details->>'player'=${String(player)}))
    order by d.id desc`);
  const pending=responses.filter(r=>r.accepted===null || player).map(({subject,details,at,accepted})=>({
    key:subject,at,declined:accepted===false,kind:details.input.kind,value:details.input.enteredTotal,
    name:people.find(m=>m.id===details.player)?.name??"Former participant",
    request:details.input.kind==="general"?null:details.input.requestId,
    label:details.input.kind==="general"?details.input.label:undefined,
  }));
  const table={stamp:{session,scene,revision},paused,pending,
    people:people.map(({id,name})=>({id,name})),cards:await results(tx,c),sheets:await sharedSheets(tx,c,people)};
  if(player)return {...table,policy:await physical(tx,session,c.user),host:null};
  const owners=[...new Map(people.map(m=>[m.owner,m])).values()];
  const personal=[];
  for(const p of owners)personal.push({character:p.id,name:p.account,...await policy(tx,session,p.owner)});
  const host={limits:await restrictions(tx,session),base:await policy(tx,session),personal,
    scenes:await rows<{id:number;title:string}>(tx,sql`select id,title from campaign_session_scene
      where session_id=${session} and status='active' and id<>${scene??0} order by sequence_number`),
    present:scene && c.sceneStatus==="active"?(await roster(tx,c,scene)).filter(m=>!m.npc).map(({id,name})=>({id,name})):[],
    history:await rows<{roll:string;at:string;names:string[]}>(tx,sql`select subject as roll,created_at::text as at,
      array(select h.name from jsonb_array_elements(d.details->'people') g
        join campaign_character h on h.id=(g->>'id')::int and h.campaign_id=d.campaign_id) as names
      from tabletop_live_decision d where session_id=${session} and kind='audience' and subject ~ '^[0-9]+$' order by d.id desc limit 50`)};
  return {...table,policy:"allow" as const,host};
}
export type LiveData=Awaited<ReturnType<typeof readLive>>;
