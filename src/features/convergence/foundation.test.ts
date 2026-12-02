import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { convergenceGodHref, convergenceSelectionId } from "./foundation";
import { getAccessDestinationCards } from "../navigation/access-directory";

test("every authenticated role combination including roleless accounts has exactly one Convergence card", () => {
  for (const roles of [[], ["admin"], ["god"], ["player"], ["admin", "god", "player"]] as const) {
    assert.equal(getAccessDestinationCards(roles).filter(({ href }) => href === "/convergence").length, 1);
  }
  assert.deepEqual(getAccessDestinationCards([]).map(({ href }) => href), ["/convergence"]);
});

test("selections use bounded exact identities and preserve Campaign context between G.O.D. foundations", () => {
  assert.equal(convergenceSelectionId(), null);
  assert.equal(convergenceSelectionId(["42", "99"]), 42);
  for (const value of ["-1", "1.5", "01", "Infinity", "9007199254740992"]) assert.throws(() => convergenceSelectionId(value));
  assert.equal(convergenceGodHref("prepare", 42), "/convergence/god/prepare?campaign=42");
  assert.equal(convergenceGodHref("run-active", null), "/convergence/god/run-active");
});

test("the foundation reuses existing role, membership, assignment and owner readers without loading gameplay", () => {
  const source = readFileSync("src/features/convergence/foundation-service.ts", "utf8");
  for (const seam of ["requireSession", "listGodCampaigns", "listPlayerCampaigns", "listCharactersForCampaign"]) assert.ok(source.includes(seam));
  assert.match(source, /identity\.roles\.includes\(mode\)/);
  assert.match(source, /campaignId !== null && !selectedCampaign/);
  assert.match(source, /characterId !== null && !selectedCharacter/);
  assert.doesNotMatch(source, /\.insert\(|\.update\(|TabletopWorkspace|CombatRoute|getCharacter\(/);
});
