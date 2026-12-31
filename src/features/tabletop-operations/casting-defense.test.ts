import test from "node:test";
import assert from "node:assert/strict";
import {castingDefense} from "./casting-defense";
import {calculateFinalPercentileTarget} from "./percentile-resolution";

test("before Master, any owned Combat Casting can earn a defense, with a choice on failure",()=>{
  assert.equal(castingDefense("Apprentice").canAbandon,true);
  assert.equal(castingDefense("Novice",99).needsCheck,true);
  assert.equal(castingDefense("Novice",99,99).allowed,true);
  assert.equal(castingDefense("Novice",70,71).bonus,0);
  assert.equal(castingDefense("Novice",70,69).canAbandon,true);
  assert.equal(castingDefense("Novice",70,69).allowed,false);
});
test("Master defense continues casting, earning the entire percentage only on success",()=>{
  for(const rank of ["Master","High Master","Grand Master"]){
    assert.equal(castingDefense(rank).allowed,true);
    assert.equal(castingDefense(rank,70,69).allowed,true);
    assert.equal(castingDefense(rank,70,69).bonus,0);
    const {bonus}=castingDefense(rank,70,70);
    assert.equal(100-calculateFinalPercentileTarget(55,[{kind:"bonus",label:"Combat Casting",magnitude:bonus}]),75);
  }
});
