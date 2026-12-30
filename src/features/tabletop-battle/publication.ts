import "server-only";
import {sql} from "drizzle-orm";
import {ensure,rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {interactions} from "@/features/tabletop-interaction/records";
import {doors} from "@/features/tabletop-interaction/access";
import {terrain} from "@/features/tabletop-map/terrain";
import {measurePath} from "@/features/tabletop-operations/tactical-path";
import type {Source} from "@/features/tabletop-map/source";
import type {Settings} from "@/features/tabletop-map/model";
import {current} from "./records";

// Inspect the complete occupied footprint and the remaining swept cells,
// including secret occurrences. No offending coordinate leaves the server.
export async function checkBattlefields(tx:Tx,c:Context,source:Source,settings:Settings){
  const scenes=await rows<{session:number;scene:number}>(tx,sql`select session_id session,(details->>'scene')::int scene
    from tabletop_map_state where campaign_id=${c.campaign} and subject='scene:battle:'||session_id
    and details->>'reconciled'='false' and details->'field'->>'map'=${settings.map} for update`);
  for(const {session,scene} of scenes){
    const context={...c,session,scene};
    const active=await current(tx,context);
    ensure(active?.data.field);
    const b=active.data;
    const {data}=await interactions(tx,context);
    const area=terrain(source,settings,doors(data,settings.map,source.document.width));
    for(const a of b.actors){
      if(!a.at||a.absent)continue;
      const span=b.engine.pendingActions.find(p=>p.actorCharacterId===a.id&&["active","interrupted"].includes(p.status));
      const route=span&&b.work.find(w=>w.id===span.id)?.route||b.sealed.find(d=>d.actor===a.id)?.route;
      const path=[a.at,...route?route.steps.slice(route.through).map(step=>step.to):[]];
      try{
        measurePath({width:area.width,height:area.height,wrap:!!source.document.wrapEastWest,feet:active.data.field.feet,
          footprint:a,obstacles:[],clearCell:(x,y)=>area.cell({x,y}).clear},path,a.capacity.baseMovement,[]);
      }catch{
        ensure(false,"A participant or a committed path needs the earlier map. Review the battlefield before publishing.");
      }
    }
  }
}

// Both a compatible publication and retention of the previous source after
// a refused update increment the publication record revision. Preserve sealed
// choices and rotate outstanding form tokens in that same transaction.
export async function alignBattlefields(tx:Tx,c:Context,map:string,pin:number){
  await tx.execute(sql`update tabletop_map_state set revision=revision+1,actor=${c.user},
    details=jsonb_set(jsonb_set(details,'{field,pin}',to_jsonb(${pin}::int)),'{token}',to_jsonb(gen_random_uuid()::text))
    where campaign_id=${c.campaign} and subject='scene:battle:'||session_id and details->>'reconciled'='false'
    and details->'field'->>'map'=${map}`);
}
