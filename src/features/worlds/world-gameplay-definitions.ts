import "server-only";
import {sql,type SQL} from "drizzle-orm";
import type {WorldTransaction} from "./world-access-service";
import {worldContentHash} from "./world-continuity-codec";
import type {GameplayCandidate,GameplayFamily} from "./world-gameplay";
const queries:Record<GameplayFamily,(worldId:string)=>SQL>={
 town:w=>sql`select g.id,g.name,to_jsonb(p)||jsonb_build_object('name',g.name,'description',g.description,'parent_id',g.parent_id,'geography_revision',g.revision) body from world_settlement_profile p join world_geography g on g.id=p.geography_id and g.world_id=p.world_id where p.world_id=${w} and g.archived_at is null`,
 place:w=>sql`select g.id,g.name,to_jsonb(p)||jsonb_build_object('name',g.name,'description',g.description,'geography_revision',g.revision) body from world_town_place p join world_geography g on g.id=p.geography_id and g.world_id=p.world_id where p.world_id=${w} and g.archived_at is null`,
 shop:w=>sql`select g.id,g.name,to_jsonb(p)||jsonb_build_object('name',g.name,'geography_revision',g.revision) body from world_shop p join world_geography g on g.id=p.geography_id and g.world_id=p.world_id where p.world_id=${w} and g.archived_at is null`,
 offering:w=>sql`select p.id,coalesce(i.name,'Retained Item') name,to_jsonb(p) body from world_shop_offering p join items i on i.id=p.item_id where p.world_id=${w} and p.removed_at is null`,
 npc:w=>sql`select v.entity_id id,p.name,to_jsonb(p)||jsonb_build_object('private_notes',v.private_notes) body from world_lore_head h join world_timeline t on t.id=h.timeline_id join world_lore_version v on v.id=h.version_id join world_individual_version p on p.version_id=v.id where h.world_id=${w} and t.is_primary and h.mode in ('authored','inherited','interpretation') and not v.archived`,
};
export async function gameplayDefinitions(tx:WorldTransaction,worldId:string,contextId:string,family:GameplayFamily,query:{ids?:string[];search?:string;offset?:number}={}):Promise<GameplayCandidate[]>{
 const rows=(await tx.execute<{id:string;name:string;body:Record<string,unknown>;runtimeId:number|null}>(sql`select d.*,coalesce(m.town_id,m.place_id,m.shop_id,m.offering_id,m.npc_id) "runtimeId" from (${queries[family](worldId)}) d left join world_gameplay_mapping m on m.context_id=${contextId} and m.family=${family} and m.definition_id=d.id where ${query.ids?sql`d.id=any(${sql.param(query.ids)}::text[])`:query.search?sql`d.name ilike ${query.search.replace(/[\\%_]/g,"\\$&")+"%"} escape chr(92)`:sql`true`} order by d.name,d.id limit ${query.ids?301:51} offset ${query.offset??0}`)).rows;
 return rows.map(r=>({...r,family,hash:worldContentHash(r.body)}));
}
