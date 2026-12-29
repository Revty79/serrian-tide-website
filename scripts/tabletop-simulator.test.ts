import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { resolveInventoryAvailability, type InventoryAccessGraph } from "@/features/items/inventory-access";
import { test } from "node:test";
import { COMBAT_COMPLETION_FIXTURE as fixed } from "./fixtures/combat-completion-fixture";
import * as I from "@/features/tabletop-operations/initiative-runtime";
import { weaponInjuryTiming } from "@/features/tabletop-operations/combat-injury-timing";
import { combatConditionMessage, headDamageCondition } from "@/features/tabletop-operations/combat-condition-state";
import { limbDamageIncapacitates } from "@/features/tabletop-operations/combat-limb-state";
import { calculateOrdinaryAttackDamage } from "@/features/tabletop-operations/ordinary-damage";
import { calculateFirearmBulletDamage, parseAuthoredBulletDamage } from "@/features/tabletop-operations/firearm-attack";
import { getHitLocationFromPercentile } from "@/features/tabletop-operations/roll-runtime";
import { calculatePerSuccessQuantity, resolvePercentileCheck } from "@/features/tabletop-operations/percentile-resolution";
import { buildProtectionLayers } from "@/features/protection/protection-layers";
import { resolveIncomingEffect } from "@/features/incoming-effects/resolve-incoming-effect";
import { measurePath, type Board } from "@/features/tabletop-simulator/board";
import { actorAt, balance, initialize, pair, transition, type Actor, type Choice, type Intent, type Scenario, type Source } from "@/features/tabletop-simulator/encounter";
import { laboratory, type Request } from "@/features/tabletop-simulator/service";

const ref="Referee";
function person(id:number,initiative:number,options:Partial<Actor>={}):Actor{
  return {id,owner:id>0?"player"+id:ref,movement:1,dexterity:5,fixtureOverride:initiative,
    equipped:[],mana:0,ammo:0,...options};
}
const scenario=(roster:Actor[],sources:Source[]=[]):Scenario=>({id:1,referee:ref,roster,sources,responses:[]});
const work=(actor:number,cost:number):Source=>({actor,cost,kind:"work",label:"Timed exercise"});
const check=(total:number,threshold=40)=>({total,threshold});
const pick=(actor:number,select:Choice["select"]):Intent=>({kind:"choose",choice:{actor,select}});
const attempt=(command:Intent,revision:number,encounter=1):Request=>({command,revision,encounter,key:randomUUID()});
function run(s:Scenario){
  let state=initialize(s);
  function send(cmd:Intent){
    const id=cmd.kind==="choose"?cmd.choice.actor:cmd.kind==="respond"||cmd.kind==="disposition"||cmd.kind==="escape"?cmd.actor:undefined;
    state=transition(s,state,id===undefined?ref:actorAt(state,id).owner,cmd);
    return state;
  }
  return {send,get state(){return state;},choose:(actor:number,select:Choice["select"])=>send(pick(actor,select)),
    step:()=>send({kind:"advance"}),round:()=>send({kind:"round"}),
    offer:(actor:number,action:number,aware=true)=>send({kind:"offer",actor,action,aware}),
    answer:(actor:number,response:number|"no-reaction")=>send({kind:"respond",actor,response})};
}

test("the old 12 → 24 → 36 suspension conflict and a separate saved departure across two Rounds",async()=>{
  const s=scenario([person(1,12),person(2,8)],[work(2,8)]);
  let old=I.setInitiativeParticipationStatus(initialize(s).engine,1,"suspended");
  for(const expected of [24,36]){
    old=I.advanceInitiativeRound(I.passInitiative(old,2));
    assert.equal(old.participants[0].currentInitiative,expected);
  }
  const lab=await laboratory(new Map([[ref,"synthetic referee"]]));
  const token=await lab.login(ref,"synthetic referee");
  const engine=lab.open({...s,roster:s.roster.map(a=>({...a,owner:ref}))});
  const apply=async(command:Intent)=>engine.submit(token,attempt(command,engine.read(token).revision));
  await apply({kind:"leave",actor:1,reason:"Confirmed retreat"});
  for(let i=0;i<2;i++){
    if(!i)await apply({kind:"advance"});
    await apply(pick(2,0));
    await apply({kind:"advance"});
    await apply({kind:"round"});
    assert.equal(balance(engine.review(token),1),12);
  }
  const saved=JSON.parse(JSON.stringify(engine.save(token)));
  const restored=lab.open(saved.spec,saved);
  assert.deepEqual(restored.review(token),engine.review(token));
  await restored.submit(token,attempt({kind:"return",actor:1,reason:"Rejoined"},restored.read(token).revision));
  assert.equal(restored.review(token).engine.runtime.roundNumber,3);
  assert.equal(balance(restored.review(token),1),12);
  assert.equal(balance(restored.review(token),2),8);
  assert.deepEqual(restored.review(token).absent,[]);
});

test("ordinary capacity, faster repeat, signed debt and a present condition retain distinct semantics",()=>{
  const derived=person(1,1,{dexterity:25,movement:2,fixtureOverride:undefined});
  const r=run(scenario([derived,person(2,4)],[work(1,3)]));
  assert.equal(balance(r.state,1),12);
  assert.deepEqual(r.state.rolls,[]);
  r.choose(1,0);r.step();r.choose(1,0);r.step();
  assert.equal(balance(r.state,1),6);
  r.choose(1,"hold");r.step();
  assert.equal(r.state.engine.runtime.timelineInitiative,4);
  assert.ok(I.canHoldingParticipantIntervene(r.state.engine.runtime,r.state.engine.participants[0]));
  assert.throws(r.round,/cannot advance/);
  const debt=run(scenario([derived]));
  debt.send({kind:"adjust",actor:1,delta:-26,reason:"Explicit existing penalty"});
  const signed:Intent={kind:"round"};
  for(const expected of [-2,10])assert.equal(balance(debt.send(signed),1),expected);
  const present=run(scenario([derived]));
  present.send({kind:"condition",actor:1,reason:"Unspecified incapacitation"});
  assert.throws(present.round,/accrual ruling/);
  assert.equal(balance(present.state,1),12);
});

