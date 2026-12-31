import {affectedActors} from "./spell-area";
import {battleOccupants} from "@/features/tabletop-environment/hazard-policy";
import {rollPreference,rollReaders} from "./roll-audience";
import {entries} from "./timeline";
import assert from "node:assert/strict";
import {test} from "node:test";
import {calculateNormalTotalInitiative} from "@/features/tabletop-operations/initiative-runtime";
import {roundedDecimalShare} from "@/lib/decimal";
import {recognized,add,adjust,boundary,finish,initiative,ordinary,start,type Actor,type Battle} from "./state";
import {advance,seal} from "./flow";
import {measurePath} from "@/features/tabletop-operations/tactical-path";
import {arrivals,contest,interrupt,land} from "./travel";
import {battle} from "./model";

function member(id:number,dexterity=25,baseMovement=2):Actor{
  return {id,name:"Participant "+id,side:"ally",hidden:false,width:1,height:1,
    capacity:{sourceKind:"player-character",characterId:id,dexterity,baseMovement,movementMode:"Walk",
      normalTotalInitiative:calculateNormalTotalInitiative(dexterity,baseMovement)}};
}
function setup(...actors:Actor[]){return start(71,5,"Harbor",actors,"153f734c-86bc-4cde-9aea-fca77abf5a72");}
const choice=(b:Battle,actor:number,source:string)=>seal(b,{actor,pick:{source}});
const cost=(b:Battle,actor:number,amount:number)=>b.offers.push({actor,id:"work"+actor,label:"Lift",cost:amount,reason:"Ruled"});
const reason="At the table";

test("one tied decision reveals and spends nothing, either order banks both unused balances without a cap",()=>{
  for(const first of [1,2]){
    const b=setup(member(1),member(2));
    for(let i=1;i<=30;i++){
      const before=structuredClone(b.engine);
      assert.deepEqual(choice(b,first,"hold"),[]);
      assert.deepEqual(b.engine,before);
      assert.throws(()=>choice(b,first,"pass"));
      assert.throws(()=>advance(b));
      assert.equal(choice(b,3-first,"pass").length,2);
      boundary(b);
      for(const p of b.engine.participants)assert.equal(p.currentInitiative,12*(i+1));
    }
  }
});

test("a faster actor can spend repeatedly, the slower opportunity interrupts work and simultaneous completions survive",()=>{
  const b=setup(member(1),member(2,15));
  cost(b,1,2);choice(b,1,"work1");advance(b);
  assert.deepEqual(ordinary(b),[1]);
  cost(b,1,5);choice(b,1,"work1");advance(b);
  assert.deepEqual(ordinary(b),[2]);
  assert.equal(b.engine.pendingActions[1].remainingInitiativeCost,3);
  cost(b,2,3);choice(b,2,"work2");assert.equal(advance(b).length,2);
  assert.deepEqual(ordinary(b),[1,2]);
  assert.equal(initiative(b,1).currentInitiative,5);
  assert.equal(initiative(b,2).currentInitiative,5);
});
test("preserve signed debt through departure, re-entry and paralysis, then grant half normal Initiative only once",()=>{
  const b=setup(member(1),member(2));
  const actor=1;
  adjust(b,{op:"balance",actor,value:-2,reason});
  adjust(b,{op:"leave",actor,reason});
  choice(b,2,"pass");boundary(b);
  adjust(b,{op:"return",actor,reason});
  assert.equal(initiative(b,1).currentInitiative,-2);
  adjust(b,{op:"freeze",actor,aware:false,reason});
  choice(b,2,"hold");boundary(b);
  assert.equal(initiative(b,1).currentInitiative,-2);
  const recover={op:"recover" as const,actor,remaining:1,parts:2,mayStop:false,reason};
  adjust(b,recover);
  assert.throws(()=>adjust(b,recover));
  adjust(b,{op:"freeze",actor,aware:true,reason});
  assert.throws(()=>adjust(b,{...recover,remaining:3,parts:4}));
  adjust(b,recover);
  assert.equal(initiative(b,1).currentInitiative,4);
  assert.equal(roundedDecimalShare(2.5,1,5),1);
  assert.equal(roundedDecimalShare(1.5,1,3),1);
  assert.equal(roundedDecimalShare(0.49,1,1),0);
});

