import type {Point,Spot} from "./model";

export const same=(a:Point,b:Point)=>a.x===b.x&&a.y===b.y;

export function stepVector(a:Point,b:Point,width:number,wrap:boolean){
  const dx=b.x-a.x;
  return {x:wrap&&Math.abs(dx)>width/2?dx-Math.sign(dx)*width:dx,y:b.y-a.y};
}
export function facing({x,y}:Point):Spot["facing"]{
  if(y>0)return x>0?"southeast":x<0?"southwest":"south";
  if(y<0)return x>0?"northeast":x<0?"northwest":"north";
  return x>0?"east":"west";
}
// Free exploration has no Initiative charge. Gate each exact step including
// both flanks. The server never returns a path through secret obstacles.
export function clearStep(a:Point,b:Point,width:number,wrap:boolean,free:(p:Point)=>boolean){
  const {x,y}=stepVector(a,b,width,wrap);
  return !same(a,b)&&Math.max(Math.abs(x),Math.abs(y))===1&&free(b)
    &&(!x||!y||free({x:a.x,y:b.y})&&free({x:b.x,y:a.y}));
}

export function line(a:Point,b:Point,width:number,wrap:boolean){
  const {x,y}=stepVector(a,b,width,wrap);
  const count=Math.max(Math.abs(x),Math.abs(y));
  if(count>64)return [];
  return Array.from({length:count},(_,i)=>{
    const col=a.x+Math.round((i+1)*x/count);
    return {x:wrap?(col%width+width)%width:col,y:a.y+Math.round((i+1)*y/count)};
  });
}
export function distance(a:Point,b:Point,width:number,wrap:boolean,scale:{x:number;y:number;unit:string}|null){
  const {x,y}=stepVector(a,b,width,wrap);
  return Math.hypot(x*(scale?.x??1),y*(scale?.y??1));
}
