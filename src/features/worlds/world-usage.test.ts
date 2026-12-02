import assert from "node:assert/strict";
import test from "node:test";
import { decideWorldUsage, usageGrantCommandSchema } from "./world-usage";

const base = { worldId: "world", ownerId: "creator", actorId: "god-a", archived: false, canManageCampaign: true, canon: { isCanon: false, revision: 0 } };
const grant = { id: "grant", recipientId: "god-a", source: "manual-owner", state: "active", revision: 3, protectedContent: false, releaseIds: [] as string[] };
test("owners retain private use and source attribution", () => {
  assert.deepEqual(decideWorldUsage({ ...base, actorId: "creator" }), { sourceWorldId: "world", sourceOwnerId: "creator", source: "owner", grantId: null, revision: 0, protectedContent: true, publishedOnly: false, releaseIds: [] });
});
test("World viewing and collaboration are insufficient for usage", () => { assert.equal(decideWorldUsage(base), null); });
test("System Canon grants free ordinary use with a pinned decision", () => {
  const result = decideWorldUsage({ ...base, canon: { isCanon: true, revision: 8 } });
  assert.equal(result?.source, "system-canon"); assert.equal(result?.revision, 8); assert.equal(result?.protectedContent, false); assert.equal(result?.publishedOnly, true);
});
test("Canon alone does not grant protected use", () => { assert.equal(decideWorldUsage({ ...base, canon: { isCanon: true, revision: 8 }, protectedContent: true }), null); });
test("explicit usage is scoped and never changes original ownership", () => { const result = decideWorldUsage({ ...base, grant }); assert.equal(result?.source, "manual-owner"); assert.equal(result?.sourceOwnerId, "creator"); assert.equal(result?.grantId, "grant"); assert.equal(result?.publishedOnly, true); });
test("forged recipients and future purchase sources fail closed", () => {
  assert.equal(decideWorldUsage({ ...base, grant: { ...grant, recipientId: "outsider" } }), null);
  assert.equal(decideWorldUsage({ ...base, grant: { ...grant, source: "fake-purchase" } }), null);
});
test("revocation blocks new use without prescribing deletion", () => { assert.equal(decideWorldUsage({ ...base, grant: { ...grant, state: "revoked" } }), null); });
test("release restrictions are independent of ordinary access", () => {
  const restricted = { ...grant, releaseIds: ["release-one"] };
  assert.equal(decideWorldUsage({ ...base, grant: restricted, releaseId: "release-two" }), null);
  assert.equal(decideWorldUsage({ ...base, grant: restricted, releaseId: "release-one" })?.grantId, "grant");
});
test("protected releases need an explicit protected grant", () => {
  assert.equal(decideWorldUsage({ ...base, grant, protectedContent: true }), null);
  assert.equal(decideWorldUsage({ ...base, grant: { ...grant, protectedContent: true }, protectedContent: true })?.protectedContent, true);
});
test("role loss, archived World and Player membership do not confer usage", () => {
  assert.equal(decideWorldUsage({ ...base, grant, canManageCampaign: false }), null);
  assert.equal(decideWorldUsage({ ...base, actorId: "creator", archived: true }), null);
});
test("strict commands reject forged authority, payment fields and duplicate release scope", () => {
  const command = { requestId: "b2cd9313-e1ec-441b-a09c-1090b92cd26c", username: "god-a", revision: 0, state: "active", note: "Manual private Campaign use" };
  assert.equal(usageGrantCommandSchema.safeParse(command).success, true);
  for (const added of [{ issuerId: "creator" }, { source: "purchase" }, { recipientId: "god-b" }, { revision: -1 }, { releaseIds: [command.requestId, command.requestId] }, { note: "" }]) assert.equal(usageGrantCommandSchema.safeParse({ ...command, ...added }).success, false);
});