test("Bull and Ysra cannot begin 4 and 5 with 2 left, including a cast and injury. Exact cost and banking work",()=>{
  const injury=weaponInjuryTiming(2,"two-handed",[{key:"l",name:"Left arm",disabled:true},{key:"r",name:"Right arm",disabled:false}]);
  assert.equal(injury.initiativeCost,4);
  for(const cost of [4,5,injury.initiativeCost]){
    const r=run(scenario([person(1,2,{mana:6})],[{...work(1,cost),kind:"spell",mana:2,check:check(90)},work(1,2)]));
    assert.throws(()=>r.choose(1,0),/only 2 remains/);
    assert.throws(()=>I.startInitiativeAction(r.state.engine,{id:7,actorCharacterId:1,label:"Invalid",initiativeCost:cost,allowsMultiRound:true}),/only 2 remains/);
    assert.equal(actorAt(r.state,1).mana,6);
    assert.deepEqual(r.state.rolls,[]);
    assert.equal(r.state.engine.pendingActions.length,0);
    r.choose(1,1);r.step();assert.equal(balance(r.state,1),0);
  }
  const bank=run(scenario([person(1,2)]));
  bank.choose(1,"pass");
  assert.equal(balance(bank.send({kind:"round"}),1),4);
});

test("two independent sign-ins seal competing choices, replay after disconnect, deny foreign scope and revoked control",async()=>{
  const a=randomUUID(),b=randomUUID(),g=randomUUID();
  const lab=await laboratory(new Map([["player1",a],["player2",b],[ref,g]]));
  await assert.rejects(lab.login("player1",b),/refused/);
  const [one,two,host]=await Promise.all([lab.login("player1",a),lab.login("player2",b),lab.login(ref,g)]);
  const s=scenario([person(1,8,{mana:5}),person(2,8,{hidden:true})],[
    {...work(1,3),kind:"spell",mana:3,check:{...check(79),private:true}},
    {...work(2,3),kind:"weapon",check:check(57)}]);
  const game=lab.open(s),other=lab.open({...s,id:2});
  const first=attempt(pick(1,0),0),second=attempt(pick(2,1),0);
  await assert.rejects(game.submit(two,first),/Control denied/);
  await assert.rejects(other.submit(one,first),/Wrong encounter/);
  await game.submit(one,first);
  assert.deepEqual(game.read(two).rolls,[]);
  assert.deepEqual(game.read(two).locked,[]);
  assert.equal(game.review(host).actors[0].mana,5);
  assert.throws(()=>game.save(two),/Referee/);
  const paused=JSON.parse(JSON.stringify(game.save(host)));
  const replay=lab.open(s,paused);
  await Promise.all([game.submit(one,first),game.submit(two,second)]);
  await replay.submit(two,second);
  const reverse=lab.open(s);
  await Promise.all([reverse.submit(two,second),reverse.submit(one,first)]);
  assert.deepEqual(reverse.review(host),game.review(host));
  assert.deepEqual(replay.review(host),game.review(host));
  assert.deepEqual(game.read(one).actors,[1]);
  assert.deepEqual(game.read(two).rolls.map(r=>r.actor),[2]);
  assert.deepEqual(game.read(one).rolls.map(r=>r.actor),[1]);
  assert.equal(game.review(host).rolls.length,2);
  lab.disconnect(one);
  await assert.rejects(game.submit(one,first),/refused/);
  const backup=lab.open(s,JSON.parse(JSON.stringify(game.save(host))));
  const again=await lab.login("player1",a);
  await backup.submit(again,first);
  assert.equal(backup.review(host).actors[0].mana,2);
  assert.equal(backup.save(host).log.length,2);
  await assert.rejects(backup.submit(again,{...first,command:pick(1,"pass")}),/differs/);
  await assert.rejects(backup.submit(again,attempt(pick(1,"pass"),0)),/Stale/);
  assert.deepEqual(other.review(host),initialize({...s,id:2}));
  const event=I.getNextInitiativeTimelineEvent(backup.review(host).engine);
  assert.deepEqual(event,{kind:"pending-completion",initiative:5,actionIds:[1,2]});
  await backup.submit(host,attempt({kind:"advance"},1));
  assert.equal(backup.review(host).engine.pendingActions.filter(p=>p.status==="completed").length,2);
  for(const total of [78,77]){
    const fix=attempt({kind:"amend",roll:0,total,reason:"Physical transcription"},backup.read(host).revision);
    await backup.submit(host,fix);await backup.submit(host,fix);
  }
  assert.equal(backup.review(host).rolls[0].resolution.resultTotal,79);
  assert.deepEqual(backup.read(again).rolls[0].corrections,[pair(78),pair(77)]);
  assert.deepEqual(backup.read(two).rolls[0].corrections,[]);
  assert.equal(backup.review(host).actors[0].mana,2);
  await backup.submit(host,attempt({kind:"revoke",actor:1,reason:"Assignment ended"},backup.read(host).revision));
  await assert.rejects(backup.submit(again,first),/Access refused/);
  assert.throws(()=>backup.read(again),/Access refused/);
});

test("per-square movement keeps physical distance, leg modifiers, board bounds, footprint and swept corners",()=>{
  const b:Board={width:6,height:6,feet:3,footprint:{width:1,height:1},obstacles:[]};
  const path=[{x:0,y:0},{x:1,y:0},{x:2,y:0}];
  const short=measurePath(b,path,4,[]),long=measurePath({...b,feet:5},path,4,[]);
  assert.deepEqual(short.steps.map(s=>s.raw),[.75,.75]);
  assert.deepEqual(long.steps.map(s=>s.raw),[1.25,1.25]);
  assert.equal(short.cost,2);assert.equal(long.cost,4);
  assert.equal(short.feet,6);assert.equal(long.feet,10);
  const injured=measurePath(b,path,4,[{key:"l",name:"Left leg",disabled:true},{key:"r",name:"Right leg",disabled:false}]);
  assert.equal(injured.cost,4);assert.equal(injured.steps[0].raw,1.5);
  const diagonal=[path[0],{x:1,y:1},{x:2,y:2}];
  const d=measurePath(b,diagonal,4,[]);
  assert.equal(d.feet,6*Math.SQRT2);assert.equal(d.cost,4);
  assert.equal(measurePath(b,[path[0]],4,[]).cost,0);
  for(const p of [{x:1,y:0},{x:0,y:1}])assert.throws(()=>measurePath({...b,obstacles:[p]},diagonal,4,[]),/corner/);
  const large={...b,footprint:{width:2,height:2}};
  assert.throws(()=>measurePath({...large,obstacles:[{x:2,y:0}]},diagonal,4,[]),/corner/);
  assert.throws(()=>measurePath(large,[{x:5,y:4}],4,[]),/outside/);
  assert.throws(()=>measurePath(b,[path[0],path[2]],4,[]),/adjacent/);
  assert.throws(()=>measurePath(b,path,0,[]),/physical/);
  const flee=run(scenario([person(1,6)],[{...work(1,d.cost),kind:"flee"}]));
  flee.choose(1,0);flee.step();
  assert.equal(balance(flee.state,1),2);
  assert.deepEqual(flee.state.absent,[]);
  flee.send({kind:"leave",actor:1,reason:"G.O.D. confirms escape"});
  assert.deepEqual(flee.state.absent,[1]);
});

