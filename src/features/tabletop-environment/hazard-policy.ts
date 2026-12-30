import {includes,type Audience,type Scene} from "@/features/tabletop-interaction/model";
import {index,type Point,type Room,type Spot} from "@/features/tabletop-map/model";
import type {Terrain} from "@/features/tabletop-map/terrain";
import {stepVector} from "@/features/tabletop-map/travel";
import {inside,type Hazard,type Action} from "./hazard-model";

export const identity=({id,owner}:Audience)=>({id,owner});
export function grant(list:Audience[],m:Audience){
  if(!includes(list,m))list.push(identity(m));
}
export function known(h:Hazard,m:Audience){
  return !h.hidden||includes(h.readers,m);
}
export function contact(h:Hazard,p?:Spot,area?:Terrain,sight?:Set<number>){
  if(!h.field)return !p;
  if(!p||!area||!sight||p.map!==h.field.map)return false;
  const f=h.field;
  const x=Math.min(Math.max(p.x,f.from.x),f.to.x),y=Math.min(Math.max(p.y,f.from.y),f.to.y);
  const near=stepVector(p,{x,y},area.width,area.wrap(-1)!==-1);
  return Math.abs(near.x)<=1&&Math.abs(near.y)<=1&&sight.has(index({x,y},area.width));
}
export function allowed(data:Scene,map:string,who:Audience,p:Point){
  return !data.hazards?.some(h=>h.field?.map===map&&h.blocked&&h.state==="Armed"&&inside(h,p)&&!includes(h.bypassed,who));
}


export function overlap(h:Hazard,p:Point,footprint:{width:number;height:number}){
  return h.field&&p.x<=h.field.to.x&&p.y<=h.field.to.y&&p.x+footprint.width>h.field.from.x&&p.y+footprint.height>h.field.from.y;
}
export function occupants(h:Hazard,party:Audience[],room?:Room){
  return party.filter(m=>{
    if(!h.field)return !room;
    const p=room?.locations[m.id];
    return p&&p.owner===m.owner&&p.map===h.field.map&&inside(h,p);
  });
}

export function canHandle(h:Hazard,m:Audience,verb:Action){
  if(h.state==="Destroyed"||h.attempts.some(a=>a.verb===verb&&includes([a.actor],m)))return false;
  if(verb==="Examine"||verb==="Detect")return true;
  if(verb==="Reset")return h.state!=="Armed";
  return h.state==="Armed"&&!includes(h.bypassed,m);
}

export function reset(h:Hazard){
  h.state="Armed";h.bypassed=[];h.attempts=[];h.hits=0;
}