test("incomplete commitment keeps its original cost, elapsed work and controller choice after combat",()=>{
  const b=setup(member(1),member(2,15));
  cost(b,1,9);choice(b,1,"work1");advance(b);
  adjust(b,{op:"freeze",actor:1,aware:false,reason});
  choice(b,2,"pass");boundary(b);finish(b);
  adjust(b,{op:"recover",actor:1,parts:3,remaining:1,mayStop:false,reason});
  assert.equal(b.actors[0].disposition,1);
  assert.equal(b.engine.pendingActions[0].remainingInitiativeCost,5);
  adjust(b,{op:"disposition",actor:1,resume:false});
  assert.equal(b.engine.pendingActions[0].initiativeSpent,4);
  assert.equal(initiative(b,1).currentInitiative,14);
});

test("late participant does not displace an earlier opportunity or accrue a second allocation",()=>{
  const b=setup(member(1));
  add(b,member(2,30),true);
  assert.deepEqual(ordinary(b),[1]);
  choice(b,1,"pass");boundary(b);
  assert.equal(initiative(b,2).currentInitiative,14);
  assert.deepEqual(ordinary(b),[1]);
});
test("no unaffordable commitment or synthetic authority in a live choice",()=>{
  const b=setup(member(1));cost(b,1,13);
  const before=structuredClone(b);
  assert.throws(()=>choice(b,1,"work1"),/costs 13/);
  assert.deepEqual(b,before);
  for(const injected of [{roll:99},{fixtureOverride:99},{initiative:99},{owner:"G.O.D."},{cost:1}]){
    const payload={kind:"battle",token:b.token,order:{op:"choose",actor:1,pick:{source:"work1",...injected}}};
    assert.equal(battle.safeParse(payload).success,false);
  }
});

test("ending does not strand continued work behind participants with no further choices",()=>{
  const b=setup(member(1),member(2),member(3,15));
  for(const id of [1,2]){cost(b,id,6+id);choice(b,id,"work"+id);}
  advance(b);
  assert.deepEqual(ordinary(b),[3]);
  finish(b);
  assert.throws(()=>advance(b),/outstanding/);
  assert.equal(initiative(b,3).currentInitiative,8);
  for(const id of [1,2])adjust(b,{op:"disposition",actor:id,resume:true});
  assert.equal(advance(b).length,1);
  assert.equal(advance(b).length,1);
  assert.deepEqual(b.engine.participants.map(p=>p.currentInitiative),[5,4,8]);
  assert.deepEqual(ordinary(b),[]);
  assert.throws(()=>advance(b),/no further/);
});

