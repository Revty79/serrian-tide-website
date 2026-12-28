import {strict as assert} from "node:assert";
import {test} from "node:test";
import {emptyMap} from "./map-document";
import {MAP_FAMILIES,MAP_FAMILY_BOUNDS} from "./map-family";
import {recommendedSize,startingSizes} from "./map-start";

test("every family starts sparse, including legacy size profiles",()=>{
 for(const family of MAP_FAMILIES) for(const large of [false,true]){
  const sizes=startingSizes(family,large);
  assert.ok(sizes.length);
  for(const [w,h] of sizes){
   const draft=emptyMap(crypto.randomUUID(),family,w,h);
   assert.deepEqual(draft.chunks,{});
   if(!large)assert.ok(w<=1024&&h<=1024);
  }
  const bounds=MAP_FAMILY_BOUNDS[family];
  const custom=emptyMap(crypto.randomUUID(),family,bounds.width,bounds.height);
  assert.equal(custom.width,bounds.width);
 }
 assert.deepEqual(recommendedSize("world"),[2048,1024]);
 assert.deepEqual(recommendedSize("tactical"),[40,40]);
 assert.deepEqual(recommendedSize("underground"),[128,128]);
});
