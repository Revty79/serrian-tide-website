import assert from "node:assert/strict";
import test from "node:test";
import { emptyMap, type MapObject } from "./map-document";
import { reviewMapObjectMove } from "./map-object-group";
import { reviewProtectedConstruction } from "./map-edit-protection";
import { draftTile, paintMap } from "./map-edit";
import { changeLayer, resizePlan } from "./map-operations";
import { portableConstruction } from "./map-construction-library";

function fixture() {
  const document = emptyMap(crypto.randomUUID(), "tactical", 64, 64);
  const layer = document.layers[0].id;
  function object(x: number): MapObject {
    return {
      id: crypto.randomUUID(), layer, x, y: 12, width: 2, height: 2, anchorX: .5, anchorY: .5,
      tile: { artwork: "starter", frame: 27 }, turn: 0, mirrorX: false, mirrorY: false, mechanics: {},
    };
  }
  document.objects = [object(12), object(20), object(28)];
  return { document, layer, draft: { document, bodies: {} } };
}

test("reviewed object moves keep identities, group spacing and individual object pins", () => {
  const { document } = fixture();
  const ids = document.objects.slice(0, 2).map(object => object.id);
  const moved = reviewMapObjectMove(document, ids, 8, 0);
  assert.equal(moved.overlapCount, 1);
  assert.deepEqual(moved.document.objects.map(object => object.x), [20, 28, 28]);
  assert.deepEqual(moved.document.objects.map(object => object.id), document.objects.map(object => object.id));
  assert.deepEqual(document.objects.map(object => object.x), [12, 20, 28]);
  assert.throws(() => reviewMapObjectMove(document, ids, -20, 0), /complete arrangement/);
  document.layers[0].locked = true;
  assert.throws(() => reviewMapObjectMove(document, ids, 8, 0), /unlocked objects/);
});

test("selected objects can change layers in place while retaining their exact geometry", () => {
  const {document,layer}=fixture();
  const upper={id:crypto.randomUUID(),name:"Furnishings",visible:true,locked:false,opacity:1};
  document.layers.push(upper);
  const [first,second]=document.objects;
  second.layer=upper.id;
  second.x=first.x;
  const moved=reviewMapObjectMove(document,[first.id,second.id],0,0,upper.id);
  assert.equal(moved.overlapCount,2);
  assert.deepEqual(moved.document.objects,[{...first,layer:upper.id},second,document.objects[2]]);
  assert.equal(first.layer,layer);
  document.protectedAreas=[{id:crypto.randomUUID(),layer:upper.id,name:"Sealed display",x:11,y:11,width:3,height:3}];
  assert.throws(()=>reviewMapObjectMove(document,[first.id],0,0,upper.id),/Sealed display/);
  upper.locked=true;
  assert.throws(()=>reviewMapObjectMove(document,[first.id],0,0,upper.id),/visible, unlocked layer/);
});

test("protected cells and objects survive paint, replacement, crop, and an unsuccessful group move", async () => {
  const { document, layer, draft } = fixture();
  const id = document.objects[0].id;
  document.protectedAreas = [{ id: crypto.randomUUID(), layer, name: "Old wharf", x: 10, y: 10, width: 5, height: 5 }];
  const tile = { artwork: "starter", frame: 1 };
  await assert.rejects(paintMap(draft, layer, "rectangle", [{ x: 9, y: 9 }, { x: 15, y: 15 }], tile), /Old wharf/);
  assert.equal(draftTile(draft, layer, 9, 9), null);
  const outside = await paintMap(draft, layer, "brush", [{ x: 9, y: 9 }], tile);
  assert.deepEqual(draftTile(outside, layer, 9, 9), tile);
  assert.throws(() => reviewMapObjectMove(document, [id], 1, 1), /Old wharf/);
  assert.throws(() => reviewProtectedConstruction(document, { ...document, objects: document.objects.slice(1) }), /Old wharf/);
  assert.throws(() => resizePlan(draft, 32, 32, "north-west"), /protected areas/);
  assert.equal(resizePlan(draft, 72, 72, "north-west").croppedObjects, 0);
  const added = changeLayer(draft, layer, "add", "Upper");
  assert.throws(() => changeLayer(added, layer, "remove"), /editing protections/);
  assert.equal(portableConstruction(document, {}, "kit").document.protectedAreas, undefined);
});
