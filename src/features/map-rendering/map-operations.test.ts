import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {emptyMap} from "./map-document";
import {draftTile,mapMutation,paintMap,type MapDraft} from "./map-edit";
import {changeLayer,copySelection,clearSelection,MapUndo,pasteSelection,resizeMap,resizePlan,selectCells,transformClipboard} from "./map-operations";

test("independent layer duplicate, ordering, locks and undo retain immutable source bodies",async()=>{
 const id=randomUUID(),empty:MapDraft={document:emptyMap(id),bodies:{}},painted=await paintMap(empty,id,"brush",[{x:2,y:3}],{artwork:"starter",frame:2}),history=new MapUndo();history.push("stroke",empty);
 const copied=changeLayer(painted,id,"duplicate","Second ground");assert.equal(copied.document.layers.length,2);assert.equal(new Set(Object.values(copied.document.chunks)).size,1);assert.equal(painted.document.layers.length,1);
 const locked=changeLayer(copied,copied.document.layers[1].id,"lock");assert.throws(()=>changeLayer(locked,locked.document.layers[1].id,"remove"),/Unlock/);
 const ordered=changeLayer(copied,id,"up");assert.equal(ordered.document.layers[1].id,id);assert.deepEqual(history.undo(painted),empty);assert.deepEqual(history.redo(empty),painted);
 const added=changeLayer(copied,id,"add","Details");
 const initialOrder=added.document.layers.map(layer=>layer.id);
 const details=initialOrder[1];
 const first=changeLayer(added,details,"top");
 assert.deepEqual(first.document.layers.map(layer=>layer.id),[initialOrder[0],initialOrder[2],details]);
 const last=changeLayer(first,details,"bottom");
 assert.deepEqual(last.document.layers.map(layer=>layer.id),[details,initialOrder[0],initialOrder[2]]);
 assert.deepEqual(last.document.chunks,added.document.chunks);
 assert.deepEqual(last.bodies,added.bodies);
 for(let n=0;n<130;n++)history.push("bounded",empty);assert.equal(history.past.length,100);
});
test("single/additive, rectangle and polygon selection copy/cut/paste/rotate/mirror are bounded and exact",async()=>{
 const layer=randomUUID(),base:MapDraft={document:emptyMap(layer),bodies:{}},painted=await paintMap(base,layer,"rectangle",[{x:2,y:3},{x:4,y:5}],{artwork:"starter",frame:1});
 const selection=selectCells(painted.document,layer,[{x:2,y:3},{x:4,y:5}],"rectangle");assert.equal(selection.cells.length,9);assert.equal(selectCells(painted.document,layer,[{x:6,y:6}],"single",selection).cells.length,10);
 assert.equal(selectCells(painted.document,layer,[{x:0,y:0},{x:2,y:0},{x:2,y:2},{x:0,y:2}],"polygon").cells.length,4);
 const clip=transformClipboard(transformClipboard(copySelection(painted,selection),"rotate"),"mirrorX"),cut=await clearSelection(painted,selection),pasted=await pasteSelection(cut,layer,clip,{x:10,y:11});assert.equal(draftTile(cut,layer,2,3),null);assert.equal(draftTile(painted,layer,2,3)?.frame,1);assert.equal(draftTile(pasted,layer,10,11)?.frame,1);
 await assert.rejects(pasteSelection(base,layer,clip,{x:63,y:63}),/complete pasted/);
});
test("resize anchors move exact visual/mechanical content and objects, report cropping, and preserve calibration",async()=>{
 const layer=randomUUID(),base:MapDraft={document:emptyMap(layer,"tactical",16,16),bodies:{}},mutation=mapMutation(base);mutation.set(layer,2,3,{artwork:"starter",frame:4});mutation.metadata(layer,2,3,{elevation:12,classification:"water edge"});const draft=await mutation.finish();
 const larger=await resizeMap(draft,20,20,"center-center");assert.equal(draftTile(larger,layer,4,5)?.frame,4);assert.equal(Object.values(larger.bodies)[0].mechanics["164"].elevation,12);assert.deepEqual(larger.document.calibration,{unit:"ft",x:3,y:3});assert.equal(draftTile(draft,layer,2,3)?.frame,4);
 const plan=resizePlan(draft,1,1,"north-west");assert.equal(plan.croppedTiles,1);assert.equal(plan.croppedMetadata,1);const cropped=await resizeMap(draft,1,1,"north-west");assert.deepEqual(cropped.document.chunks,{});
 assert.throws(()=>resizePlan(changeLayer(draft,layer,"lock"),1,1,"north-west"),/Unlock/);
});
