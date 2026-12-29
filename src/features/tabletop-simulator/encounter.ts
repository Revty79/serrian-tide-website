// Pure, synthetic state. No application route, table writer or live authorization.
import { continuation, processContinuation, frozen, target as effectiveTarget, progress, completions, type Continuation, type Fixtures } from "./continuation";
import * as clock from "@/features/tabletop-operations/initiative-runtime";
import { getDefenseInitiativeCommitment, resolveDefenseGroup } from "@/features/tabletop-operations/defense-intervention";
import { allocateCreatureExperience } from "@/features/tabletop-operations/combat-xp";
import { resolvePercentileCheck, validateRollResult } from "@/features/tabletop-operations/percentile-resolution";
import { planFirearmDelivery } from "@/features/tabletop-operations/firearm-attack";
import { decimalSubtract } from "@/lib/decimal";
import { initiativeAffordabilityIssue } from "@/features/tabletop-operations/initiative-affordability";

export function requireFact(value:unknown, message:string):asserts value {
  if(!value) throw new Error(message);
}

export type Actor = {
  id:number; owner:string; movement:number; dexterity:number;
  fixtureOverride?:number; mana:number; ammo:number; equipped:string[];
  hidden?:boolean; defeatValue?:number;
};
export type Check = {total:number; threshold:number; private?:boolean};
export type Source = {
  actor:number; label:string; cost:number; kind:"weapon"|"spell"|"travel"|"flee"|"firearm"|"work";
  pathCell?:string; claim?:string; discharge?:{round:number;remaining:number;parts:number};
  requires?:string; mana?:number; check?:Check; target?:number;
  // Only a source with confirmed ammunition per elapsed portion is admissible.
  roundsPerCadence?:number;
};
export type Response = {actor:number; kind:"block"|"dodge"|"parry"; check:Check; weaponCost?:number; requires?:string};
export type Scenario = Fixtures & {
  id:number; referee:string; roster:Actor[]; reserves?:Actor[]; sources:Source[]; responses:Response[];
};
export type Choice = {actor:number; select:"hold"|"pass"|number};
export type Intent = Continuation
  | {kind:"choose"; choice:Choice}
  | {kind:"advance"}
  | {kind:"round";closeHolds?:true}
  | {kind:"offer"; actor:number; action:number; aware:boolean}
  | {kind:"respond"; actor:number; response:number|"no-reaction"}
  | {kind:"interrupt"|"resume"|"abandon"; action:number}
  | {kind:"revoke"; actor:number; reason:string}
  | {kind:"leave"|"return"|"reinforce"|"condition"|"defeat"; actor:number; reason:string}
  | {kind:"adjust"; actor:number; delta:number; reason:string}
  | {kind:"amend"; roll:number; total:number; reason:string}
  | {kind:"award"; actor:number; recipients:number[]; killer:number; reason:string}
  | {kind:"unresolved"; topic:"split clocks"|"grapple escape"|"disputed tie"|"incomplete step"|"exceptional progress"};
export function pair(total:number){
  validateRollResult(total);
  return {tens:String(10*Math.floor(total%100/10)).padStart(2,"0"),ones:String(total%10)};
}
function evidence(user:number,check:Check) {
  const resolution=resolvePercentileCheck({resultTotal:check.total,originalTarget:check.threshold});
  return {actor:user,private:!!check.private,faces:pair(check.total),resolution};
}
function entrant(a:Actor){
  requireFact(a.owner && Number.isFinite(a.mana)&&a.mana>=0&&Number.isSafeInteger(a.ammo)&&a.ammo>=0,"Invalid resource or controller.");
  const normal=a.fixtureOverride??clock.calculateNormalTotalInitiative(a.dexterity,a.movement);
  return {characterId:a.id,normalTotalInitiative:normal,movementMode:"fixture"};
}

