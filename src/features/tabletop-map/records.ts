import "server-only";
import {sql} from "drizzle-orm";
import {ensure,rows,one,type Tx,type Context} from "@/features/tabletop-session/authority";
import type {Publication,Room,Stored,Pin} from "./model";

export const mapUpdate="World maps need a database update. You can still prepare and run a Session without a map.";
export async function mapsReady(tx:Pick<Tx,"execute">){
  const result=await tx.execute(sql`select to_regclass('public.tabletop_map_state') is not null as ready`);
  return result.rows[0]?.ready===true;
}

export async function loadPin(tx:Tx,campaign:number,map:string){
  return (await rows<Pin>(tx,sql`select revision,details as data from tabletop_map_state
    where campaign_id=${campaign} and session_id is null and subject=${"publication:"+map}`))[0] as Pin|undefined;
}
export async function room(tx:Tx,c:Context){
  if(!c.scene||!c.session)return;
  return (await rows<Stored<Room>>(tx,sql`select revision,details as data from tabletop_map_state
    where campaign_id=${c.campaign} and session_id=${c.session} and subject=${"scene:"+c.scene}`))[0] as Stored<Room>|undefined;
}
export async function store(tx:Tx,c:Context,key:string,rev:number,data:Publication|Room){
  const subject=key==="scene"?"scene:"+c.scene:"publication:"+key;
  const session=key==="scene"?c.session:null;
  ensure(session!==undefined);
  const body=JSON.stringify(data);
  ensure(body.length<=4*1024*1024,"This table has reached its active map allowance. Keep the current state and review the map.");
  const saved=await rows(tx,rev?
    sql`update tabletop_map_state set revision=revision+1,details=${body}::jsonb,actor=${c.user}
      where campaign_id=${c.campaign} and subject=${subject} and revision=${rev} and session_id is not distinct from ${session}::integer returning id`:
    sql`insert into tabletop_map_state (campaign_id,actor,session_id,subject,revision,details)
      values(${c.campaign},${c.user},${session},${subject},1,${body}::jsonb) on conflict do nothing returning id`);
  ensure(saved.length===1,"The map changed. Refresh before choosing again.");
}
export async function ownerOf(tx:Tx,campaign:number){
  return (await one<{id:string}>(tx,sql`select a.created_by_user_id as id from campaign a join user_role r
    on r.user_id=a.created_by_user_id and r.role='god' where a.id=${campaign} and a.archived_at is null`)).id;
}
