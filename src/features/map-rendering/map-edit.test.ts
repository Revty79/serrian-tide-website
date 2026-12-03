import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { emptyMap } from "./map-document";
import { draftTile, mapHash, paintMap, type MapDraft } from "./map-edit";
import { worldContentHash } from "../worlds/world-continuity-codec";
const tile = { artwork: "starter", frame: 1 };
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
