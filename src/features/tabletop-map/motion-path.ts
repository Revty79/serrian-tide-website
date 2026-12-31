import { createHash } from "node:crypto";
import { index, type Point, type Room, type Spot } from "./model";
import { clearStep, facing, stepVector } from "./travel";

type Watcher = { id:number; owner:string };
type Sight = (origin:Point,who:Watcher)=>Set<number>;
export type Leg = { from:Point; at:number; witnesses:Watcher[] };
export type Trace = { pin:number; step:number; legs:Leg[] };
export type Waypoint = Point & { stamp:string };

// Called exclusively after a legal exploration or Initiative step. Keep
// short-lived evidence of who could see the entire edge at that instant.
// Placement and transfers construct a fresh Spot and have no such evidence.
export function arrive(room:Room, spot:Spot, to:Point, pin:number, width:number, wrap:boolean,
  party:Watcher[], vision:Sight, now=Date.now()) {
  const from={x:spot.x,y:spot.y};
  const witnesses:Watcher[]=[];
  for (const {id,owner} of party) {
    const other=room.locations[id];
    if (!other||other.owner!==owner||other.map!==spot.map) continue;
    const visible=vision(other,{id,owner});
    const sees=(p:Point)=>visible.has(index(p,width));
    if (sees(from)&&clearStep(from,to,width,wrap,sees)) witnesses.push({id,owner});
  }
  const old=spot.trace;
  const recent=old?.pin===pin&&old.step===spot.step ? old.legs.slice(-15).filter(l=>now-l.at<=4000) : [];
  spot.facing=facing(stepVector(from,to,width,wrap));
  spot.x=to.x;spot.y=to.y;spot.step++;
  spot.trace={step:spot.step,pin,legs:[...recent,{from,at:now,witnesses}]};
}

// Never serialize a Spot or its witnesses. Only the continuous, currently
// visible suffix is usable. The stamp matches an earlier authorized snapshot
// without exposing another player's step count or a hidden travel distance.
export function journey(spot:Spot,id:number,scope:string,pin:number,width:number,wrap:boolean,
  who:Watcher|undefined,visible:Set<number>,clear:(point:Point)=>boolean,now=Date.now()) {
  const mark=(p:Point,n:number):Waypoint=>({x:p.x,y:p.y,stamp:createHash("sha256")
    .update(JSON.stringify([scope,id,spot.owner,spot.step-n,p.x,p.y])).digest("hex").slice(0,24)});
  const points=[mark(spot,0)];
  const trace=spot.trace;
  if (!trace||trace.pin!==pin||trace.step!==spot.step) return points;
  const open=(p:Point)=>visible.has(index(p,width))&&clear(p);
  for(let i=trace.legs.length-1;i>=0;i--){
    const leg=trace.legs[i];
    if(now-leg.at>4000||now<leg.at||who&&!leg.witnesses.some(w=>w.id===who.id&&w.owner===who.owner))break;
    if(!open(leg.from)||!clearStep(leg.from,points[0],width,wrap,open))break;
    points.unshift(mark(leg.from,points.length));
  }
  return points;
}
