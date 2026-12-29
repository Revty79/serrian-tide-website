import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {filterPlane} from "./mask";
import {imagePlane} from "@/features/map-rendering/map-images";
import {clearStep,distance,facing,line,stepVector} from "./travel";
import {mapOperation} from "./model";

const start={x:0,y:2},end={x:7,y:1};
test("Physical measurement retains the diagonal and non-square scale",()=>{
  assert.equal(distance(start,end,8,true,{x:5,y:12,unit:"ft"}),13);
  assert.equal(distance(start,end,8,true,{x:3,y:3,unit:"ft"}),Math.hypot(3,3));
  assert.equal(distance(start,end,8,false,null),Math.hypot(7,1));
});
test("Check both seam corners, the occupied target, wrap direction and no wrap",()=>{
  assert.equal(facing(stepVector(start,end,8,true)),"northwest");
  assert.equal(clearStep(start,end,8,true,()=>true),true);
  assert.equal(clearStep(start,end,8,false,()=>true),false);
  for(const blocked of [end,{x:0,y:1},{x:7,y:2}])assert.equal(clearStep(start,end,8,true,
    p=>p.x!==blocked.x||p.y!==blocked.y),false);
});
test("Click path is contiguous and includes only the shortest wrapped columns",()=>{
  assert.deepEqual(line({x:1,y:2},{x:6,y:1},8,true),[{x:0,y:2},{x:7,y:1},{x:6,y:1}]);
  assert.deepEqual(line(start,start,8,false),[]);
  assert.deepEqual(line(start,{x:300,y:2},512,false),[]);
});
test("Travel commands cannot supply identity, seen cells, instant paths or arbitrary maps",()=>{
  const input={op:"move",map:randomUUID(),pin:1,from:start,to:end,step:6};
  assert.ok(mapOperation.safeParse(input).success);
  for(const change of [{character:7},{seen:[1]},{path:[end]},{map:"world"},{pin:0},{to:{x:1.25,y:1}},{owner:"god"}])
    assert.ok(!mapOperation.safeParse({...input,...change}).success);
});
test("A transformed 4 by 2 import erases every hidden color channel before resampling",()=>{
  const p=imagePlane.parse({version:1,id:randomUUID(),artwork:randomUUID(),name:"Test",at:0,visible:true,locked:false,
    protected:false,x:1,y:2,width:4,height:2,angle:90,flipX:true,flipY:false,opacity:1,sampling:"nearest",detail:1024});
  const data=Buffer.alloc(32,233);
  filterPlane(data,4,2,p,new Set([4*6+3]),6,6);
  assert.deepEqual([...data.slice(0,4)],[233,233,233,233]);assert.ok(data.slice(4).every(byte=>byte===0));
  filterPlane(data,4,2,p,new Set(),6,6);assert.ok(data.every(byte=>byte===0));
});
