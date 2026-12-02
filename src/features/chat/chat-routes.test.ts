import assert from "node:assert/strict";
import test from "node:test";
import { commonsHref, globalChatRoomLabel } from "./chat-routes";

test("legacy conversation links preserve bounded room identity without external redirects", () => {
  assert.equal(commonsHref("campaign-14-general"), "/commons?room=campaign-14-general");
  assert.equal(commonsHref(["direct-abc", "crossroads"]), "/commons?room=direct-abc");
  for (const input of [undefined, null, "", "//evil.invalid", "a".repeat(81), "x?room=private"]) {
    assert.equal(commonsHref(input), "/commons");
  }
});

test("the built-in room is relabeled without rewriting user-defined names or stored slugs", () => {
  const room = { scope: "global", slug: "crossroads", name: "The Crossroads" };
  assert.equal(globalChatRoomLabel(room), "The Commons");
  assert.equal(room.name, "The Crossroads");
  assert.equal(globalChatRoomLabel({ ...room, scope: "campaign" }), "The Crossroads");
  assert.equal(globalChatRoomLabel({ ...room, name: "Our custom room" }), "Our custom room");
});
