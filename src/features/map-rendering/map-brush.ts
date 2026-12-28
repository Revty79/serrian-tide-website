import type { MapPoint } from "./model";

export const brushSizes = [1,2,3,5,8,12,16,24,32,48,64] as const;
export type BrushShape = "square" | "circle";
export type BrushTip = {size:number;shape:BrushShape;erase:boolean};
export function brushWidth(size:number) {
  return Number.isInteger(size) && size>=1 && size<=256;
}
type Bounds={width:number;height:number;wrapEastWest?:boolean};
type Row=(y:number,left:number,right:number)=>void;

// Every span includes left and right. Even widths retain the original
// southeast half-cell bias. Circle membership uses cell centers.
export function brushRows(map:Bounds, point:MapPoint, size:number, shape:BrushShape, row:Row) {
  if(!brushWidth(size))throw Error("Brush size must be 1–256 cells");
  const offset=Math.floor((size-1)/2), firstX=point.x-offset, firstY=point.y-offset;
  const radius=size/2, middle=radius-.5;
  for(let y=Math.max(0,firstY);y<Math.min(map.height,firstY+size);y++){
    const dy=y-firstY-middle;
    const inset=shape==="circle"?Math.ceil(middle-Math.sqrt(radius*radius-dy*dy)):0;
    const left=firstX+inset,right=firstX+size-inset-1;
    if(!map.wrapEastWest){
      if(right>=0&&left<map.width)row(y,Math.max(0,left),Math.min(map.width-1,right));
    }else if(right-left+1>=map.width)row(y,0,map.width-1);
    else {
      const start=(left%map.width+map.width)%map.width,end=start+right-left;
      row(y,start,Math.min(end,map.width-1));
      if(end>=map.width)row(y,0,end-map.width);
    }
  }
}

// Merge the sweep before mutating chunks. A broad drag used to rewrite
// the same pixels at every sample, exhausting the edit budget prematurely.
export class BrushSweep {
  private readonly rows=new Map<number, {left:number;right:number}[]>();
  private scanned=0;
  constructor(private readonly limit:number){}
  append:Row=(y,left,right)=>{
    if(++this.scanned>this.limit*4)throw Error("This brush path is too long. Draw in shorter strokes.");
    const spans=this.rows.get(y), last=spans?.at(-1);
    if(last&&left<=last.right+1&&right>=last.left-1){
      last.left=Math.min(last.left,left);last.right=Math.max(last.right,right);
    }else if(spans)spans.push({left,right});
    else this.rows.set(y,[{left,right}]);
  };
  *spans(){
    for(const [y,parts] of this.rows){
      let end=-1;
      for(const {left,right} of parts.sort((a,b)=>a.left-b.left)){
        if(right>end){yield {y,left:Math.max(left,end+1),right};end=right;}
      }
    }
  }
}