test("sustained fire, interrupted work and new occurrences retain exactly the fired portions",()=>{
  const s=scenario([person(1,9,{ammo:8,equipped:["rifle"]})],[
    {...work(1,3),kind:"firearm",requires:"rifle",roundsPerCadence:2,check:check(55)}]);
  s.reserves=[person(-1,7)];
  const r=run(s);
  r.choose(1,0);r.step();
  assert.equal(balance(r.state,1),8);
  assert.equal(actorAt(r.state,1).ammo,6);
  r.send({kind:"interrupt",action:1});
  assert.equal(r.state.engine.pendingActions[0].remainingInitiativeCost,2);
  assert.throws(r.step,/interrupted/);
  const left=transition(s,r.state,ref,{kind:"leave",actor:1,reason:"Retreat"});
  assert.equal(left.engine.pendingActions[0].status,"ended");
  assert.equal(actorAt(left,1).ammo,6);
  const dropped=transition(s,r.state,ref,{kind:"abandon",action:1});
  assert.equal(balance(dropped,1),8);assert.equal(dropped.actions[0].fired,2);
  r.send({kind:"resume",action:1});r.step();r.step();
  assert.equal(r.state.engine.pendingActions[0].status,"completed");
  assert.equal(actorAt(r.state,1).ammo,2);assert.equal(r.state.rolls.length,1);
  assert.throws(()=>r.choose(1,0),/Partial burst/);
  r.send({kind:"reinforce",actor:-1,reason:"New arrival"});
  assert.equal(balance(r.state,-1),7);
  assert.throws(()=>r.send({kind:"reinforce",actor:-1,reason:"Repeat"}),/already enrolled/);
  assert.equal(actorAt(r.state,1).ammo,2);
  const unequipped=run({...s,roster:[person(1,9,{ammo:8})]});
  assert.throws(()=>unequipped.choose(1,0),/equipment/);
  assert.equal(actorAt(unequipped.state,1).ammo,8);
});

test("successful Block extends affordable commitment across a separately advanced boundary",()=>{
  const s=scenario([person(1,4),person(2,4)],[{...work(1,4),kind:"weapon",target:2,check:check(52)}]);
  s.responses=[{actor:2,kind:"block",weaponCost:3,check:check(88)}];
  const r=run(s);
  r.choose(1,0);r.choose(2,"hold");
  assert.throws(r.step,/awareness/);
  r.offer(2,1);
  assert.throws(r.step,/pending/);
  const decline=transition(s,r.state,"player2",{kind:"respond",actor:2,response:"no-reaction"});
  assert.equal(decline.rolls.length,1);assert.equal(balance(decline,2),4);
  assert.equal(decline.engine.participants[1].participationStatus,"holding");
  r.answer(2,0);
  assert.equal(balance(r.state,2),3);
  assert.equal(r.state.engine.pendingActions[0].additionalInitiativeCost,3);
  r.step();assert.equal(r.state.engine.runtime.timelineInitiative,0);
  assert.equal(r.state.engine.runtime.roundNumber,1);
  assert.throws(r.round,/cannot advance/);
  // An explicit Pass releases the retained Hold.
  r.choose(2,"pass");
  const next=r.send({kind:"round"});
  assert.equal(next.engine.pendingActions[0].remainingInitiativeCost,3);
  assert.equal(next.engine.pendingActions[0].expectedCompletionInitiative,1);
  assert.equal(next.engine.runtime.roundNumber,2);
  assert.equal(next.rolls.length,2);
});

test("approved percentile conventions, hit location, structured protection, injury, status, damage and unsupported facts",()=>{
  assert.deepEqual(pair(1),{tens:"00",ones:"1"});
  assert.deepEqual(pair(100),{tens:"00",ones:"0"});
  assert.equal(resolvePercentileCheck({resultTotal:1,originalTarget:0}).criticalFailure,true);
  assert.equal(resolvePercentileCheck({resultTotal:100,originalTarget:101}).requiresGodRuling,true);
  for(const n of [0,101,2.1,NaN])assert.throws(()=>pair(n));
  const attack=resolvePercentileCheck({resultTotal:79,originalTarget:40});
  assert.equal(getHitLocationFromPercentile(attack.resultTotal),9);
  const gross=calculateOrdinaryAttackDamage(9,attack.additionalSuccesses,0,0).grossDamage;
  const protection=buildProtectionLayers({target:{kind:"character",characterId:1},
    locations:[{key:"9",name:"Chest"},{key:"8",name:"Tail"}],
    worn:[{ownershipKey:"stack:1",instanceId:null,itemId:1,itemName:"Breastplate",activeQuantity:1,baseSoak:3,
      coverage:"Chest",coveredLocationKeys:["9"],armorType:"Plate",rulesText:"",damageModifiersSourceText:"",damageModifiers:[]}],
    race:{id:1,name:"Fixture",protections:[{key:"shell",name:"Shell",naturalSoak:2,coverage:{kind:"locations",locationKeys:["9"]},sortOrder:0}]}});
  const resolve=(hitLocationKey:string|null)=>resolveIncomingEffect({effect:{label:"Hit",amount:gross,harmful:true},
    source:{damageType:"Fire",magical:false,sourceKind:"weapon",weaponFamily:"none",itemProperties:[],itemTags:[],mechanicalEffectKind:"health.damage",conditionName:null},
    target:{protection,ruleSource:{kind:"race",id:"race:1",name:"Fixture"},interactionRules:null},hitLocationKey});
  assert.equal(gross,12);
  assert.equal(resolve("9").finalEffect?.damage,7);
  assert.equal(resolve("8").finalEffect?.damage,12);
  assert.ok(resolve(null).issues.length);
  const bullet={calledShot:false,deliveryKind:"single" as const,dexDamageModifier:0,additionalSuccesses:0,armor:2,soak:1,protectionSupported:true};
  assert.equal(calculateFirearmBulletDamage({...bullet,authoredBulletDamage:parseAuthoredBulletDamage("8")}).netDamage,5);
  assert.ok(calculateFirearmBulletDamage({...bullet,authoredBulletDamage:parseAuthoredBulletDamage("unknown")}).requiresGodRuling);
  assert.throws(()=>calculateOrdinaryAttackDamage(-1,0,0,0));
  const location={name:"Head",poolKey:"h"};
  const head={poolName:"Head",poolKey:"h",maximumHp:3,location,locations:[location]};
  assert.equal(headDamageCondition({...head,poolDamage:3}),"unconscious");
  assert.equal(headDamageCondition({...head,poolDamage:4}),"dead");
  assert.equal(headDamageCondition({...head,poolDamage:4,locations:[location,location]}),null);
  assert.ok(limbDamageIncapacitates({poolKey:"arm",poolName:"Left arm",poolDamage:4,maximumHp:4,locations:[{poolKey:"arm",name:"Left arm"}]}));
  assert.match(combatConditionMessage({status:"incapacitated",revision:1,reason:"Whole body"})!,/Cannot act/);
  for(const cost of [NaN,Infinity,0,-1]){
    const game=run(scenario([person(1,8)],[work(1,cost)]));
    assert.throws(()=>game.choose(1,0));assert.equal(balance(game.state,1),8);
  }
});

