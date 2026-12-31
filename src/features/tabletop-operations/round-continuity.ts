import * as clock from "./initiative-runtime";
import { roundedDecimalShare } from "@/lib/decimal";
import {getUniversalNaturalActionInitiativeCost} from "./runtime-integration";
import {weaponInjuryTiming,type TimingLimb} from "./combat-injury-timing";
import {compareAttackAndDefense} from "./percentile-resolution";

export type Point={round:number;remaining:number;parts:number};
function ensure(value:unknown,reason:string):asserts value {if(!value)throw new Error(reason);}
export function validatePoint(p:Point){
  ensure(Number.isSafeInteger(p.round)&&p.round>0&&Number.isSafeInteger(p.remaining)&&Number.isSafeInteger(p.parts)
    &&p.parts>0&&p.remaining>=0&&p.remaining<=p.parts,"Shared Round proportion required.");
}
export function later(a:Point,b:Point){
  return a.round>b.round||(a.round===b.round&&BigInt(a.remaining)*BigInt(b.parts)<BigInt(b.remaining)*BigInt(a.parts));
}

export function beginRound(engine:clock.InitiativeEngineState,closeHolds=false){
  const before=closeHolds ? {...engine,participants:engine.participants.map(row=>
    row.participationStatus==="holding"?{...row,participationStatus:"passed" as const}:row)} : engine;
  ensure(clock.canAdvanceInitiativeRound(before),"Round cannot advance yet.");
  const next=clock.advanceInitiativeRound(before);
  // The historical primitive knows nothing of absence or paralysis. Preserve
  // their exact signed balance, deferred cost and suspended work.
  next.participants=next.participants.map((row,i)=>row.participationStatus==="suspended"?engine.participants[i]:row);
  return next;
}

export function suspend(engine:clock.InitiativeEngineState,actor:number){
  const current=engine.pendingActions.find(p=>p.actorCharacterId===actor&&p.status==="active");
  // Unlike cancellation, paralysis cannot settle outstanding costs.
  const work=current?{...engine,pendingActions:engine.pendingActions.map(p=>
    p===current?{...p,status:"interrupted" as const}:p)}:engine;
  return {engine:clock.setInitiativeParticipationStatus(work,actor,"suspended"),action:current?.id};
}

export function wakeBalance(engine:clock.InitiativeEngineState,actor:number){
  const row=engine.participants.find(p=>p.characterId===actor);
  if(engine.runtime.status!=="active"||row?.participationStatus!=="suspended")return engine;
  const active=clock.setInitiativeParticipationStatus(engine,actor,"active");
  return clock.applyDirectInitiativeDelta(active,actor,roundedDecimalShare(row.normalTotalInitiative,1,2));
}

export type Grant={actor:number;round:number;amount:number};
export function recoverBalance(engine:clock.InitiativeEngineState,actor:number,point:Point,
  allocated:readonly number[],granted:readonly Grant[]){
  validatePoint(point);
  const row=engine.participants.find(p=>p.characterId===actor);
  ensure(row?.participationStatus==="suspended"&&point.round===engine.runtime.roundNumber,"No current suspension.");
  const active=clock.setInitiativeParticipationStatus(engine,actor,"active");
  const {round}=point;
  if(allocated.includes(actor)||granted.some(g=>g.actor===actor&&g.round===round)){
    return {engine:active,grant:undefined};
  }
  const amount=roundedDecimalShare(row.normalTotalInitiative,1,2);
  return {engine:clock.applyDirectInitiativeDelta(active,actor,amount),grant:{actor,round,amount}};
}

export function grappleCost(hands:string,limbs:TimingLimb[]){
  const base=getUniversalNaturalActionInitiativeCost("Grapple");
  ensure(base!==null,"Grapple source required.");
  return weaponInjuryTiming(base,hands,limbs).initiativeCost;
}

export function grappleResult(...inputs:Parameters<typeof compareAttackAndDefense>){
  const [a,b]=inputs;
  // Escape has its own explicit tie rule, including a double 00.
  if(a.totalSuccesses===b.totalSuccesses)return a.doubleOtt&&!b.doubleOtt?"won":"held";
  const result=compareAttackAndDefense(...inputs);
  if(result.outcome==="god-ruling-required")return "ruling";
  return result.outcome==="attack-wins"?"won":"held";
}

export function rivalClaim(by:number,against:number,a:number,b:number,defender?:number){
  ensure(by!==against&&(defender===undefined||defender===by||defender===against),"Invalid opposition.");
  ensure([a,b].every(n=>Number.isInteger(n)&&n>=1&&n<=100),"Invalid percentile.");
  return a===b?defender:a>b?by:against;
}
