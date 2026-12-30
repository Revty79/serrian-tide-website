import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {allowed,known,occupants,overlap} from "./hazard-policy";
import {hazard,type Hazard} from "./hazard-model";
import {canHandle,reset} from "./hazard-policy";
import type {Room} from "@/features/tabletop-map/model";

const map=randomUUID(),a={id:1,owner:"a"},b={id:2,owner:"b"};
const room:Room={entry:map,locations:{
  1:{owner:a.owner,step:3,map,x:1,y:1,seen:{},facing:"north"},
  2:{owner:b.owner,step:4,map,x:5,y:3,seen:{},facing:"south"}}};
function trap():Hazard{
  return {id:randomUUID(),by:"admin",name:"Trap 1",publicName:"Plate",state:"Armed",field:{map,pin:1,from:{x:1,y:1},to:{x:4,y:3}},
    detail:"Pin",reason:"Test",trigger:"manual",blocked:true,kind:"Terrain",version:2,attempts:[],automatic:[],readers:[a],
    hits:0,bypassed:[a],hidden:true,stop:true,reveal:true,once:true};
}
test("the exact observer owns discovery and safe passage, including after a transfer and reset",()=>{
  const h=trap(),scene={targets:[],requests:[],hazards:[h]},to={x:4,y:3};
  assert.ok(known(h,a));assert.ok(!known(h,{...a,owner:"new"}));
  assert.ok(allowed(scene,map,a,to));assert.ok(!allowed(scene,map,b,to));
  assert.equal(canHandle(h,a,"Bypass"),false);
  h.state="Disarmed";
  assert.ok(allowed(scene,map,b,to));assert.ok(canHandle(h,b,"Reset"));
  reset(h);
  assert.ok(!allowed(scene,map,a,to));assert.ok(known(h,a));
  assert.ok(allowed(scene,"other",a,to));
});
test("area effects intersect the participant footprint and require the right map, position and owner",()=>{
  const h=trap();
  assert.deepEqual(occupants(h,[a,b],room),[a]);
  assert.deepEqual(occupants(h,[{...a,owner:"out"}],room),[]);
  assert.equal(overlap(h,{x:0,y:0},{width:2,height:2}),true);
  assert.equal(overlap(h,{x:0,y:0},{width:1,height:2}),false);
});
test("a Player action cannot supply a consequence or change a previous decision",()=>{
  const request={kind:"hazard",order:{op:"attempt",verb:"Disarm",step:3,pin:1,id:randomUUID(),version:1}};
  assert.equal(hazard.safeParse(request).success,true);
  for(const extra of [{character:2},{damage:40},{success:true},{automatic:true},{reason:"skip"},{version:0}]){
    assert.equal(hazard.safeParse({...request,order:{...request.order,...extra}}).success,false);
  }
});

test("the first hit location is zero and is distinct from an omitted full-body target",()=>{
  const source=trap();
  const order={op:"add",name:source.name,publicName:source.publicName,kind:source.kind,detail:source.detail,
    reason:source.reason,trigger:"round",once:true,hidden:true,stop:false,blocked:false,reveal:true,automatic:[],damage:1};
  const checked=hazard.parse({kind:"hazard",order:{...order,location:0}});
  assert.ok(checked.order.op==="add");
  assert.equal(checked.order.location,0);
  assert.equal(hazard.safeParse({kind:"hazard",order:{...order,location:10}}).success,false);
  assert.ok(hazard.safeParse({kind:"hazard",order}).success);
});
