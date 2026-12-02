import assert from "node:assert/strict";
import test from "node:test";
import { assertChatHomeRoom, chatHomeDirectory, chatHomeFromQuery, chatHomeHref, chatLiveHref, parseChatHome } from "./chat-home";
import type { ChatRoomDirectory } from "./chat";

const directory: ChatRoomDirectory = {
  globalRooms: [{ slug: "crossroads", name: "The Crossroads", scope: "global", archived: false }],
  campaignRooms: [1, 2].map((campaignId) => ({ slug: `campaign-${campaignId}-general`, name: "General", scope: "campaign", archived: false, campaignId, campaignName: `Campaign ${campaignId}` })),
  directConversations: [{ slug: "direct-a-b", name: "Direct", scope: "direct", archived: false, partnerName: "Same-campaign friend" }],
};

test("explicit room scope determines the home, retaining same-Campaign account DMs in Commons", () => {
  assert.deepEqual(chatHomeDirectory({ kind: "commons" }, directory), { ...directory, campaignRooms: [] });
  assert.deepEqual(chatHomeDirectory({ kind: "campaign", campaignId: 2 }, directory), { globalRooms: [], campaignRooms: [directory.campaignRooms[1]], directConversations: [] });
  assert.equal(directory.campaignRooms.length, 2);
  assert.throws(() => chatHomeDirectory({ kind: "campaign", campaignId: 3 }, directory));
  for (const scope of ["global", "direct"]) assertChatHomeRoom({ kind: "commons" }, { scope });
  assert.throws(() => assertChatHomeRoom({ kind: "commons" }, { scope: "campaign", campaignId: 1 }));
  assert.throws(() => assertChatHomeRoom({ kind: "campaign", campaignId: 1 }, { scope: "campaign", campaignId: 2 }));
  assert.throws(() => assertChatHomeRoom({ kind: "campaign", campaignId: 1 }, { scope: "direct" }));
});

test("untrusted destination IDs fail closed and live scope survives canonical routing", () => {
  for (const value of [undefined, null, {}, {kind:"campaign", campaignId:"1"}, {kind:"campaign", campaignId:-1}, {kind:"campaign", campaignId:Infinity}, {kind:"campaign", campaignId:1.2}]) assert.throws(() => parseChatHome(value));
  assert.equal(chatHomeFromQuery(new URLSearchParams("room=crossroads")), undefined);
  for (const value of ["home=other", "home=campaign", "home=campaign&campaign=01", "home=campaign&campaign=1.5"]) assert.throws(() => chatHomeFromQuery(new URLSearchParams(value)));
  const home = {kind:"campaign", campaignId:2} as const;
  assert.deepEqual(chatHomeFromQuery(new URLSearchParams(chatLiveHref("campaign-2-general", home).split("?")[1])), home);
  assert.equal(chatHomeHref(home, "campaign-2-general"), "/convergence/communication?campaign=2&room=campaign-2-general");
  assert.equal(chatHomeHref({kind:"commons"}, "direct-a-b"), "/commons?room=direct-a-b");
  assert.equal(chatHomeHref(home, "//evil.invalid"), "/convergence/communication?campaign=2");
});
