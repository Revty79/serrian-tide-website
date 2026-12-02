import assert from "node:assert/strict";
import test from "node:test";
import { remapWorldJson, stableWorldJson, worldContentHash } from "./world-continuity-codec";
test("source hashes ignore object layout but retain structured values and array order", () => {
  assert.equal(worldContentHash({ a: 1, b: [2, 3] }), worldContentHash({ b: [2, 3], a: 1 }));
  assert.notEqual(worldContentHash([2, 3]), worldContentHash([3, 2]));
  assert.notEqual(worldContentHash({ name: "A" }), worldContentHash({ name: "B" }));
  assert.throws(() => stableWorldJson({ invalid: undefined }), /undefined/);
});
test("copy remaps declared historical references while preserving narrative and custom fields byte for byte", () => {
  const ids = new Map([["source-id", "local-id"]]);
  const original = { id: "source-id", worldId: "source-id", title: "source-id", account: "Quoted source-id", eraIds: ["source-id"], fields: { id: "source-id", versionId: "source-id" }, calendarSource: { start: { versionId: "source-id" } } };
  assert.deepEqual(remapWorldJson("payload", original, ids), { ...original, id: "local-id", worldId: "local-id", eraIds: ["local-id"], calendarSource: { start: { versionId: "local-id" } } });
  assert.equal(original.id, "source-id");
});
test("calendar rule/component identities stay local to their definitions; calendar, sky and cross-content pins are explicit", () => {
  const ids = new Map([["source-id", "local-id"]]), rule = { months: [{ id: "source-id" }], versionId: "source-id" };
  assert.equal(remapWorldJson("rules", rule, ids), rule);
  assert.deepEqual(remapWorldJson("source_dating", { systemId: "source-id", name: "source-id" }, ids), { systemId: "local-id", name: "source-id" });
  assert.deepEqual(remapWorldJson("anchor_source", { versionId: "source-id", label: "source-id" }, ids), { versionId: "local-id", label: "source-id" });
  assert.deepEqual(remapWorldJson("source", { lore: { id: "source-id", name: "source-id" }, target: { id: "source-id", calendarVersionId: "source-id" } }, ids), { lore: { id: "local-id", name: "source-id" }, target: { id: "local-id", calendarVersionId: "local-id" } });
});
