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
test("preserve signed debt through departure, re-entry and paralysis, then grant a common fraction only once",()=>{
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
  assert.equal(initiative(b,1).currentInitiative,12);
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
