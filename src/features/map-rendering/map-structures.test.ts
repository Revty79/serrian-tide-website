import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {emptyMap,mapDocument,type MapObject} from "./map-document";
import {structureBounds,snapStructure,structurePlacement,alignStructure,duplicateStructure} from "./map-structures";
import {resizePlan,resizeMap} from "./map-operations";
const layer=randomUUID();
function structure():MapObject{return{id:randomUUID(),layer,tile:{artwork:"starter",frame:32},x:30,y:30,width:3,height:5,anchorX:.2,anchorY:.75,turn:1,mirrorX:false,mirrorY:false,mechanics:{},placementVersion:2,structure:{name:"Workshop",classification:"Building",protected:false,townId:null,placeId:null,shopId:null,geographyId:null,interior:null}};}
test("snapping uses the rotated complete footprint and preserves physical calibration independently of artwork",()=>{
 const original=structure(),snapped=snapStructure(original,2),b=structureBounds(snapped);for(const n of [b.x0,b.y0])assert.equal(n%2,0);assert.equal(b.x1-b.x0,5);assert.equal(b.y1-b.y0,3);assert.equal(original.x,30);assert.equal(original.anchorX,.2);
 const document=emptyMap(layer,"tactical");document.structuresVersion=1;document.objects=[snapped];mapDocument.parse(document);assert.deepEqual(document.calibration,{unit:"ft",x:3,y:3});const art=structuredClone(document);art.artwork[0].framePixels=32;assert.deepEqual(structureBounds(art.objects[0]),b);
});
test("alignment and overlap checks use real anchor/quarter-turn geometry and leave the previous draft intact",()=>{
 const first=structure(),second={...structure(),x:40,y:40,turn:0},document={...emptyMap(layer),structuresVersion:1 as const,objects:[first,second]};const aligned=alignStructure(second,first,"left");assert.equal(structureBounds(aligned).x0,structureBounds(first).x0);assert.equal(second.x,40);assert.equal(structurePlacement(document,{...second,x:first.x,y:first.y}).overlaps.length,1);assert.equal(structurePlacement(document,{...second,x:0,y:0}).outside,true);
 const before=JSON.stringify(document);assert.throws(()=>mapDocument.parse({...document,objects:[first,{...second,x:0,y:0}]}),/complete structure footprint/);assert.equal(JSON.stringify(document),before);
});
test("duplication allocates independent structure and planned-interior identities without duplicating World records",()=>{
 const original=structure();original.structure!.townId=randomUUID();original.structure!.placeId=randomUUID();original.structure!.shopId=randomUUID();original.structure!.geographyId=randomUUID();original.structure!.interior={id:randomUUID(),name:"Workshop interior"};const before=JSON.stringify(original),copy=duplicateStructure(original);assert.notEqual(copy.id,original.id);assert.notEqual(copy.structure!.interior!.id,original.structure!.interior.id);assert.equal(copy.structure!.name,"Workshop copy");for(const field of ["townId","placeId","shopId","geographyId"]as const)assert.equal(copy.structure![field],null);assert.deepEqual(copy.tile,original.tile);assert.equal(JSON.stringify(original),before);
});
test("fractional structure anchors are explicit while old decorative geometry retains its original protocol",()=>{
 const object=structure(),document=emptyMap(layer);object.x=30.5;assert.throws(()=>mapDocument.parse({...document,objects:[object]}),/reviewed map format/);const valid=mapDocument.parse({...document,structuresVersion:1,objects:[object]});assert.equal(valid.objects[0].x,30.5);const visual=structuredClone(object);delete visual.structure;assert.equal(mapDocument.parse({...document,structuresVersion:1,objects:[visual]}).objects[0].x,30.5);delete visual.placementVersion;assert.throws(()=>mapDocument.parse({...document,objects:[visual]}),/integer cell positions/);
});
test("resize reviews and removes a complete structure whose footprint crosses a cropped edge",async()=>{
 const object={...structure(),x:60,y:30,width:6,height:4,turn:0,anchorX:.5,anchorY:.5},draft={document:mapDocument.parse({...emptyMap(layer),structuresVersion:1,objects:[object]}),bodies:{}};const before=JSON.stringify(draft);assert.equal(resizePlan(draft,61,64,"north-west").croppedObjects,1);const resized=await resizeMap(draft,61,64,"north-west");assert.equal(resized.document.objects.length,0);assert.equal(JSON.stringify(draft),before);
});
