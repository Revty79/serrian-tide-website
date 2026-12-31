import * as clock from "@/features/tabletop-operations/initiative-runtime";
import {rivalClaim} from "@/features/tabletop-operations/round-continuity";
import {decimalSubtract} from "@/lib/decimal";
import type {Point} from "@/features/tabletop-map/model";
import {actor,checkpoints,initiative,requireRule,settleFreeParticipants,type Battle,type Entry,type Work} from "./state";

export function overlaps(a:Point&{width:number;height:number},b:Point&{width:number;height:number}){
  return a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
}
export function interrupt(b:Battle,id:number,reason:string):Entry{
  const span=b.engine.pendingActions.find(x=>x.status==="active"&&x.actorCharacterId===id);
  const stop=span&&checkpoints(b).get(span.id);
  requireRule(span&&stop,"Choose a participant who is moving.");
  const route=b.work.find(w=>w.id===span.id)?.route;
  requireRule(route,"The movement route is unavailable.");
  const lastCompleted=route.steps.slice(0,route.through).reduce((sum,step)=>sum+step.cost,0);
  const chargedThrough=span.initiativeSpent>lastCompleted?stop:span.initiativeSpent;
  const due=decimalSubtract(chargedThrough,span.initiativeSpent);
  requireRule(due>=0&&due<=span.remainingInitiativeCost,"Check the movement cost.");
  b.engine=clock.applyDirectInitiativeDelta(b.engine,id,-due);
  b.engine=clock.endPendingInitiativeAction(b.engine,span.id);
  b.engine.pendingActions=b.engine.pendingActions.map(p=>p.id===span.id?{...p,initiativeSpent:chargedThrough,
    remainingInitiativeCost:decimalSubtract(p.remainingInitiativeCost,due)}:p);
  settleFreeParticipants(b);
  const a=actor(b,id);
  return {summary:a.name+" stopped moving.",actors:[id],evidence:{reason,at:a.at,charged:due,spent:chargedThrough,after:initiative(b,id).currentInitiative}};
}

export function arrivals(b:Battle){
  const stops=checkpoints(b);
  return b.work.flatMap(w=>{
    const span=b.engine.pendingActions.find(p=>p.id===w.id);
    if(!w.route||!span||!["active","completed"].includes(span.status)||span.initiativeSpent!==stops.get(w.id))return [];
    const a=actor(b,w.actor);
    const step=w.route.steps[w.route.through];
    return [{id:a.id,step,work:w,box:{...step.to,width:a.width,height:a.height}}];
  });
}
type Arrivals=ReturnType<typeof arrivals>;
export const competing=(moves:Arrivals)=>moves.filter(a=>moves.some(b=>a!==b&&overlaps(a.box,b.box)));
export function contest(moves:Arrivals,roll:(id:number)=>number){
  const rivals=competing(moves);
  const rolls:Record<number,number>={};
  const lost=new Set<number>(),ties=new Set<number>();
  for(const m of rivals)rolls[m.id]=roll(m.id);
  for(const a of rivals)for(const b of rivals){
    if(a===b||!overlaps(a.box,b.box))continue;
    const winner=rivalClaim(a.id,b.id,rolls[a.id],rolls[b.id]);
    if(winner===undefined)ties.add(a.id);
    else if(winner!==a.id)lost.add(a.id);
  }
  const standing=rivals.filter(m=>!lost.has(m.id));
  const tied=standing.filter(m=>ties.has(m.id)&&standing.some(o=>o!==m&&overlaps(m.box,o.box)&&rolls[m.id]===rolls[o.id])).map(m=>m.id);
  return {rolls,tied,lost:[...lost]};
}
export function land(b:Battle,w:Work,move:boolean):Entry{
  const a=actor(b,w.actor),route=w.route;
  requireRule(route,"Missing path.");
  const step=route.steps[route.through++];
  if(move)a.at=step.to;
  else{
    const span=b.engine.pendingActions.find(p=>p.id===w.id);
    if(span?.status==="active")b.engine=clock.endPendingInitiativeAction(b.engine,w.id);
    route.through=route.steps.length;
  }
  settleFreeParticipants(b);
  return {actors:[a.id],summary:a.name+(move?" moved "+Number(step.feet.toFixed(3))+" ft.":" stopped at the last clear square."),
    evidence:{step,at:a.at,cost:step.cost,remaining:initiative(b,a.id).currentInitiative}};
}
