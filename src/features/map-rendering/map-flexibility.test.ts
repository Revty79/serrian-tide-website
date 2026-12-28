import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { creationLimits, linkedDimension, recommendedSize, sizeProblem, startingSizes } from "./map-start";
import { brushRows, brushSizes } from "./map-brush";
import { refineTerrainOverview } from "./map-body-cache";
import { emptyMap, mapDocument } from "./map-document";
import { draftTile, mapMutation, paintMap, type MapDraft } from "./map-edit";
import { containImage, type ImagePlane } from "./map-images";
import { mapPointerPosition } from "./map-input";
import { standardGrid } from "./map-grid";
import { MapUndo, resizeMap, resizePlan, type ResizeAnchor } from "./map-operations";

const layer=randomUUID(),tile={artwork:"starter",frame:2};
function fresh(width=128,height=64):MapDraft {
 return {document:emptyMap(layer,"world",width,height),bodies:{}};
}
test("practical World presets work in both orientations without changing stored limits",()=>{
 assert.deepEqual(startingSizes("world"),[[128,64],[256,128],[512,256],[1024,512]]);
 assert.deepEqual(creationLimits("world"),{width:1024,height:1024,cells:524288});
 for(const [w,h] of [[512,1024],[1024,512],[724,724],[357,149],[1,1024]])assert.equal(sizeProblem("world",w,h),undefined);
 for(const [w,h] of [[513,1024],[1024,513],[725,725],[1025,1],[0,1],[12.7,2]])assert.ok(sizeProblem("world",w,h));
 assert.equal(sizeProblem("continental",2048,2048),undefined);
 assert.equal(mapDocument.parse(fresh(32768,16384).document).width,32768);
 assert.deepEqual(recommendedSize("continental"),[512,256]);
 assert.deepEqual(recommendedSize("regional"),[512,384]);
 assert.deepEqual(recommendedSize("settlement"),[256,192]);
 assert.deepEqual(recommendedSize("building"),[48,32]);
 assert.equal(linkedDimension(600,2,"width"),300);
 assert.equal(linkedDimension(400,.5,"height"),200);
});
test("fitted geographic detail is bounded by extents and referenced chunks",()=>{
 const doc=fresh(512,1024).document;
 assert.equal(refineTerrainOverview(doc),true);
 assert.equal(refineTerrainOverview({...doc,family:"building"}),false);
 assert.equal(refineTerrainOverview(fresh(8192,4608).document),false);
 assert.equal(refineTerrainOverview(fresh(1024,513).document),false);
 assert.equal(refineTerrainOverview({...doc,chunks:Object.fromEntries(Array.from({length:513},(_,i)=>[String(i),"hash"]))}),false);
});
test("fit and centered fill preserve source proportions and crop symmetrically",()=>{
 const source={width:4096,height:2048},map={width:512,height:1024};
 assert.deepEqual(containImage(map,source),{width:512,height:256,x:0,y:384});
 assert.deepEqual(containImage(map,source,true),{width:2048,height:1024,x:-768,y:0});
});
test("every square and circular preview matches the exact cells painted, clipped and erased",async()=>{
 const draft=fresh();
 for(const shape of ["square","circle"] as const)for(const size of brushSizes){
  const at={x:44,y:32};
  const expected=new Set<number>();
  brushRows(draft.document,at,size,shape,(y,l,r)=>{for(let x=l;x<=r;x++)expected.add(y*128+x);});
  const painted=await paintMap(draft,layer,"brush",[at],tile,size,undefined,{shape});
  const cells=new Set<number>();
  for(let y=0;y<64;y++)for(let x=0;x<128;x++){
   const dx=x-at.x-(size%2?0:.5),dy=y-at.y-(size%2?0:.5);
   const inside=shape==="circle"?Math.hypot(dx,dy)<=size/2:Math.max(Math.abs(dx),Math.abs(dy))<size/2;
   if(inside)cells.add(y*128+x);
   if(!!draftTile(painted,layer,x,y)!==inside)assert.fail(`${shape} ${size} at ${x},${y}`);
  }
  assert.deepEqual(expected,cells);
  const erased=await paintMap(painted,layer,"erase",[at],tile,size,undefined,{shape});
  assert.deepEqual(erased.document.chunks,{});
 }
});
test("continuous wide sweeps merge overlaps, preserve history and handle the seam",async()=>{
 const draft=fresh(1024,512);
 const path=[{x:0,y:0},{x:1023,y:511}];
 const filled=await paintMap(draft,layer,"brush",path,tile,64,undefined,{shape:"circle"});
 for(let x=0;x<1024;x++)assert.equal(draftTile(filled,layer,x,Math.round(x/2-.25))?.frame,2);
 assert.equal(draftTile(filled,layer,1023,0),null);
 const undo=new MapUndo();undo.push("Sweep",draft);
 assert.deepEqual(undo.undo(filled),draft);assert.deepEqual(undo.redo(draft),filled);
 const wrapped=fresh();wrapped.document.wrapEastWest=true;
 const across=await paintMap(wrapped,layer,"brush",[{x:127,y:0},{x:1,y:0}],tile,5,undefined,{shape:"circle"});
 for(const x of [126,127,0,1,2])assert.equal(draftTile(across,layer,x,0)?.frame,2);
 assert.equal(draftTile(across,layer,64,0),null);
});
test("all nine anchors reposition cells, mechanics, image and grid origins without scaling",async()=>{
 const draft=fresh(9,5),doc=draft.document;
 const id=randomUUID();
 doc.constructionVersion=2;
 doc.calibration={unit:"m",x:2,y:3};
 doc.grid={...standardGrid,x:1,y:2};
 doc.artwork.push({id,version:1,framePixels:64,columns:1,rows:1,image:{width:2048,height:1024}});
 const plane:ImagePlane={id:randomUUID(),version:1,visible:true,protected:false,locked:true,name:"Reference",artwork:id,at:0,x:1,y:1,width:6,height:3,flipX:false,flipY:false,angle:0,opacity:.5,detail:2048,sampling:"smooth"};
 doc.images=[plane];
 const mut=mapMutation(draft);mut.set(layer,4,2,tile);mut.metadata(layer,4,2,{elevation:13});
 const original=await mut.finish();
 for(const [yi,v] of ["north","center","south"].entries())for(const [xi,h] of ["west","center","east"].entries()){
  const anchor=(v+"-"+h) as ResizeAnchor,x=xi*2,y=yi*3;
  const moved=await resizeMap(original,13,11,anchor);
  assert.equal(draftTile(moved,layer,4+x,2+y)?.frame,2);
  assert.equal(Object.values(moved.bodies)[0].mechanics[String((2+y)*32+4+x)]?.elevation,13);
  assert.deepEqual(moved.document.images,[{...plane,x:x+1,y:y+1}]);
  assert.deepEqual(moved.document.grid,{...doc.grid,x:x+1,y:y+2});
  assert.deepEqual(moved.document.calibration,doc.calibration);
 }
});
test("crop review counts explicit empty overrides and removes only out-of-bounds mask cells",async()=>{
 const draft=fresh(12,11);
 draft.document.constructionVersion=2;draft.document.layers[0].background=tile;
 const erased=await paintMap(draft,layer,"erase",[{x:11,y:10}],tile);
 assert.equal(resizePlan(erased,8,8,"north-west").croppedErasures,1);
 const smaller=await resizeMap(erased,8,8,"north-west");
 assert.deepEqual(smaller.document.chunks,{});
 assert.equal(draftTile(erased,layer,11,10),null);
});

test("fit and fullscreen changes keep the exact center on its correct side of a cell boundary",()=>{
 for(let height=480;height<860;height++){
  const width=1101,cam={width,height,scrollX:2048-width/2,scrollY:2048-height/2,zoom:.94*height/4096};
  for(const box of [{width,height},{width:width+.375,height:height+.625}]){
   const x=box.width/2,y=box.height/2;
   assert.deepEqual(mapPointerPosition(cam,box,x,y),{x:2048,y:2048});
   assert.equal(Math.floor(mapPointerPosition(cam,box,x,y-.00001).y/64),31);
   assert.equal(Math.floor(mapPointerPosition(cam,box,x+.00001,y).x/64),32);
  }
 }
});
