import assert from "node:assert/strict";
import {test} from "node:test";
import {calculateNormalTotalInitiative} from "@/features/tabletop-operations/initiative-runtime";
import {roundedDecimalShare} from "@/lib/decimal";
import {add,adjust,boundary,finish,initiative,ordinary,start,type Actor,type Battle} from "./state";
import {advance,seal} from "./flow";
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