test("confirmed Rowan/Mira sequence stops at Mira's choice, with a distinct Hold branch",t=>{
  const {rowan,mira,goblins,bolt,rolls,firstHitRuling,expected}=fixed;
  const s=scenario([person(rowan.id,rowan.initiative,{equipped:[rowan.weapon]}),
    person(mira.id,mira.initiative,{mana:mira.mana}),
    ...goblins.map(g=>person(g.id,g.initiative,{equipped:[g.weapon],defeatValue:g.defeatValue}))],
    [
      {actor:1,kind:"weapon",label:rowan.weapon,requires:rowan.weapon,cost:rowan.cost,target:-1,check:check(rolls.rowanFirst,rowan.attack)},
      {actor:2,kind:"spell",label:bolt.name,cost:bolt.initiativeCost,mana:bolt.manaCost,check:check(rolls.arcBolt,bolt.target)},
      {actor:-2,kind:"weapon",label:goblins[1].weapon,cost:goblins[1].cost,target:1,check:check(rolls.goblinTwoFirst,goblins[1].attack)},
      {actor:1,kind:"weapon",label:rowan.weapon,requires:rowan.weapon,cost:rowan.cost,target:-2,check:check(rolls.rowanSecond,rowan.attack)},
      ...fixed.goblinThreeMovement.map(m=>({actor:-3,kind:"travel" as const,label:m.feet+" ft",cost:m.from-m.to})),
      // The fixed excerpt ends at declaration. No attack die is supplied.
      {...work(-3,goblins[2].cost),label:"Goblin 3 declares against Mira (unresolved)"},
    ]);
  s.responses=[
    {actor:-1,kind:"block",requires:goblins[0].weapon,weaponCost:goblins[0].cost,check:check(rolls.goblinOneBlock,goblins[0].block)},
    {actor:1,kind:"dodge",check:check(rolls.rowanDodge,rowan.dodge)},
    {actor:-2,kind:"block",requires:goblins[1].weapon,weaponCost:goblins[1].cost,check:check(rolls.goblinTwoBlock,goblins[1].block)}];
  const r=run(s);
  r.choose(1,0);
  assert.equal(r.state.engine.pendingActions[0].expectedCompletionInitiative,20);
  r.step();assert.equal(r.state.engine.runtime.timelineInitiative,22);
  r.offer(-1,1);r.answer(-1,0);
  r.choose(2,1);r.choose(-2,2);r.choose(-3,4);
  assert.equal(actorAt(r.state,2).mana,expected.miraMana);
  const swing=r.state.actions.find(a=>a.source===2)!.id;
  assert.throws(()=>r.offer(1,swing),/Busy/);
  r.step();
  assert.equal(balance(r.state,1),expected.rowanAfterFirst);
  const first=r.state.rolls[0].resolution;
  assert.equal(getHitLocationFromPercentile(first.resultTotal),0);
  const damage=calculateOrdinaryAttackDamage(rowan.damage,first.additionalSuccesses,0,0);
  assert.equal(damage.grossDamage,firstHitRuling.damage);
  const location={poolKey:"head",name:"Head"};
  assert.equal(headDamageCondition({poolName:"Head",poolKey:"head",maximumHp:firstHitRuling.locationHp,
    poolDamage:firstHitRuling.damage,location,locations:[location]}),"dead");
  // Apply only the supplied fixture ruling. Gross damage alone is not a
  // substitute for missing Goblin armor or a universal severing rule.
  r.send({kind:"defeat",actor:-1,reason:"Confirmed fixture head result, 11 against 3"});
  assert.deepEqual(r.state.awards,[]);
  r.offer(1,swing);r.answer(1,1);
  assert.equal(balance(r.state,1),expected.rowanAfterDodge);
  assert.equal(r.state.responses.at(-1)?.outcome,"defense-stopped-attack");
  r.choose(-3,5);r.step();
  r.choose(1,3);r.choose(-3,6);
  const second=r.state.actions.find(a=>a.source===3)!.id;
  assert.equal(r.state.engine.pendingActions.find(a=>a.id===second)!.expectedCompletionInitiative,expected.rowanSecondEndpoint);
  r.step();assert.equal(r.state.engine.runtime.timelineInitiative,18);
  r.offer(-2,second);r.answer(-2,2);
  assert.equal(balance(r.state,-2),expected.goblinTwoAfterBlock);
  const projection=balance(r.state,-2)-goblins[1].cost;
  assert.equal(projection,expected.goblinTwoNextEndpoint);
  assert.ok(projection<expected.rowanSecondEndpoint&&expected.rowanSecondEndpoint<balance(r.state,-2));
  const cast=r.state.rolls.find(a=>a.actor===2)!.resolution;
  assert.equal(calculatePerSuccessQuantity(cast,bolt.damagePerSuccess).appliedQuantity,expected.boltDamage);
  assert.equal(balance(r.state,2),expected.miraAfterBolt);
  r.choose(-3,7);
  assert.equal(r.state.sealed.length,1);
  assert.throws(r.step,/sealed/);
  const original=structuredClone(r.state);
  assert.deepEqual(original.rolls.map(a=>a.resolution.resultTotal).sort((a,b)=>a-b),[9,12,20,55,74,78,90]);
  assert.ok(!original.responses.some(a=>a.actor===2));
  t.diagnostic("26 Rowan 90/40 → 20. At 22, Bolt 12/40, Block 20/50, swing 55/50, travel 4+2+2 ft.");
  t.diagnostic("20 head 11 against 3, no award. Dodge 74/40 → 19. Swing 09/40 → 13. Block 78/50 → 14, projected 10.");
  t.diagnostic("18 Mira has 17 Mana, Bolt damage 0. Goblin 3 begins declaration. No retroactive defense.");
  r.choose(2,"hold");
  assert.ok(I.canHoldingParticipantIntervene(r.state.engine.runtime,r.state.engine.participants.find(p=>p.characterId===2)!));
  const alternate=resolvePercentileCheck({resultTotal:fixed.holdVariant.defenseRoll,originalTarget:mira.dodge});
  assert.equal(alternate.resultTotal,36);assert.equal(alternate.succeeded,false);
  assert.equal(balance(original,2),18);
  assert.equal(original.rolls.length,7);
});

