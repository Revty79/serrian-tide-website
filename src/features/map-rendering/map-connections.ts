import {z} from "zod";
import type {MapDocument} from "./map-document";
import {featureBounds, polygonArea, polygonContains, segmentDistance, terrainOutline, type GeographicBounds, type GeographicPoint, type MapGeographicFeature} from "./map-geography";
import {structureBounds} from "./map-structures";
import {isCelestialFamily} from "./map-family";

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

export type MapFootprint = { bounds: GeographicBounds; points: readonly GeographicPoint[]; closed: boolean };

export function rectangleFootprint({x0,y0,x1,y1}:GeographicBounds): GeographicPoint[] {
 return [{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
}

/** Connection rendering and input share the same outline. Bounds only frame the camera. */
export function anchorFootprint(document:MapDocument,anchor:MapAnchor,ordinary=false):MapFootprint|null{
 const bounds=anchorBounds(document,anchor,ordinary);
 if(!bounds)return null;
 if(anchor.kind==="point")return {bounds,points:[{x:anchor.x,y:anchor.y}],closed:false};
 if(anchor.kind!=="feature")return {bounds,points:rectangleFootprint(bounds),closed:true};
 const feature=document.geography!.find(entry=>entry.id===anchor.id)!;
 return featureFootprint(feature,isCelestialFamily(document.family),bounds);
}

function featureFootprint(feature:MapGeographicFeature,sky:boolean,bounds=featureBounds(feature)):MapFootprint{
 const points=terrainOutline(feature,sky);
 const closed=(feature.kind==="terrain"||feature.kind==="boundary"&&feature.closed)&&points.length>=3&&Math.abs(polygonArea(points))>.000001;
 return {bounds,points,closed};
}

export function footprintContains(footprint:MapFootprint,point:GeographicPoint,tolerance:number,wrapWidth?:number){
 const {bounds,points,closed}=footprint;
 const center=(bounds.x0+bounds.x1)/2;
 const x=point.x+(wrapWidth?Math.round((center-point.x)/wrapWidth)*wrapWidth:0);
 const candidates=wrapWidth&&bounds.x1-bounds.x0+2*tolerance>=wrapWidth?[x,x-wrapWidth,x+wrapWidth]:[x];
 const y=point.y;
 return candidates.some(x=>{
  if(x<bounds.x0-tolerance||x>bounds.x1+tolerance||y<bounds.y0-tolerance||y>bounds.y1+tolerance)return false;
  if(points.length===1)return Math.hypot(points[0].x-x,points[0].y-y)<=tolerance;
  // Closed regions use exact containment, including the shared border itself.
  // Keep click forgiveness for point and line links only.
  const at={x,y},edgeTolerance=closed ? .000001 : tolerance;
  return closed&&polygonContains(points,x,y)||points.some((b,i)=>{
   const a=i?points[i-1]:closed?points.at(-1):undefined;
   return !!a&&segmentDistance(at,a,b)<=edgeTolerance;
  });
 });
}

export function connectedMapAt<T extends {footprint:MapFootprint}>(children:readonly T[],point:GeographicPoint,tolerance:number,wrapWidth?:number){
 let match:T|undefined,smallest=Infinity;
 for(const child of children){
  if(!footprintContains(child.footprint,point,tolerance,wrapWidth))continue;
  const area=child.footprint.closed?Math.abs(polygonArea(child.footprint.points)):0;
  if(area<smallest){match=child;smallest=area;}
 }
 return match;
}

export function regionAt(document:MapDocument,point:GeographicPoint){
 const visibleLayers=new Set(document.layers.filter(layer=>layer.visible).map(layer=>layer.id));
 const regions=[...(document.geography??[])].reverse().flatMap(feature=>{
  if(feature.kind!=="boundary"||!feature.closed||!feature.visible||!visibleLayers.has(feature.layer))return [];
  const footprint=featureFootprint(feature,isCelestialFamily(document.family));
  return footprint.closed?[{feature,footprint}]:[];
 });
 return connectedMapAt(regions,point,0,document.wrapEastWest?document.width:undefined)?.feature;
}

export const constructionPin=z.object({instanceId:z.uuid(),collectionId:z.uuid(),collectionVersion:z.number().int().positive(),definitionId:z.uuid(),definitionVersion:z.number().int().positive(),kind:z.enum(["kit","template"])}).strict();
export type ConstructionPin=z.infer<typeof constructionPin>;