function square(){
  const b=setup(member(1),member(2));
  b.field={map:"153f734c-86bc-4cde-9aea-fca77abf5a72",pin:1,feet:3};
  b.actors[0].at={x:3,y:2};b.actors[1].at={x:5,y:2};
  return b;
}
const board={width:32768,height:32768,feet:3,footprint:{width:1,height:1},obstacles:[]};
function walk(b:Battle,id:number,...path:{x:number;y:number}[]){
  const from=b.actors.find(a=>a.id===id)!.at!;
  const route={through:0,...measurePath(board,[from,...path],2,[])};
  return seal(b,{actor:id,pick:{source:"move",path},route});
}
test("a step interrupts the clock without charging the next or crossing the diagonal early",()=>{
  const b=square();
  walk(b,1,{x:4,y:3},{x:4,y:4});walk(b,2,{x:6,y:2});
  advance(b);
  const due=arrivals(b);
  assert.equal(due.length,1);
  land(b,due[0].work,true);
  assert.equal(initiative(b,1).currentInitiative,10);
  interrupt(b,1,"A shout");
  assert.equal(initiative(b,1).currentInitiative,9);
  assert.deepEqual(b.actors.map(a=>a.at),[{x:3,y:2},{x:6,y:2}]);
  assert.throws(()=>interrupt(b,1,"repeat"));
  assert.deepEqual(ordinary(b),[2]);
});
test("a contested arrival needs a saved percentile result, an exact tie has no automatic victor",()=>{
  for(const reverse of [false,true]){
    const b=square();
    for(const id of reverse?[2,1]:[1,2])walk(b,id,{x:4,y:2});
    advance(b);
    const due=arrivals(b);
    assert.equal(due.length,2);
    const tied=contest(due,()=>47);
    assert.deepEqual(tied.tied.sort(),[1,2]);
    const result=contest(due,id=>id===2?60:20);
    assert.deepEqual(result.lost,[1]);
  }
});
test("stop at every paid boundary, account for injury and reject occupied swept cells",()=>{
  const b=square();
  choice(b,2,"hold");walk(b,1,{x:2,y:2},{x:1,y:2});
  for(const x of [2,1]){
    advance(b);
    const [m]=arrivals(b);
    land(b,m.work,true);
    assert.equal(b.actors[0].at?.x,x);
  }
  assert.equal(initiative(b,1).currentInitiative,8);
  const path=[{x:3000,y:3000},{x:3001,y:3001}];
  assert.throws(()=>measurePath({...board,footprint:{width:2,height:2},obstacles:[{x:3002,y:3000}]},path,2,[]));
  assert.equal(measurePath(board,path,2,[{key:"L",name:"Left leg",disabled:true},{key:"R",name:"Right leg",disabled:false}]).cost,5);
});

test("reveal and conceal are absolute, keep the pointer and reject ineffective changes",()=>{
  const b=setup({...member(1),player:"owner"},{...member(-2),hidden:true});
  const before=structuredClone(b.engine);
  for(const visible of [true,false]){
    const change={op:"reveal" as const,actor:-2,visible};
    adjust(b,change);
    assert.equal(b.actors[1].hidden,!visible);
    assert.throws(()=>adjust(b,change));
    assert.throws(()=>adjust(b,{...change,actor:1}));
    assert.deepEqual(b.engine,before);
  }
});

test("a discovered combatant remains unknown to other observers and explicit concealment clears recognition",()=>{
  const a=member(1),b=member(2),hidden=member(3);
  a.player="one";b.player="two";
  hidden.hidden=true;hidden.knownBy=[{id:a.id,owner:"one"}];
  assert.equal(recognized(hidden,a),true);
  assert.equal(recognized(hidden,{...a,player:"changed"}),false);
  assert.equal(recognized(hidden,b),false);
  const field=setup(a,b,hidden);
  adjust(field,{op:"reveal",actor:3,visible:true});
  adjust(field,{op:"reveal",actor:3,visible:false});
  assert.equal(recognized(field.actors[2],a),false);
});

test("same-Round paralysis freezes eight remaining, a later Round gives half once",()=>{
  const b=setup(member(1),member(2));
  const freeze={op:"freeze" as const,actor:1,aware:false,reason};
  const recover={op:"recover" as const,actor:1,parts:3,remaining:1,mayStop:false,reason};
  adjust(b,{op:"balance",actor:1,value:8,reason});
  adjust(b,freeze);adjust(b,recover);
  assert.equal(initiative(b,1).currentInitiative,8);
  adjust(b,freeze);choice(b,2,"pass");boundary(b);
  adjust(b,recover);
  assert.equal(initiative(b,1).currentInitiative,14);
  adjust(b,freeze);adjust(b,recover);
  assert.equal(initiative(b,1).currentInitiative,14);
});

