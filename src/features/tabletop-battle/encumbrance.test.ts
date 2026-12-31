import test from "node:test";
import assert from "node:assert/strict";
import {movementPercent} from "./encumbrance";
test("excess load reduces Movement, leaves partial increments open and never goes negative",()=>{
  assert.deepEqual([0,100,105,110,120,130,140,150,160].map(load=>movementPercent(load,100)),[100,100,null,80,60,40,20,0,0]);
  assert.equal(movementPercent(0.1+0.12,0.2),80);
  assert.equal(movementPercent(10,0),0);
});
