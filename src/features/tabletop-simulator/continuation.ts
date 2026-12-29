import * as clock from "@/features/tabletop-operations/initiative-runtime";
import { getUniversalNaturalActionInitiativeCost } from "@/features/tabletop-operations/runtime-integration";
import { weaponInjuryTiming,type TimingLimb } from "@/features/tabletop-operations/combat-injury-timing";
import { compareAttackAndDefense } from "@/features/tabletop-operations/percentile-resolution";
import { measurePath,type Board,type Square } from "./board";
import type { Simulation,Scenario,Check } from "./encounter";

type Point={round:number;remaining:number;parts:number};
type Awareness="aware"|"unaware";
type Method="Strength"|"Grappling";
type Contest={attempt:Check;resistance:Check};
type Restraint={grappler:number;hands?:string;limbs:TimingLimb[];checks:Partial<Record<Method,Contest>>};
type Scene={name:string;locations:{actor:number;place:string;pending:string[]}[]};
type Stop={board:Board;path:Square[];limbs:TimingLimb[];step:number;fraction:number;grapple?:Restraint};
type Claim={item:string;by:number;against:number;defender?:number;check:string;rolls:Contest;instantRetention?:boolean};
export type Fixtures={
  conditions?:{name:string;awareness?:Awareness}[];
  waiting?:Scene[];
  positions?:{actor:number;cell:string}[];
  conflicts?:Claim[];
};
export type Continuation =
  | {kind:"progress";point:Point}
  | {kind:"freeze";actor:number;effect:string;awareness?:Awareness;reason:string}
  | {kind:"recover";actor:number;point:Point;mayStop?:boolean;reason:string}
  | {kind:"disposition";actor:number;choice:"resume"|"abandon"}
  | {kind:"end-fight";reason:string}
  | {kind:"place";actor:number;cell:string;reason:string}
  | {kind:"stop-step";actor:number;movement:Stop;reason:string}
  | {kind:"escape";actor:number;method:Method}
  | {kind:"settle-tie";item:string;winner:number;reason:string}
  | {kind:"scene";scene:string;operation:"focus"|"resume"|"pause"|"sync";override?:boolean;reason:string}
  | {kind:"elapsed";scene:string;event:string;reason:string};
type Frozen={actor:number;action?:number;effect:string;awareness:Awareness};
type Result={item:string;contestants:number[];rolls:number[];winner?:number;point:number;round:number};
export function continuation(s:Scenario){
  const waiting=structuredClone(s.waiting??[]);
  const uninvolved=waiting.flatMap(w=>w.locations.map(loc=>loc.actor));
  ensure(new Set(waiting.map(w=>w.name)).size===waiting.length&&new Set(uninvolved).size===uninvolved.length&&
    !s.roster.some(a=>uninvolved.includes(a.id)),"Split scenes must be distinct.");
  return {
    point:{round:1,remaining:1,parts:1},allocated:s.roster.map(a=>a.id),
    frozen:[] as Frozen[],granted:[] as {actor:number;round:number;amount:number}[],
    choices:[] as {actor:number;action:number}[],ended:false,
    effects:[] as {action:number;due:Point;discharged:boolean}[],
    positions:structuredClone(s.positions??[]),focus:"",elapsed:[] as string[],
    scenes:waiting.map(w=>({...w,status:"paused" as "paused"|"resumed"|"synchronized"})),
    stops:[] as {actor:number;location:Square;paid:number;feet:number;grapple?:Restraint}[],
    attempts:[] as {actor:number;method:Method;cost:number;rolls:number[];escaped:boolean}[],
    outcomes:[] as Result[],
  };
}
function ensure(value:unknown,reason:string):asserts value {if(!value)throw new Error(reason);}
function row(state:Simulation,id:number){
  const p=state.engine.participants.find(a=>a.characterId===id);
  ensure(p,"Unknown participant.");return p;
}
function capable(state:Simulation,id:number){
  const p=row(state,id);
  ensure(p.participationStatus!=="suspended","Participant unavailable.");return p;
}
function validatePoint(p:Point){
  ensure(Number.isSafeInteger(p.round)&&p.round>0&&Number.isSafeInteger(p.remaining)&&Number.isSafeInteger(p.parts)
    &&p.parts>0&&p.remaining>=0&&p.remaining<=p.parts,"Shared Round proportion required.");
}
function later(a:Point,b:Point){
  return a.round>b.round||(a.round===b.round&&BigInt(a.remaining)*BigInt(b.parts)<BigInt(b.remaining)*BigInt(a.parts));
}
export function progress(state:Simulation,p:Point){
  validatePoint(p);
  const c=state.continuity;
  ensure(p.round===state.engine.runtime.roundNumber&&!later(c.point,p),"Shared Round cannot rewind.");
  c.point={...p};
  for(const e of c.effects)if(!e.discharged&&!later(e.due,p))e.discharged=true;
}
export function frozen(state:Simulation,id:number){return state.continuity.frozen.some(f=>f.actor===id);}
export function target(state:Simulation,s:Scenario,id:number){
  const entry=state.actions.find(a=>a.id===id)!;
  const source=s.sources[entry.source];
  if(!source.pathCell)return source.target;
  return state.continuity.positions.find(p=>p.cell===source.pathCell&&!state.absent.includes(p.actor))?.actor;
}
export function rescan(state:Simulation,s:Scenario){
  for(const a of state.actions){
    if(!s.sources[a.source].pathCell||state.engine.pendingActions.find(p=>p.id===a.id)?.status!=="active")continue;
    const now=target(state,s,a.id);
    if(a.occupant!==now){a.responded=false;a.occupant=now;}
  }
}
type Roll=(state:Simulation,id:number,check:Check)=>number;
export function completions(state:Simulation,s:Scenario,ids:number[],roll:Roll){
  const c=state.continuity;
  for(const id of ids){
    const entry=state.actions.find(a=>a.id===id)!;
    const source=s.sources[entry.source];
    if(source.discharge){
      validatePoint(source.discharge);
      ensure(!later(c.point,source.discharge),"Discharge precedes release.");
      c.effects.push({action:id,due:{...source.discharge},discharged:!later(source.discharge,c.point)});
    }
    if(source.pathCell){
      const occupant=target(state,s,id);
      if(occupant===undefined)entry.contact="empty";
      else if(!entry.responded){state.ruling="Resolve the occupant's defense";entry.contact="pending";}
      else entry.contact="checked";
    }
  }
  // Resolve only specifically authored, incompatible intents finishing together.
  for(const claim of s.conflicts??[]){
    const group=ids.map(id=>s.sources[state.actions.find(a=>a.id===id)!.source]).filter(src=>src.claim===claim.item);
    if(!group.length)continue;
    const {item,by,against,defender,check,rolls}=claim;
    ensure(item.trim()&&check.trim()&&by!==against&&(!defender||[by,against].includes(defender)),"Invalid opposition.");
    if(!group.some(src=>src.actor===by)||(!group.some(src=>src.actor===against)&&!claim.instantRetention)){
      state.ruling="Claims no longer simultaneous";continue;
    }
    if(claim.instantRetention)capable(state,against);
    ensure(!c.outcomes.some(r=>r.item===item),"Custody already settled.");
    const indices=[roll(state,by,rolls.attempt),roll(state,against,rolls.resistance)];
    const [a,b]=indices.map(i=>state.rolls[i].resolution.resultTotal);
    const winner=a===b?defender:a>b?by:against;
    c.outcomes.push({item,contestants:[by,against],rolls:indices,winner,point:state.engine.runtime.timelineInitiative,round:c.point.round});
  }
}