type RecordOfAction = {id:number; source:number; roll?:number; fired:number; responded:boolean; occupant?:number;contact?:"checked"|"pending"|"empty"};
export type Simulation = {
  continuity:ReturnType<typeof continuation>;
  engine:clock.InitiativeEngineState; actors:Actor[]; absent:number[]; revoked:number[]; disabled:number[]; defeated:number[];
  sealed:Choice[]; actions:RecordOfAction[]; rolls:ReturnType<typeof evidence>[];
  awards:{occurrence:number; shares:ReturnType<typeof allocateCreatureExperience>}[];
  responses:{action:number; actor:number; roll?:number; cost:number; outcome:string}[];
  amendments:{roll:number; total:number; reason:string; faces:ReturnType<typeof pair>}[];
  decision?:{action:number; actor:number};
  ruling?:string;
};
export function initialize(s:Scenario):Simulation{
  requireFact(s.referee && new Set([...s.roster,...(s.reserves??[])].map(a=>a.id)).size===s.roster.length+(s.reserves?.length??0),"Missing referee or repeated actor.");
  return {
    continuity:continuation(s),
    engine:clock.initializeInitiativeRuntime(s.id,s.roster.map(entrant),new Date(0)),
    actors:structuredClone(s.roster),absent:[],revoked:[],disabled:[],defeated:[],
    sealed:[],actions:[],rolls:[],responses:[],awards:[],amendments:[],
  };
}
export function actorAt(state:Simulation,id:number){
  const actor=state.actors.find(a=>a.id===id);
  requireFact(actor,"Actor unavailable.");
  return actor;
}
export function balance(state:Simulation,id:number){
  const row=state.engine.participants.find(a=>a.characterId===id);
  requireFact(row,"No Initiative record.");
  return row.currentInitiative;
}
function available(state:Simulation,id:number){
  return !frozen(state,id)&&!state.absent.includes(id)&&!state.disabled.includes(id)&&!state.defeated.includes(id);
}
function actionAt(state:Simulation,id:number) {
  const entry=state.actions.find(a=>a.id===id);
  const span=state.engine.pendingActions.find(a=>a.id===id);
  requireFact(entry&&span,"Action unavailable.");
  return {entry,span};
}

function record(state:Simulation,id:number,check:Check){
  const roll=evidence(id,check);
  if(roll.resolution.requiresGodRuling)state.ruling="Critical percentile requires a ruling";
  return state.rolls.push(roll)-1;
}

function commit(s:Scenario,state:Simulation,{actor:id,select}:Choice){
  const actor=actorAt(state,id);
  requireFact(available(state,id)&&!state.revoked.includes(id),"Controller or participant unavailable.");
  if(select==="hold"){state.engine=clock.holdInitiative(state.engine,id);return;}
  if(select==="pass"){state.engine=clock.passInitiative(state.engine,id);return;}
  const src=s.sources[select];
  requireFact(src?.actor===id&&Number.isSafeInteger(select),"Invalid source.");
  requireFact(!src.requires||actor.equipped.includes(src.requires),"Required equipment unavailable.");
  if(src.claim)requireFact(s.conflicts?.some(c=>c.item===src.claim&&[c.by,c.against].includes(id)),"Missing contest.");
  if(src.pathCell)requireFact(src.kind==="weapon"&&src.target!==undefined&&state.continuity.positions.some(p=>p.actor===src.target&&p.cell===src.pathCell),"Missing committed path.");
  if(src.kind==="travel"||src.kind==="flee")requireFact(!state.continuity.stops.some(x=>x.actor===id),"Resolve partial occupancy first.");
  if(src.target!==undefined){
    actorAt(state,src.target);
    requireFact(available(state,src.target),"Target unavailable.");
  }
  if(["spell","weapon","firearm"].includes(src.kind)) requireFact(src.check,"Missing governing roll.");
  const mana=src.mana??0;
  requireFact((src.kind==="spell"?src.mana!==undefined:mana===0)&&Number.isFinite(mana)&&mana>=0&&actor.mana>=mana,"Unsupported or insufficient Mana.");
  if(src.kind==="firearm"){
    const plan=planFirearmDelivery({deliveryCadence:"sustained-per-initiative",roundsPerCadence:src.roundsPerCadence??null,
      firingDurationInitiative:src.cost,loadedRounds:actor.ammo,targetCount:1});
    requireFact(!plan.requiresGodRuling&&plan.declaredRounds===plan.roundsPerCadence*src.cost,"Partial burst needs explicit handling.");
  }
  const next=state.actions.length+1;
  state.engine=clock.startInitiativeAction(state.engine,{id:next,actorCharacterId:id,label:src.label,
    actionKind:src.kind==="firearm"?"firearm-attack:fixture":src.kind,initiativeCost:src.cost,allowsMultiRound:false});
  actor.mana=decimalSubtract(actor.mana,mana);
  state.actions.push({id:next,source:select,roll:src.check?record(state,id,src.check):undefined,fired:0,responded:false,occupant:src.target});
}

