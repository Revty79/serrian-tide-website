import {z} from "zod";
import type {MapDocument,MapTileValue} from "./map-document";
import {floorPlanDetails,floorPlanStroke} from "./floor-plan";
import {mapMechanics} from "./map-mechanics";
import { terrainIllustrations } from "./geographic-presentation";
import { starterNetworkRoads } from "./starter-artwork";

const point=z.object({x:z.number().finite().min(-32768).max(65536),y:z.number().finite().min(0).max(32768)}).strict();
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
const transition=z.object({interiorFrame:z.number().int().min(0).max(4095).optional(),frames:z.array(z.number().int().min(0).max(4095)).length(16),turns:z.array(z.number().int().min(0).max(3)).length(16).optional()}).strict();
export const mapConstructionSketch=z.object({kind:z.enum(["terrain","route","boundary","label","marker"]),floorPlan:floorPlanStroke.optional(),hiddenFloorPlan:z.literal(true).optional(),smooth:z.boolean().optional(),closed:z.literal(true).optional(),illustration:z.enum(terrainIllustrations).optional(),layer:z.uuid(),points:z.array(point).min(1).max(128),width:z.number().int().min(1).max(256).optional(),snapRoutes:z.boolean().optional(),transition:transition.optional(),tile:z.object({artwork:z.string().regex(/^(starter|[a-f0-9-]{36})$/),frame:z.number().int().min(0).max(4095)}).strict()}).strict().superRefine((sketch,ctx)=>{
 if(sketch.hiddenFloorPlan&&sketch.floorPlan!=="corridor")ctx.addIssue({code:"custom",message:"Only a secret passage can retain a hidden path draft."});
 if(sketch.closed&&sketch.kind!=="boundary")ctx.addIssue({code:"custom",message:"Only a region boundary uses the closed outline option."});
 if(sketch.illustration&&(sketch.kind!=="terrain"||sketch.floorPlan))ctx.addIssue({code:"custom",message:"Use a terrain illustration on a geographic area."});
 if(sketch.floorPlan&&(sketch.kind!==(sketch.floorPlan==="room"?"terrain":"route")||sketch.floorPlan==="room"&&sketch.points.length!==1))ctx.addIssue({code:"custom",message:"A retained floor plan must have its original geometry."});
});
export type MapConstructionSketch=z.infer<typeof mapConstructionSketch>;
export function geographicFeatureSchema(tile:z.ZodType<MapTileValue>){
 const common={id:z.uuid(),layer:z.uuid(),name:z.string().max(160),classification:z.string().max(80),geographyId:z.uuid().nullable(),visible:z.boolean(),protected:z.boolean(),minZoom:z.number().finite().min(.00001).max(8),maxZoom:z.number().finite().min(.00001).max(8),floorPlan:floorPlanDetails.optional(),mechanics:mapMechanics.optional()};
 return z.discriminatedUnion("kind",[
  z.object({...common,kind:z.literal("terrain"),points:z.array(point).min(3).max(128),smooth:z.boolean().optional(),tile,transition:transition.optional(),illustration:z.enum(terrainIllustrations).optional()}).strict(),
  z.object({...common,kind:z.literal("route"),points:z.array(point).min(2).max(256),tile,width:z.number().int().min(1).max(256),transition:transition.optional()}).strict(),
  z.object({...common,kind:z.literal("boundary"),points:z.array(point).min(2).max(128),closed:z.boolean(),showName:z.boolean().optional(),color,width:z.number().min(1).max(12)}).strict(),
  z.object({...common,kind:z.literal("label"),point,size:z.number().int().min(8).max(48),color}).strict(),
  z.object({...common,kind:z.literal("marker"),point,tile,size:z.number().int().min(8).max(64),showName:z.boolean().optional()}).strict(),
 ]).superRefine((feature,ctx)=>{
  if(feature.minZoom>feature.maxZoom)ctx.addIssue({code:"custom",message:"The label's zoom interval must be in order."});
  if(feature.kind==="label"&&!feature.name.trim())ctx.addIssue({code:"custom",message:"Enter some label text."});
  if(feature.kind==="terrain"&&Math.abs(polygonArea(feature.points))<.000001)ctx.addIssue({code:"custom",message:"A terrain outline needs some area. Move a corner."});
  if(feature.kind==="route"&&!feature.points.some(p=>p.x!==feature.points[0].x||p.y!==feature.points[0].y))ctx.addIssue({code:"custom",message:"A path needs at least two distinct points."});
  if(feature.floorPlan&&feature.kind!==(["wall","corridor"].includes(feature.floorPlan.role)?"route":"terrain"))ctx.addIssue({code:"custom",message:"Choose floor or path geometry appropriate for this structure."});
 });
}
export type MapGeographicFeature=z.infer<ReturnType<typeof geographicFeatureSchema>>;
type GeographicRoute = Extract<MapGeographicFeature, {kind:"route"}>;