export function processContinuation(s:Scenario,state:Simulation,cmd:Continuation,roll:Roll){
  const c=state.continuity;
  const id="actor" in cmd?cmd.actor:0;
  switch(cmd.kind){
    case "progress":progress(state,cmd.point);break;
    case "freeze":{
      capable(state,id);
      const awareness=s.conditions?.find(x=>x.name===cmd.effect)?.awareness??cmd.awareness;
      ensure(cmd.effect.trim()&&(awareness==="aware"||awareness==="unaware"),"Effect needs an awareness ruling.");
      const active=state.engine.pendingActions.find(p=>p.actorCharacterId===id&&p.status==="active");
      // Deliberately leave the deferred-cost ledger untouched during suspension.
      if(active)active.status="interrupted";
      state.engine=clock.setInitiativeParticipationStatus(state.engine,id,"suspended");
      c.frozen.push({actor:id,action:active?.id,effect:cmd.effect,awareness});break;
    }
    case "recover":{
      const f=c.frozen.find(x=>x.actor===id);
      ensure(f,"No active paralysis.");progress(state,cmd.point);
      const {round,parts,remaining}=cmd.point;
      const capacity=row(state,id).normalTotalInitiative;
      ensure(Number.isSafeInteger(capacity)&&capacity>=0,"Missing normal allocation.");
      // Round the positive share with integer arithmetic, independently of signed debt.
      const amount=Number((BigInt(2)*BigInt(capacity)*BigInt(remaining)+BigInt(parts))/(BigInt(2)*BigInt(parts)));
      state.engine=clock.setInitiativeParticipationStatus(state.engine,id,"active");
      if(!(remaining===parts&&c.allocated.includes(id))&&!c.granted.some(g=>g.actor===id&&g.round===round)){
        state.engine=clock.applyDirectInitiativeDelta(state.engine,id,amount);
        c.granted.push({actor:id,round,amount});
      }
      c.frozen=c.frozen.filter(x=>x!==f);
      if(f.action){
        if(c.ended||(f.awareness==="aware"&&cmd.mayStop))c.choices.push({actor:id,action:f.action});
        else state.engine=clock.resumePendingInitiativeAction(state.engine,f.action);
      }
      rescan(state,s);break;
    }
    case "disposition":{
      const choice=c.choices.find(x=>x.actor===id);ensure(choice,"No disposition permitted.");
      ensure(cmd.choice==="resume"||cmd.choice==="abandon","Invalid choice.");
      state.engine=cmd.choice==="resume"?clock.resumePendingInitiativeAction(state.engine,choice.action):
        clock.abandonPendingInitiativeAction(state.engine,choice.action);
      c.choices=c.choices.filter(x=>x!==choice);rescan(state,s);break;
    }
    case "end-fight":{
      ensure(!c.ended,"Combat already ended.");c.ended=true;
      for(const p of state.engine.pendingActions){
        if(p.status==="active")p.status="interrupted";
        if(p.status==="interrupted"&&!frozen(state,p.actorCharacterId))c.choices.push({actor:p.actorCharacterId,action:p.id});
      }break;
    }
    case "place":{
      capable(state,id);
      ensure(cmd.cell.trim()&&!c.positions.some(p=>p.cell===cmd.cell&&p.actor!==id),"Occupied cell.");
      c.positions=c.positions.filter(p=>p.actor!==id);c.positions.push({actor:id,cell:cmd.cell});rescan(state,s);break;
    }
    case "stop-step":{
      const a=capable(state,id);
      ensure(!c.stops.some(stop=>stop.actor===id)&&!clock.hasUnfinishedInitiativeAction(state.engine.pendingActions,id),"Position needs resolution.");
      const {board,path,limbs,step,fraction,grapple}=cmd.movement;
      ensure(Number.isSafeInteger(step)&&step>=0&&step<path.length-1&&fraction>0&&fraction<1,"Invalid step.");
      const move=measurePath(board,path.slice(0,step+2),state.actors.find(x=>x.id===id)!.movement,limbs);
      ensure(move.cost<=a.currentInitiative,"Cannot afford step.");
      if(grapple){ensure(grapple.grappler!==id,"Invalid grappler.");capable(state,grapple.grappler);}
      const {from,to,feet}=move.steps[step];
      state.engine=clock.applyDirectInitiativeDelta(state.engine,id,-move.cost);
      c.stops.push({actor:id,paid:move.cost,feet:move.feet-feet*(1-fraction),
        location:{x:from.x+(to.x-from.x)*fraction,y:from.y+(to.y-from.y)*fraction},grapple:structuredClone(grapple)});
      break;
    }
    case "escape":{
      const p=capable(state,id);
      const stop=c.stops.find(x=>x.actor===id);
      const g=stop?.grapple;
      ensure(!state.sealed.length&&stop&&g&&["Strength","Grappling"].includes(cmd.method),"No such escape.");
      capable(state,g.grappler);
      const event=clock.getNextInitiativeTimelineEvent(state.engine);
      ensure(event.kind==="normal-opportunity"&&event.characterIds.includes(id)&&event.initiative===state.engine.runtime.timelineInitiative,"Wait for your opportunity.");
      const opposed=g.checks[cmd.method];
      const base=getUniversalNaturalActionInitiativeCost("Grapple");
      ensure(opposed&&base!==null,"Grapple source required.");
      const cost=weaponInjuryTiming(base,g.hands??"",g.limbs).initiativeCost;
      ensure(cost<=p.currentInitiative,"Cannot afford escape.");
      state.engine=clock.applyDirectInitiativeDelta(state.engine,id,-cost);
      const rolls=[roll(state,id,opposed.attempt),roll(state,g.grappler,opposed.resistance)];
      const [a,b]=rolls.map(i=>state.rolls[i].resolution);
      const result=compareAttackAndDefense(a,b);
      if(result.outcome==="god-ruling-required")state.ruling="Grapple critical collision";
      const escaped=!state.ruling&&a.resultTotal!==b.resultTotal&&result.outcome==="attack-wins";
      c.attempts.push({actor:id,method:cmd.method,cost,rolls,escaped});
      if(escaped)delete stop.grapple;
      break;
    }
    case "settle-tie":{
      const pending=c.outcomes.find(r=>r.item===cmd.item&&r.winner===undefined);
      ensure(pending&&pending.contestants.includes(cmd.winner),"No unresolved tie.");pending.winner=cmd.winner;break;
    }
    case "scene":{
      const scene=c.scenes.find(x=>x.name===cmd.scene);ensure(scene,"Unknown scene.");
      if(cmd.operation==="focus"){c.focus=scene.name;break;}
      ensure(scene.status!=="synchronized","Period synchronized.");
      if(cmd.operation==="pause")scene.status="paused";
      else if(cmd.operation==="resume"){
        ensure((c.ended||cmd.override)&&!c.scenes.some(x=>x.status==="resumed"),"Finish the fight or explicitly override.");
        scene.status="resumed";
      }else{
        ensure(cmd.operation==="sync"&&scene.status==="resumed"&&c.ended,"Resolve the shared period first.");
        scene.status="synchronized";
      }break;
    }
    case "elapsed":{
      ensure(c.scenes.some(x=>x.name===cmd.scene&&x.status==="resumed")&&cmd.event.trim()&&!c.elapsed.includes(cmd.event),"Paused or already applied.");
      c.elapsed.push(cmd.event);break;
    }
    default:throw new Error("Unsupported command.");
  }
}
