import {z} from "zod";
import type {MapDocument} from "./map-document";
import {featureBounds} from "./map-geography";
import {structureBounds} from "./map-structures";

const coordinate=z.number().finite().min(0).max(32768);
export const mapAnchor=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("point"),x:coordinate,y:coordinate}).strict(),
 z.object({kind:z.literal("area"),x:coordinate,y:coordinate,width:z.number().positive().max(32768),height:z.number().positive().max(32768)}).strict(),
 z.object({kind:z.literal("feature"),id:z.uuid()}).strict(),
 z.object({kind:z.literal("object"),id:z.uuid()}).strict(),
]);
export const mapParent=z.object({mapId:z.uuid(),anchor:mapAnchor}).strict();
export type MapAnchor=z.infer<typeof mapAnchor>;
export type MapParent=z.infer<typeof mapParent>;
export function anchorBounds(document:MapDocument,anchor:MapAnchor,ordinary=false){
 let bounds;
 if(anchor.kind==="point")bounds={x0:anchor.x,y0:anchor.y,x1:anchor.x,y1:anchor.y};
 else if(anchor.kind==="area")bounds={x0:anchor.x,y0:anchor.y,x1:anchor.x+anchor.width,y1:anchor.y+anchor.height};
 else if(anchor.kind==="feature"){
  const f=document.geography?.find(f=>f.id===anchor.id);if(!f||ordinary&&(!f.visible||f.protected||!document.layers.some(l=>l.id===f.layer&&l.visible)))return null;
  bounds=featureBounds(f);
 }else{
  const o=document.objects.find(o=>o.id===anchor.id);if(!o||ordinary&&(o.structure?.protected||!document.layers.some(l=>l.id===o.layer&&l.visible)))return null;bounds=structureBounds(o);
 }
 if(bounds.y0<0||bounds.y1>document.height||(!document.wrapEastWest&&(bounds.x0<0||bounds.x1>document.width))||bounds.x1-bounds.x0>document.width)return null;
 if((anchor.kind==="point"||anchor.kind==="area")&&(anchor.x>=document.width||anchor.y>=document.height))return null;
 return bounds;
}

export const constructionPin=z.object({instanceId:z.uuid(),collectionId:z.uuid(),collectionVersion:z.number().int().positive(),definitionId:z.uuid(),definitionVersion:z.number().int().positive(),kind:z.enum(["kit","template"])}).strict();
export type ConstructionPin=z.infer<typeof constructionPin>;