export function wideRoadSurface(route: GeographicRoute, artworkVersion: number | undefined): Pick<MapTileValue,"artwork"|"frame"> | undefined {
 const {tile,transition}=route;
 // The Starter path stamps include grass around a narrow track. Wide
 // routes have their own edges, so use the pinned dirt surface throughout.
 if (route.width<=1||tile.artwork!=="starter"||artworkVersion!==2||
     transition?.interiorFrame===undefined||transition.interiorFrame>=16||
     !starterNetworkRoads.frames.includes(tile.frame)) return;
 return {artwork:tile.artwork,frame:transition.interiorFrame};
}
export type GeographicPoint={x:number;y:number};
export type GeographicBounds={x0:number;y0:number;x1:number;y1:number};
export const featurePoints=(feature:MapGeographicFeature):readonly GeographicPoint[]=>"points"in feature?feature.points:[feature.point];
const outlines=new WeakMap<MapGeographicFeature,readonly GeographicPoint[]>();
/** Two bounded corner-cutting passes; saved control corners remain editable. */
export function terrainOutline(feature:MapGeographicFeature,roundClosedBoundary=false):readonly GeographicPoint[]{
 if(!(feature.kind==="terrain"&&feature.smooth)&&!(feature.kind==="boundary"&&feature.closed&&roundClosedBoundary))return featurePoints(feature);
 const cached=outlines.get(feature);if(cached)return cached;let points=feature.points;
 for(let pass=0;pass<2;pass++){const next:GeographicPoint[]=[];for(let n=0;n<points.length;n++){const a=points[n],b=points[(n+1)%points.length];next.push({x:.75*a.x+.25*b.x,y:.75*a.y+.25*b.y},{x:.25*a.x+.75*b.x,y:.25*a.y+.75*b.y});}points=next;}
 outlines.set(feature,points);return points;
}
export function polygonArea(points:readonly GeographicPoint[]){let area=0;for(let i=0,j=points.length-1;i<points.length;j=i++)area+=points[j].x*points[i].y-points[i].x*points[j].y;return area/2;}
export function polygonContains(points:readonly GeographicPoint[],x:number,y:number){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;}
export function featureBounds(feature:MapGeographicFeature):GeographicBounds{
 const points=featurePoints(feature),padding=feature.kind==="route"?feature.width/2:0;
 return{x0:Math.min(...points.map(p=>p.x))-padding,y0:Math.min(...points.map(p=>p.y))-padding,x1:Math.max(...points.map(p=>p.x))+padding,y1:Math.max(...points.map(p=>p.y))+padding};
}
const intersects=(a:GeographicBounds,b:GeographicBounds)=>a.x0<=b.x1&&a.x1>=b.x0&&a.y0<=b.y1&&a.y1>=b.y0;
type IndexedFeature={feature:MapGeographicFeature;order:number;bounds:GeographicBounds;offset:number;segment?:number};
type Node={bounds:GeographicBounds;items?:IndexedFeature[];left?:Node;right?:Node};
function tree(items:IndexedFeature[]):Node|undefined{
 if(!items.length)return;
 const bounds={x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity};for(const item of items){bounds.x0=Math.min(bounds.x0,item.bounds.x0);bounds.y0=Math.min(bounds.y0,item.bounds.y0);bounds.x1=Math.max(bounds.x1,item.bounds.x1);bounds.y1=Math.max(bounds.y1,item.bounds.y1);}
 if(items.length<=8)return{bounds,items};
 const axis=bounds.x1-bounds.x0>=bounds.y1-bounds.y0?"x0":"y0";items.sort((a,b)=>a.bounds[axis]-b.bounds[axis]);const half=Math.floor(items.length/2);
 return{bounds,left:tree(items.slice(0,half)),right:tree(items.slice(half))};
}
function candidates(node:Node|undefined,bounds:GeographicBounds,result:IndexedFeature[]){if(!node||!intersects(node.bounds,bounds))return;if(node.items){for(const item of node.items)if(intersects(item.bounds,bounds))result.push(item);}else{candidates(node.left,bounds,result);candidates(node.right,bounds,result);}}
export function segmentDistance(point:GeographicPoint,a:GeographicPoint,b:GeographicPoint){const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0;return Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy);}
export function routeCovers(point:GeographicPoint,a:GeographicPoint,b:GeographicPoint,radius:number){const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0,x=point.x-a.x-t*dx,y=point.y-a.y-t*dy,d=x*x+y*y,r=radius*radius;return d<r-.000000001||Math.abs(d-r)<=.000000001&&(y>0||y===0&&x>=0);}
type TerrainChunk={tiles:(MapTileValue|null)[];features:(MapGeographicFeature|undefined)[];underlays:Map<number,MapTileValue>};

