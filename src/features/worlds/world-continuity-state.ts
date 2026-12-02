import "server-only";
import { sql } from "drizzle-orm";
import type { WorldConnection } from "./world-access-service";
export async function continuitySchemaAvailable(connection: Pick<WorldConnection, "execute">) {
  return !!(await connection.execute<{ available: boolean }>(sql`select to_regclass('public.world_campaign_continuity') is not null and to_regclass('public.world_source_release') is not null and to_regclass('public.world_source_record') is not null and to_regclass('public.world_source_blob') is not null and to_regclass('public.world_continuity_record') is not null and to_regclass('public.world_continuity_operation') is not null and to_regclass('public.world_continuity_preview') is not null available`)).rows[0]?.available;
}
export async function isCampaignContinuityWorld(connection: Pick<WorldConnection, "execute">, worldId: string) {
  return await continuitySchemaAvailable(connection) && !!(await connection.execute<{ found: boolean }>(sql`select exists(select 1 from world_campaign_continuity where world_id=${worldId}) found`)).rows[0]?.found;
}
export type ContinuityAccessState={contextId:string;campaignId:number;revision:number;campaignArchived:boolean;detached:boolean;ownerId:string;campaignOwnerId:string;actorManagesCampaign:boolean};
export async function continuityAccessState(connection:Pick<WorldConnection,"execute">,worldId:string,userId:string):Promise<ContinuityAccessState|null>{
  if(!await continuitySchemaAvailable(connection))return null;
  return (await connection.execute<ContinuityAccessState>(sql`select x.context_id "contextId",c.campaign_id "campaignId",x.revision,(p.archived_at is not null) "campaignArchived",(c.removed_at is not null) detached,w.owner_id "ownerId",p.created_by_user_id "campaignOwnerId",(p.created_by_user_id=${userId} and exists(select 1 from user_role r where r.user_id=${userId} and r.role in ('god','admin'))) "actorManagesCampaign" from world_campaign_continuity x join world_campaign_context c on c.id=x.context_id join campaign p on p.id=c.campaign_id join world w on w.id=x.world_id where x.world_id=${worldId}`)).rows[0]??null;
}
