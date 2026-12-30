import { movementInjuryTiming, type TimingLimb } from "@/features/tabletop-operations/combat-injury-timing";

export type Square = { x:number; y:number };
export type Board = {
  width:number; height:number; feet:number;
  footprint:{width:number;height:number};
  obstacles:Square[];
  wrap?:boolean;
  clearCell?:(x:number,y:number)=>boolean;
};

function positive(n:number) {
  if(!Number.isFinite(n)||n<=0) throw new Error("A positive physical fact is required.");
}

// The caller supplies the authorized terrain and occupancy at the time of measurement.
export function measurePath(board:Board, path:Square[], movement:number, limbs:TimingLimb[]) {
  positive(board.feet);
  positive(movement);
  for(const n of [board.width,board.height,board.footprint.width,board.footprint.height]){
    if(!Number.isSafeInteger(n)||n<=0||n>32768) throw new Error("Unsupported board.");
  }
  if(!path.length) throw new Error("Origin is required.");
  const blocked=new Set(board.obstacles.map(p=>p.x+","+p.y));
  function clear({x,y}:Square){
    const {width,height}=board.footprint;
    if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||x<0||y<0||x+width>board.width||y+height>board.height)
      throw new Error("Footprint is outside the board.");
    for(let i=0;i<width;i++)for(let j=0;j<height;j++)
      if(blocked.has((x+i)+","+(y+j))||board.clearCell&&!board.clearCell(x+i,y+j))throw new Error("Footprint or swept corner is occupied.");
  }
  clear(path[0]);
  const legs=limbs.filter(l=>/\b(?:legs?|forelegs?|hindlegs?)\b/i.test(l.name));
  if(legs.some(l=>l.disabled)&&(legs.length!==2||legs.every(l=>l.disabled)))throw new Error("Movement needs an anatomy ruling.");
  const steps=path.slice(1).map((p,i)=>{
    const from=path[i], gap=Math.abs(p.x-from.x),dy=Math.abs(p.y-from.y);
    const dx=board.wrap?Math.min(gap,board.width-gap):gap;
    clear(p);
    if(Math.max(dx,dy)!==1)throw new Error("One adjacent square per step is required.");
    if(dx&&dy){clear({x:from.x,y:p.y});clear({x:p.x,y:from.y});}
    const feet=board.feet*Math.hypot(dx,dy);
    const raw=movementInjuryTiming(feet/movement,limbs).initiativeCost;
    positive(raw);
    const cost=Math.max(1,Math.ceil(raw));
    if(!Number.isSafeInteger(cost))throw new Error("Invalid step cost.");
    return {from,to:p,feet,raw,cost};
  });
  const cost=steps.reduce((n,s)=>n+s.cost,0);
  if(!Number.isSafeInteger(cost))throw new Error("Invalid path cost.");
  return {steps,cost,feet:steps.reduce((n,s)=>n+s.feet,0)};
}
