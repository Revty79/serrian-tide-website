import {actor,requireRule,type Actor,type Battle,type Entry} from "./state";
import type {Order} from "./model";

export function rollReaders(source:Actor,actors:Actor[]){
  const mode=source.enforced==="enforce-private"?"private":source.enforced==="enforce-public"?"public":source.dice?.mode??"private";
  return actors.flatMap(a=>{
    if(!a.player||a.absent||a.waiting)return [];
    if(a.id!==source.id&&mode!=="public"&&!(mode==="selected"&&source.dice?.people.some(p=>p.id===a.id&&p.owner===a.player)))return [];
    return [{id:a.id,owner:a.player}];
  });
}
export function rollPreference(b:Battle,viewer:number|undefined,user:string,o:Extract<Order,{op:"rollAudience"}>):Entry[]{
  const a=actor(b,o.actor);
  requireRule(!!a.player&&!a.waiting&&!a.absent&&!b.ended,"Choose a participating Player.");
  if(o.mode==="player-choice"||o.mode==="enforce-public"||o.mode==="enforce-private"){
    requireRule(!viewer&&!o.people.length,"Only the G.O.D. can set roll policy.");
    if(o.mode==="player-choice")delete a.enforced;
    else a.enforced=o.mode;
  }else{
    requireRule(viewer===a.id&&user===a.player&&!a.enforced,"Review who may share this roll.");
    const people=b.actors.flatMap(p=>p.id!==a.id&&p.player&&!p.hidden&&!p.waiting&&!p.absent&&o.people.includes(p.id)?[{id:p.id,owner:p.player}]:[]);
    requireRule(people.length===o.people.length&&(o.mode==="selected"?!!people.length:!people.length),"Choose current Players to share with.");
    a.dice={mode:o.mode,people};
  }
  return [{summary:"Updated roll audience for "+a.name+".",actors:[a.id],private:true,evidence:o}];
}
