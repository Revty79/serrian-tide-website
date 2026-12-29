import "server-only";
import {createHash} from "node:crypto";
import {mapReader} from "@/features/map-rendering/map-document";
import type {MapRenderObject,MapTile} from "@/features/map-rendering/model";
import {structureBounds} from "@/features/map-rendering/map-structures";
import {projectImages} from "@/features/map-rendering/map-images";
import {ordinaryExportObject,ordinaryMapGeography} from "@/features/worlds/pixel-map-geography";
import type {Source} from "./source";
import {coordinates,index,type Point} from "./model";

export function visual(source:Source,known:Set<number>,current:Set<number>,scope:string,query:URLSearchParams,concealed=new Set<number>()){
  const doc=ordinaryMapGeography(source.document,source.hidden,true);
  const {width,height}=doc;
  const layers=doc.layers.filter(l=>l.visible&&l.opacity>0);
  // Resolve bases, connected terrain, exact sparse overrides and floor plans
  // with the Atlas reader. Only permitted pixels travel to the browser.
  const reader=mapReader(doc,source.bodies,String(source.model.revision),()=>"/");
  const used=new Map<string,Set<number>>();
  function take(tile:MapTile){
    if(!used.has(tile.artwork))used.set(tile.artwork,new Set());
    used.get(tile.artwork)!.add(tile.frame);
    return tile;
  }
  const cells=layers.map(l=>{
    const tiles:Record<number,MapTile>={};
    for(const k of known){
      const {x,y}=coordinates(k,width);
      const tile=reader.tileAt(l.id,x,y);
      if(tile)tiles[k]=take(tile);
    }
    return {id:l.id,visible:true,opacity:l.opacity,tiles};
  });
  const objects:MapRenderObject[]=[];
  for(const o of doc.objects){
    if(!layers.some(l=>l.id===o.layer)||!ordinaryExportObject(o,source.hidden))continue;
    const b=structureBounds(o);
    let authorized=true;
    for(let y=Math.floor(b.y0);authorized&&y<Math.ceil(b.y1);y++)for(let x=Math.floor(b.x0);x<Math.ceil(b.x1);x++){
      if(x<0||x>=width||y<0||y>=height||!known.has(index({x,y},width))||concealed.has(index({x,y},width))){authorized=false;break;}
    }
    if(authorized){
      const {id,layer,tile,x,y,width:w,height:h,turn,mirrorX,mirrorY,anchorX,anchorY}=o;
      objects.push({id,layer,tile:take(tile as MapTile),x,y,width:w,height:h,turn:turn as 0|1|2|3,mirrorX,mirrorY,anchorX,anchorY});
    }
  }
  const mask=[...known].sort((a,b)=>a-b);
  const digest=createHash("sha256").update(JSON.stringify([scope,source.model.revision,mask,objects.map(o=>o.id)])).digest("hex");
  const media=(key:string)=>{
    const p=new URLSearchParams(query);p.set("proof",digest);p.set("resource",key);
    return "/api/tabletop/atlas?"+p.toString();
  };
  const artwork=reader.artwork.filter(a=>used.has(a.id)).map(a=>({...a,url:a.url==="/"?media(a.id):a.url}));
  const images=(projectImages(doc,new Set()).images??[]).map(p=>({...p,name:"Map image",
    source:doc.artwork.find(a=>a.id===p.artwork)!.image!,url:media(p.id)}));
  return {used,digest,publicView:{width,height,wrap:!!doc.wrapEastWest,calibration:doc.calibration,paper:doc.paper,
    images,artwork,objects,layers:cells,known:mask,current:[...current],revision:digest}};
}
export type SurfaceView=ReturnType<typeof visual>["publicView"];

export function boundedArea(center:Point,width:number,height:number){
  const cells=new Set<number>();
  for(let y=Math.max(0,center.y-64);y<=Math.min(height-1,center.y+64);y++)
    for(let x=Math.max(0,center.x-64);x<=Math.min(width-1,center.x+64);x++)cells.add(y*width+x);
  return cells;
}
