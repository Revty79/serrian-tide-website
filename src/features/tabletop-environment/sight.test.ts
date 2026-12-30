import {test} from "node:test";
import assert from "node:assert/strict";
import type {Terrain} from "@/features/tabletop-map/terrain";
import type {Room} from "@/features/tabletop-map/model";
import {initial,updateRules} from "./model";
import {perspective,sight,restriction} from "./sight";

const a={id:1,owner:"one"},b={id:2,owner:"two"};
const room:Room={entry:"bank",locations:{
  1:{x:1,y:0,map:"bank",step:2,facing:"south",seen:{},owner:"one"},
  2:{x:3,y:0,map:"bank",step:2,facing:"south",seen:{},owner:"two"}}};
const area:Terrain={width:9,height:4,inside:p=>p.x>=0&&p.x<9&&p.y>=0&&p.y<4,
  wrap:x=>x,cell:()=>({clear:true,opaque:false,barrier:false}),visible:p=>new Set([p.x,p.x+1])};

test("sharing reports known ground without a personal target and respects ownership",()=>{
  const state=initial();
  state.fog.share=true;
  const view=perspective(area,room,a,[a,b],state);
  assert.deepEqual([...view.direct],[1,2]);
  assert.deepEqual([...view.shown],[1,2,3,4]);
  assert.deepEqual([...perspective(area,room,a,[a,{...b,owner:"changed"}],state).shown],[1,2]);
  state.personal[1]={owner:a.owner,areas:[{x:3,y:0,end:{x:3,y:0},show:false}]};
  assert.deepEqual([...perspective(area,room,a,[a,b],state).shown],[1,2,4]);
});
test("manual reveal does not see through a wall, and clearing one region retains the rest",()=>{
  const state=initial();state.fog.mode="manual";
  const origin=room.locations[1];
  const one=sight(area,origin,a,state);
  assert.deepEqual([...one.shown],[1]);
  state.areas=updateRules([],{op:"area",action:"show",from:{x:4,y:3},to:{x:0,y:0}});
  state.areas=updateRules(state.areas,{op:"area",action:"clear",from:{x:3,y:2},to:{x:1,y:1}});
  for(let y=0;y<4;y++)for(let x=0;x<=4;x++)assert.equal(restriction(state.areas,{x,y}),x&&x<4&&y&&y<3?undefined:true);
  const v=sight(area,origin,a,state);
  assert.ok(v.shown.has(4));
  assert.deepEqual([...v.direct],[1,2]);
});

test("a private room is absent even from a shared manual reveal until individually discovered",()=>{
  const state=initial();
  state.fog.share=true;
  state.areas=[{x:2,y:0,end:{x:4,y:0},show:true}];
  state.veils=[{id:"hall",from:{x:2,y:0},to:{x:2,y:0},allowed:[b]}];
  assert.ok(!perspective(area,room,a,[a,b],state).shown.has(2));
  assert.ok(perspective(area,room,b,[a,b],state).shown.has(2));
  state.veils[0].allowed.push(a);
  assert.ok(perspective(area,room,a,[a,b],state).direct.has(2));
});