function choose(s:Scenario,state:Simulation,choice:Choice){
  if(choice.select==="pass" && !state.sealed.length &&
    state.engine.participants.some(a=>a.characterId===choice.actor&&a.participationStatus==="holding")){
    commit(s,state,choice);
    return;
  }
  const event=clock.getNextInitiativeTimelineEvent(state.engine);
  requireFact(event.kind==="normal-opportunity"&&event.initiative===state.engine.runtime.timelineInitiative
    &&event.characterIds.includes(choice.actor),"No ordinary opportunity at this point.");
  requireFact(!state.sealed.some(c=>c.actor===choice.actor),"Already locked.");
  // Validate the fixed fixture evidence on a disposable copy. Only the
  // complete group can write a roll or consume a resource.
  commit(s,structuredClone(state),choice);
  state.sealed.push(choice);
  if(event.characterIds.length!==state.sealed.length)return;
  // Stable receipt order only. The clock returns all same-point completions.
  for(const c of state.sealed.sort((a,b)=>a.actor-b.actor))commit(s,state,c);
  state.sealed=[];
}

function advance(s:Scenario,state:Simulation){
  requireFact(!state.engine.pendingActions.some(a=>a.status==="interrupted"&&!frozen(state,a.actorCharacterId)),"Resolve interrupted work first.");
  const active=state.engine.pendingActions.filter(x=>x.status==="active").map(x=>x.id);
  state.engine=clock.advanceInitiativeToNextEvent(state.engine);
  completions(state,s,state.engine.pendingActions.filter(x=>x.status==="completed"&&active.includes(x.id)).map(x=>x.id),record);
  for(const span of state.engine.pendingActions){
    const {entry}=actionAt(state,span.id);
    const src=s.sources[entry.source];
    if(src.kind!=="firearm")continue;
    const due=Math.min(src.cost,Math.floor(span.initiativeSpent))*src.roundsPerCadence!;
    const actor=actorAt(state,src.actor);
    requireFact(due>=entry.fired&&due-entry.fired<=actor.ammo,"Missing ammunition.");
    actor.ammo-=due-entry.fired;
    entry.fired=due;
  }
}

function nextRound(state:Simulation,closeHolds?:true){
  requireFact(!state.disabled.length,"Present condition needs an accrual ruling.");
  requireFact(!state.engine.pendingActions.some(a=>a.status==="interrupted"&&!frozen(state,a.actorCharacterId)),"Resolve interrupted work first.");
  const before=structuredClone(state.engine);
  // Explicitly closing the Round banks a Hold. Simply holding never changes the Round.
  if(closeHolds)for(const p of before.participants)if(p.participationStatus==="holding")p.participationStatus="passed";
  requireFact(clock.canAdvanceInitiativeRound(before),"Round cannot advance yet.");
  const reset=clock.advanceInitiativeRound(before);
  reset.participants=reset.participants.map((p,i)=>available(state,p.characterId)?p:state.engine.participants[i]);
  state.continuity.allocated=reset.participants.filter(p=>available(state,p.characterId)).map(p=>p.characterId);
  state.engine=reset;
  progress(state,{round:reset.runtime.roundNumber,remaining:1,parts:1});
}

