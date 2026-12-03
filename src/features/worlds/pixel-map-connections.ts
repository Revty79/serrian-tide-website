import "server-only";
import {sql} from "drizzle-orm";
import {db} from "@/db";
import {mapDocument,type MapDocument} from "@/features/map-rendering/map-document";
import {anchorBounds,type MapParent} from "@/features/map-rendering/map-connections";
import type {WorldConnection} from "./world-access-service";
import {worldOrdinaryContent} from "./world-access-service";
import {worldReadAccess} from "./world-service";
import {WorldError} from "./world-errors";
type Head={id:string;name:string;protected:boolean;archived:boolean;document:MapDocument};
async function head(tx:WorldConnection,worldId:string,id:string){return(await tx.execute<Head>(sql`select id,name,protected,archived_at is not null archived,document from world_pixel_map where world_id=${worldId} and id=${id}`)).rows[0];}
export async function validateMapConnections(tx:WorldConnection,worldId:string,mapId:string,document:MapDocument,archived:boolean){
 let parent=document.parent;const seen=new Set([mapId]);
 for(let depth=0;parent;depth++){
  if(depth>=64||seen.has(parent.mapId))throw new WorldError("Connected maps must form an acyclic hierarchy of at most 64 parent levels.",409);
  const row=await head(tx,worldId,parent.mapId);
  if(!row||row.archived)throw new WorldError("Choose an active parent map from this World, or remove the parent link.",409);
  if(depth===0&&!anchorBounds(row.document,parent.anchor))throw new WorldError("The parent anchor is unavailable or outside its map. Relink before saving.",409);
  seen.add(row.id);parent=row.document.parent;
 }
 const children=(await tx.execute<{parent:MapParent}>(sql`select document->'parent' parent from world_pixel_map where world_id=${worldId} and document->'parent'->>'mapId'=${mapId} and archived_at is null limit 4097`)).rows;
 if(children.length>4096)throw new WorldError("This map exceeds the 4096 active-child validation allowance. Relink children before editing.",413);
 if(children.length&&archived)throw new WorldError("Relink or explicitly remove active child links before archiving this parent. Child maps and World records remain intact.",409);
 if(children.some(c=>!anchorBounds(document,c.parent.anchor)))throw new WorldError("This edit would remove or crop a child map's anchor. Relink that child before changing its parent footprint.",409);
}
export async function projectMapParent(tx:WorldConnection,worldId:string,document:MapDocument,ordinary:boolean){
 if(!ordinary||!document.parent)return document;
 const parent=await head(tx,worldId,document.parent.mapId);
 if(parent&&(!ordinary||!parent.protected)&&anchorBounds(parent.document,document.parent.anchor,ordinary))return document;
 const result={...document};delete result.parent;return result;
}
export async function pixelMapConnections(userId:string,worldId:string,mapId:string,offset=0,forceOrdinary=false){
 await worldReadAccess(userId,worldId,false,"atlas");
 if(!Number.isInteger(offset)||offset<0||offset>100000)throw new WorldError("Choose a valid connected-map page.",400);
 const ordinary=worldOrdinaryContent(worldId,forceOrdinary),current=await head(db,worldId,mapId);
 if(!current||ordinary&&current.protected)throw new WorldError("This map is unavailable.",404);
 const ancestors:{id:string;name:string;bounds:NonNullable<ReturnType<typeof anchorBounds>>}[]=[],seen=new Set([mapId]);let child=current;
 for(let depth=0;child.document.parent;depth++){
  if(depth>=64||seen.has(child.document.parent.mapId))throw new WorldError("The saved map hierarchy is invalid. Retain its history for review.",409);
  const parent=await head(db,worldId,child.document.parent.mapId);if(!parent||ordinary&&parent.protected)break;
  const bounds=anchorBounds(parent.document,child.document.parent.anchor,ordinary);if(!bounds)break;
  ancestors.unshift({id:parent.id,name:parent.name,bounds});seen.add(parent.id);child=parent;
 }
 const records=(await db.execute<{id:string;name:string;parent:MapParent}>(sql`select id,name,document->'parent' parent from world_pixel_map where world_id=${worldId} and document->'parent'->>'mapId'=${mapId} and archived_at is null ${ordinary?sql`and not protected`:sql``} order by name,id limit 51 offset ${offset}`)).rows;
 const children=records.slice(0,50).flatMap(row=>{const bounds=anchorBounds(mapDocument.parse(current.document),row.parent.anchor,ordinary);return bounds?[{id:row.id,name:row.name,bounds}]:[];});
 return{ancestors,children,hasMore:records.length>50};
}
