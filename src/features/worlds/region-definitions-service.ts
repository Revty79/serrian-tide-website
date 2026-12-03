import "server-only";
import {randomUUID} from "node:crypto";
import {and,eq,sql} from "drizzle-orm";
import {z} from "zod";
import {db} from "@/db";
import {worldGeography} from "@/db/world-atlas-schema";
import {worldCreationOperation} from "@/db/world-town-commerce-schema";
import {worldReadAccess,worldWriteTransaction} from "./world-service";
import {worldContentHash} from "./world-continuity-codec";
import {geographicPrivatePlaces} from "./geographic-privacy";
import {worldOrdinaryContent} from "./world-access-service";
import {WorldError} from "./world-errors";
import {regionDefinitionCommand} from "./region-definitions";

const id=z.string().uuid();
const supported=sql`g.context in ('place','region','local area','settlement')`;
export async function regionDefinitions(userId:string,worldId:string,query:unknown,options:{review?:boolean;ordinary?:boolean}={}){
 await worldReadAccess(userId,worldId,!!options.review,"atlas");
 const q=z.object({kind:z.enum(["geography","location","town","place","shop"]).default("geography"),townId:id.nullable().default(null),placeId:id.nullable().default(null),parentId:id.nullable().default(null),search:z.string().trim().max(160).default(""),offset:z.number().int().min(0).max(100000).default(0),archived:z.boolean().default(false)}).strict().parse(query),ordinary=worldOrdinaryContent(worldId,!!options.ordinary);
 if(q.kind!=="geography"){
  const domain=q.kind!=="location";if(domain){await worldReadAccess(userId,worldId,!!options.review,["atlas","settlements"]);if(ordinary)throw new WorldError("Private World creation records are unavailable in this view.",404);}
  const table=q.kind==="town"?"world_settlement_profile":q.kind==="place"?"world_town_place":q.kind==="shop"?"world_shop":null;
  const records=(await db.execute<{id:string;parentId:string|null;name:string;description:string;kind:string;context:string;revision:number;archived:boolean}>(sql`select g.id,g.parent_id "parentId",g.name,'' description,g.kind,g.context,g.revision,(g.archived_at is not null) archived from world_geography g ${table?sql`join ${sql.identifier(table)} t on t.geography_id=g.id and t.world_id=g.world_id`:sql``} where g.world_id=${worldId} and (g.archived_at is not null)=${q.archived} ${q.search?sql`and g.name ilike ${q.search.replace(/[\\%_]/g,"\\$&")+"%"} escape chr(92)`:sql``} ${q.kind==="place"&&q.townId?sql`and t.town_id=${q.townId}`:sql``} ${q.kind==="shop"&&q.townId?sql`and exists(select 1 from world_shop_location l where l.world_id=g.world_id and l.shop_id=g.id and l.town_id=${q.townId} and l.removed_at is null and (${q.placeId}::text is null or l.place_id is null or l.place_id=${q.placeId}))`:sql``} ${ordinary?sql`and g.id not in (${geographicPrivatePlaces(worldId)})`:sql``} order by g.name,g.id limit 51 offset ${q.offset}`)).rows;
  return{records:records.slice(0,50),hasMore:records.length>50};
 }
 const rows=(await db.execute<{id:string;parentId:string|null;name:string;description:string;kind:string;context:string;revision:number;archived:boolean}>(sql`select g.id,g.parent_id "parentId",g.name,g.description,g.kind,g.context,g.revision,(g.archived_at is not null) archived from world_geography g where g.world_id=${worldId} and ${supported} and (g.archived_at is not null)=${q.archived} and ${q.search?sql`g.name ilike ${q.search.replace(/[\\%_]/g,"\\$&")+"%"} escape chr(92)`:sql`g.parent_id is not distinct from ${q.parentId}`} ${ordinary?sql`and g.id not in (${geographicPrivatePlaces(worldId)})`:sql``} order by g.name,g.id limit 51 offset ${q.offset}`)).rows;
 return{records:rows.slice(0,50),hasMore:rows.length>50};
}
export async function changeRegionDefinition(userId:string,worldId:string,input:unknown){
 const c=regionDefinitionCommand.parse(input),hash=worldContentHash(c);
 return worldWriteTransaction(userId,worldId,async tx=>{
  const [retry]=await tx.select().from(worldCreationOperation).where(eq(worldCreationOperation.requestId,c.requestId));if(retry){if(retry.worldId!==worldId||retry.authorId!==userId||retry.inputHash!==hash)throw new WorldError("This retained region request has different original details.",409);return retry.result;}
  const current=c.id?(await tx.select().from(worldGeography).where(and(eq(worldGeography.id,c.id),eq(worldGeography.worldId,worldId))))[0]:null;
  if((c.id&&!current)||(current&&current.revision!==c.revision)||(!current&&c.revision!==null))throw new WorldError("The saved definition changed. Keep your draft and load its current revision.",409);
  if(c.action==="move-town"?current?.context!=="settlement":current&&!['region','local area','place'].includes(current.context))throw new WorldError("Use the existing Town or other definition editor for this record.",409);
  const targetId=current?.id??randomUUID();
  if(c.action==="save"||c.action==="move-town"){
   if(current?.archivedAt)throw new WorldError("Restore this definition before editing it.",409);
   const parentId=c.action==="save"?c.draft.parentId:c.parentId;
   if(parentId){const [parent]=await tx.select().from(worldGeography).where(and(eq(worldGeography.id,parentId),eq(worldGeography.worldId,worldId)));if(!parent||parent.archivedAt||!["region","local area","place"].includes(parent.context)||parent.id===targetId)throw new WorldError("Choose an active region from this World.",400);
    const ancestry=(await tx.execute<{id:string}>(sql`with recursive ancestors as(select id,parent_id from world_geography where id=${parentId} and world_id=${worldId} union select g.id,g.parent_id from world_geography g join ancestors a on a.parent_id=g.id where g.world_id=${worldId})select id from ancestors limit 65`)).rows;if(ancestry.length>64||ancestry.some(r=>r.id===targetId))throw new WorldError("This relationship would cycle or exceed 64 geographic ancestors. No relationship was changed.",409);
   }
   if(c.action==="save"){const values={name:c.draft.name,description:c.draft.description,parentId,context:c.draft.context,...(c.draft.kind?{kind:c.draft.kind}:{})};if(current)await tx.update(worldGeography).set({...values,revision:current.revision+1,updatedAt:new Date()}).where(eq(worldGeography.id,targetId));else await tx.insert(worldGeography).values({id:targetId,worldId,kind:"location",...values});}
   else await tx.update(worldGeography).set({parentId,revision:current!.revision+1,updatedAt:new Date()}).where(eq(worldGeography.id,targetId));
  }else{if(!current||!!current.archivedAt===(c.action==="archive"))throw new WorldError("This definition is already in the requested lifecycle state.",409);
   if(c.action==="archive"&&(await tx.execute(sql`select id from world_geography where world_id=${worldId} and parent_id=${targetId} and archived_at is null limit 1`)).rows.length)throw new WorldError("Move or archive this region's active child definitions first. Existing relationships are retained.",409);
   await tx.update(worldGeography).set({archivedAt:c.action==="archive"?new Date():null,revision:current.revision+1,updatedAt:new Date()}).where(eq(worldGeography.id,targetId));
  }
  const result={id:targetId,kind:"region-definition"};await tx.insert(worldCreationOperation).values({requestId:c.requestId,worldId,authorId:userId,inputHash:hash,result,snapshot:{command:c}});return result;
 },regionDefinitionCommand.parse(input).action==="move-town"?["atlas","settlements"]:"atlas");
}
