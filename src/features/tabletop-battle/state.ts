import * as clock from "@/features/tabletop-operations/initiative-runtime";
import {beginRound, later, suspend, recoverBalance, type Grant, type Point as Fraction} from "@/features/tabletop-operations/round-continuity";
import type {ResolvedInitiativeCapacity} from "@/features/tabletop-operations/initiative-capacity-service";
import type {measurePath} from "@/features/tabletop-operations/tactical-path";
import type {Point,Selection} from "@/features/tabletop-map/model";
import type {Entrant,Order,PickAction} from "./model";

export type Actor={
  knownBy?:{id:number;owner:string}[];
  id:number; name:string; player?:string; side:Entrant["side"]; hidden:boolean;
  width:number; height:number; at?:Point; capacity:ResolvedInitiativeCapacity;
  ruling?:string; absent?:boolean; waiting?:boolean; unable?:string;
  frozen?:{reason:string;aware:boolean;action?:number};
  disposition?:number;
  heldBy?:number;
  dice?:{mode:"public"|"private"|"selected";people:RollReader[]};
  enforced?:"enforce-public"|"enforce-private";
  load?:{key:string;percent:number};
  grappling?:{value:number;reason:string};
  hands?:"one-handed"|"two-handed";
};
export type Field=Selection&{feet:number;scaleReason?:string};
export type Route=ReturnType<typeof measurePath>&{through:number};
export type Contest={kind:"Grapple"|"Strength"|"Grappling";target:number;cost:number;cell?:Point;
  unopposed?:boolean;attempt?:number;resistance?:number};
export type Measure={key:string;name:string;actor:number;target:number;distance:number;unit:string;firingMode?:number};
export type Distance=Measure&{id:number;accepted?:boolean;reason?:string;modifier?:number};
export type TargetGroup={id:string;label:string;range:string|null;area:boolean;self:boolean;capacity:number|null};
export type Review={castingLevel?:string;position?:string;areas?:TargetGroup[];targets?:number[];approval?:number;range?:string;key:string;name:string;target:number;melee?:boolean;distance?:number;cost:number;modifiers:{label:string;value:number}[];
  resources:{name:string;amount:number|null}[];targetNumber:number|null;effects:string[];review:string};
export type Locked={actor:number;pick:PickAction;route?:Route;contest?:Contest;review?:Review};
export type RollReader={id:number;owner:string};
export type Entry={receipt?:{readers:RollReader[];roll:number};summary:string;actors:number[];evidence?:unknown;private?:boolean;personal?:boolean};
export type Work={id:number;actor:number;source:string;label:string;reason?:string;route?:Route;contest?:Contest;settled?:boolean;declaration?:number;review?:Review;cell?:Point;gear?:boolean;equipment?:number;shot?:number;portion?:boolean;aim?:boolean;suspended?:boolean;contact?:number|null;defense?:number[];plan?:number};
export type Battle={
  control?:import("./policy").Control;
  encounter:number;scene:number;title:string;prepared?:number;token:string;
  engine:clock.InitiativeEngineState;actors:Actor[];field?:Field;sealed:Locked[];
  offers:{actor:number;label:string;cost:number;reason:string;id:string}[];work:Work[];
  costs?:{key:string;actor:number;id:number;name:string;quantity:number;approved?:boolean;reason?:string}[];
  distances?:Distance[];
  aware?:number[];
  castingChecks?:Record<number,{cast:number;target:number;face:number;roll:number}>;
  oppose?:Record<number,number>;
  reach?:Record<string,{actor:number;foe:number;from?:Point;to?:Point}>;
  interventions?:Record<number,{actor:number;input:import("@/features/tabletop-operations/defense-intervention-service").DefenseDeclarationInput}>;
  responding?:{remaining:number[];prior:Record<number,number>;events:Entry[]};
  rulings?:{work:number;reason:string}[];
  conflict?:{ids:number[];tied:number[];rolls:Record<string,number>};
  point:Fraction;allocated:number[];grants:Grant[];paused:boolean;ended:boolean;reconciled:boolean;
};

