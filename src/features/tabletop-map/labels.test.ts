import assert from "node:assert/strict";
import test from "node:test";
import {namePositions} from "./labels";

test("a party standing on three sides of the guard leaves the center of every token clear",()=>{
  const tokens=[{x:4,y:3,name:"Rowan"},{x:5,y:3,name:"Second Voyager"},{x:4,y:4,name:"Wayfarer 3"},
    {x:3,y:3,name:"Wayfarer 4"},{x:4,y:2,name:"Veiled lookout"}];
  const cell=42;
  for(const party of [tokens,[...tokens].reverse()]){
    const positions=namePositions(party,cell);
    for(const [i,{left,top}] of positions.entries()){
      const t=party[i];
      for(const p of party)assert.ok(Math.abs((t.x-p.x)*cell+left)>=Math.min(48,8+4*t.name.length)
        ||Math.abs((t.y-p.y)*cell+top)>=11,t.name+" covered "+p.name);
    }
  }
});