function answer(s:Scenario,state:Simulation,actor:number,selection:number|"no-reaction"){
  const question=state.decision;
  requireFact(question?.actor===actor,"No response window.");
  const {entry,span}=actionAt(state,question.action);
  requireFact(span.status==="active" && entry.roll!==undefined && available(state,actor),"Attack is unavailable.");
  const defense=selection==="no-reaction"?null:s.responses[selection];
  if(selection!=="no-reaction")requireFact(defense?.actor===actor,"Invalid defense.");
  requireFact(!defense?.requires||actorAt(state,actor).equipped.includes(defense.requires),"Defense equipment unavailable.");
  const reactionType=defense?.kind??"no-reaction";
  const cost=getDefenseInitiativeCommitment(reactionType,defense?.weaponCost);
  const issue=initiativeAffordabilityIssue(cost,balance(state,actor));
  requireFact(!issue,issue??"Unaffordable defense.");
  const roll=defense?record(state,actor,defense.check):undefined;
  const result=resolveDefenseGroup({attack:state.rolls[entry.roll].resolution,defenses:[{
    reactionId:state.responses.length+1,reactionType,committedInitiativeCost:cost,
    roll:roll===undefined?null:state.rolls[roll].resolution,
  }]});
  const final=result.outcomes[0];
  if(result.status!=="resolved")state.ruling="Defense requires a ruling";
  state.engine=clock.applyDirectInitiativeDelta(state.engine,actor,-final.defenderFinalCost);
  if(result.attackerAdditionalCost>0)
    state.engine=clock.extendPendingInitiativeActionCost(state.engine,entry.id,result.attackerAdditionalCost);
  state.responses.push({action:entry.id,actor,roll,cost:final.defenderFinalCost,outcome:final.status});
  entry.responded=true;
  delete state.decision;
}

function withdraw(s:Scenario,state:Simulation,actor:number,mode:"leave"|"condition"|"defeat"){
  actorAt(state,actor);
  requireFact(available(state,actor),"Already absent or disabled.");
  for(const span of state.engine.pendingActions){
    if(span.status!=="active"&&span.status!=="interrupted")continue;
    if(span.actorCharacterId===actor)state.engine=clock.endPendingInitiativeAction(state.engine,span.id);
    else if(!s.sources[actionAt(state,span.id).entry.source].pathCell&&s.sources[actionAt(state,span.id).entry.source].target===actor)
      state.ruling="Incoming work has lost its target";
  }
  state.engine=clock.setInitiativeParticipationStatus(state.engine,actor,"suspended");
  if(mode==="leave")state.absent.push(actor);
  else{
    if(mode==="defeat"){
      state.engine=clock.setCurrentInitiative(state.engine,actor,Math.min(0,balance(state,actor)));
      state.defeated.push(actor);
    }else state.disabled.push(actor);
  }
}

