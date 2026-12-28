import {z} from "zod";
import type {MapPoint} from "./model";
import type {MapDocument} from "./map-document";

export const mapGrid=z.strictObject({
 version:z.literal(1),shape:z.enum(["square","pointy","flat"]),
 spacing:z.number().positive().min(.000001).max(1000000),x:z.number().min(-1000000).max(1000000),y:z.number().min(-1000000).max(1000000),
 color:z.string().regex(/^#[0-9a-fA-F]{6}$/),thickness:z.number().min(.25).max(6),opacity:z.number().min(0).max(1),
 visible:z.boolean(),snap:z.boolean()
});
export type MapGrid=z.infer<typeof mapGrid>;
export const standardGrid:MapGrid={version:1,shape:"square",spacing:1,x:0,y:0,visible:true,snap:false,color:"#e9dfbd",opacity:.48,thickness:1};
export const physicalUnits=["ft","yd","mi","m","km","au","ly"] as const;
export type Unit=typeof physicalUnits[number];
const meters={ft:.3048,yd:.9144,mi:1609.344,m:1,km:1000,au:149597870700,ly:9460730472580800};
export function convert(value:number,from:Unit,to:Unit){
 if(from===to)return value;
 if(from==="ft"&&to==="mi")return value/5280;
 if(from==="mi"&&to==="ft")return value*5280;
 return value*meters[from]/meters[to];
}
export function calibration(x:number,y:number,entry:Unit){
 const unit=entry==="yd"||entry==="mi"?"ft":entry==="km"?"m":entry;
 if(!(x>0&&y>0&&Number.isFinite(x+y)))throw Error("Enter positive distances and select two different points.");
 return {unit,x:convert(x,entry,unit),y:convert(y,entry,unit)};
}
export function measure(a:MapPoint,b:MapPoint,c:MapDocument["calibration"],display?:Unit){
 const amount=Math.hypot((b.x-a.x)*(c?.x??1),(b.y-a.y)*(c?.y??1));
 return c&&display?convert(amount,c.unit,display):amount;
}
// Spacing is the center-to-center distance between adjacent hexes, or
// the edge of a square. A hex origin denotes the center of axial (0,0).
const k=Math.sqrt(3)/2;
export function gridPoint(g:MapGrid,q:number,r:number){
 const x=g.shape==="pointy"?q+r/2:g.shape==="flat"?q*k:q;
 const y=g.shape==="flat"?r+q/2:g.shape==="pointy"?r*k:r;
 return {x:g.x+g.spacing*x,y:g.y+g.spacing*y};
}
export function gridAddress(g:MapGrid,p:MapPoint){
 const x=(p.x-g.x)/g.spacing,y=(p.y-g.y)/g.spacing;
 if(g.shape==="square")return {q:Math.round(x)||0,r:Math.round(y)||0};
 const a=g.shape==="pointy"?x-y/(2*k):x/k,b=g.shape==="flat"?y-x/(2*k):y/k,c=-a-b;
 let q=Math.round(a),r=Math.round(b);
 const t=Math.round(c),da=Math.abs(a-q),db=Math.abs(b-r),dc=Math.abs(c-t);
 if(da>db&&da>dc)q=-r-t;else if(db>dc)r=-q-t;
 return {q:q||0,r:r||0};
}
export function snapPoint(g:MapGrid,p:MapPoint){
 const {q,r}=gridAddress(g,p);
 return gridPoint(g,q,r);
}
// Uniform scale about the first registration point keeps even a rotated
// image anchored. No other drawing, cell or connected-map coordinate moves.
export function alignTacticalImage(doc:MapDocument,id:string,a:MapPoint,b:MapPoint,intervals:number,feet:number) {
 if(doc.family!=="tactical"||!Number.isSafeInteger(intervals)||intervals<1||!(feet>0))throw Error("Choose a tactical map and positive grid intervals.");
 const p=doc.images?.find(p=>p.id===id);
 if(!p?.visible||p.locked)throw Error("Show and unlock the image before aligning it.");
 const extent=measure(a,b,null);
 if(!extent)throw Error("Choose two different points on the same grid line.");
 const spacing=feet/3,factor=spacing*intervals/extent;
 const images=doc.images!.map(i=>i===p?{...p,x:a.x+(p.x-a.x)*factor,y:a.y+(p.y-a.y)*factor,width:p.width*factor,height:p.height*factor}:i);
 return {...doc,images,grid:{...doc.grid??standardGrid,x:a.x,y:a.y,spacing,visible:true}};
}

export function gridSegments(g:MapGrid,area:{x0:number;y0:number;x1:number;y1:number},pixels:number,draw:(x:number,y:number,x2:number,y2:number)=>void){
 const s=g.spacing;
 if(s*pixels<9)return;
 const {x0,y0,x1,y1}=area;
 const x=(x0-g.x)/s,y=(y0-g.y)/s;
 const w=(x1-x0)/s,h=(y1-y0)/s;
 if(g.shape==="square"){
  if(w+h>4096)return;
  for(let n=Math.ceil(x);n<=x+w;n++)draw(g.x+n*s,y0,g.x+n*s,y1);
  for(let n=Math.ceil(y);n<=y+h;n++)draw(x0,g.y+n*s,x1,g.y+n*s);
  return;
 }
 if((w+4)*(h+4)>14000)return;
 // We visit adjacent hex centers to include partial cells. Draw only the
 // part of each side inside the map or the selected export rectangle.
 function side(ax:number,ay:number,bx:number,by:number){
  if(Math.max(ax,bx)<x0||Math.min(ax,bx)>x1||Math.max(ay,by)<y0||Math.min(ay,by)>y1)return;
  if(ax>=x0&&ax<=x1&&ay>=y0&&ay<=y1&&bx>=x0&&bx<=x1&&by>=y0&&by<=y1){
   draw(ax,ay,bx,by);return;
  }
  const dx=bx-ax,dy=by-ay;
  let start=0,end=1;
  if(dx!==0){
   start=Math.max(start,((dx>0?x0:x1)-ax)/dx);
   end=Math.min(end,((dx>0?x1:x0)-ax)/dx);
  }
  if(dy!==0){
   start=Math.max(start,((dy>0?y0:y1)-ay)/dy);
   end=Math.min(end,((dy>0?y1:y0)-ay)/dy);
  }
  if(start<end)draw(ax+dx*start,ay+dy*start,ax+dx*end,ay+dy*end);
 }
 const pointy=g.shape==="pointy";
 const offsets=Array.from({length:4},(_,i)=>{
  const a=(i+(pointy?.5:0))*Math.PI/3;
  return {x:Math.cos(a)*s/Math.sqrt(3),y:Math.sin(a)*s/Math.sqrt(3)};
 });
 for(let i=Math.floor((pointy?y:x)/k)-2;i<=Math.ceil((pointy?y+h:x+w)/k)+2;i++){
  const start=(pointy?x:y)-i/2;
  for(let j=Math.floor(start)-2;j<=Math.ceil(start+(pointy?w:h))+2;j++){
   const p=gridPoint(g,pointy?j:i,pointy?i:j);
   for(let n=0;n<3;n++){
    const a=offsets[n],b=offsets[n+1];
    side(p.x+a.x,p.y+a.y,p.x+b.x,p.y+b.y);
   }
  }
 }
}
