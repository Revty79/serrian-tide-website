import "server-only";
import {mapTransitionsAvailable} from "./pixel-map-transitions";
import {sql} from "drizzle-orm";
import {db} from "@/db";
import {mapDocument,type MapDocument} from "@/features/map-rendering/map-document";
import {anchorBounds,anchorFootprint,type MapParent} from "@/features/map-rendering/map-connections";
import {MAP_LEVEL_LIMIT,type MapLevel} from "@/features/map-rendering/map-levels";
import type {WorldConnection} from "./world-access-service";
import {worldOrdinaryContent} from "./world-access-service";
import {worldReadAccess} from "./world-service";
import {WorldError} from "./world-errors";
import {ordinaryCanReadAppearance, pixelMapAppearanceLocation, pixelMapAppearancesAvailable, stablePixelMap} from "./pixel-map-appearances";
type Head={id:string;name:string;protected:boolean;archived:boolean;document:MapDocument};
async function head(tx:WorldConnection,worldId:string,id:string){return(await tx.execute<Head>(sql`select id,name,protected,archived_at is not null archived,document from world_pixel_map where world_id=${worldId} and id=${id}`)).rows[0];}
export async function pixelMapLevelsAvailable(){
 return !!(await db.execute<{ready:boolean}>(sql`select to_regprocedure('public.world_pixel_level_guard()') is not null ready`)).rows[0].ready;
}

async function mapLevels(tx:WorldConnection,worldId:string,rootId:string,ordinary=false){
 return (await tx.execute<{id:string;name:string;level:MapLevel}>(sql`
  select id,name,document->'level' level from world_pixel_map where world_id=${worldId}
   and archived_at is null and document ? 'level' and document->'level'->>'rootId'=${rootId}
   ${ordinary?sql`and not protected`:sql``} order by (document->'level'->>'order')::integer limit ${MAP_LEVEL_LIMIT+1}
 `)).rows;
}

export async function validateMapLevel(tx:WorldConnection,worldId:string,mapId:string,document:MapDocument,previous:MapDocument|undefined,archived:boolean){
 const level=document.level;
 if(!level&&!previous?.level)return;
 if(previous?.level?.rootId===mapId&&level?.rootId!==mapId&&(await mapLevels(tx,worldId,mapId)).some(row=>row.id!==mapId)){
  throw new WorldError("Remove the other levels before detaching this structure.",409);
 }
 if(!level||archived)return;
 if(level.rootId!==mapId){
  const root=await head(tx,worldId,level.rootId);
  if(!root||root.archived||root.document.level?.rootId!==root.id||document.parent?.mapId!==root.id){
   throw new WorldError("Choose an active structure from this World as the level's parent.",409);
  }
 }
 const otherLevels=(await mapLevels(tx,worldId,level.rootId)).filter(entry=>entry.id!==mapId);
 if(otherLevels.length>=MAP_LEVEL_LIMIT)throw new WorldError("The structure already has 128 active levels.",413);
 if(otherLevels.some(entry=>entry.level.order===level.order))throw new WorldError("That floor order is already in use. Choose another number.",409);
}
export async function validateMapConnections(tx:WorldConnection,worldId:string,mapId:string,document:MapDocument,archived:boolean){
 let parent=document.parent;const seen=new Set([mapId]);
 for(let depth=0;parent;depth++){
  if(depth>=64||seen.has(parent.mapId))throw new WorldError("Connected maps must form an acyclic hierarchy of at most 64 parent levels.",409);
  if (await pixelMapAppearanceLocation(tx, worldId, parent.mapId)) throw new WorldError("Choose the stable location as the parent of a connected map.", 409);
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
 const result={...document};
 if(result.level?.rootId===result.parent?.mapId)delete result.level;
 delete result.parent;
 return result;
}
export async function pixelMapConnections(userId:string,worldId:string,mapId:string,offset=0,forceOrdinary=false,reviewShift=false){
 await worldReadAccess(userId,worldId,false,"atlas");
 if(!Number.isInteger(offset)||offset<0||offset>100000)throw new WorldError("Choose a valid connected-map page.",400);
 const ordinary=worldOrdinaryContent(worldId,forceOrdinary),current=await head(db,worldId,mapId);
 const appearance=await pixelMapAppearanceLocation(db,worldId,mapId),locationId=appearance?.locationId??mapId;
 if(!current||ordinary&&(current.protected||appearance&&(current.archived||!await ordinaryCanReadAppearance(worldId,appearance))))throw new WorldError("This map is unavailable.",404);
 const location=appearance?await head(db,worldId,locationId):current;
 if (!location) throw new WorldError("This map location is unavailable.",404);
 // Other maps own free point/area anchors. They cannot be translated by
 // this document's save. Object and feature links follow their stable IDs.
 if(reviewShift){
  if(ordinary)throw new WorldError("Use full editing access to review a change of origin.",403);
  const fixed=await db.execute(sql`select 1 from world_pixel_map where world_id=${worldId} and archived_at is null
    and document->'parent'->>'mapId'=${locationId} and document->'parent'->'anchor'->>'kind' in ('point','area') limit 1`);
  const entrances=await mapTransitionsAvailable()&&await db.execute(sql`select 1 from world_pixel_transition where world_id=${worldId}
    and archived_at is null and (source_map_id=${locationId} or target_map_id=${locationId}) limit 1`);
  if(fixed.rows.length||entrances&&entrances.rows.length)throw new WorldError("This shift would separate a connected map or entrance from its location. Use the top left anchor or relink first.",409);
 }
 const ancestors:{id:string;name:string;bounds:NonNullable<ReturnType<typeof anchorBounds>>}[]=[],seen=new Set([locationId]);let child=location;
 for(let depth=0;child.document.parent;depth++){
  if(depth>=64||seen.has(child.document.parent.mapId))throw new WorldError("The saved map hierarchy is invalid. Retain its history for review.",409);
  const parent=await head(db,worldId,child.document.parent.mapId);if(!parent||ordinary&&parent.protected)break;
  const bounds=anchorBounds(parent.document,child.document.parent.anchor,ordinary);if(!bounds)break;
  ancestors.unshift({id:parent.id,name:parent.name,bounds});seen.add(parent.id);child=parent;
 }
 const records=(await db.execute<{id:string;name:string;parent:MapParent}>(sql`select id,name,document->'parent' parent from world_pixel_map m where world_id=${worldId} and document->'parent'->>'mapId'=${locationId} and archived_at is null ${await pixelMapAppearancesAvailable()?sql`and ${stablePixelMap()}`:sql``} ${ordinary?sql`and not protected`:sql``} order by name,id limit 51 offset ${offset}`)).rows;
 const currentDocument=mapDocument.parse(current.document);
 const children=records.slice(0,50).flatMap(row=>{
  const footprint=anchorFootprint(currentDocument,row.parent.anchor,ordinary);
  return footprint?[{id:row.id,name:row.name,bounds:footprint.bounds,footprint,anchor:row.parent.anchor}]:[];
 });
 const level=ordinary?(await projectMapParent(db,worldId,location.document,true)).level:location.document.level;
 const levels=level?await mapLevels(db,worldId,level.rootId,ordinary):[];
 return{ancestors,children,levels,hasMore:records.length>50};
}
