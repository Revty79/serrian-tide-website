import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {canSee,needsReview as review,interaction,type Target} from "./model";
import {initial} from "@/features/tabletop-environment/model";
import {perspective} from "@/features/tabletop-environment/sight";
import {doors,playerTarget,reaches,verbs} from "./access";
import type {Spot} from "@/features/tabletop-map/model";
import {terrain} from "@/features/tabletop-map/terrain";
import type {Source} from "@/features/tabletop-map/source";
import {emptyMap,mapChunk} from "@/features/map-rendering/map-document";

const who={id:5,owner:"actor"},map=randomUUID();
const base:Target={id:randomUUID(),name:"Bell",version:1,description:"Detail",visibility:"selected",readers:[who],inspected:[],
  learned:[],type:"door",key:9,control:"default",automatic:false,contents:"Untold",notes:"Private",locked:true,open:false,
  deposit:false,take:false,lots:[],width:1,height:1,where:{map,pin:1,x:4,y:5}};
const at:Spot={map,x:4,y:4,owner:"actor",facing:"south",step:0,seen:{}};
function area(target=base,wall=false){
  const layer=randomUUID(),document=emptyMap(layer,"tactical",32,24);
  const chunk=mapChunk.parse({version:1,runs:[[164,1,{artwork:'starter',frame:1}]],mechanics:{[4+32*5]:{door:"closed",passability:"blocked"},...(wall?{[4+32*5]:{wall:true}}:{})}});
  document.chunks[layer+":0:0"]="test";
  const source={document,bodies:{test:chunk},hidden:new Set<string>()} as unknown as Source;
  return terrain(source,{floor:"open",sight:8},doors({targets:[target],requests:[]},map,32));
}
test("A mapped door changes sight and movement, preserving unrelated obstructions",()=>{
  const opened={...base,locked:false,open:true};
  assert.equal(area().cell(base.where!).clear,false);
  assert.equal(area().visible(at).has(4+32*6),false);
  assert.equal(area(opened).cell(base.where!).clear,true);
  assert.equal(area(opened).visible(at).has(4+32*6),true);
  assert.equal(area(opened,true).cell(base.where!).clear,false);
});
test("Check the occupied footprint, same cell, adjacent diagonal, corners, ownership and level",()=>{
  const place=(x:number,y:number,width=1)=>({...base,type:"sign" as const,where:{x,y,map,pin:1},width});
  assert.ok(reaches(place(4,4),who,at,area()));
  assert.ok(reaches(place(5,3),who,at,area()));
  assert.ok(!reaches(place(5,5),who,at,area()));
  assert.ok(!reaches(place(1,3),who,at,area()));
  assert.ok(reaches(place(1,3,3),who,at,area()));
  assert.ok(!reaches(place(1,3,3),who,{...at,map:randomUUID()},area()));
  assert.ok(!reaches(place(1,3,3),who,{...at,owner:"former"},area()));
});
test("Private objects, hidden notes, keys and undiscovered contents never cross the Player projection",()=>{
  assert.ok(!canSee(base,{...who,owner:"new"}));
  assert.ok(!canSee({...base,visibility:"private"},who));
  assert.ok(!canSee({...base,visibility:"discoverable",readers:[]},who));
  assert.doesNotMatch(JSON.stringify(playerTarget(base,who,true,false)),/Private|Untold|Detail|actor|key|Unlock/);
  assert.deepEqual(verbs(base,true),["Examine","Unlock"]);
  assert.ok(review(base,"review"));assert.ok(!review({...base,control:"automatic"},"review"));
});
test("Refuse supplied outcomes, gate bypasses, unbounded dimensions and invalid quantities",()=>{
  const action={op:"act",action:"Enter",id:base.id,version:1,step:1,pin:1};
  assert.ok(interaction.safeParse(action).success);
  for(const fields of [{amount:0},{amount:1.5},{approved:true},{recipient:123},{price:0},{key:99},{step:-1}])
    assert.ok(!interaction.safeParse({...action,...fields}).success);
  assert.ok(!interaction.safeParse({op:"configure",...base,width:13}).success);
});

test("carried light, darkness and personal sight respect actual doors and walls",()=>{
  const state=initial(),room={entry:map,locations:{[who.id]:at}};
  state.dark=true;
  const lamp={id:randomUUID(),version:1,carrier:who,on:true,label:"Beam",source:"Magical light" as const,range:3,reason:"Test"};
  const opened={...base,locked:false,open:true};
  const see=(t=opened)=>perspective(area(t),room,who,[who],state);
  const target=4+32*6;
  assert.equal(see().direct.has(target),false);
  state.lamps=[lamp];
  assert.equal(see().direct.has(target),true);
  assert.equal(see(base).direct.has(target),false);
  state.lamps.push({...lamp,id:randomUUID(),source:"Darkness",carrier:undefined,at:{x:4,y:6},range:1});
  assert.equal(see().direct.has(target),false);
  state.senses={[who.id]:{owner:who.owner,range:4,night:2,reason:"Personal"}};
  assert.equal(see().direct.has(target),true);
  assert.equal(see(base).direct.has(target),false);
  assert.equal(see().dim.includes(target),true);
  state.senses[who.id].owner="prior";
  assert.equal(see().direct.has(target),false);
});
