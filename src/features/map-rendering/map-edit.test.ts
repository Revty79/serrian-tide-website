import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { emptyMap } from "./map-document";
import { draftTile, mapHash, paintMap, type MapDraft } from "./map-edit";
import { worldContentHash } from "../worlds/world-continuity-codec";
import {starterRoads} from "./starter-artwork";
import { bundledArtwork, bundledArtworkPin } from "./bundled-artwork";
import sharp from "sharp";
const tile = { artwork: "starter", frame: 1 };

test("cardinal path transitions cross chunk boundaries and update after erase without changing metadata or other terrain",async()=>{
 const layer=randomUUID(),base:MapDraft={document:emptyMap(layer),bodies:{}},path={artwork:"starter",frame:48};
 const horizontal=await paintMap(base,layer,"line",[{x:29,y:31},{x:34,y:31}],path,1,starterRoads);
 assert.equal(draftTile(horizontal,layer,31,31)?.frame,starterRoads.frames[10]);
 const junction=await paintMap(horizontal,layer,"line",[{x:31,y:29},{x:31,y:33}],path,1,starterRoads);
 assert.equal(draftTile(junction,layer,31,31)?.frame,starterRoads.frames[15]);
 const erased=await paintMap(junction,layer,"erase",[{x:32,y:31}],path,1,starterRoads);
 assert.equal(draftTile(erased,layer,31,31)?.frame,starterRoads.frames[13]);assert.equal(draftTile(erased,layer,32,31),null);
 assert.equal(draftTile(junction,layer,31,31)?.frame,starterRoads.frames[15]);
 const manual=await paintMap(base,layer,"line",[{x:29,y:31},{x:34,y:31}],{artwork:"starter",frame:51});
 assert.equal(draftTile(manual,layer,31,31)?.frame,51);
 const water=await paintMap(junction,layer,"brush",[{x:30,y:30}],{artwork:"starter",frame:4},1,starterRoads);assert.equal(draftTile(water,layer,30,30)?.frame,4);
});
test("browser and server chunk identities match exactly, including numeric keys and private text", async () => { const value = { version: 1, runs: [[0, 3, tile]], mechanics: { "10": { notes: "A \"quoted\" note 🌲", elevation: -2 }, "2": { wall: true } } }; assert.equal(await mapHash(value), worldContentHash(value)); });
test("rapid brush strokes interpolate and erase only artwork while source drafts remain exact", async () => {
 const layer = randomUUID(), original: MapDraft = { document: emptyMap(layer), bodies: {} }, before = JSON.stringify(original);
 const painted = await paintMap(original, layer, "brush", [{ x: 0, y: 0 }, { x: 63, y: 63 }], tile);
 for (let n = 0; n < 64; n++) assert.deepEqual(draftTile(painted, layer, n, n), tile); assert.equal(JSON.stringify(original), before);
 const erased = await paintMap(painted, layer, "erase", [{ x: 8, y: 8 }], tile, 3); assert.equal(draftTile(erased, layer, 8, 8), null); assert.deepEqual(draftTile(painted, layer, 8, 8), tile); assert.deepEqual(draftTile(erased, layer, 20, 20), tile);
});
test("fill respects enclosing walls, rectangles and bounds; locked layers reject changes", async () => {
 const layer = randomUUID(), original: MapDraft = { document: emptyMap(layer), bodies: {} };
 const boundary = await paintMap(original, layer, "outline", [{ x: 3, y: 3 }, { x: 12, y: 12 }], tile);
 const filled = await paintMap(boundary, layer, "fill", [{ x: 6, y: 6 }], { artwork: "starter", frame: 4 });
 assert.equal(draftTile(filled, layer, 11, 11)?.frame, 4); assert.equal(draftTile(filled, layer, 12, 12)?.frame, 1); assert.equal(draftTile(filled, layer, 13, 13), null);
 const rectangle = await paintMap(filled, layer, "rectangle", [{ x: -4, y: -4 }, { x: 1, y: 1 }], tile); assert.equal(draftTile(rectangle, layer, 0, 0)?.frame, 1); assert.equal(draftTile(rectangle, layer, 2, 0), null);
 const locked = structuredClone(original); locked.document.layers[0].locked = true; await assert.rejects(paintMap(locked, layer, "brush", [{ x: 1, y: 1 }], tile), /unlocked/);
});

