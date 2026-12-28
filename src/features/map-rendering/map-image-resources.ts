import {imageBudget} from "./map-images";
import type {MapRenderReader} from "./model";

// Scoped to one surface. URLs carry the revision, map and projection, so
// changing any of them reauthorizes the request even for the same asset.
export class MapImageResources {
 readonly bitmaps=new Map<string,ImageBitmap>();
 private cache=new Map<string,ImageBitmap>();
 private controller?:AbortController;
 cancel(){this.controller?.abort();}
 close(){this.cancel();this.bitmaps.clear();for(const bitmap of this.cache.values())bitmap.close();this.cache.clear();}
 async load(reader:MapRenderReader,budget:number){
  const planes=reader.images??[],controller=new AbortController();
  this.controller=controller;
  const {signal}=controller;
  const sizes=imageBudget(planes.map(p=>({...p.source,detail:p.detail})),budget);
  const keys=planes.map((p,i)=>{
   const url=new URL(p.url,location.href);
   if(url.origin!==location.origin||url.username||url.password||!["http:","https:"].includes(url.protocol))throw Error("Choose an authorized Atlas image.");
   url.searchParams.set("edge",String(sizes[i].edge));url.searchParams.set("sampling",p.sampling);
   return url.href;
  });
  this.bitmaps.clear();
  for(const [key,bitmap] of this.cache)if(!keys.includes(key)){bitmap.close();this.cache.delete(key);}
  for(const [i,key] of keys.entries()){
   let bitmap=this.cache.get(key);
   if(!bitmap){
    try{
     const response=await fetch(key,{credentials:"same-origin",redirect:"error",cache:"no-store",signal});
     if(!response.ok||response.headers.get("Content-Type")!=="image/png")throw Error();
     bitmap=await createImageBitmap(await response.blob());
     if(signal.aborted||bitmap.width!==sizes[i].width||bitmap.height!==sizes[i].height){bitmap.close();throw Error();}
     this.cache.set(key,bitmap);
    }catch{
     if(signal.aborted)return 0;
     throw Error("Could not load "+planes[i].name+". Check access and retry. Your saved image is unchanged.");
    }
   }
   this.bitmaps.set(planes[i].id,bitmap);
  }
  return [...this.cache.values()].reduce((bytes,b)=>bytes+4*b.width*b.height,0);
 }
}