export function requireRule(value:unknown,reason:string):asserts value {
  if(!value)throw new Error(reason);
}
export function recognized(a:Actor,observer?:Actor){
  return !a.hidden||!!observer?.player&&!!a.knownBy?.some(m=>m.id===observer.id&&m.owner===observer.player);
}
export function actor(b:Battle,id:number){
  const person=b.actors.find(a=>a.id===id);
  requireRule(person,"Choose a current participant.");
  return person;
}
export function initiative(b:Battle,id:number){
  const result=b.engine.participants.find(p=>p.characterId===id);
  requireRule(result,"This participant has no Initiative.");
  return result;
}
export function ready(a:Actor){
  return !a.frozen&&!a.absent&&!a.waiting&&!a.unable&&a.disposition===undefined;
}
export function start(encounter:number,scene:number,title:string,people:Actor[],token:string,field?:Field,prepared?:number):Battle{
  const engine=clock.initializeInitiativeRuntime(encounter,people.map(a=>a.capacity));
  return {encounter,scene,title,prepared,token,engine,actors:people,field,sealed:[],offers:[],work:[],paused:false,ended:false,
    reconciled:false,point:{round:1,remaining:1,parts:1},allocated:people.map(a=>a.id),grants:[]};
}
export function add(b:Battle,a:Actor,nextRound:boolean){
  requireRule(!b.actors.some(x=>x.id===a.id),"Use Return for an existing participant.");
  b.actors.push(a);
  if(nextRound)a.waiting=true;
  else{
    b.engine=clock.enrollLateInitiativeParticipant(b.engine,a.capacity);
    b.allocated.push(a.id);
  }
}
export function boundary(b:Battle){
  requireRule(!b.actors.some(a=>a.disposition!==undefined),"Resolve suspended actions first.");
  b.engine=beginRound(b.engine,true);
  const waiting=b.actors.filter(a=>a.waiting);
  for(const a of waiting){
    b.engine=clock.enrollLateInitiativeParticipant(b.engine,a.capacity);
    delete a.waiting;
  }
  const r=b.engine.runtime;
  r.timelineInitiative=Math.max(r.timelineInitiative,...waiting.map(a=>a.capacity.normalTotalInitiative));
  b.allocated=b.engine.participants.filter(p=>p.participationStatus!=="suspended").map(p=>p.characterId);
  b.point={round:r.roundNumber,remaining:1,parts:1};
  b.grants=[];
}
export function checkpoints(b:Battle){
  const stops=new Map<number,number>();
  for(const {id,route} of b.work){
    if(!route||route.through===route.steps.length)continue;
    stops.set(id,route.steps.slice(0,route.through+1).reduce((n,step)=>n+step.cost,0));
  }
  return stops;
}
export function nextEvent(b:Battle){
  return clock.getNextInitiativeTimelineEvent(b.engine,checkpoints(b));
}
export function unresolved(b:Battle){
  return b.work.filter(w=>w.declaration&&!w.settled&&b.engine.pendingActions.some(a=>a.id===w.id&&(a.status==="completed"||w.portion&&a.status==="active")));
}
export function ordinary(b:Battle){
  if(b.rulings?.length||b.conflict||b.ended||unresolved(b).length||b.actors.some(a=>a.disposition!==undefined))return [];
  const event=nextEvent(b);
  if(event.kind!=="normal-opportunity"||event.initiative!==b.engine.runtime.timelineInitiative)return [];
  return event.characterIds.filter(id=>(!b.responding||b.responding.remaining.includes(id))&&!b.sealed.some(s=>s.actor===id));
}

