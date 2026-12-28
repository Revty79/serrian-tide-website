import {z} from "zod";
import type {MapDocument} from "./map-document";
import type {PackageAsset} from "./artwork-package";

const extent = z.number().finite().min(.000001).max(262144);
export const imageSource = z.strictObject({width:z.int().positive().max(8192),height:z.int().positive().max(8192)})
 .refine(s=>s.width*s.height<=16777216);
export const imagePlane = z.strictObject({
 version:z.literal(1),id:z.uuid(),artwork:z.uuid(),name:z.string().trim().min(1).max(80),
 // Number of drawing layers below this plane. Peers at one depth keep list order.
 at:z.int().min(0).max(8),visible:z.boolean(),locked:z.boolean(),protected:z.boolean(),
 x:z.number().finite().min(-262144).max(262144),y:z.number().finite().min(-262144).max(262144),
 width:extent,height:extent,angle:z.number().finite().min(-360).max(360),
 flipX:z.boolean(),flipY:z.boolean(),opacity:z.number().min(0).max(1),
 sampling:z.enum(["smooth","nearest"]),detail:z.union([z.literal(1024),z.literal(2048),z.literal(4096)])
});
export type ImagePlane=z.infer<typeof imagePlane>;
type Dimensions={width:number;height:number};
export function containImage(map:Dimensions,image:Dimensions,fill=false){
 const ratio=(fill?Math.max:Math.min)(map.width/image.width,map.height/image.height);
 const width=image.width*ratio,height=image.height*ratio;
 return {x:(map.width-width)/2,y:(map.height-height)/2,width,height};
}
export function newImagePlane(map:MapDocument,asset:PackageAsset,background:boolean):ImagePlane{
 if(!asset.mapImage)throw Error("Choose a complete map image.");
 return {version:1,id:crypto.randomUUID(),artwork:asset.id,name:asset.name.slice(0,80),
  ...containImage(map,asset),at:background?0:map.layers.length,visible:true,locked:background,protected:false,
  angle:0,opacity:1,flipX:false,flipY:false,sampling:asset.tags.includes("pixel-art")?"nearest":"smooth",detail:2048};
}
export function setImages(doc:MapDocument,images:ImagePlane[],asset?:PackageAsset):MapDocument{
 const artwork=doc.artwork.filter(pin=>!pin.image||images.some(p=>p.artwork===pin.id));
 if(asset){
  const prior=artwork.find(pin=>pin.id===asset.id);
  if(prior&&(!prior.image||prior.version!==asset.version))throw Error("Use one version of this image per map.");
  if(!prior)artwork.push({id:asset.id,version:asset.version,image:{width:asset.width,height:asset.height},
    framePixels:asset.slicing.framePixels,columns:1,rows:1});
 }
 return {...doc,artwork,images:[...images].sort((a,b)=>a.at-b.at)};
}
export function moveImage(doc:MapDocument,id:string,step:1|-1){
 const images=[...doc.images??[]],i=images.findIndex(p=>p.id===id),p=images[i];
 if(!p||p.locked)throw Error("Unlock this image before moving it.");
 if(images[i+step]?.at===p.at)[images[i],images[i+step]]=[images[i+step],p];
 else images[i]={...p,at:Math.min(doc.layers.length,Math.max(0,p.at+step))};
 return setImages(doc,images);
}
export function projectImages(doc:MapDocument,used:Set<string>){
 if(!doc.images)return {};
 return {images:doc.images.filter(p=>p.visible&&!p.protected&&p.opacity>0).map(p=>{
  used.add(p.artwork);
  return {...p,locked:true,at:doc.layers.slice(0,p.at).filter(l=>l.visible).length};
 })};
}
export function imageTransform(p:ImagePlane){
 return {cx:p.x+p.width/2,cy:p.y+p.height/2,radians:p.angle*Math.PI/180,sx:p.flipX?-1:1,sy:p.flipY?-1:1};
}
export const imageEdges=[128,256,512,768,1024,1536,2048,3072,4096] as const;
export function scaledImage(source:Dimensions,edge:number){
 const scale=Math.min(1,edge/Math.max(source.width,source.height));
 return {width:Math.max(1,Math.round(source.width*scale)),height:Math.max(1,Math.round(source.height*scale))};
}
export function imageBudget(sources:(Dimensions&{detail:number})[],bytes:number) {
 const share=Math.floor(bytes/Math.max(1,sources.length));
 return sources.map(s=>{
  for(const edge of [...imageEdges].reverse()){
   if(edge>s.detail)continue;
   const size=scaledImage(s,edge),cost=size.width*size.height*4;
   if(cost<=share)return {edge,cost,...size};
  }
  throw Error("The image layers exceed the texture budget. Remove unused artwork.");
 });
}
