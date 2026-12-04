import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { worldPixelMap, worldPixelTransition } from "@/db/world-pixel-map-schema";
import { worldCreationOperation } from "@/db/world-town-commerce-schema";
import { mapTransitionCommand, type MapTransition, type MapTransitionEndpoint } from "@/features/map-rendering/map-transitions";
import type { MapDocument } from "@/features/map-rendering/map-document";
import { worldContentHash } from "./world-continuity-codec";
import { worldOrdinaryContent, type WorldTransaction } from "./world-access-service";
import { worldReadAccess, worldWriteTransaction } from "./world-service";
import { WorldError } from "./world-errors";
import { ordinaryCanReadAppearance, pixelMapAppearanceLocation } from "./pixel-map-appearances";

const TRANSITION_LIMIT = 256;
const resultSchema = z.object({ id: z.uuid(), kind: z.literal("pixel-transition"), revision: z.number().int().positive() });

export async function mapTransitionsAvailable(tx: Pick<WorldTransaction, "execute"> = db) {
  return !!(await tx.execute<{ ready: boolean }>(sql`select to_regclass('public.world_pixel_transition') is not null ready`)).rows[0].ready;
}

export async function getMapTransitions(userId: string, worldId: string, mapId: string, archived: boolean, forceOrdinary: boolean, offset=0) {
  const { permission } = await worldReadAccess(userId, worldId, false, "atlas");
  z.number().int().min(0).max(100000).parse(offset);
  const ordinary = worldOrdinaryContent(worldId, forceOrdinary);
  if (!await mapTransitionsAvailable()) return { ready: false, records: [], hasMore: false };
  const [map] = await db.select({ protected: worldPixelMap.protected, archivedAt: worldPixelMap.archivedAt }).from(worldPixelMap).where(and(eq(worldPixelMap.worldId, worldId),eq(worldPixelMap.id,mapId)));
  const appearance = await pixelMapAppearanceLocation(db, worldId, mapId);
  if (!map || ordinary && (map.protected || appearance && (map.archivedAt || !await ordinaryCanReadAppearance(worldId, appearance)))) throw new WorldError("This map is unavailable.",404);
  const locationId = appearance?.locationId ?? mapId;
  if (archived && ordinary) return { ready: true, records: [], hasMore: false };
  type Row = typeof worldPixelTransition.$inferSelect & { sourceName: string; targetName: string };
  const rows = (await db.execute<Row>(sql`
    select l.id,l.revision,l.name,l.classification,l.protected,l.reciprocal,l.archived_at "archivedAt",
      l.source_map_id "sourceMapId",l.source_x "sourceX",l.source_y "sourceY",s.name "sourceName",
      l.target_map_id "targetMapId",l.target_x "targetX",l.target_y "targetY",t.name "targetName"
    from world_pixel_transition l
    join world_pixel_map s on s.id=l.source_map_id and s.world_id=l.world_id
    join world_pixel_map t on t.id=l.target_map_id and t.world_id=l.world_id
    where l.world_id=${worldId} and (l.source_map_id=${locationId} or l.target_map_id=${locationId})
      and (l.archived_at is not null)=${archived}
      ${ordinary||!permission.canCreateWorld?sql`and not l.protected`:sql``}
      ${ordinary?sql`and not s.protected and not t.protected and (l.source_map_id=${locationId} or l.reciprocal)`:sql``}
    order by l.name,l.id limit ${TRANSITION_LIMIT+1} offset ${offset}
  `)).rows;
  const records: MapTransition[] = rows.slice(0,TRANSITION_LIMIT).map(row => ({
    id:row.id,revision:row.revision,name:row.name,classification:row.classification,reciprocal:row.reciprocal,
    protected:row.protected,archived:!!row.archivedAt,
    source:{mapId:row.sourceMapId,x:row.sourceX,y:row.sourceY,name:row.sourceName},
    destination:{mapId:row.targetMapId,x:row.targetX,y:row.targetY,name:row.targetName},
  }));
  return {ready:true,records,hasMore:rows.length>TRANSITION_LIMIT};
}