test("two same-point completions survive defeat, an eligible occurrence pays only once across recovery",async()=>{
  const s=scenario([person(1,4,{owner:ref}),person(-1,4,{defeatValue:3}),person(2,2,{owner:ref})],[work(1,2),work(-1,2)]);
  const lab=await laboratory(new Map([[ref,"fixture"]]));
  const token=await lab.login(ref,"fixture");
  const game=lab.open(s);
  await game.submit(token,attempt(pick(1,0),0));await game.submit(token,attempt(pick(-1,1),0));
  await game.submit(token,attempt({kind:"advance"},1));
  await game.submit(token,attempt({kind:"defeat",actor:-1,reason:"Confirmed whole Creature defeat"},2));
  await game.submit(token,attempt({kind:"defeat",actor:1,reason:"Simultaneous fatal result"},3));
  assert.deepEqual(game.review(token).engine.pendingActions.map(a=>a.status),["completed","completed"]);
  const award=attempt({kind:"award",actor:-1,recipients:[1,2],killer:1,reason:"Confirmed shared award"},4);
  await game.submit(token,award);
  const restored=lab.open(s,JSON.parse(JSON.stringify(game.save(token))));
  await restored.submit(token,award);
  await assert.rejects(restored.submit(token,attempt(award.command,5)),/already awarded/);
  assert.deepEqual(restored.review(token).awards,[{occurrence:-1,shares:[{characterId:1,amount:2},{characterId:2,amount:1}]}]);
  assert.equal(restored.review(token).engine.runtime.timelineInitiative,2);
});

test("pending choices, invisible defender, authority and missing mechanics stop progression",()=>{
  const s=scenario([person(1,4),person(2,4,{hidden:true})],[{...work(1,3),kind:"weapon",target:2,check:check(61)}]);
  const r=run(s);
  r.choose(1,0);r.choose(2,"hold");
  r.offer(2,1);
  assert.throws(()=>transition(s,r.state,"player1",{kind:"respond",actor:2,response:"no-reaction"}),/Control denied/);
  const revoked=r.send({kind:"revoke",actor:2,reason:"Revoked with decision pending"});
  assert.ok(revoked.decision);assert.match(revoked.ruling!,/Control lost/);
  assert.throws(r.step,/Awaiting ruling/);
  const unseen=run(s);
  unseen.choose(1,0);unseen.choose(2,"hold");unseen.offer(2,1,false);
  assert.equal(balance(unseen.state,2),4);assert.equal(unseen.state.rolls.length,1);
  const left=unseen.send({kind:"leave",actor:2,reason:"Left during incoming action"});
  assert.match(left.ruling!,/lost its target/);
  for(const topic of ["split clocks","grapple escape","disputed tie","incomplete step","exceptional progress"] as const){
    const trial=run(s);trial.send({kind:"unresolved",topic});
    assert.throws(trial.step,/Awaiting ruling/);assert.equal(balance(trial.state,1),4);
  }
});

