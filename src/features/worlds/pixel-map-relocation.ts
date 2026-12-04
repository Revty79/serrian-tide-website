import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { worldPixelMap, worldPixelTransition } from "@/db/world-pixel-map-schema";
import { mapDocument, type MapDocument } from "@/features/map-rendering/map-document";
import type { PixelMapCommand } from "@/features/map-rendering/map-commands";
import { structureBounds, structurePlacement } from "@/features/map-rendering/map-structures";
import { validateMapConnections } from "./pixel-map-connections";
import { mapTransitionsAvailable } from "./pixel-map-transitions";
import type { WorldTransaction } from "./world-access-service";
import { WorldError } from "./world-errors";

type MapRow=typeof worldPixelMap.$inferSelect;
type Relocation=Extract<PixelMapCommand,{action:"relocate-structure"}>;

export async function relocatePixelStructure(tx:WorldTransaction,worldId:string,userId:string,source:MapRow,command:Relocation,canReadProtected:boolean,validateArtwork:(draft:MapDocument,destination:MapRow)=>Promise<void>){
  if(source.id===command.targetMapId)throw new WorldError("Choose a different map for relocation.",400);
  const original=source.document.objects.find(object=>object.id===command.objectId);
  if(!original?.structure?.mobile)throw new WorldError("Choose a saved mobile structure.",409);
  if(original.structure.protected&&!canReadProtected)throw new WorldError("G.O.D. permission is required to relocate this protected structure.",403);
  if(source.document.layers.find(layer=>layer.id===original.layer)?.locked)throw new WorldError("Unlock the mobile structure's layer before relocating it.",409);
  const [destination]=await tx.select().from(worldPixelMap).where(and(eq(worldPixelMap.id,command.targetMapId),eq(worldPixelMap.worldId,worldId))).for("update");
  if(!destination||destination.archivedAt||destination.revision!==command.targetRevision)throw new WorldError("The destination changed. Choose its current map and location again.",409);
  const targetLayer=destination.document.layers.find(layer=>layer.id===command.targetLayer);
  if(!targetLayer?.visible||targetLayer.locked)throw new WorldError("Choose a visible, unlocked destination layer.",409);
  if(destination.document.objects.some(object=>object.id===original.id))throw new WorldError("This structure already exists on the destination map.",409);

  const pin=source.document.artwork.find(entry=>entry.id===original.tile.artwork)!;
  const targetArt=destination.document.artwork.find(entry=>entry.id===pin.id);
  if(targetArt&&(targetArt.version!==pin.version||targetArt.columns!==pin.columns||targetArt.rows!==pin.rows||targetArt.framePixels!==pin.framePixels))throw new WorldError("The destination uses a different version of the structure's artwork.",409);
  const moved={...original,x:command.x,y:command.y,layer:targetLayer.id};
  const placement=structurePlacement(destination.document,moved);
  if(placement.outside||placement.overlaps.length)throw new WorldError("Place the full footprint inside the destination and clear of other structures.",409);
  const destinationDocument=mapDocument.parse({...destination.document,structuresVersion:1,artwork:targetArt?destination.document.artwork:[...destination.document.artwork,pin],objects:[...destination.document.objects,moved]});
  await validateArtwork(destinationDocument,destination);

  const connections=(await tx.execute<{id:string;root:boolean}>(sql`
    with recursive connected(id,is_root) as (
      select m.id,true from world_pixel_map m where m.world_id=${worldId} and m.archived_at is null
       and m.document->'parent'->>'mapId'=${source.id} and m.document->'parent'->'anchor'->>'kind'='object'
       and m.document->'parent'->'anchor'->>'id'=${original.id}
      union
      select m.id,false from world_pixel_map m join connected c on m.document->'parent'->>'mapId'=c.id
       where m.world_id=${worldId} and m.archived_at is null
    ) select id,is_root root from connected order by id limit 4097
  `)).rows;
  if(connections.length>4096)throw new WorldError("Reduce the active map connections before relocating this structure.",413);
  if(connections.some(row=>row.id===destination.id))throw new WorldError("A structure cannot be relocated into one of its own connected maps.",409);
  const linked=new Set(connections.map(row=>row.id));
  const updatedAt=new Date();
  await tx.update(worldPixelMap).set({document:destinationDocument,revision:destination.revision+1,authorId:userId,updatedAt}).where(eq(worldPixelMap.id,destination.id));
  for(const root of connections.filter(row=>row.root)){
    const [map]=await tx.select().from(worldPixelMap).where(and(eq(worldPixelMap.id,root.id),eq(worldPixelMap.worldId,worldId))).for("update");
    const document=mapDocument.parse({...map.document,parent:{mapId:destination.id,anchor:{kind:"object",id:original.id}}});
    await validateMapConnections(tx,worldId,map.id,document,false);
    await tx.update(worldPixelMap).set({document,revision:map.revision+1,authorId:userId,updatedAt}).where(eq(worldPixelMap.id,map.id));
  }

  if(linked.size&&await mapTransitionsAvailable(tx)){
    const entries=await tx.select().from(worldPixelTransition).where(sql`${worldPixelTransition.worldId}=${worldId} and ${worldPixelTransition.archivedAt} is null and (${worldPixelTransition.sourceMapId}=${source.id} or ${worldPixelTransition.targetMapId}=${source.id})`);
    const bounds=structureBounds(original);
    function relocatedPoint(x:number,y:number){
      const localX=x+(source.document.wrapEastWest?Math.round((original!.x-x)/source.document.width)*source.document.width:0);
      if(localX+.5<bounds.x0||localX+.5>=bounds.x1||y+.5<bounds.y0||y+.5>=bounds.y1)return;
      const shifted=Math.round(localX+moved.x-original!.x),width=destination.document.width;
      return {x:destination.document.wrapEastWest?((shifted%width)+width)%width:shifted,y:Math.round(y+moved.y-original!.y)};
    }
    for(const entry of entries){
      const from=entry.sourceMapId===source.id&&linked.has(entry.targetMapId)?relocatedPoint(entry.sourceX,entry.sourceY):undefined;
      const to=entry.targetMapId===source.id&&linked.has(entry.sourceMapId)?relocatedPoint(entry.targetX,entry.targetY):undefined;
      if(!from&&!to)continue;
      if(entry.protected&&!canReadProtected)throw new WorldError("G.O.D. permission is required to relocate an attached hidden entrance.",403);
      await tx.update(worldPixelTransition).set({
        ...(from?{sourceMapId:destination.id,sourceX:from.x,sourceY:from.y}:{}),
        ...(to?{targetMapId:destination.id,targetX:to.x,targetY:to.y}:{}),
        revision:entry.revision+1,authorId:userId,updatedAt,
      }).where(eq(worldPixelTransition.id,entry.id));
    }
  }

  const sourceDocument=mapDocument.parse({...source.document,objects:source.document.objects.filter(object=>object.id!==original.id)});
  await validateMapConnections(tx,worldId,source.id,sourceDocument,false);
  await tx.update(worldPixelMap).set({document:sourceDocument,revision:source.revision+1,authorId:userId,updatedAt}).where(eq(worldPixelMap.id,source.id));
  return {id:destination.id,kind:"pixel-map" as const,revision:destination.revision+1};
}
