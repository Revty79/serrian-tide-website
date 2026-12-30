import test from "node:test";
import assert from "node:assert/strict";
import {createHumanoidRaceAnatomy} from "@/features/races/race-anatomy";
import {emptyRaceNaturalAttack} from "@/features/races/race-natural-attacks";
import {raceAttackAnatomyIssue} from "@/features/tabletop-operations/race-natural-attack-runtime";
import {unarmed} from "./unarmed";

test("humanoid unarmed attacks have the four limb choices, section 35 costs, no invented skill or reach",()=>{
  const choices=unarmed(null,[]);
  assert.deepEqual(choices.map(a=>[a.attackName,a.authoring.initiativeCost,a.damage]),[
    ["Punch · left",2,"2"],["Punch · right",2,"2"],["Kick · left",3,"3"],["Kick · right",3,"3"]
  ]);
  for(const attack of choices){
    assert.equal(attack.damageType,"Blunt");
    assert.equal(attack.skillId,null);
    assert.equal(attack.authoring.range.reach,null);
    assert.equal(attack.anatomy.hpPoolIds.length,1);
    assert.ok(raceAttackAnatomyIssue(attack,null,attack.anatomy.hpPoolIds));
    assert.equal(raceAttackAnatomyIssue(attack,null,[]),null);
  }
});

test("an authored Fist suppresses default punches and a different body does not gain the baseline",()=>{
  const fist={...emptyRaceNaturalAttack("one"),attackName:"Fist",damage:"9"};
  const body=createHumanoidRaceAnatomy();
  assert.deepEqual(unarmed(body,[fist]).map(a=>a.attackName),["Kick · left","Kick · right"]);
  assert.equal(fist.damage,"9");
  body.hitLocations=body.hitLocations.filter(h=>h.hpPoolCanonicalId!=="rightArm");
  assert.deepEqual(unarmed(body,[]),[]);
});
