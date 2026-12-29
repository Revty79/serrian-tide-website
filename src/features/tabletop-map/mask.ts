import {imageTransform,type ImagePlane} from "@/features/map-rendering/map-images";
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
