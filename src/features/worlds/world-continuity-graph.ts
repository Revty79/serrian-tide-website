import "server-only";
import { sql } from "drizzle-orm";

/** Select effective versions and real historical pins before reading bodies.
 * UNION bounds cycles. Authoring history outside this dependency graph stays
 * in the original World rather than consuming the release payload budget. */
export function continuityVersionGraph(worldId:string,timelineId:string){
  return sql`with recursive edges(kind,id,target_kind,target_id) as (
    select 'lore',version_id,'lore',source_version_id from world_story_source where world_id=${worldId}
    union all select 'lore',version_id,'history',history_version_id from world_lore_history where world_id=${worldId}
    union all select 'history',v.version_id,'lore',h.version_id from world_history_version_entity v join world_lore_head h on h.entity_id=v.lore_id and h.world_id=v.world_id and h.timeline_id=${timelineId} where v.world_id=${worldId} and h.mode in ('authored','inherited','interpretation')
  ), needed(kind,id) as (
    select 'lore',version_id from world_lore_head where world_id=${worldId} and timeline_id=${timelineId} and mode in ('authored','inherited','interpretation')
    union select 'history',version_id from world_history_head where world_id=${worldId} and timeline_id=${timelineId} and mode in ('authored','inherited','partial','interpretation')
    union select 'lore',v.lore_version_id from world_link_head h join world_link_version v on v.id=h.version_id where h.world_id=${worldId} and h.timeline_id=${timelineId} and h.mode in ('authored','inherited','interpretation') and v.map_id is null
    union select e.target_kind,e.target_id from needed n join edges e on e.kind=n.kind and e.id=n.id
  ) select kind,id from needed`;
}
