import "server-only";
import {sql} from "drizzle-orm";
import {rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {save} from "@/features/tabletop-interaction/records";
import type {Scene} from "@/features/tabletop-interaction/model";

// A prepared trap may be the first reference to a map, before anyone enters.
export function linkedScenes(tx:Tx,c:Context,map:string){
  const placed={field:{map}};
  const refs=JSON.stringify;
  return rows<{session:number;scene:number;revision:number;data:Scene}>(tx,sql`
    select m.session_id as session,split_part(m.subject,':',2)::integer as scene,m.revision,m.details as data
    from tabletop_map_state m join campaign_session s on s.id=m.session_id
    where m.campaign_id=${c.campaign} and s.status<>'completed' and m.subject ~ '^scene:[0-9]+:interactions$'
      and (m.details @> ${refs({targets:[{where:{map}}]})}::jsonb or m.details @> ${refs({hazards:[placed]})}::jsonb
        or m.details @> ${refs({secrets:[placed]})}::jsonb or m.details->'environment' ? ${map})
    order by m.id for update of m`);
}

// Only for a checked, compatible geometry or the retained, known-safe map.
// Pending Player intents keep their original pin and must be rechecked.
export async function alignScenes(tx:Tx,c:Context,map:string,pin:number){
  for(const {session,scene,revision,data} of await linkedScenes(tx,c,map)){
    let changed=false;
    for(const t of data.targets)if(t.where?.map===map&&t.where.pin!==pin){
      t.where.pin=pin;
      t.version++;
      changed=true;
    }
    for(const entry of [...data.hazards??[],...data.secrets??[]])if(entry.field?.map===map&&entry.field.pin!==pin){
      entry.field.pin=pin;
      entry.version++;
      changed=true;
    }
    if(changed)await save(tx,{...c,session,scene},revision,data);
  }
}
