import "server-only";
import sharp from "sharp";
import {imageTransform,imageEdges,type ImagePlane} from "@/features/map-rendering/map-images";
import {ensure} from "@/features/tabletop-session/authority";
import type {Source} from "./source";
import type {visual} from "./view";

// Erase RGB as well as alpha before encoding or resizing. In particular,
// never send an imported source and depend on client-side fog to cover it.
export function filterPlane(data:Buffer,width:number,height:number,p:ImagePlane,allowed:Set<number>,cols:number,rows:number){
  const {cx,cy,radians,sx,sy}=imageTransform(p),cos=Math.cos(radians),sin=Math.sin(radians);
  const stepX=sx*p.width/width,stepY=sy*p.height/height;
  for(let y=0;y<height;y++){
    const v=(y+.5-height/2)*stepY;
    for(let x=0;x<width;x++){
      const u=(x+.5-width/2)*stepX;
      const i=Math.floor(cx+u*cos-v*sin),j=Math.floor(cy+u*sin+v*cos);
      if(i<0||j<0||i>=cols||j>=rows||!allowed.has(j*cols+i)){
        const offset=(y*width+x)*4;data.writeUInt32LE(0,offset);
      }
    }
  }
}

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