test("isolated modules cannot acquire a database, routes, live service or networking capability",()=>{
  for(const name of ["board","encounter","service","continuation"]){
    const source=readFileSync("src/features/tabletop-simulator/"+name+".ts","utf8");
    assert.doesNotMatch(source,/from [^\n]*(?:@\/db|@\/app|\bpg\b|-service|node:fs|node:net|node:http)|\bfetch\(|process\.env/);
  }
});

test("runtime dependencies of the isolated service have no path to application writers",()=>{
  const visited=new Set<string>();
  const walk=(file:string)=>{
    if(visited.has(file))return;
    visited.add(file);
    const text=readFileSync(file,"utf8");
    const output=ts.transpileModule(text,{fileName:file,compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
    assert.doesNotMatch(output,/\b(?:fetch|require|import)\s*\(|process\.env/,file);
    for(const {fileName:name} of ts.preProcessFile(output,true,true).importedFiles){
      if(name.startsWith("@/")||name.startsWith(".")){
        assert.doesNotMatch(name,/^@\/(?:db|app)(?:$|\/)|-service$/);
        const resolved=path.resolve(name.startsWith("@/")?"src":path.dirname(file),name.replace(/^@\//,""));
        walk(existsSync(resolved+".ts")?resolved+".ts":path.join(resolved,"index.ts"));
      }else assert.ok(["node:util","node:crypto","server-only","better-auth/crypto","zod"].includes(name),file+" imports "+name);
    }
  };
  for(const file of ["board","service"])walk(path.resolve("src/features/tabletop-simulator/"+file+".ts"));
  assert.ok(visited.size>=10);
});

test("one exact copy has two mutually exclusive outcomes, no automatic priority for theft vs zero-cost retrieval",()=>{
  const graph:InventoryAccessGraph={instances:[{instanceId:1,itemId:5,containerInstanceId:null},{instanceId:2,itemId:6,containerInstanceId:1}],
    containers:[{instanceId:1,closureMode:"always-accessible",state:null,name:"Pack"}],exactCustody:[],stacks:[],stackCustody:[],attachments:[]};
  const child=(g:InventoryAccessGraph)=>resolveInventoryAvailability(g,{instanceId:2});
  assert.ok(child(graph).accessible);assert.equal(child(graph).usable,false);
  const stolen=structuredClone(graph);
  stolen.exactCustody.push({instanceId:1,status:"stolen",sceneId:1,contextLabel:"Attested theft",note:""});
  assert.equal(child(stolen).custody,"stolen");assert.equal(child(stolen).accessible,false);
  const retrieved=structuredClone(graph);
  retrieved.instances[1].containerInstanceId=null;
  assert.equal(child(retrieved).usable,true);
  const simulation=run(scenario([person(1,4)]));
  simulation.send({kind:"unresolved",topic:"disputed tie"});
  assert.throws(simulation.step,/ruling/);
  assert.equal(graph.instances[1].containerInstanceId,1);
  assert.equal(graph.exactCustody.length,0);
});

test("pending defense survives a complete save, no reaction remains free, failed commit and revocation cannot reveal the defender",async()=>{
  const s=scenario([person(1,5),person(2,4,{hidden:true})],[{...work(1,3),kind:"weapon",target:2,check:check(55)}]);
  const lab=await laboratory(new Map([[ref,"owner"],["player1","first"],["player2","second"]]));
  const host=await lab.login(ref,"owner"),one=await lab.login("player1","first"),two=await lab.login("player2","second");
  const game=lab.open(s);
  await game.submit(one,attempt(pick(1,0),0));await game.submit(host,attempt({kind:"advance"},1));
  await game.submit(host,attempt({kind:"offer",action:1,actor:2,aware:true},2));
  const saved=game.save(host);
  const restored=lab.open(s,JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.read(two),game.read(two));
  assert.equal(restored.read(one).waitingForResponse,false);
  assert.equal(restored.read(two).waitingForResponse,true);
  assert.deepEqual(restored.read(one).actors,[1]);
  await assert.rejects(restored.submit(one,attempt({kind:"respond",actor:2,response:"no-reaction"},3)),/Control denied/);
  await restored.submit(two,attempt({kind:"respond",actor:2,response:"no-reaction"},3));
  assert.equal(restored.review(host).responses[0].cost,0);
  assert.equal(restored.review(host).rolls.length,1);
  await restored.submit(two,attempt(pick(2,"pass"),4));
  assert.equal(balance(restored.review(host),2),4);
  await game.submit(host,attempt({kind:"revoke",actor:2,reason:"Access ended"},3));
  assert.throws(()=>game.read(two),/Access refused/);
  assert.ok(game.review(host).decision);
  assert.equal(game.review(host).rolls.length,1);
});

test("repeated receipts on a resumed firearm, delayed step and an explicit unresolved critical preserve all evidence",async()=>{
  const source:Source={...work(1,3),kind:"firearm",roundsPerCadence:2,check:check(55),requires:"Rifle"};
  const s=scenario([person(1,5,{equipped:["Rifle"],ammo:6})],[source]);
  const lab=await laboratory(new Map([[ref,"ref"],["player1","user"]]));
  const host=await lab.login(ref,"ref"),actor=await lab.login("player1","user");
  const service=lab.open(s);
  const start=attempt(pick(1,0),0);
  await service.submit(actor,start);
  const first=attempt({kind:"advance"},1);
  await service.submit(host,first);await service.submit(host,first);
  await service.submit(host,attempt({kind:"interrupt",action:1},2));
  const restored=lab.open(s,JSON.parse(JSON.stringify(service.save(host))));
  await restored.submit(actor,start);await restored.submit(host,first);
  assert.equal(restored.review(host).actors[0].ammo,4);
  assert.equal(restored.review(host).engine.pendingActions[0].status,"interrupted");
  await restored.submit(host,attempt({kind:"resume",action:1},3));
  for(const v of [4,5]){
    const advance=attempt({kind:"advance"},v);
    await restored.submit(host,advance);await restored.submit(host,advance);
  }
  assert.equal(restored.review(host).actors[0].ammo,0);
  assert.equal(restored.review(host).actions[0].fired,6);
  assert.equal(restored.review(host).rolls.length,1);
  const critical=run({...s,sources:[{...source,check:check(100,101)}]});
  critical.choose(1,0);
  assert.equal(critical.state.rolls[0].resolution.doubleOtt,true);
  assert.throws(critical.step,/ruling/);
  assert.equal(critical.state.actors[0].ammo,6);
});

test("banked passes, busy defense and partial authored facts never receive default results",()=>{
  const s=scenario([person(1,5),person(2,5)],[{...work(1,4),kind:"weapon",target:2,check:check(68)},work(2,3)]);
  const r=run(s);
  r.choose(1,0);r.choose(2,1);
  assert.throws(()=>r.offer(2,1),/Busy/);
  assert.equal(r.state.responses.length,0);
  assert.equal(r.state.rolls.length,1);
  const empty=run(scenario([person(1,2),person(2,2)]));
  empty.choose(1,"pass");empty.choose(2,"pass");
  empty.round();
  assert.deepEqual(empty.state.engine.participants.map(a=>a.currentInitiative),[4,4]);
  const missing=run(scenario([person(1,7,{mana:3})],[{...work(1,4),kind:"spell",check:check(60)},
    {...work(1,4),kind:"spell",mana:4,check:check(60)},{...work(1,4),kind:"weapon"}]));
  for(const i of [0,1,2])assert.throws(()=>missing.choose(1,i),/Mana|Missing governing roll/);
  assert.deepEqual(missing.state.rolls,[]);
  assert.equal(missing.state.actors[0].mana,3);
});

test("a departure preserves negative balance and deferrals while a present actor works",()=>{
  const game=run(scenario([person(1,6),person(2,6)],[work(2,6)]));
  game.send({kind:"adjust",actor:1,delta:-8,reason:"Existing debt"});
  // Supply a previously adjudicated deferred cost in the synthetic opening state.
  game.state.engine=I.addDeferredInitiativeCost(game.state.engine,1,1.5);
  game.send({kind:"leave",actor:1,reason:"Confirmed departure"});
  const old=structuredClone(game.state.engine.participants[0]);
  for(let i=0;i<2;i++){
    game.choose(2,0);game.step();game.round();
    assert.deepEqual(game.state.engine.participants[0],old);
  }
  game.send({kind:"return",actor:1,reason:"Authorized return"});
  assert.equal(balance(game.state,1),-2);
  assert.equal(game.state.engine.participants[0].deferredInitiativeCost,1.5);
  assert.equal(game.state.engine.runtime.timelineInitiative,6);
});

const proportion=(round:number,remaining=1,parts=2)=>({round,remaining,parts});
const freeze=(actor=1,awareness:"aware"|"unaware"="aware"):Intent=>({kind:"freeze",actor,effect:"Synthetic stasis",awareness,reason:"Verified effect"});
const recover=(round:number,mayStop=false,actor=1):Intent=>({kind:"recover",actor,point:proportion(round),mayStop,reason:"Stasis ends"});

test("019. Explicit closure retains every Hold, Pass, defense remainder and signed debt",()=>{
  const r=run(scenario([person(1,12)]));
  for(let i=2;i<=101;i++){
    r.choose(1,"hold");assert.throws(r.round,/cannot advance/);
    assert.equal(balance(r.send({kind:"round",closeHolds:true}),1),12*i);
  }
  const d=run(scenario([person(1,12)]));
  d.send({kind:"adjust",actor:1,delta:-14,reason:"Outstanding debt"});
  assert.equal(balance(d.round(),1),10);
  const duel=scenario([person(1,12),person(2,12)],[{...work(1,2),kind:"weapon",target:2,check:check(8)}]);
  duel.responses=[{actor:2,kind:"block",weaponCost:5,check:check(65)}];
  const b=run(duel);b.choose(1,0);b.choose(2,"hold");b.offer(2,1);b.answer(2,0);
  assert.equal(balance(b.state,2),7);b.step();b.choose(1,"pass");b.choose(2,"pass");
  assert.equal(balance(b.round(),2),19);
});

test("paralysis freezes debt, shared proportions round half up, replay and repeated recovery do not add twice",async()=>{
  const lab=await laboratory(new Map([[ref,"synthetic"]]));
  const host=await lab.login(ref,"synthetic");
  const s=scenario([person(1,12),person(2,5)]);
  const game=lab.open(s);
  const send=(intent:Intent)=>game.submit(host,attempt(intent,game.read(host).revision));
  await send({kind:"adjust",actor:1,delta:-14,reason:"Debt"});
  await send(freeze());await send(freeze(2));await send({kind:"round"});await send({kind:"round"});
  assert.deepEqual(game.review(host).engine.participants.map(p=>p.currentInitiative),[-2,5]);
  const retry=attempt(recover(3),game.read(host).revision);
  await game.submit(host,retry);
  await send(recover(3,false,2));await send(freeze());await send(recover(3));
  const replay=lab.open(s,JSON.parse(JSON.stringify(game.save(host))));
  await replay.submit(host,retry);
  assert.deepEqual(replay.review(host),game.review(host));
  assert.deepEqual(replay.review(host).engine.participants.map(p=>p.currentInitiative),[4,8]);
  await assert.rejects(send(recover(3)),/No active/);
  await assert.rejects(send({kind:"progress",point:proportion(3,3,4)}),/rewind/);
  await assert.rejects(send({kind:"progress",point:proportion(3,0,0)}),/proportion/);
});

test("boundary recovery is a single allocation, zero remaining does not credit the previous Round",()=>{
  for(const atStart of [true,false]){
    const r=run(scenario([person(1,12)]));r.send(freeze());if(atStart)r.round();
    r.send({kind:"recover",actor:1,point:proportion(atStart?2:1,atStart?1:0,1),reason:"Boundary"});
    if(!atStart){r.choose(1,"pass");r.round();}
    assert.equal(balance(r.state,1),24);assert.equal(r.state.engine.runtime.roundNumber,2);
  }
});

function interruptedCast(awareness:"aware"|"unaware"){
  const s=scenario([person(1,12,{mana:5}),person(2,9)],[{...work(1,8),kind:"spell",mana:3,check:check(55)}]);
  const r=run(s);r.choose(1,0);r.step();
  assert.equal(r.state.engine.pendingActions[0].initiativeSpent,3);
  r.send(freeze(1,awareness));r.choose(2,"pass");r.round();
  assert.equal(balance(r.state,1),9);
  assert.throws(()=>r.send({kind:"resume",action:1}),/frozen/);
  assert.throws(()=>r.send({kind:"abandon",action:1}),/frozen/);
  return r;
}
test("eight point cast keeps its first three and remaining five in sequence, with no second Mana or Roll",()=>{
  const r=interruptedCast("unaware");r.send(recover(2,true));
  assert.equal(r.state.engine.pendingActions[0].remainingInitiativeCost,5);
  assert.deepEqual(r.state.continuity.choices,[]);
  r.choose(2,"pass");r.step();assert.equal(r.state.engine.pendingActions[0].status,"completed");
  assert.equal(r.state.actors[0].mana,2);assert.equal(r.state.rolls.length,1);
});
test("aware actor needs physical permission, post-combat choice waits for capability, no refund",()=>{
  const no=interruptedCast("aware");no.send(recover(2));assert.deepEqual(no.state.continuity.choices,[]);
  const unknown=run(scenario([person(1,12)]));
  assert.throws(()=>unknown.send({kind:"freeze",actor:1,effect:"Undefined",reason:"Test"}),/awareness/);
  for(const ended of [true,false]){
    const r=interruptedCast(ended?"unaware":"aware");
    if(ended)r.send({kind:"end-fight",reason:"Combat resolved"});
    r.send(recover(2,!ended));
    assert.throws(r.step,/Decide/);
    r.send({kind:"disposition",actor:1,choice:"abandon"});
    assert.equal(balance(r.state,1),15);assert.equal(r.state.engine.pendingActions[0].status,"abandoned");
    assert.equal(r.state.actors[0].mana,2);
  }
});

test("released spell discharges once on shared progress while caster stays frozen",()=>{
  const r=run(scenario([person(1,6,{mana:3})],[{...work(1,2),mana:2,kind:"spell",check:check(68),discharge:proportion(2)}]));
  r.choose(1,0);r.step();r.send(freeze());r.round();
  const tick:Intent={kind:"progress",point:proportion(2)};
  assert.equal(r.state.continuity.effects[0].discharged,false);r.send(tick);r.send(tick);
  assert.deepEqual(r.state.continuity.effects,[{action:1,due:proportion(2),discharged:true}]);
  assert.equal(balance(r.state,1),4);
});

test("a committed swing follows its path, can cross an empty cell or face an ally's normal Dodge",()=>{
  for(const replacement of [true,false]){
    const s=scenario([person(1,10),person(2,7),person(3,7)],[{...work(1,9),kind:"weapon",target:2,pathCell:"arch",check:check(55)}]);
    s.positions=[{actor:2,cell:"arch"},{actor:3,cell:"lane"}];
    s.responses=[{actor:3,kind:"dodge",check:check(85)}];
    s.conditions=[{name:"Synthetic stasis",awareness:"unaware"}];
    const r=run(s);r.choose(1,0);r.step();r.send(freeze());
    r.send({kind:"place",actor:2,cell:"outside",reason:"Left the path"});
    if(replacement)r.send({kind:"place",actor:3,cell:"arch",reason:"Ally in path"});
    r.send(recover(1,true));assert.equal(r.state.continuity.choices.length,0);
    assert.throws(()=>r.offer(2,1),/No incoming/);
    r.choose(2,"pass");r.choose(3,replacement?"hold":"pass");
    if(replacement){assert.throws(r.step,/awareness/);r.offer(3,1);r.answer(3,0);assert.equal(r.state.responses[0].actor,3);}
    r.step();assert.equal(r.state.actions[0].contact,replacement?"checked":"empty");
  }
});

test("partial diagonal charges the exact interrupted step only. Matching Grappling and Strength use the same initiation timing",()=>{
  const stop:Extract<Intent,{kind:"stop-step"}>={kind:"stop-step",actor:1,reason:"Held mid-step",movement:{
    board:{width:5,height:5,feet:3,footprint:{width:1,height:1},obstacles:[]},
    path:[{x:0,y:0},{x:1,y:1},{x:2,y:2}],step:0,fraction:0.5,limbs:[],
    grapple:{grappler:2,limbs:[],checks:{Grappling:{attempt:check(60),resistance:check(60)},Strength:{attempt:check(80),resistance:check(20)}}}}};
  for(const method of ["Grappling","Strength"] as const){
    const s=scenario([person(1,12,{movement:2}),person(2,4)]);
    const r=run(s);r.send(stop);
    const pos=r.state.continuity.stops[0];assert.deepEqual(pos.location,{x:0.5,y:0.5});
    assert.equal(pos.feet,3*Math.SQRT2/2);assert.equal(pos.paid,3);assert.equal(balance(r.state,1),9);
    assert.throws(()=>r.send({kind:"escape",actor:1,method}),/opportunity/);r.step();
    assert.throws(()=>transition(s,r.state,"player2",{kind:"escape",actor:1,method}),/denied/);
    r.send({kind:"escape",actor:1,method});assert.equal(balance(r.state,1),7);
    assert.equal(!!r.state.continuity.stops[0].grapple,method==="Grappling");
    assert.equal(r.state.rolls.length,2);assert.throws(()=>r.send(stop),/resolution/);
  }
  const g=stop.movement.grapple!;g.hands="two-handed";g.limbs=[{key:"1",name:"Left arm",disabled:true},{key:"2",name:"Right arm",disabled:false}];
  const modified=run(scenario([person(1,12,{movement:2}),person(2,4)]));modified.send(stop);modified.step();
  modified.send({kind:"escape",actor:1,method:"Grappling"});assert.equal(balance(modified.state,1),5);
});

test("G.O.D. sequencing retains lighthouse decisions, prevents phantom accrual and synchronizes one period once",async()=>{
  const s=scenario([person(1,12)]);
  s.reserves=[person(2,8)];s.waiting=[{name:"Lighthouse",locations:[{actor:2,place:"Stairs",pending:["Inspect lens"]}]}];
  const lab=await laboratory(new Map([[ref,"test"],["player2","test"]]));
  const gm=await lab.login(ref,"test"),other=await lab.login("player2","test");
  const game=lab.open(s);
  assert.match(game.read(other).sceneStatus!,/paused/);
  const before=game.read(other);
  await game.submit(gm,attempt({kind:"adjust",actor:1,delta:-1,reason:"Not visible in the lighthouse"},0));
  assert.deepEqual(game.read(other),before);
  assert.deepEqual(before.actors,[]);
  const r=run(s);const scene=(operation:"focus"|"resume"|"pause"|"sync",override=false):Intent=>({kind:"scene",scene:"Lighthouse",operation,reason:"Order",override});
  const tick:Intent={kind:"elapsed",scene:"Lighthouse",event:"tide",reason:"One shared interval"};
  r.send(scene("focus"));assert.throws(()=>r.send(tick),/Paused/);assert.throws(()=>r.send(scene("resume")),/override/);
  assert.throws(()=>r.send({kind:"reinforce",actor:2,reason:"Join"}),/Synchronize/);
  r.choose(1,"pass");r.round();assert.equal(r.state.engine.participants.length,1);
  r.send(scene("resume",true));assert.throws(r.round,/Other scene/);r.send(scene("pause"));
  r.send({kind:"end-fight",reason:"Harbor quiet"});r.send(scene("resume"));r.send(tick);
  assert.throws(()=>r.send(tick),/already/);r.send(scene("sync"));assert.throws(()=>r.send(scene("sync")),/synchronized/);
  assert.deepEqual(r.state.continuity.scenes[0].locations,s.waiting[0].locations);
});

test("opposed same-point custody ignores submission order, keeps costs and records one result across recovery",async()=>{
  const lab=await laboratory(new Map([[ref,"gm"],["player1","a"],["player2","b"]]));
  const host=await lab.login(ref,"gm"),a=await lab.login("player1","a"),b=await lab.login("player2","b");
  for(const [first,second,defender,winner] of [[68,57,2,1],[46,66,2,2],[50,50,2,2],[50,50,undefined,undefined]] as const){
    const s=scenario([person(1,8),person(2,8)],[{...work(1,2),claim:"key"},{...work(2,2),claim:"key"}]);
    s.conflicts=[{item:"key",by:1,against:2,defender,check:"Custody",rolls:{attempt:check(first),resistance:check(second)}}];
    if(defender===undefined)delete s.conflicts[0].defender;
    for(const reverse of [false,true]){
      const game=lab.open(s);
      const inputs=[[a,attempt(pick(1,0),0)],[b,attempt(pick(2,1),0)]] as const;
      for(const [token,intent] of reverse?[...inputs].reverse():inputs)await game.submit(token,intent);
      const advance=attempt({kind:"advance"},1);await game.submit(host,advance);
      const replay=lab.open(s,JSON.parse(JSON.stringify(game.save(host))));await replay.submit(host,advance);
      assert.deepEqual(game.review(host),replay.review(host));
      const state=game.review(host);
      assert.deepEqual(state.engine.participants.map(p=>p.currentInitiative),[6,6]);
      assert.equal(state.continuity.outcomes.length,1);assert.equal(state.continuity.outcomes[0].winner,winner);
      assert.equal(state.rolls.length,2);
      if(!winner){
        await assert.rejects(game.submit(a,attempt(pick(1,"hold"),2)),/adjudication/);
        await game.submit(host,attempt({kind:"settle-tie",item:"key",winner:2,reason:"Keeper"},2));
        assert.equal(game.review(host).continuity.outcomes[0].winner,2);
      }
    }
  }
});

test("instant retention competes at completion without a synthetic retrieval cost",()=>{
  const s=scenario([person(1,5),person(2,3)],[{...work(1,2),claim:"pack"}]);
  s.conflicts=[{item:"pack",by:1,against:2,defender:2,instantRetention:true,check:"Possession",rolls:{attempt:check(55),resistance:check(55)}}];
  const r=run(s);r.choose(1,0);r.step();
  assert.equal(r.state.continuity.outcomes[0].winner,2);
  assert.deepEqual(r.state.engine.participants.map(p=>p.currentInitiative),[3,3]);
});

test("duplicate boundary recovery cannot double the current Round and a missing method never spends Initiative",()=>{
  const s=scenario([person(1,9)]);
  const r=run(s);r.choose(1,"pass");r.round();r.send(freeze());
  r.send({kind:"recover",actor:1,point:proportion(2,1,1),reason:"Already granted at start"});
  assert.equal(balance(r.state,1),18);
  assert.throws(()=>r.send({kind:"escape",actor:1,method:"Grappling"}),/No such/);
  assert.equal(balance(r.state,1),18);
});

test("original reload, firearm, skill and movement commitments keep their elapsed portion through suspension",()=>{
  for(const src of [work(1,5),{...work(1,5),label:"Reload"}, {...work(1,5),kind:"travel" as const},
    {...work(1,5),kind:"firearm" as const,roundsPerCadence:1,check:check(66)}]){
    const s=scenario([person(1,8,{ammo:5}),person(2,6)],[src]);
    const r=run(s);r.choose(1,0);r.step();if(src.kind==="firearm")r.step();
    assert.equal(r.state.engine.pendingActions[0].initiativeSpent,2);r.send(freeze());
    r.choose(2,"pass");r.round();r.send(recover(2));
    const span=r.state.engine.pendingActions[0];
    assert.equal(span.initiativeSpent,2);assert.equal(span.remainingInitiativeCost,3);
    assert.equal(span.label,src.label);assert.equal(r.state.actors[0].ammo,src.kind==="firearm"?3:5);
  }
});
