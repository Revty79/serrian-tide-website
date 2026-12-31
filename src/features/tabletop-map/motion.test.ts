import test from "node:test";
import assert from "node:assert/strict";
import { arrive,journey } from "./motion-path";
import { idle,position,reconcile } from "./stride";
import type { Spot } from "./model";
import type { TableToken } from "./sprite-token";
import { storyboard } from "./motion-sheet";
import type { ResolvedSpriteArtwork } from "@/features/appearances/sprite-appearance";

function walk(){
  const a={id:1,owner:"m"}, b={id:2,owner:"friend"};
  const p:Spot={x:0,y:0,map:"scene",seen:{},step:2,owner:a.owner,facing:"east"};
  const room={entry:p.map,locations:{1:p,2:{...p,x:3,owner:b.owner}}};
  const sight=new Set(Array.from({length:16},(_,i)=>i));
  const move=(x:number,y:number)=>arrive(room,p,{x,y},2,4,false,[a,b],()=>sight,100);
  const view=(who=b,pin=2,now=101):TableToken=>({x:p.x,y:p.y,mine:false,facing:p.facing,id:1,name:"M",
    path:journey(p,1,"pilot",pin,4,false,who,sight,()=>true,now)});
  return {p,b,sight,move,view};
}

test("Witness and current personal sight gate both diagonal flanks and every intervening cell",()=>{
  const {sight,move,view}=walk();
  sight.delete(1);
  move(1,1);
  sight.add(1);
  assert.equal(view().path!.length,1);
  move(1,2);move(2,2);
  assert.equal(view().path!.length,3);
  assert.doesNotMatch(JSON.stringify(view()),/witness|owner|friend|seen|trace/);
  assert.equal(view({id:2,owner:"new"}).path!.length,1);
  assert.equal(view(undefined,3).path!.length,1);
  assert.equal(view(undefined,2,4200).path!.length,1);
  sight.delete(9);
  assert.equal(view().path!.length,1);
});

test("Queue turns, stay on each edge, finish exactly, stop on pause or an adjacent placement",()=>{
  const {move,view,sight,p}=walk();
  const g=idle(),first=view();
  move(1,1);
  const one=view();
  reconcile(g,first,one,0,4,false,sight,false);
  assert.deepEqual(position(g,one,150,4,false),{x:.5,y:.5,moving:true,direction:"southeast"});
  move(2,1);
  const two=view();
  reconcile(g,one,two,175,4,false,sight,false);
  assert.deepEqual(position(g,two,450,4,false),{x:1.5,y:1,moving:true,direction:"east"});
  assert.equal(position(g,two,600,4,false).moving,false);
  reconcile(g,first,two,700,4,false,sight,false);
  assert.equal(g.queue.length,2);
  reconcile(g,two,two,710,4,false,sight,true);
  assert.equal(g.queue.length,0);
  delete p.trace;p.x++;p.step++;
  reconcile(g,two,view(),800,4,false,sight,false);
  assert.equal(g.queue.length,0);
});

test("Native five idle, eight walk, 16-step repeats, clip fallback, registration and occlusion",()=>{
  const ref={collectionId:"c",assetId:"body",assetVersion:1,collectionVersion:1};
  const base:ResolvedSpriteArtwork={ref,name:"Body",width:256,height:64,slicing:{columns:8,rows:2,framePixels:32},
    frames:Array.from({length:16},(_,index)=>({index,anchor:[.5,.875]})),
    sprite:{kind:"body",alignment:"a",bodyFamily:"person",locomotion:"walk",visualWidth:1,visualHeight:1,clips:[
      {direction:"south",motion:"idle",milliseconds:185,frames:[0,1,2,3,4]},
      {direction:"south",motion:"move",milliseconds:85,frames:[5,6,7,8,9,10,11,12]},
      {direction:"east",motion:"idle",milliseconds:215,frames:Array.from({length:16},(_,i)=>i%4)}
    ]}};
  const hair:ResolvedSpriteArtwork={...base,ref:{...ref,assetId:"hair"},sprite:{...base.sprite,kind:"layer",component:"hair"}};
  const hat:ResolvedSpriteArtwork={...base,ref:{...ref,assetId:"hat"},sprite:{...base.sprite,kind:"layer",component:"equipment",
    placement:{east:"behind"},equipment:{slot:"head",state:"worn",occludes:["hair"]}}};
  const {sheet,frames}=storyboard([base,hair,hat]);
  assert.equal(sheet.clips.south!.idle.frames.length,5);
  assert.equal(sheet.clips.south!.move.frames.length,8);
  assert.equal(sheet.clips.southeast!.move.milliseconds,85);
  assert.equal(sheet.clips.east!.idle.frames.length,16);
  assert.deepEqual(frames[sheet.clips.east!.idle.frames[0]].map(f=>f.ref.assetId),["hat","body"]);
  assert.ok(frames.every(f=>f.length===2&&f[0].frame===f[1].frame));
  assert.deepEqual(Object.keys(storyboard([base],"south").sheet.clips),["south"]);
});
