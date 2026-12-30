import {index,type Point,type Room} from "@/features/tabletop-map/model";
import type {Terrain} from "@/features/tabletop-map/terrain";
import type {Conditions,Lamp,Observer} from "./model";

function location(l:Lamp,board:Room|undefined,map:string|undefined){
  if(!l.carrier)return l.at;
  const at=board?.locations[l.carrier.id];
  if(at&&at.owner===l.carrier.owner&&at.map===map)return at;
}
export function illumination(area:Terrain,state:Conditions,board?:Room,map?:string){
  const lit=new Set<number>(),shadow=new Set<number>();
  for(const lamp of state.lamps??[]){
    if(!lamp.on)continue;
    const at=location(lamp,board,map);
    if(!at||!area.inside(at))continue;
    const target=lamp.source==="Darkness"?shadow:lit;
    for(const k of area.visible(at,lamp.range))target.add(k);
  }
  return {lit,shadow};
}
export type Light=ReturnType<typeof illumination>;
export function perceive(area:Terrain,origin:Point,who:Observer,state:Conditions,light:Light){
  const custom=state.senses?.[who.id];
  const sense=custom?.owner===who.owner?custom:undefined;
  const seen=area.visible(origin,sense?.range);
  const night=sense&&area.visible(origin,sense.night);
  const dim=new Set<number>();
  if(state.dark||light.shadow.size)for(const k of seen){
    if(!light.shadow.has(k)&&(!state.dark||light.lit.has(k)))continue;
    if(night?.has(k))dim.add(k);else seen.delete(k);
  }
  seen.add(index(origin,area.width));
  return {seen,dim};
}