// Each accepted command creates a new snapshot. Discard the copy on any error.
export function transition(s:Scenario,prior:Simulation,user:string,cmd:Intent):Simulation{
  const state=structuredClone(prior);
  const owner=user===s.referee;
  const controller=(id:number)=>actorAt(state,id).owner===user&&!state.revoked.includes(id);
  if(cmd.kind==="choose")requireFact(controller(cmd.choice.actor),"Control denied.");
  else if(cmd.kind==="respond"||cmd.kind==="disposition"||cmd.kind==="escape")requireFact(controller(cmd.actor),"Control denied.");
  else requireFact(owner,"Referee only.");
  if("reason" in cmd)requireFact(cmd.reason.trim(),"Record the reason.");
  if(cmd.kind==="revoke"){
    actorAt(state,cmd.actor);
    requireFact(!state.revoked.includes(cmd.actor),"Already revoked.");
    state.revoked.push(cmd.actor);
    if(state.decision?.actor===cmd.actor||state.sealed.some(c=>c.actor===cmd.actor))state.ruling="Control lost during a choice";
    return state;
  }
  requireFact(!state.ruling,"Awaiting ruling: "+state.ruling);
  requireFact(!state.decision||cmd.kind==="respond","An answer is pending.");
  requireFact(!state.sealed.length||cmd.kind==="choose","Choices are still sealed.");
  const c=state.continuity;
  requireFact(!c.choices.length||cmd.kind==="disposition","Decide on the suspended commitment.");
  requireFact(!c.outcomes.some(r=>r.winner===undefined)||cmd.kind==="settle-tie","Tie requires G.O.D. adjudication.");
  if(c.ended)requireFact(["recover","disposition","scene","elapsed","progress"].includes(cmd.kind),"Combat ended.");
  if(c.scenes.some(x=>x.status==="resumed"))requireFact(cmd.kind==="scene"||cmd.kind==="elapsed","Other scene is active.");
  if(cmd.kind==="resume"||cmd.kind==="abandon")
    requireFact(!frozen(state,actionAt(state,cmd.action).span.actorCharacterId),"Work is frozen.");
  switch(cmd.kind){
    case "choose":choose(s,state,cmd.choice);break;
    case "respond":answer(s,state,cmd.actor,cmd.response);break;
    case "advance":{
      for(const a of state.actions){
        const target=effectiveTarget(state,s,a.id);
        const {span}=actionAt(state,a.id);
        if(target===undefined||a.responded||span.status!=="active"||frozen(state,target))continue;
        if(!clock.hasUnfinishedInitiativeAction(state.engine.pendingActions,target)
          &&balance(state,target)>=state.engine.runtime.timelineInitiative
          &&clock.canParticipantReactToAction(span,balance(state,target)))
          throw new Error("Confirm awareness and resolve the response window first.");
      }
      advance(s,state); break;
    }
    case "round":nextRound(state,cmd.closeHolds);break;
    case "offer":{
      const {entry,span}=actionAt(state,cmd.action);
      requireFact(span.status==="active"&&!entry.responded&&effectiveTarget(state,s,entry.id)===cmd.actor&&available(state,cmd.actor),"No incoming action.");
      requireFact(!clock.hasUnfinishedInitiativeAction(state.engine.pendingActions,cmd.actor),"Busy responder.");
      const p=state.engine.participants.find(x=>x.characterId===cmd.actor)!;
      requireFact((p.participationStatus==="active"||p.participationStatus==="holding")&&p.currentInitiative>0
        &&clock.canParticipantReactToAction(span,p.currentInitiative)&&p.currentInitiative>=state.engine.runtime.timelineInitiative,"Outside the response window.");
      if(cmd.aware)state.decision={action:cmd.action,actor:cmd.actor};
      else{
        state.responses.push({actor:cmd.actor,action:cmd.action,cost:0,outcome:"unaware"});
        entry.responded=true;
      }
      break;
    }
    case "interrupt":state.engine=clock.interruptPendingInitiativeAction(state.engine,cmd.action);break;
    case "resume":state.engine=clock.resumePendingInitiativeAction(state.engine,cmd.action);break;
    case "abandon":state.engine=clock.abandonPendingInitiativeAction(state.engine,cmd.action);break;
    case "leave":case "condition":case "defeat":withdraw(s,state,cmd.actor,cmd.kind);break;
    case "reinforce":{
      requireFact(!c.scenes.some(scene=>scene.status!=="synchronized"&&scene.locations.some(a=>a.actor===cmd.actor)),"Synchronize scenes first.");
      const reserve=s.reserves?.find(r=>r.id===cmd.actor);
      requireFact(reserve,"Not a fresh occurrence.");
      state.engine=clock.enrollLateInitiativeParticipant(state.engine,entrant(reserve));
      state.actors.push(structuredClone(reserve));break;
    }
    case "return":
      requireFact(state.absent.includes(cmd.actor),"Actor never left.");
      state.engine=clock.setInitiativeParticipationStatus(state.engine,cmd.actor,"active");
      state.absent=state.absent.filter(id=>id!==cmd.actor);break;
    case "adjust":
      requireFact(available(state,cmd.actor),"Cannot alter an absent balance.");
      state.engine=clock.applyDirectInitiativeDelta(state.engine,cmd.actor,cmd.delta);break;
    case "amend":
      requireFact(state.rolls[cmd.roll],"Missing roll.");
      state.amendments.push({roll:cmd.roll,total:cmd.total,reason:cmd.reason,faces:pair(cmd.total)});
      // An amended interpretation cannot silently replay its downstream effects.
      break;
    case "award":{
      const value=actorAt(state,cmd.actor).defeatValue;
      requireFact(cmd.actor<0&&value!==undefined&&state.defeated.includes(cmd.actor),"No eligible defeat.");
      requireFact(!state.awards.some(a=>a.occurrence===cmd.actor),"Occurrence already awarded.");
      for(const id of [...cmd.recipients,cmd.killer]){
        actorAt(state,id);
        requireFact(id>0,"Ineligible recipient.");
      }
      state.awards.push({occurrence:cmd.actor,shares:allocateCreatureExperience({mode:"shared-split",
        value,recipientCharacterIds:cmd.recipients,killerCharacterId:cmd.killer})});break;
    }
    case "unresolved":state.ruling=cmd.topic;break;
    default:processContinuation(s,state,cmd,record);
  }
  return state;
}
