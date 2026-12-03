import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { emptyMap, mapDocument, mapChunk, compressChunk, expandChunk, mapReader } from "./map-document";
import {objectDrawing} from "./model";

test("new original starter v2 and retained v1 resolve only their immutable sheet geometry",()=>{
 const current=emptyMap(randomUUID()),old={...current,artwork:[{id:"starter",version:1,columns:4,rows:4,framePixels:64 as const}]};
 assert.match(mapReader(mapDocument.parse(old),{},"old",()=>"").artwork[0].url,/\/v1\//);
 assert.match(mapReader(current,{},"new",()=>"").artwork[0].url,/\/v2\//);
 assert.throws(()=>mapDocument.parse({...old,artwork:[{...old.artwork[0],version:2}]}));
});
test("nested artwork transforms preserve a noncentral logical anchor and rectangular footprint",()=>{
 const pose=objectDrawing({id:randomUUID(),layer:randomUUID(),tile:{artwork:"starter",frame:0,turn:1,mirrorX:true},x:10,y:10,width:2,height:4,anchorX:.5,anchorY:1,turn:1,mirrorX:true,mirrorY:false});
 assert.deepEqual(pose,{x:12,y:10,width:4,height:2,turn:0,mirrorX:false,mirrorY:false});
});

test("physical calibration is independent of art resolution and tactical geometry cannot drift", () => {
 const doc = emptyMap(randomUUID(), "tactical"); for (const pixels of [32, 64, 128]) assert.deepEqual(mapDocument.parse({ ...doc, artworkPixels: pixels }).calibration, { unit: "ft", x: 3, y: 3 });
 for (const calibration of [null, { unit: "m", x: 3, y: 3 }, { unit: "ft", x: 5, y: 5 }]) assert.throws(() => mapDocument.parse({ ...doc, calibration }));
 assert.equal(emptyMap(randomUUID(), "world").calibration, null);
});
test("sparse runs round-trip holes and orientation without repeating uniform terrain", () => {
 const tile = { artwork: "starter", frame: 2, turn: 1 as const, mirrorX: true }, cells = Array(1024).fill(null); cells.fill(tile, 12, 900);
 const body = compressChunk(cells, { "70": { elevation: 12, wall: true } }); assert.equal(body.runs.length, 1); assert.deepEqual(expandChunk(mapChunk.parse(body)), cells); assert.deepEqual(body.mechanics["70"], { elevation: 12, wall: true });
 assert.throws(() => mapChunk.parse({ version: 1, runs: [[0, 10, tile], [9, 1, tile]], mechanics: {} }));
 assert.throws(() => mapChunk.parse({ version: 1, runs: [[1023, 2, tile]], mechanics: {} }));
});
test("bounded documents reject foreign layers, absent artwork, invalid references and coordinates", () => {
 const doc = emptyMap(randomUUID()), layer = doc.layers[0].id;
 for (const change of [{ width: 8193 }, { height: 0 }, { layers: [...doc.layers, ...doc.layers] }, { chunks: { [`${layer}:2:0`]: "a".repeat(64) } }, { chunks: { [`${randomUUID()}:0:0`]: "a".repeat(64) } }]) assert.throws(() => mapDocument.parse({ ...doc, ...change }));
 const object = { id: randomUUID(), layer, tile: { artwork: "starter", frame: 99 }, x: 0, y: 0, width: 1, height: 1, anchorX: 0.5, anchorY: 0.5, turn: 0, mirrorX: false, mirrorY: false, mechanics: {} };
 assert.throws(() => mapDocument.parse({ ...doc, objects: [object] }));
 assert.throws(() => mapDocument.parse({ ...doc, objects: [{ ...object, tile: { artwork: "starter", frame: 1 }, x: 64 }] }));
});
