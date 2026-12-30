import type {Point} from "./model";

type Box=Point&{w:number;h:number};
const overlap=(a:Box,b:Box)=>Math.max(0,a.w+b.w-Math.abs(a.x-b.x))*Math.max(0,a.h+b.h-Math.abs(a.y-b.y));

// Reserve every visible face first. Keep names attached to their own
// square, even at very low zoom where a completely clear slot may not fit.
export function namePositions(tokens:(Point&{name:string})[],cell:number){
  const radius=Math.min(54,cell*.475);
  const faces=tokens.map(t=>({x:t.x*cell,y:t.y*cell,w:radius,h:radius}));
  const labels:Box[]=[];
  return tokens.map((t,i)=>{
    const w=Math.min(48,8+4*t.name.length),h=11;
    const {x,y}=faces[i];
    const side=radius+w+1,top=radius+h+1;
    let best=Infinity,dx=0,dy=top;
    for(const [left,up] of [[0,top],[0,-top],[side,0],[-side,0],[side,top],[-side,top],[side,-top],[-side,-top]]){
      const box={x:x+left,y:y+up,w,h};
      let score=0;
      for(const p of faces)score+=overlap(box,p)*2;
      for(const p of labels)score+=overlap(box,p);
      if(score<best){best=score;dx=left;dy=up;}
      if(!score)break;
    }
    labels.push({x:x+dx,y:y+dy,w,h});
    return {left:dx,top:dy};
  });
}
