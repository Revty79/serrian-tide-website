import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {emptyMap,mapChunk,mapDocument,mapReader} from "./map-document";
import {draftTile,paintMap,mapHash,type MapDraft} from "./map-edit";
import {editFeature,featurePointer,finishFeature,floorPlanPointer,moveTerrainOutlinePoint,terrainOutlinePointAt} from "./map-construction";
import {portableConstruction} from "./map-construction-library";
import {changeLayer,resizeMap} from "./map-operations";
import {featurePoints} from "./map-geography";
import {verifyDeviceMapDraft,mapDeviceKey} from "./map-draft-storage";
import {wrappedMapAreas} from "./map-wrap";
const grass={artwork:"starter",frame:0},water={artwork:"starter",frame:4},sand={artwork:"starter",frame:2};
function world(){const document=emptyMap(randomUUID(),"world",4096,2048);document.constructionVersion=2;document.layers[0].background=water;return{document,bodies:{}} satisfies MapDraft;}
function outline(draft:MapDraft,points:{x:number;y:number}[]){let next=draft;for(const point of points)next=featurePointer(next,"construct-terrain",draft.document.layers[0].id,[point],grass,undefined,1).draft;return finishFeature(next);}

test("extensive editable terrain remains implicit beside sparse paint and explicit erase/reset overlays",async()=>{
 const base=world(),layer=base.document.layers[0].id,feature=outline(base,[{x:10,y:10},{x:3000,y:10},{x:3000,y:1800},{x:10,y:1800}]);
 assert.equal(Object.keys(feature.draft.document.chunks).length,0);assert.equal(draftTile(feature.draft,layer,2999,1799)?.frame,0);assert.equal(draftTile(feature.draft,layer,3001,1801)?.frame,4);
 const painted=await paintMap(feature.draft,layer,"brush",[{x:16,y:16}],sand),hash=Object.values(painted.document.chunks)[0];assert.equal(painted.bodies[hash].version,2);assert.deepEqual(painted.bodies[hash].mask,[[528,1]]);
 const reshaped=editFeature(painted,feature.id,f=>"tile"in f?{...f,tile:{artwork:"starter",frame:11}}:f);
 assert.equal(draftTile(reshaped,layer,16,16)?.frame,2);assert.equal(draftTile(reshaped,layer,17,16)?.frame,11);assert.equal(draftTile(painted,layer,17,16)?.frame,0);
 const erased=await paintMap(reshaped,layer,"erase",[{x:17,y:16}],sand);assert.equal(draftTile(erased,layer,17,16),null);assert.equal(draftTile(erased,layer,18,16)?.frame,11);
 const reset=await paintMap(erased,layer,"reset",[{x:16,y:16},{x:17,y:16}],sand);assert.equal(Object.keys(reset.document.chunks).length,0);assert.equal(draftTile(reset,layer,17,16)?.frame,11);
 const reader=mapReader(erased.document,erased.bodies,"1",()=>"");assert.equal(reader.tileAt(layer,17,16),null);assert.equal(reader.tileAt(layer,18,16)?.frame,11);
});
test("old v1 bodies and no-op identities remain exact; changed small edge chunks acquire bounded masks",async()=>{
 const document=emptyMap(randomUUID(),"local",17,9),layer=document.layers[0].id;let draft=await paintMap({document,bodies:{}},layer,"brush",[{x:16,y:8}],sand);const hash=Object.values(draft.document.chunks)[0],old=JSON.stringify(draft.bodies[hash]);draft={...draft,document:{...draft.document,constructionVersion:2}};
 const noop=await paintMap(draft,layer,"brush",[{x:16,y:8}],sand);assert.equal(Object.values(noop.document.chunks)[0],hash);assert.equal(JSON.stringify(noop.bodies[hash]),old);
 const changed=await paintMap(draft,layer,"brush",[{x:15,y:8}],grass),body=changed.bodies[Object.values(changed.document.chunks)[0]];mapChunk.parse(body);for(const[start,count]of body.mask!)for(let n=start;n<start+count;n++)assert(n%32<17&&Math.floor(n/32)<9);assert.equal(await mapHash(draft.bodies[hash]),hash);
});
test("wrapped terrain and short brush strokes cross the seam without painting across a whole world",async()=>{
 const base=world();base.document.wrapEastWest=true;const layer=base.document.layers[0].id,land=outline(base,[{x:4090,y:20},{x:6,y:20},{x:6,y:80},{x:4090,y:80}]).draft;
 assert.equal(draftTile(land,layer,2,40)?.frame,0);assert.equal(draftTile(land,layer,4094,40)?.frame,0);assert.equal(draftTile(land,layer,2000,40)?.frame,4);
 const stroke=await paintMap(land,layer,"line",[{x:4094,y:40},{x:2,y:40}],sand);assert.equal(Object.keys(stroke.document.chunks).length,2);assert.equal(draftTile(stroke,layer,0,40)?.frame,2);assert.equal(draftTile(stroke,layer,2000,40)?.frame,4);
 assert.deepEqual(wrappedMapAreas(4096,{x0:4093,y0:39,x1:4099,y1:41}),[{x0:4093,y0:39,x1:4095,y1:41},{x0:0,y0:39,x1:3,y1:41}]);
 assert.deepEqual(wrappedMapAreas(4096,{x0:-3,y0:39,x1:3,y1:41}),[{x0:4093,y0:39,x1:4095,y1:41},{x0:0,y0:39,x1:3,y1:41}]);
 const fractional=wrappedMapAreas(4096,{x0:.75,y0:0,x1:32.25,y1:32});assert.equal(fractional[0].x1,32.25);

 let draft: MapDraft = base;
 for (const point of [{x:4090,y:20},{x:6,y:20},{x:6,y:80},{x:4090,y:80}]) draft=featurePointer(draft,"construct-terrain",layer,[point],grass,undefined,1).draft;
 const sketch=draft.sketch!;
 assert.equal(terrainOutlinePointAt(sketch,{x:6,y:20},1,4096),1);
 assert.equal(terrainOutlinePointAt(sketch,{x:2000,y:20},1,4096),undefined);
 const moved=moveTerrainOutlinePoint(sketch,1,{x:4095,y:25},draft.document);
 assert.deepEqual(moved.points[1],{x:4095,y:25});
 assert.deepEqual(sketch.points[1],{x:4102,y:20});
 assert.equal(moveTerrainOutlinePoint(sketch,1,{x:4090,y:20},draft.document),sketch);
 assert.equal(moveTerrainOutlinePoint(sketch,1,{x:10,y:-1},draft.document),sketch);
 const filled=finishFeature({...draft,sketch:moved}).draft;
 assert.equal(draftTile(filled,layer,4094,40)?.frame,grass.frame);
 assert.equal(draftTile(filled,layer,2000,40)?.frame,water.frame);
});
test("outlines recover independently, reject degenerate completion, and retain exact points after failed moves",async()=>{
 const base=world(),layer=base.document.layers[0].id,unfinished=featurePointer(base,"construct-terrain",layer,[{x:12,y:12}],sand,undefined,1).draft;assert.throws(()=>finishFeature(unfinished));
 const scope={actorId:"owner",worldId:randomUUID(),contextId:"original",mapId:randomUUID()},id=randomUUID(),packet={version:1 as const,id,key:mapDeviceKey(scope,id),scope,savedAt:Date.now(),baseRevision:1,name:"World",description:"",geographyId:null,protected:false,draft:unfinished,request:null};const restored=await verifyDeviceMapDraft(packet,scope);assert.deepEqual(restored.draft.sketch,unfinished.sketch);
 const land=outline(base,[{x:10,y:10},{x:100,y:10},{x:80,y:100}]),before=JSON.stringify(land.draft);assert.throws(()=>featurePointer(land.draft,"move-feature",layer,[{x:50,y:50},{x:1,y:1}],grass,land.id,1));assert.equal(JSON.stringify(land.draft),before);
 const duplicate=changeLayer(land.draft,layer,"duplicate","Second");assert.equal(duplicate.document.geography?.length,2);assert.notEqual(duplicate.document.geography![0].id,duplicate.document.geography![1].id);
 const resized=await resizeMap(land.draft,8192,4096,"south-east");assert.equal(featurePoints(resized.document.geography![0])[0].x,4106);mapDocument.parse(resized.document);
});