/** A spatial tree and two 48-chunk caches. Neither construction nor painting
 * enumerates a world's empty grid. Scanline fills cost only visible chunks. */
export class MapTerrainIndex{
 private readonly roots=new Map<string,Node|undefined>();
 private readonly raw=new Map<string,TerrainChunk>();
 private readonly displayed=new Map<string,(MapTileValue|null)[]>();
 private readonly roadSurfaces=new Map<MapGeographicFeature,MapTileValue>();
 constructor(private readonly document:Pick<MapDocument,"width"|"height"|"layers"|"geography"|"wrapEastWest"|"artwork">){
  const starterVersion=document.artwork.find(art=>art.id==="starter")?.version;
  for(const layer of document.layers){
   const items:IndexedFeature[]=[];
   for(const[order,feature]of(document.geography??[]).entries())if(feature.layer===layer.id&&feature.visible&&(feature.kind==="terrain"||feature.kind==="route")){
    const surface=feature.kind==="route"?wideRoadSurface(feature,starterVersion):undefined;
    if(surface)this.roadSurfaces.set(feature,surface);
    const bounds=featureBounds(feature);
    for(const offset of document.wrapEastWest?[-document.width,0,document.width]:[0]){
      if(feature.kind==="route")for(let segment=1;segment<feature.points.length;segment++){const a=feature.points[segment-1],b=feature.points[segment],pad=feature.width/2;items.push({feature,order,offset,segment,bounds:{x0:Math.min(a.x,b.x)+offset-pad,x1:Math.max(a.x,b.x)+offset+pad,y0:Math.min(a.y,b.y)-pad,y1:Math.max(a.y,b.y)+pad}});}
      else items.push({feature,order,offset,bounds:{...bounds,x0:bounds.x0+offset,x1:bounds.x1+offset}});
    }
   }
   this.roots.set(layer.id,tree(items));
  }
 }
 private normalize(x:number){return this.document.wrapEastWest?((x%this.document.width)+this.document.width)%this.document.width:x;}
 private rawChunk(layer:string,cx:number,cy:number):TerrainChunk{
  const key=`${layer}:${cx}:${cy}`,cached=this.raw.get(key);if(cached){this.raw.delete(key);this.raw.set(key,cached);return cached;}
  const background=this.document.layers.find(l=>l.id===layer)?.background??null,tiles:(MapTileValue|null)[]=Array(1024).fill(background),features:(MapGeographicFeature|undefined)[]=Array(1024),underlays=new Map<number,MapTileValue>();
  const x0=cx*32,y0=cy*32,items:IndexedFeature[]=[];candidates(this.roots.get(layer),{x0,y0,x1:x0+32,y1:y0+32},items);items.sort((a,b)=>a.order-b.order);
  let previous:MapGeographicFeature|undefined,covered=new Uint8Array(1024),remaining=1024;
  for(const{feature,offset,segment,bounds}of items){
   if(feature!==previous){covered=new Uint8Array(1024);remaining=1024;previous=feature;}
   if(feature.kind==="terrain")for(let row=0;row<32&&y0+row<this.document.height;row++){
    const y=y0+row+.5,crossings:number[]=[];
    const points=terrainOutline(feature);for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a.y>y)!==(b.y>y))crossings.push(offset+a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y));}
    crossings.sort((a,b)=>a-b);
    for(let i=0;i+1<crossings.length;i+=2){
     const first=Math.max(0,Math.ceil(crossings[i]-.5)-x0),end=Math.min(32,this.document.width-x0,Math.ceil(crossings[i+1]-.5)-x0);
     if(end<=first)continue;
     const role=feature.floorPlan?.role;
     const insert=role==="door"||role==="window"||role==="opening"||role==="stairs";
     if(insert||underlays.size)for(let n=row*32+first;n<row*32+end;n++){
      if(insert){const tile=tiles[n];if(!underlays.has(n)&&tile&&features[n]?.floorPlan?.role!=="wall")underlays.set(n,tile);}
      else if(underlays.size)underlays.delete(n);
     }
     tiles.fill(feature.tile,row*32+first,row*32+end);features.fill(feature,row*32+first,row*32+end);
    }
   }
   else if(feature.kind==="route"&&remaining)for(let row=Math.max(0,Math.floor(bounds.y0-y0));row<Math.min(32,this.document.height-y0,Math.ceil(bounds.y1-y0)+1);row++)for(let col=Math.max(0,Math.floor(bounds.x0-x0));col<Math.min(32,this.document.width-x0,Math.ceil(bounds.x1-x0)+1);col++){
    const index=row*32+col;if(covered[index])continue;const point={x:x0+col-offset,y:y0+row};
    if(routeCovers(point,feature.points[segment!-1],feature.points[segment!],feature.width/2)){
     const under=tiles[index];
     if(feature.floorPlan?.role==="wall"&&under&&features[index]?.floorPlan?.role!=="wall")underlays.set(index,under);
     else if(feature.floorPlan?.role!=="wall")underlays.delete(index);
     tiles[index]=feature.tile;features[index]=feature;covered[index]=1;remaining--;
    }
   }
  }
  const value={tiles,features,underlays};this.raw.set(key,value);if(this.raw.size>48)this.raw.delete(this.raw.keys().next().value!);return value;
 }
 private original(layer:string,x:number,y:number){x=this.normalize(x);if(x<0||y<0||x>=this.document.width||y>=this.document.height)return null;return this.rawChunk(layer,Math.floor(x/32),Math.floor(y/32)).tiles[(y%32)*32+x%32];}
 featureAtCell(layer:string,x:number,y:number){
  x=this.normalize(x);
  if(x<0||y<0||x>=this.document.width||y>=this.document.height)return;
  return this.rawChunk(layer,Math.floor(x/32),Math.floor(y/32)).features[(y%32)*32+x%32];
 }
 underlayAtCell(layer:string,x:number,y:number){
  x=this.normalize(x);
  if(x<0||y<0||x>=this.document.width||y>=this.document.height)return;
  return this.rawChunk(layer,Math.floor(x/32),Math.floor(y/32)).underlays.get((y%32)*32+x%32);
 }
 tileAt(layer:string,x:number,y:number):MapTileValue|null{
  x=this.normalize(x);if(x<0||y<0||x>=this.document.width||y>=this.document.height)return null;
  const cx=Math.floor(x/32),cy=Math.floor(y/32),key=`${layer}:${cx}:${cy}`;let result=this.displayed.get(key);
  if(!result){
   const chunk=this.rawChunk(layer,cx,cy);result=[...chunk.tiles];
   for(let n=0;n<1024;n++){
    const feature=chunk.features[n];if(!feature||(feature.kind!=="terrain"&&feature.kind!=="route")||!feature.transition)continue;
    const surface=this.roadSurfaces.get(feature);
    if(surface){result[n]=surface;continue;}
    const px=cx*32+n%32,py=cy*32+Math.floor(n/32);let mask=0;
    for(const[dx,dy,bit]of [[0,-1,1],[1,0,2],[0,1,4],[-1,0,8]]){const tile=this.original(layer,px+dx,py+dy);if(tile&&tile.artwork===feature.tile.artwork&&feature.transition.frames.includes(tile.frame))mask|=bit;}
    const fill=feature.kind==="route"&&feature.width>1&&feature.transition.interiorFrame!==undefined&&(mask===7||mask===11||mask===13||mask===14||mask===15);
    result[n]={...feature.tile,frame:fill?feature.transition.interiorFrame!:feature.transition.frames[mask],turn:fill?0:feature.transition.turns?.[mask]??0};
   }
   this.displayed.set(key,result);if(this.displayed.size>48)this.displayed.delete(this.displayed.keys().next().value!);
  }
  return result[(y%32)*32+x%32];
 }
}

export function moveGeographicFeature(feature:MapGeographicFeature,dx:number,dy:number):MapGeographicFeature{return "points"in feature?{...feature,points:feature.points.map(p=>({x:p.x+dx,y:p.y+dy}))}:{...feature,point:{x:feature.point.x+dx,y:feature.point.y+dy}};}
