import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { floorBelowWalls, floorPlanPointer, finishFeature } from "./map-construction";
import { emptyMap, mapReader } from "./map-document";
import type { MapDraft } from "./map-edit";
import { floorPlanWallArtwork, floorPlanWallPixels } from "./floor-plan-walls";

const tile=(frame:number)=>({artwork:"starter",frame});

test("room flooring, the connected perimeter, and an anchored window share a renderable plan",()=>{
 const layer=randomUUID(),document=emptyMap(layer,"interior",32,32);
 let draft:MapDraft={document,bodies:{}};
 draft=floorPlanPointer(draft,"room",layer,{x:5,y:5},{x:15,y:15},tile(13),1).draft;
 draft=floorPlanPointer(draft,"wall",layer,{x:5,y:5},{x:15,y:5},tile(36),1).draft;
 draft=floorPlanPointer(draft,"wall",layer,{x:15,y:5},{x:15,y:15},tile(36),1).draft;
 draft=floorPlanPointer(draft,"wall",layer,{x:15,y:15},{x:5,y:15},tile(36),1).draft;
 draft=floorPlanPointer(draft,"wall",layer,{x:5,y:15},{x:5,y:5},tile(36),1).draft;
 draft=finishFeature(draft).draft;
 const perimeter=draft.document.geography!.find(feature=>feature.floorPlan?.role==="wall")!;
 const foundation=floorBelowWalls(draft,perimeter,tile(15));
 assert.equal(foundation.draft.document.geography![0].id,foundation.id);
 assert.equal(foundation.draft.document.geography![1].id,draft.document.geography![0].id);
 const added=floorPlanPointer(draft,"window",layer,{x:14,y:8},{x:14,y:8},tile(44),1);
 const window=added.draft.document.geography?.find(f=>f.id===added.id);
 assert.equal(window?.kind,"terrain");
 if(window?.kind!=="terrain")throw Error("Expected a window area");
 assert.deepEqual(window.points[0],{x:15,y:8});
 draft=floorPlanPointer(added.draft,"stairs",layer,{x:10,y:10},{x:10,y:10},tile(46),1).draft;
 let reader=mapReader(draft.document,draft.bodies,"test",()=>"");
 assert.deepEqual(reader.tileAt(layer,15,5),{artwork:floorPlanWallArtwork.id,frame:12});
 assert.deepEqual(reader.tileAt(layer,15,7),{artwork:floorPlanWallArtwork.id,frame:5});
 assert.deepEqual(reader.tileAt(layer,15,8),{artwork:floorPlanWallArtwork.id,frame:34,turn:1});
 assert.deepEqual(reader.planUnderlayAt?.(layer,10,10),tile(13));
 assert.deepEqual(reader.tileAt(layer,10,10),tile(46));
 const wide=[...reader.planConnectedCells!(layer,{x0:0,y0:0,x1:32,y1:32})];
 assert.equal(wide.some(cell=>cell.x===15&&cell.y===8),false);
 assert.equal(wide.some(cell=>cell.x===15&&cell.y===7&&cell.tile.frame===5),true);
 draft.document.geography!.find(f=>f.id===added.id)!.visible=false;
 reader=mapReader(draft.document,draft.bodies,"projected",()=>"");
 assert.deepEqual(reader.tileAt(layer,15,8),{artwork:floorPlanWallArtwork.id,frame:5});
});

test("wall, window and door pixels meet at matching edges",()=>{
 const {width,pixels}=floorPlanWallPixels();
 function alpha(frame:number,x:number,y:number){
  return pixels[(((frame>>3)*32+y)*width+(frame%8)*32+x)*4+3];
 }
 for(let y=0;y<32;y++){
  assert.equal(alpha(10,31,y),alpha(34,0,y));
  assert.equal(alpha(33,31,y),alpha(10,0,y));
 }
 assert.equal(alpha(33,16,15),0);
 assert.equal(alpha(34,16,15),255);
});

test("floor follows separately drawn walls and refuses gaps, branches and hidden sections", () => {
 const layer=randomUUID();
 let draft:MapDraft={document:emptyMap(layer,"interior",32,32),bodies:{}};
 function addWall(start: { x:number; y:number }, end: { x:number; y:number }) {
  draft=finishFeature(floorPlanPointer(draft,"wall",layer,start,end,tile(36),1).draft).draft;
 }
 addWall({x:4,y:4},{x:18,y:4});
 addWall({x:18,y:16},{x:18,y:4});
 addWall({x:18,y:16},{x:4,y:16});
 const first=()=>draft.document.geography![0];
 assert.throws(()=>floorBelowWalls(draft,first(),tile(13)),/one closed outline/);
 addWall({x:4,y:4},{x:4,y:16});
 const original=structuredClone(draft.document.geography!);
 const result=floorBelowWalls(draft,first(),tile(13));
 const [floor,...walls]=result.draft.document.geography!;
 assert.deepEqual(walls,original);
 assert.equal(floor.kind,"terrain");
 assert.deepEqual(floor.points,[{x:4.5,y:4.5},{x:18.5,y:4.5},{x:18.5,y:16.5},{x:4.5,y:16.5}]);
 const reader=mapReader(result.draft.document,result.draft.bodies,"room",()=>"");
 assert.deepEqual(reader.tileAt(layer,10,10),tile(13));
 assert.equal(reader.tileAt(layer,20,10),null);
 draft.document.geography!.at(-1)!.protected=true;
 assert.throws(()=>floorBelowWalls(draft,first(),tile(13)),/one closed outline/);
 draft.document.geography!.at(-1)!.protected=false;
 addWall({x:18,y:4},{x:18,y:0});
 assert.throws(()=>floorBelowWalls(draft,first(),tile(13)),/one closed outline/);
});
