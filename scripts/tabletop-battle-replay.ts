import assert from "node:assert/strict";
import type {Battle} from "../src/features/tabletop-battle/state";
import {initialize,transition,type Intent,type Scenario} from "../src/features/tabletop-simulator/encounter";

// Read only the initial facts from a disposable table. Replay the known
// decisions in the isolated simulator. Never send fixture data to play.
export function trace(start:Battle){
  const referee="fixture";
  const scenario:Scenario={
    id:start.encounter,referee,responses:[],
    roster:start.actors.map(a=>({id:a.id,owner:a.player??referee,movement:a.capacity.baseMovement,
      dexterity:a.capacity.dexterity,mana:0,ammo:0,equipped:[]})),sources:[]
  };
  let sim=initialize(scenario);
  const run=(cmd:Intent,by=referee)=>{sim=transition(scenario,sim,by,cmd);};
  const snapshot=(engine:Battle["engine"])=>({
    round:engine.runtime.roundNumber,point:engine.runtime.timelineInitiative,
    participants:engine.participants.map(p=>[p.characterId,p.currentInitiative,p.normalTotalInitiative,p.participationStatus,p.deferredInitiativeCost])
      .sort((a,b)=>Number(a[0])-Number(b[0])),
    actions:engine.pendingActions.map(p=>[p.actorCharacterId,p.status,p.initiativeSpent,p.remainingInitiativeCost])
  });
  const compare=(actual:Battle)=>assert.deepEqual(snapshot(actual.engine),snapshot(sim.engine));
  function choose(id:number,choice:"hold"|"pass"|{label:string;cost:number}){
    const select=typeof choice==="string"?choice:scenario.sources.push({actor:id,kind:"work",...choice})-1;
    run({kind:"choose",choice:{actor:id,select}},scenario.roster.find(a=>a.id===id)!.owner);
  }
  const holdRound=(actual:Battle)=>{
    // Input order deliberately differs from the automatic sequence.
    for(const player of start.actors.filter(a=>a.player))choose(player.id,"hold");
    run({kind:"advance"});
    for(const creature of start.actors.filter(a=>!a.player))choose(creature.id,"hold");
    run({kind:"round",closeHolds:true});
    compare(actual);
  };
  compare(start);
  return {compare,choose,run,holdRound};
}