test("floor plans retain snapped paths and paint rooms, walls, and wide openings without tile bodies",async()=>{
 const layer=randomUUID(),document=emptyMap(layer,"interior",64,48);
 const base:MapDraft={document,bodies:{}};
 const wallDraft=floorPlanPointer(base,"wall",layer,{x:5,y:10},{x:20,y:10},sand,7).draft;
 assert.equal(wallDraft.sketch?.width,1);
 const wall=finishFeature(wallDraft);
 const gap=floorPlanPointer(wall.draft,"opening",layer,{x:8,y:10},{x:11,y:11},grass,1);
 const firstCorner=floorPlanPointer(gap.draft,"room",layer,{x:5,y:5},{x:5,y:5},water,3).draft;
 const scope={actorId:"owner",worldId:randomUUID(),contextId:"original",mapId:randomUUID()},id=randomUUID();
 const restored=await verifyDeviceMapDraft({version:1,id,key:mapDeviceKey(scope,id),scope,savedAt:Date.now(),baseRevision:1,name:"Interior",description:"",geographyId:null,protected:false,draft:firstCorner,request:null},scope);
 assert.deepEqual(restored.draft.sketch,firstCorner.sketch);
 assert.throws(()=>finishFeature(restored.draft),/opposite corner/);
 const room=floorPlanPointer(restored.draft,"room",layer,{x:15,y:15},{x:15,y:15},sand,3);
 assert.equal(room.draft.sketch,undefined);
 assert.deepEqual(room.draft.document.geography!.map(feature=>feature.floorPlan?.role),["room","wall","opening"]);
 assert.equal(draftTile(room.draft,layer,6,6)?.frame,water.frame);
 assert.equal(draftTile(room.draft,layer,6,10)?.frame,sand.frame);
 assert.equal(draftTile(room.draft,layer,10,10)?.frame,grass.frame);
 assert.equal(draftTile(room.draft,layer,10,11)?.frame,water.frame);
 assert.deepEqual(room.draft.document.chunks,{});
 assert.equal(floorPlanPointer(room.draft,"room",layer,{x:15,y:15},{x:18,y:17},grass,1).overlaps,1);
 assert.equal(floorPlanPointer(room.draft,"room",layer,{x:16,y:15},{x:18,y:17},grass,1).overlaps,0);
 assert.throws(()=>floorPlanPointer(room.draft,"room",layer,{x:-1,y:0},{x:3,y:3},grass,1),/inside the map/);
 const corridor=finishFeature(floorPlanPointer(room.draft,"corridor",layer,{x:16,y:16},{x:24,y:19},grass,2).draft);
 const path=corridor.draft.document.geography!.find(feature=>feature.id===corridor.id)!;
 assert.deepEqual(featurePoints(path),[{x:16,y:16},{x:24,y:16},{x:24,y:19}]);
 assert.throws(()=>mapDocument.parse({...room.draft.document,family:"world"}),/Floor plans require/);
 const annotated=editFeature(corridor.draft,room.id!,f=>({...f,floorPlan:{role:"room",description:"Public room description",refereeNotes:"Private witness"}}));
 const transferable=portableConstruction(annotated.document,annotated.bodies,"kit");
 assert.ok(JSON.stringify(transferable).includes("Public room description"));
 assert.ok(!JSON.stringify(transferable).includes("Private witness"));
 assert.ok(JSON.stringify(annotated).includes("Private witness"));
});
