import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { emptyMap, mapDocument, mapReader } from "./map-document";
import { MAP_FAMILY_BOUNDS, type MapFamily } from "./map-family";
import { draftTile, mapHash, paintMap, type MapDraft } from "./map-edit";
import { selectCells, resizeMap } from "./map-operations";
import { MapBodyCache, missingAreaWindows } from "./map-body-cache";
import { chunkOverview } from "./map-overview";

test("every family has actual asymmetric bounds, including far planetary objects and chunk keys", () => {
 for (const [family, bounds] of Object.entries(MAP_FAMILY_BOUNDS)) {
  const doc = emptyMap(randomUUID(), family as MapFamily, bounds.width, bounds.height);
  assert.throws(()=>mapDocument.parse({...doc,width:bounds.width+1}));
  assert.throws(()=>mapDocument.parse({...doc,height:bounds.height+1}));
  assert.deepEqual([doc.width,doc.height],[bounds.width,bounds.height]);
 }
 const doc=emptyMap(randomUUID(),"world",32768,16384),layer=doc.layers[0].id;
 assert.equal(mapDocument.parse({...doc,chunks:{[`${layer}:1023:511`]:"a".repeat(64)}}).width,32768);
 assert.throws(()=>mapDocument.parse({...doc,chunks:{[`${layer}:1024:511`]:"a".repeat(64)}}));
});

test("concurrent cache loads retain both results, dirty pins resist eviction, capacity refusal is atomic and reset fences old work",async()=>{
 const bodies=await Promise.all([0,1,2].map(async n=>{const body={version:1 as const,runs:[] as import("./map-document").MapChunk["runs"],mechanics:{"0":{notes:String(n).repeat(180)}}};return [await mapHash(body),body] as const;}));
 const references=Object.fromEntries(bodies.map(([hash],i)=>[String(i),hash])),cache=new MapBodyCache(520);
 await Promise.all(bodies.slice(0,2).map(([hash,body])=>cache.add({[hash]:body})));
 assert.equal(Object.keys(cache.snapshot(references)).length,2);
 await cache.add(Object.fromEntries([bodies[2]]),new Set([bodies[0][0]]));
 assert.deepEqual(new Set(Object.keys(cache.snapshot(references))),new Set([bodies[0][0],bodies[2][0]]));
 const before=cache.snapshot(references);await assert.rejects(cache.add(Object.fromEntries([bodies[1]]),new Set(bodies.map(([hash])=>hash))),/cache allowance/);assert.deepEqual(cache.snapshot(references),before);
 const pending=cache.add(Object.fromEntries([bodies[1]]));cache.reset();await assert.rejects(pending,/scope changed/);assert.deepEqual(cache.snapshot(references),{});
 assert.throws(()=>new MapBodyCache(32*1024*1024+1));
});

test("a full planetary background and distant local edits allocate only changed chunks; erase holes and exact undo sources survive",async()=>{
 const layer=randomUUID(),document=emptyMap(layer,"world",32768,16384),ocean={artwork:"starter",frame:4};document.layers[0].background=ocean;
 const base:MapDraft={document,bodies:{}},terrain={artwork:"starter",frame:0};
 const local=await paintMap(base,layer,"rectangle",[{x:32760,y:16376},{x:32767,y:16383}],terrain);
 assert.equal(Object.keys(local.document.chunks).length,1);assert.equal(draftTile(local,layer,16000,8000)?.frame,4);
 const erased=await paintMap(local,layer,"erase",[{x:32766,y:16382}],terrain);
 assert.equal(draftTile(erased,layer,32766,16382),null);assert.equal(draftTile(local,layer,32766,16382)?.frame,0);
 const expanded=await resizeMap(local,32768,16384,"north-west");assert.deepEqual(expanded.document.chunks,local.document.chunks);
 assert.equal(Object.keys(base.document.chunks).length,0);
 assert.ok(JSON.stringify(local).length<6000);
});

test("planetary fill/selection refuse atomically; cancellation leaves original data exact",async()=>{
 const layer=randomUUID(),base:MapDraft={document:emptyMap(layer,"world",32768,16384),bodies:{}},before=JSON.stringify(base);
 assert.throws(()=>selectCells(base.document,layer,[{x:0,y:0},{x:32767,y:16383}],"rectangle"),/smaller/);
 await assert.rejects(paintMap(base,layer,"rectangle",[{x:0,y:0},{x:32767,y:16383}],{artwork:"starter",frame:0}),/too many/);
 const cancel=new AbortController();cancel.abort();
 await assert.rejects(paintMap(base,layer,"brush",[{x:10,y:10}],{artwork:"starter",frame:0},1,undefined,{signal:cancel.signal}),/abort/i);
 assert.equal(JSON.stringify(base),before);
});

test("painting identical terrain retains an existing explicit chunk even when it matches a newly chosen background",async()=>{
 const layer=randomUUID(),tile={artwork:"starter",frame:0};
 const painted=await paintMap({document:emptyMap(layer),bodies:{}},layer,"rectangle",[{x:0,y:0},{x:31,y:31}],tile);
 const background={...painted,document:{...painted.document,layers:[{...painted.document.layers[0],background:tile}]}};
 const unchanged=await paintMap(background,layer,"brush",[{x:1,y:1}],tile);
 assert.deepEqual(unchanged.document.chunks,background.document.chunks);assert.deepEqual(unchanged.bodies,background.bodies);
});

test("window enumeration ignores logical empty space, validates hashes and does not treat unloaded saved bodies as empty editable cells",async()=>{
 const layer=randomUUID(),base:MapDraft={document:emptyMap(layer,"world",32768,16384),bodies:{}};
 const painted=await paintMap(base,layer,"brush",[{x:32000,y:16000}],{artwork:"starter",frame:0});
 const partial={...painted,bodies:{},baseChunks:painted.document.chunks};
 assert.deepEqual(missingAreaWindows(partial.document,{}, {x0:0,y0:0,x1:100,y1:100}),[]);
 assert.equal(missingAreaWindows(partial.document,{}, {x0:32000,y0:16000,x1:32001,y1:16001}).length,1);
 await assert.rejects(paintMap(partial,layer,"brush",[{x:32000,y:16000}],{artwork:"starter",frame:4}),/load/);
 const cache=new MapBodyCache();await cache.add(painted.bodies);
 assert.equal(Object.keys(cache.snapshot(painted.document.chunks)).length,1);
 const hash=Object.keys(painted.bodies)[0],before=cache.bytes();
 await assert.rejects(cache.add({[hash]:{version:1,runs:[],mechanics:{}}}),/checksum/);assert.equal(cache.bytes(),before);
 const summaries=Object.fromEntries(Object.entries(painted.bodies).map(([hash,body])=>[hash,chunkOverview(body)]));
 const reader=mapReader(partial.document,{},"partial",()=>"",summaries,true);
 assert.equal([...reader.overviewSpans!(layer)].length,2);assert.equal(reader.tileAt(layer,32000,16000),null);
});
