import assert from "node:assert/strict";
import {test} from "node:test";
import {entries} from "./timeline";
import type {Log} from "./records";

test("history keeps private adjudication, other rolls and raw details out of the Player receipt",()=>{
  const events:Log[]=[{round:1,point:7,by:"Captain",at:"2026-12-30T00:00:00Z",events:[
    {summary:"Hold",actors:[1],evidence:{cost:0,before:7,after:7,review:{target:-1},rolls:[{label:"Other",result:91}]}},
    {summary:"Ruling",actors:[1],private:true,evidence:{reason:"Secret"}},
    {summary:"Two people",actors:[1,-1]},
    {summary:"Only the opponent",actors:[-1]},
    {summary:"Table",actors:[]}
  ]}];
  const actors=[{id:1,name:"Rowan"},{id:-1,name:"Concealed foe"}];
  const personal=entries(events,actors,1);
  assert.equal(personal.length,1);
  assert.deepEqual(personal[0].lines,["Initiative 7 → 7","Cost · 0 Initiative"]);
  assert.doesNotMatch(JSON.stringify(personal),/Secret|Concealed|Other|91|Captain|review/);
  const all=entries(events,actors);
  assert.equal(all.length,5);
  assert.ok(all[0].lines.includes("Target · Concealed foe"));
  assert.ok(all[0].lines.includes("Other · 91"));
  assert.ok(all[1].restricted);
});
