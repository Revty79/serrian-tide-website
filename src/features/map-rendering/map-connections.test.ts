import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { anchorFootprint, connectedMapAt, footprintContains } from "./map-connections";
import { featureAt, featurePointer, finishFeature } from "./map-construction";
import { emptyMap } from "./map-document";
import type { MapDraft } from "./map-edit";
import { mapConstructionSketch } from "./map-geography";

const corners = [{x:5,y:5},{x:80,y:5},{x:80,y:25},{x:30,y:25},{x:30,y:90},{x:5,y:90}];

function region(document=emptyMap(randomUUID(),"regional",100,100),vertices=corners){
  const layer=document.layers[0].id;
  let draft:MapDraft={document,bodies:{}};
  for(const point of vertices)draft=featurePointer(draft,"construct-boundary",layer,[point],{artwork:"starter",frame:0},undefined,1,{closedBoundary:true}).draft;
  assert.equal(mapConstructionSketch.parse(draft.sketch).closed,true);
  return finishFeature(draft);
}

test("a connected region follows drawn corners, closes the last edge and excludes the concave cutout",()=>{
  const {draft,id}=region();
  const footprint=anchorFootprint(draft.document,{kind:"feature",id})!;
  assert.equal(footprint.closed,true);
  assert.deepEqual(footprint.points,corners);
  assert.equal(footprintContains(footprint,{x:24,y:60},13),true);
  assert.equal(footprintContains(footprint,{x:5,y:40},13),true);
  assert.equal(footprintContains(footprint,{x:31,y:26},13),false);
  assert.equal(footprintContains(footprint,{x:72,y:60},13),false);
  assert.equal(featureAt(draft,draft.document.layers[0].id,{x:24,y:60},1)?.id,id);
  assert.equal(featureAt(draft,draft.document.layers[0].id,{x:72,y:60},1),undefined);
  assert.equal(connectedMapAt([{id:"larger",footprint:anchorFootprint(draft.document,{kind:"area",x:0,y:0,width:100,height:100})!},{id,footprint}],{x:24,y:60},1)?.id,id);
});

test("wrapped selections follow the seam while visibility and map privacy still gate the footprint",()=>{
  const document=emptyMap(randomUUID(),"world",100,100);
  document.wrapEastWest=true;
  const {draft,id}=region(document,[{x:90,y:10},{x:8,y:10},{x:8,y:20},{x:96,y:20},{x:96,y:40},{x:90,y:40}]);
  const anchor={kind:"feature",id} as const;
  const footprint=anchorFootprint(draft.document,anchor,true)!;
  assert.equal(footprintContains(footprint,{x:3,y:15},1,100),true);
  assert.equal(footprintContains(footprint,{x:3,y:30},1,100),false);
  draft.document.geography![0].protected=true;
  assert.equal(anchorFootprint(draft.document,anchor,true),null);
  assert.ok(anchorFootprint(draft.document,anchor));
  draft.document.geography![0].protected=false;
  draft.document.layers[0].visible=false;
  assert.equal(anchorFootprint(draft.document,anchor,true),null);
});

test("a point or an open path keeps a forgiving hit area without claiming its whole extent",()=>{
  const document=emptyMap(randomUUID(),"regional",100,100);
  const point=anchorFootprint(document,{kind:"point",x:30,y:40})!;
  assert.equal(footprintContains(point,{x:31,y:42},3),true);
  assert.equal(footprintContains(point,{x:33,y:43},3),false);
  const {draft,id}=region();
  const feature=draft.document.geography![0];
  assert.equal(feature.kind,"boundary");
  if(feature.kind!=="boundary")throw Error("Expected a boundary");
  feature.closed=false;
  const line=anchorFootprint(draft.document,{kind:"feature",id})!;
  assert.equal(footprintContains(line,{x:31,y:40},2),true);
  assert.equal(footprintContains(line,{x:18,y:40},2),false);
});
