import * as clock from "@/features/tabletop-operations/initiative-runtime";
import {initiativeAffordabilityIssue} from "@/features/tabletop-operations/initiative-affordability";
import {actor,checkpoints,nextEvent,initiative,ordinary,ready,requireRule,settleFreeParticipants,type Battle,type Entry,type Locked} from "./state";

export function choices(b:Battle,id:number){
  const p=initiative(b,id);
  if(!ready(actor(b,id))||b.ended||b.paused)return [];
  const pass={source:"pass",label:"Pass",cost:0};
  if(p.participationStatus==="holding"&&!b.sealed.length)return [pass];
  if(!ordinary(b).includes(id))return [];
  const held=actor(b,id).heldBy;
  const contests=held?["Strength","Grappling"]:["Grapple"];
  return [{source:"hold",label:"Hold",cost:0},pass,...b.field&&!held?[{source:"move",label:"Move",cost:0}]:[],
    ...contests.map(source=>({source,label:held?"Escape · "+source:source,cost:0})),...b.offers.filter(o=>o.actor===id)
    .map(o=>({source:o.id,label:o.label,cost:o.cost}))];
}

function verify(b:Battle,d:Locked){
  const a=choices(b,d.actor).find(o=>o.source===d.pick.source);
  requireRule(a&&(d.contest||d.pick.target===undefined),"That option is no longer available.");
  if(d.contest)a.cost=d.contest.cost;
  else requireRule(!["Grapple","Grappling","Strength"].includes(a.source),"Choose the contest.");
  if(a.source==="move"){
    requireRule(d.pick.path&&d.route,"Plan the move on the map.");
    a.cost=d.route.cost;
  }else requireRule(!d.pick.path,"Unexpected movement.");
  const issue=initiativeAffordabilityIssue(a.cost,initiative(b,d.actor).currentInitiative);
  requireRule(!issue,issue??"Insufficient Initiative.");
  return a;
}

export function seal(b:Battle,d:Locked,ids?:number[]):Entry[]{
  const selected=verify(b,d);
  if(initiative(b,d.actor).participationStatus==="holding"){
    b.engine=clock.passInitiative(b.engine,d.actor);
    return [{summary:actor(b,d.actor).name+" passed.",actors:[d.actor]}];
  }
  b.sealed.push(d);
  if(ordinary(b).length)return [];
  // Validate every choice against the same pre-commit state. Do not pay,
  // generate dice or publish the first choice while another is pending.
  const group=b.sealed;
  b.sealed=[];
  const orders=group.map(request=>({request,choice:request===d?selected:verify(b,request)}));
  const results:Entry[]=[];
  for(const {request:{actor:id,route,contest},choice} of orders){
    const actorName=actor(b,id).name;
    const before=initiative(b,id).currentInitiative;
    if(choice.source==="hold")b.engine=clock.holdInitiative(b.engine,id);
    else if(choice.source==="pass")b.engine=clock.passInitiative(b.engine,id);
    else{
      const action=ids?ids.shift():b.work.length+1;
      requireRule(action,"Missing action identity.");
      const option=b.offers.find(o=>o.id===choice.source);
      requireRule(option||route||contest,"An adjudicated action requires a current ruling.");
      b.engine=clock.startInitiativeAction(b.engine,{actorCharacterId:id,id:action,label:choice.label,
        actionKind:route?"tactical-move":contest?"contest":"ruled",initiativeCost:choice.cost,allowsMultiRound:false});
      b.work.push({id:action,actor:id,source:choice.source,label:choice.label,reason:option?.reason,route,contest});
      b.offers=b.offers.filter(o=>o!==option);
    }
    results.push({summary:actorName+" · "+choice.label,actors:[id],evidence:{before,cost:choice.cost,projected:before-choice.cost}});
  }
  return results;
}

export function advance(b:Battle):Entry[]{
  requireRule(!b.actors.some(a=>a.disposition!==undefined)&&!b.sealed.length,"Resolve outstanding decisions first.");
  const current=b.engine;
  const event=nextEvent(b);
  requireRule(event.kind!=="none","There are no further events. Review the Round.");
  requireRule(event.kind!=="normal-opportunity"||event.initiative!==current.runtime.timelineInitiative,"A participant still has a choice.");
  b.engine=clock.advanceInitiativeToNextEvent(current,checkpoints(b));
  settleFreeParticipants(b);
  const results:Entry[]=[];
  for(const span of b.engine.pendingActions){
    const prior=current.pendingActions.find(p=>p.id===span.id);
    if(b.work.some(w=>w.id===span.id&&w.declaration)||span.actionKind==="tactical-move"||span.actionKind==="contest"||!prior||prior.status!=="active"||span.status!=="completed")continue;
    const id=span.actorCharacterId;
    results.push({summary:actor(b,id).name+" finished "+span.label,actors:[id],evidence:{span,after:initiative(b,id).currentInitiative}});
  }
  return results;
}