test("fill loads missing pinned chunks on demand and leaves the resident draft untouched", async () => {
 const layer = randomUUID(), original: MapDraft = { document: emptyMap(layer, "world", 256, 96), bodies: {} };
 const outline = await paintMap(original, layer, "outline", [{ x: 26, y: 19 }, { x: 70, y: 41 }], tile);
 const full = await paintMap(outline, layer, "brush", [{ x: 180, y: 30 }], tile);
 const resident = { ...full, bodies: {} };
 const requested = new Set<string>();
 const filled = await paintMap(resident, layer, "fill", [{ x: 30, y: 25 }], { artwork: "starter", frame: 4 }, 1, undefined, {
  readFillChunk: async hash => { requested.add(hash); return full.bodies[hash]; },
 });
 assert.ok(requested.size > 1);
 assert.ok(!requested.has(full.document.chunks[`${layer}:5:0`]));
 assert.equal(draftTile(filled, layer, 68, 39)?.frame, 4);
 assert.equal(draftTile(filled, layer, 69, 41)?.frame, 1);
 assert.strictEqual(resident.document, full.document);
 assert.deepEqual(resident.bodies, {});
});

test("world-size uniform fill changes one layer background and preserves the source and protected areas", async () => {
 const layer = randomUUID(), document = emptyMap(layer, "world", 32768, 16384);
 document.wrapEastWest = true;
 const original: MapDraft = { document, bodies: {} };
 const fill = (draft: MapDraft) => paintMap(draft, layer, "fill", [{ x: 24000, y: 8000 }], tile, 1, undefined, { allowBackgroundFill: true });
 const result = await fill(original);
 assert.deepEqual(result.document.layers[0].background, tile);
 assert.deepEqual(draftTile(result, layer, 32767, 16383), tile);
 assert.deepEqual(result.document.chunks, {});
 assert.deepEqual(result.bodies, {});
 assert.equal(original.document.layers[0].background, undefined);
 const protectedMap = structuredClone(original);
 protectedMap.document.protectedAreas = [{ id: randomUUID(), name: "Protected shore", layer, x: 0, y: 0, width: 1, height: 1 }];
 await assert.rejects(fill(protectedMap), /Protected shore/);
 assert.equal(protectedMap.document.layers[0].background, undefined);
});

test("timber fence artwork and editing use the same sixteen neighbor masks", async () => {
 const pack = bundledArtwork.find(value => value.slug === "fences")!;
 const rule = pack.asset.autotiles[0], layer = randomUUID(), document = emptyMap(layer);
 document.artwork.push(bundledArtworkPin(pack));
 const original: MapDraft = { document, bodies: {} }, timber = { artwork: pack.asset.id, frame: 0 };
 const options = { connectedArtwork: new Map([[timber.artwork, [rule]]]) };
 const straight = await paintMap(original,layer,"line",[{x:30,y:30},{x:33,y:30}],timber,1,undefined,options);
 const junction = await paintMap(straight,layer,"brush",[{x:32,y:31}],timber,1,undefined,options);
 assert.equal(draftTile(junction,layer,32,30)?.frame,14);
 const erased = await paintMap(junction,layer,"erase",[{x:33,y:30}],tile,1,undefined,options);
 assert.equal(draftTile(erased,layer,32,30)?.frame,12);
 const manual = await paintMap(erased,layer,"brush",[{x:46,y:30}],{...timber,frame:10});
 assert.equal(draftTile(manual,layer,46,30)?.frame,10);
 const { data, info } = await sharp("public/atlas-v2/environments/fences/v1/tiles-64.png").raw().toBuffer({ resolveWithObject: true });
 for (const [mask, frame] of rule.frames.entries()) {
  const cellX = frame % 4 * 64, cellY = Math.floor(frame / 4) * 64;
  for (const [bit, edge] of [[1, (p:number)=>[p,0]], [2,(p:number)=>[63,p]], [4,(p:number)=>[p,63]], [8,(p:number)=>[0,p]]] as const) {
   for (let p = 0; p < 64; p++) {
    const [x,y] = edge(p);
    const alpha = data[((cellY + y) * info.width + cellX + x) * info.channels + 3];
    assert.equal(alpha, (mask & bit) && p >= 27 && p <= 36 ? 255 : 0, `Fence mask ${mask}, edge ${bit}, pixel ${p}`);
   }
  }
 }
});