test("escape ties favor the holder except a lone escape 00, and waking credits signed debt once",async()=>{
  const {grappleResult,wakeBalance,suspend}=await import("@/features/tabletop-operations/round-continuity");
  const {resolvePercentileCheck}=await import("@/features/tabletop-operations/percentile-resolution");
  const roll=(resultTotal:number)=>resolvePercentileCheck({originalTarget:60,resultTotal});
  const perfect=roll(100);
  const tie=resolvePercentileCheck({originalTarget:59,resultTotal:99});
  assert.equal(tie.totalSuccesses,perfect.totalSuccesses);
  assert.equal(grappleResult(perfect,tie),"won");
  assert.equal(grappleResult(perfect,perfect),"held");
  assert.equal(grappleResult(tie,tie),"held");
  const b=setup(member(1));
  adjust(b,{op:"balance",actor:1,value:-2,reason});
  b.engine=wakeBalance(suspend(b.engine,1).engine,1);
  assert.equal(initiative(b,1).currentInitiative,4);
  assert.equal(wakeBalance(b.engine,1),b.engine);
});

test("interruption before the first movement increment is free",()=>{
  const b=square();
  walk(b,1,{x:4,y:3});
  walk(b,2,{x:6,y:2});
  const before=initiative(b,1).currentInitiative;
  interrupt(b,1,"Stopped before spending");
  assert.equal(initiative(b,1).currentInitiative,before);
});

test("selective combat results pin the audience across reload, policy changes and reassignment",()=>{
  const [one,two,three]=[1,2,3].map(id=>({...member(id),player:"owner"+id}));
  const b=setup(one,two,three);
  const source=b.actors[0];
  const order={op:"rollAudience" as const,actor:1,mode:"selected" as const,people:[2]};
  assert.throws(()=>rollPreference(b,2,two.player,order));
  rollPreference(b,1,one.player,order);
  const readers=rollReaders(source,b.actors);
  assert.deepEqual(readers.map(p=>p.id),[1,2]);
  const logs=[{round:1,point:7,by:"G.O.D.",at:"now",events:[{summary:"Result 47",actors:[1],private:true,
    receipt:{roll:12,readers},evidence:{secret:"Never serialize"}}]}];
  rollPreference(b,undefined,"god",{...order,mode:"enforce-public",people:[]});
  assert.equal(rollReaders(source,b.actors).length,3);
  assert.throws(()=>rollPreference(b,1,one.player,order));
  rollPreference(b,undefined,"god",{...order,mode:"enforce-private",people:[]});
  assert.equal(rollReaders(source,b.actors).length,1);
  assert.equal(entries(logs,b.actors).length,1);
  const receipt=entries(JSON.parse(JSON.stringify(logs)),b.actors,2,two.player);
  assert.equal(receipt[0]?.summary,"Result 47");
  assert.doesNotMatch(JSON.stringify(receipt),/secret|Never serialize|owner2/);
  assert.equal(entries(logs,b.actors,2,"another-account").length,0);
  assert.equal(entries(logs,b.actors,3,three.player).length,0);
});

test("mapped spells and traps include intersecting hidden creatures, NPCs and players once",()=>{
  const region={from:{x:3,y:2},to:{x:4,y:5}};
  const actors=[{...member(1),player:"p",at:region.from},{...member(2),at:region.to},
    {...member(-3),hidden:true,width:2,at:{x:2,y:3}},{...member(4),at:{x:2,y:3}},
    {...member(5),waiting:true,at:region.from},{...member(6),absent:true,at:region.to}];
  assert.deepEqual(affectedActors(actors,[region,region],board),[1,2,-3]);
  assert.throws(()=>affectedActors(actors,[region],{width:4,height:5}));
  const field={map:"world",pin:1,feet:3};
  const trap={field:{...field,...region}};
  assert.deepEqual(battleOccupants(trap,{actors,field}).map(p=>p.id),[1,2,-3]);
});
