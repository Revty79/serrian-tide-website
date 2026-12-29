import "server-only";
import sharp from "sharp";
import {filterPlane} from "./mask";
import {imageEdges} from "@/features/map-rendering/map-images";
import {ensure} from "@/features/tabletop-session/authority";
import type {Source} from "./source";
import type {visual} from "./view";

export async function safeImage(source:Source,projection:ReturnType<typeof visual>,resource:string,edge:number|null){
  const {publicView:view,used}=projection;
  const plane=view.images.find(p=>p.id===resource);
  const sheet=view.artwork.find(a=>a.id===resource&&a.url.startsWith("/api/tabletop/atlas?"));
  ensure((plane&&edge!==null&&imageEdges.some(e=>e===edge))||(sheet&&edge===null));
  const art=source.document.artwork.find(a=>a.id===(plane?.artwork??sheet?.id));ensure(art);
  const input=source.image;ensure(input);
  const {data,info:{width,height}}=await sharp(input,{limitInputPixels:16777216}).toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
  ensure(data.length===width*height*4);
  if(plane){
    ensure(plane.source.width===width&&plane.source.height===height);
    filterPlane(data,width,height,plane,new Set(view.known),view.width,view.height);
  }else{
    const frames=used.get(art.id),size=art.framePixels;
    ensure(frames&&width===size*art.columns&&height===size*art.rows);
    for(let y=0;y<height;y++)for(let i=0;i<art.columns;i++)if(!frames.has(Math.floor(y/size)*art.columns+i)){
      const offset=(y*width+size*i)*4;data.fill(0,offset,offset+4*size);
    }
  }
  const output=sharp(data,{raw:{width,height,channels:4}});
  if(edge)output.resize({width:edge,height:edge,fit:"inside",withoutEnlargement:true,kernel:plane?.sampling==="nearest"?"nearest":"lanczos3"});
  return output.png().toBuffer();
}