async function validateEndpoints(tx: WorldTransaction, worldId: string, id: string, source: MapTransitionEndpoint, destination: MapTransitionEndpoint) {
  if(source.mapId===destination.mapId&&source.x===destination.x&&source.y===destination.y)throw new WorldError("Choose two distinct entrance locations.",400);
  const mapIds=[...new Set([source.mapId,destination.mapId])];
  const maps=await tx.select({id:worldPixelMap.id,document:worldPixelMap.document,archived:worldPixelMap.archivedAt})
    .from(worldPixelMap).where(and(eq(worldPixelMap.worldId,worldId),inArray(worldPixelMap.id,mapIds)));
  for(const point of [source,destination]){
    const map=maps.find(row=>row.id===point.mapId);
    if(!map||map.archived||point.x>=map.document.width||point.y>=map.document.height)throw new WorldError("Both entrances must be inside active maps in this World.",409);
    if (await pixelMapAppearanceLocation(tx, worldId, point.mapId)) throw new WorldError("Place entrances on the stable map location.", 409);
  }
  for(const mapId of mapIds){
    const used=(await tx.execute<{count:number}>(sql`select count(*)::int count from (select 1 from world_pixel_transition where world_id=${worldId} and archived_at is null and id<>${id} and (source_map_id=${mapId} or target_map_id=${mapId}) limit ${TRANSITION_LIMIT}) links`)).rows[0].count;
    if(used>=TRANSITION_LIMIT)throw new WorldError("A map can hold up to 256 active entrances.",413);
  }
}

export async function changeMapTransition(userId: string, worldId: string, input: unknown) {
  const command=mapTransitionCommand.parse(input),inputHash=worldContentHash(command);
  if(!await mapTransitionsAvailable())throw new WorldError("Entrances require the reviewed Atlas database update.",409);
  return worldWriteTransaction(userId,worldId,async (tx,{permission})=>{
    if(worldOrdinaryContent(worldId))throw new WorldError("Full map editing access is required to change entrances.",403);
    const [current]=await tx.select().from(worldPixelTransition).where(and(eq(worldPixelTransition.id,command.id),eq(worldPixelTransition.worldId,worldId)));
    if(!permission.canCreateWorld&&(current?.protected||"protected" in command&&command.protected))throw new WorldError("G.O.D. permission is required to change a hidden entrance.",403);
    const [retry]=await tx.select().from(worldCreationOperation).where(eq(worldCreationOperation.requestId,command.requestId));
    if(retry){
      if(retry.worldId!==worldId||retry.authorId!==userId||retry.inputHash!==inputHash)throw new WorldError("The retained entrance request has different original details.",409);
      return resultSchema.parse(retry.result);
    }
    if(command.action==="create"?!!current:!current||current.revision!==command.revision)throw new WorldError("This entrance changed. Load its current revision before editing.",409);
    const revision=(current?.revision??0)+1,updatedAt=new Date();
    if(command.action==="create"||command.action==="edit"){
      if(current?.archivedAt)throw new WorldError("Restore this entrance before editing it.",409);
      await validateEndpoints(tx,worldId,command.id,command.source,command.destination);
      const values={name:command.name,classification:command.classification,sourceMapId:command.source.mapId,sourceX:command.source.x,sourceY:command.source.y,
        targetMapId:command.destination.mapId,targetX:command.destination.x,targetY:command.destination.y,reciprocal:command.reciprocal,protected:command.protected,authorId:userId,revision,updatedAt};
      if(command.action==="create")await tx.insert(worldPixelTransition).values({...values,id:command.id,worldId,creatorId:userId});
      else await tx.update(worldPixelTransition).set(values).where(eq(worldPixelTransition.id,command.id));
    }else{
      if(!!current.archivedAt===(command.action==="archive"))throw new WorldError("This entrance already has the requested archive state.",409);
      if(command.action==="restore")await validateEndpoints(tx,worldId,command.id,{mapId:current.sourceMapId,x:current.sourceX,y:current.sourceY},{mapId:current.targetMapId,x:current.targetX,y:current.targetY});
      await tx.update(worldPixelTransition).set({archivedAt:command.action==="archive"?updatedAt:null,authorId:userId,revision,updatedAt}).where(eq(worldPixelTransition.id,command.id));
    }
    const result={id:command.id,kind:"pixel-transition" as const,revision};
    await tx.insert(worldCreationOperation).values({requestId:command.requestId,worldId,authorId:userId,inputHash,result,snapshot:{kind:result.kind,id:result.id,action:command.action}});
    return result;
  },"atlas");
}

export async function validateMapTransitionExtent(tx: WorldTransaction, worldId: string, mapId: string, document: MapDocument, previous: MapDocument | undefined, archived: boolean) {
  if(!previous||(!archived&&document.width>=previous.width&&document.height>=previous.height)||!await mapTransitionsAvailable(tx))return;
  const affected=await tx.execute(sql`select 1 from world_pixel_transition where world_id=${worldId} and archived_at is null and (
    source_map_id=${mapId} and (${archived} or source_x>=${document.width} or source_y>=${document.height})
    or target_map_id=${mapId} and (${archived} or target_x>=${document.width} or target_y>=${document.height})
  ) limit 1`);
  if(affected.rows.length)throw new WorldError("Move or archive the affected entrances before cropping or archiving this map.",409);
}
