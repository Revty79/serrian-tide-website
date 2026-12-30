import {index,type Point,type Room} from "@/features/tabletop-map/model";
import type {Terrain} from "@/features/tabletop-map/terrain";
import type {Scene} from "@/features/tabletop-interaction/model";
import {illumination,perceive} from "./light";
import {initial,personal,preferences,type Observer,type Conditions,type Rule} from "./model";

export const conditions=(s:Scene,map:string)=>s.environment?.[map]??initial();
export function restriction(rules:Rule[],p:Point){
  return rules.find(r=>p.x>=r.x&&p.y>=r.y&&p.x<=r.end.x&&p.y<=r.end.y)?.show;
}

export function veiled(state:Conditions,who:Observer,p:Point){
  return state.veils?.some(v=>p.x>=v.from.x&&p.x<=v.to.x&&p.y>=v.from.y&&p.y<=v.to.y&&
    !v.allowed.some(a=>a.id===who.id&&a.owner===who.owner));
}
function apply(mask:Set<number>,width:number,rules:Rule[]){
  for(const r of rules)for(let y=r.y;y<=r.end.y;y++)for(let x=r.x;x<=r.end.x;x++){
    const k=y*width+x;
    if(r.show)mask.add(k);else mask.delete(k);
  }
}
export function sight(area:Terrain,origin:Point,who:Observer,state:Conditions,light=illumination(area,state)){
  const own=personal(state,who);
  const settings=preferences(state,who);
  const {seen:geometry,dim}=perceive(area,origin,who,state,light);
  const shown=settings.mode==="automatic"?new Set(geometry):new Set<number>();
  apply(shown,area.width,state.areas);
  if(own?.areas)apply(shown,area.width,own.areas);
  if(state.veils?.length)for(const k of shown)
    if(veiled(state,who,{x:k%area.width,y:Math.floor(k/area.width)}))shown.delete(k);
  // A manual reveal may show a drawing through a wall. It cannot grant
  // physical line of sight. A viewer always knows their own position.
  shown.add(index(origin,area.width));
  const direct=new Set([...geometry].filter(k=>shown.has(k)));
  return {direct,shown,settings,dim:[...dim].filter(k=>direct.has(k))};
}

export function perspective(area:Terrain,room:Room,who:Observer,party:Observer[],state:Conditions,light=illumination(area,state,room,room.locations[who.id].map)){
  const origin=room.locations[who.id];
  const result=sight(area,origin,who,state,light);
  if(result.settings.share){
    const own=personal(state,who);
    for(const m of party){
      const p=room.locations[m.id];
      if(m.id===who.id||!p||p.map!==origin.map||p.owner!==m.owner||!preferences(state,m).share)continue;
      for(const k of sight(area,p,m,state,light).direct){
        const at={x:k%area.width,y:Math.floor(k/area.width)};
        const override=restriction(own?.areas??[],at)??restriction(state.areas,at);
        if(veiled(state,who,at)||override===false||override===undefined&&result.settings.mode==="manual")continue;
        if(result.shown.size<20000)result.shown.add(k);
      }
    }
  }
  return result;
}