// Once the encounter ends, advance only already committed work. Free
// participants keep their balance and cannot block another actor's choice.
export function settleFreeParticipants(b:Battle){
  if(!b.ended)return;
  for(const p of b.engine.participants){
    if(!["active","holding"].includes(p.participationStatus))continue;
    if(clock.hasUnfinishedInitiativeAction(b.engine.pendingActions,p.characterId))continue;
    b.engine=clock.passInitiative(b.engine,p.characterId);
  }
}
export function finish(b:Battle){
  requireRule(!b.sealed.length,"Complete the sealed decisions before ending combat.");
  b.ended=true;
  for(const a of b.actors){
    const span=b.engine.pendingActions.find(p=>p.actorCharacterId===a.id&&["active","interrupted"].includes(p.status));
    if(!span||a.frozen)continue;
    if(span.status==="active")b.engine=clock.interruptPendingInitiativeAction(b.engine,span.id);
    a.disposition=span.id;
  }
  settleFreeParticipants(b);
}
export function adjust(b:Battle,cmd:Extract<Order,{op:"leave"|"return"|"balance"|"freeze"|"recover"|"disposition"|"reveal"}>):Entry{
  const a=actor(b,cmd.actor);
  const id=a.id;
  const before=initiative(b,id).currentInitiative;
  let summary="";
  switch(cmd.op){
    case "balance":
      requireRule(ready(a)&&Number.isFinite(cmd.value),"Only a capable participant can change Initiative.");
      b.engine=clock.setCurrentInitiative(b.engine,id,cmd.value);
      summary="Initiative corrected";
      break;
    case "freeze":{
      requireRule(ready(a),"That participant cannot be suspended again.");
      const result=suspend(b.engine,id);
      b.engine=result.engine;
      const work=b.work.find(w=>w.id===result.action);
      if(work?.cell)work.suspended=true;
      a.frozen={reason:cmd.reason,aware:cmd.aware,action:result.action};
      summary="Paralyzed";
      break;
    }
    case "recover":{
      const f=a.frozen;
      requireRule(f&&!a.unable,"Resolve the other conditions before recovering from paralysis.");
      requireRule((cmd.parts===undefined)===(cmd.remaining===undefined),"Incomplete Round point.");
      const point={round:b.engine.runtime.roundNumber,parts:cmd.parts??b.point.parts,remaining:cmd.remaining??b.point.remaining};
      requireRule(!later(b.point,point),"The shared Round cannot rewind.");
      const recovered=recoverBalance(b.engine,id,point,b.allocated,b.grants);
      b.point=point;
      b.engine=recovered.engine;
      if(recovered.grant)b.grants.push(recovered.grant);
      delete a.frozen;
      if(f.action){
        if(b.ended||(f.aware&&cmd.mayStop))a.disposition=f.action;
        else b.engine=clock.resumePendingInitiativeAction(b.engine,f.action);
      }
      summary="Recovered";
      break;
    }
    case "disposition":{
      requireRule(a.disposition&&!a.frozen,"No decision is waiting.");
      b.engine=cmd.resume?clock.resumePendingInitiativeAction(b.engine,a.disposition):
        clock.abandonPendingInitiativeAction(b.engine,a.disposition);
      delete a.disposition;
      summary=cmd.resume?"Continued":"Abandoned";
      break;
    }
    case "leave":
      requireRule(ready(a),"Cannot withdraw this participant.");
      for(const span of b.engine.pendingActions){
        if(span.actorCharacterId===id&&["active","interrupted"].includes(span.status))
          b.engine=clock.endPendingInitiativeAction(b.engine,span.id);
      }
      b.engine=clock.setInitiativeParticipationStatus(b.engine,id,"suspended");
      a.absent=true;
      summary="Withdrew";
      break;
    case "return":
      requireRule(a.absent&&!a.unable,"Only a capable departed participant may return.");
      delete a.absent;
      b.engine=clock.setInitiativeParticipationStatus(b.engine,id,"active");
      summary="Returned";
      break;
    case "reveal":
      requireRule(!a.player,"Player appearance follows the map.");
      requireRule(a.hidden===cmd.visible,"That visibility change is already in effect.");
      a.hidden=!cmd.visible;delete a.knownBy;
      summary=a.hidden?"Concealed":"Revealed";
      break;
  }
  settleFreeParticipants(b);
  return {summary:a.name+" · "+summary,actors:[id],evidence:{command:cmd,before,after:initiative(b,id).currentInitiative}};
}
