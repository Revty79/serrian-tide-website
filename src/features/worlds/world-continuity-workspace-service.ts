import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { authorizeWorldRead } from "./world-access-service";
import { continuitySchemaAvailable } from "./world-continuity-state";
import type { ContinuitySummary } from "./world-continuity";
import { WorldError } from "./world-errors";

export async function continuityWorkspace(userId:string,worldId:string,offset=0,review=false){
  const access=await authorizeWorldRead(userId,worldId,review,"overview");
  if(!await continuitySchemaAvailable(db))return{continuity:null,lineage:[],hasMore:false};
  if(!Number.isSafeInteger(offset)||offset<0||offset>20000)throw new WorldError("Choose a retained lineage page.",400);
  return db.transaction(async tx=>{
    const continuity=(await tx.execute<ContinuitySummary & {campaignArchived:boolean;createdAt:Date|string;sourceCreatedAt:Date|string}>(sql`select x.context_id "contextId",x.world_id "worldId",c.campaign_id "campaignId",p.name "campaignName",c.world_id "sourceWorldId",r.name "sourceName",r.timeline_name "sourceTimeline",r.id "releaseId",r.content_hash "releaseHash",x.name,x.description,x.classification,x.revision,(c.removed_at is not null) removed,u.name "sourceOwnerName",(p.archived_at is not null) "campaignArchived",x.created_at "createdAt",r.created_at "sourceCreatedAt" from world_campaign_continuity x join world_campaign_context c on c.id=x.context_id join campaign p on p.id=c.campaign_id join world_source_release r on r.id=x.release_id join "user" u on u.id=r.owner_id where x.world_id=${worldId}`)).rows[0]??null;
    if(!continuity)return{continuity:null,lineage:[],hasMore:false};
    // Ordinary invited readers get the baseline attribution, never protected
    // source identity metadata or local private definition bodies.
    const rows=access.permission.protectedContent?(await tx.execute<{sourceKey:string;family:string;table:string;sourceHash:string;releaseId:string;localKey:Record<string,unknown>;sourceAuthorId:string|null}>(sql`select m.source_key "sourceKey",r.family,m.table_name "table",m.source_hash "sourceHash",m.release_id "releaseId",m.local_key "localKey",coalesce(b.payload->>'creator_id',b.payload->>'author_id') "sourceAuthorId" from world_continuity_record m join world_source_record r on r.release_id=m.release_id and r.key=m.source_key join world_source_blob b on b.hash=m.source_hash where m.context_id=${continuity.contextId} order by m.source_key limit 51 offset ${offset}`)).rows:[];
    const iso=(value:Date|string)=>new Date(typeof value==="string"?value:value.getTime()).toISOString();
    return{continuity:{...continuity,createdAt:iso(continuity.createdAt),sourceCreatedAt:iso(continuity.sourceCreatedAt)},lineage:rows.slice(0,50),hasMore:rows.length>50};
  },{isolationLevel:"repeatable read",accessMode:"read only"});
}
