import assert from "node:assert/strict";
import test from "node:test";
import {fateAward,fatePolicies,fatePolicy} from "./fate-rules";

test("rolled Fate uses the selected calculation, including zero and odd faces",()=>{
  assert.deepEqual(fatePolicies.map(policy=>fateAward(7,policy)),[7,4,3]);
  assert.deepEqual(fatePolicies.map(policy=>fateAward(1,policy)),[1,1,0]);
  assert.deepEqual(fatePolicies.map(policy=>fateAward(10,policy)),[10,5,5]);
  for(const face of [0,1.1,11,NaN]) assert.throws(()=>fateAward(face,"full"));
  assert.throws(()=>fatePolicy(undefined));
  assert.throws(()=>fatePolicy("range"));
});
