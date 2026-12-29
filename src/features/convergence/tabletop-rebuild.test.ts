import assert from "node:assert/strict";
import test from "node:test";
import { calibration, gridAddress, gridPoint, measure, standardGrid } from "../map-rendering/map-grid";
import { movementInjuryTiming } from "../tabletop-operations/combat-injury-timing";
import {
  advanceInitiativeRound, advanceInitiativeToNextEvent, getNextInitiativeTimelineEvent,
  initializeInitiativeRuntime, setInitiativeParticipationStatus, startInitiativeAction,
} from "../tabletop-operations/initiative-runtime";
import { canReadRollVisibility } from "../tabletop-operations/roll-runtime";
import {
  eventMatchesGodSubscription, eventMatchesPlayerSubscription, parseTabletopInvalidation,
} from "../tabletop-operations/tabletop-live-events";
import { assertNoncombatRollRequest } from "./retirement";

function encounter(...totals: number[]) {
  return initializeInitiativeRuntime(47, totals.map((normalTotalInitiative, index) => ({
    characterId: index + 1, normalTotalInitiative, movementMode: "Land",
  })), new Date("2026-12-28T00:00:00Z"));
}

test("an authorized refresh hint never grants sight of someone else's Roll", () => {
  const event = parseTabletopInvalidation({ campaignId: 8, sessionId: 1, sceneId: 2,
    encounterId: 47, category: "roll", characterIds: [1, 2, 1], secretResult: 93 });
  assert.ok(event);
  assert.deepEqual(event.characterIds, [1, 2]);
  assert.equal("secretResult" in event, false);
  const peer = { campaignId: 8, encounterId: 47, characterId: 2 };
  assert.ok(eventMatchesPlayerSubscription(event, peer));
  assert.equal(eventMatchesPlayerSubscription(event, { ...peer, encounterId: 48 }), false);
  assert.equal(eventMatchesPlayerSubscription(event, { ...peer, campaignId: 9 }), false);
  assert.equal(eventMatchesPlayerSubscription({ ...event, audience: "god-only" }, peer), false);
  assert.equal(eventMatchesGodSubscription(event, 9), false);
  assert.equal(parseTabletopInvalidation({ ...event, audience: "invalid" }), null);
  for (const characterIds of [undefined, null, "1", [0], [-1], [1, null]]) {
    assert.equal(parseTabletopInvalidation({ ...event, characterIds }), null);
  }
  for (const authorizedCharacterId of [1, 2, null]) {
    const context = { authorizedCharacterId, rollerCharacterId: 1 };
    assert.equal(canReadRollVisibility("player", "private", context), authorizedCharacterId === 1);
    assert.equal(canReadRollVisibility("player", "god-only", context), false);
  }
  assert.throws(() => assertNoncombatRollRequest({ purposeKind: "free", reactionId: 7 }));
});

test("an unrestricted invalidation is campaign-wide for an unbound subscriber even across Scenes", () => {
  // Characterize the current transport limit. Never attach scoped discoveries to these hints.
  const event = parseTabletopInvalidation({ campaignId: 3, sessionId: 1, sceneId: 77,
    encounterId: 6, category: "hierarchy", characterIds: [] });
  assert.ok(event);
  const listener = { campaignId: 3, characterId: 5, encounterId: null };
  assert.ok(eventMatchesPlayerSubscription(event, listener));
  assert.equal(eventMatchesPlayerSubscription({ ...event, characterIds: [6] }, listener), false);
});

test("a retained paid completion wins a tie after serialization and cannot run again", () => {
  const source = encounter(12, 9);
  const action = { id: 1, actorCharacterId: 1, label: "Witness", initiativeCost: 3, allowsMultiRound: true };
  assert.throws(() => startInitiativeAction(source, { ...action, initiativeCost: 13 }));
  assert.deepEqual(source, encounter(12, 9));
  const pending = structuredClone(startInitiativeAction(source, action));
  assert.deepEqual(getNextInitiativeTimelineEvent(pending), { kind: "pending-completion", initiative: 9, actionIds: [1] });
  assert.throws(() => startInitiativeAction(pending, { ...action, id: 2, actorCharacterId: 2 }), /completion must resolve/);
  const completed = advanceInitiativeToNextEvent(pending);
  assert.equal(completed.pendingActions[0].initiativeSpent, 3);
  assert.equal(completed.pendingActions[0].status, "completed");
  assert.equal(getNextInitiativeTimelineEvent(completed).kind, "normal-opportunity");
  assert.equal(completed.participants[0].currentInitiative, 9);
});

test("historical suspended actors accrue allocations across boundaries without gaining an opportunity", () => {
  // Implementation evidence for owner review, not a rule for disconnects or absence.
  const paused = setInitiativeParticipationStatus(encounter(12), 1, "suspended");
  const twice = advanceInitiativeRound(advanceInitiativeRound(paused));
  assert.equal(twice.participants[0].participationStatus, "suspended");
  assert.equal(twice.participants[0].currentInitiative, 36);
  assert.equal(twice.runtime.timelineInitiative, 0);
});

test("hidden Atlas grids retain measured distance independently of legacy continuous segment timing", () => {
  for (const shape of ["square", "pointy", "flat"] as const) {
    const grid = { ...standardGrid, shape, visible: false, x: 4.25, y: 8.5 };
    const a = gridPoint(grid, -1, 2);
    const b = gridPoint(grid, 0, 2);
    assert.deepEqual(gridAddress(grid, a), { q: -1, r: 2 });
    const feet = measure(a, b, calibration(3, 3, "ft"));
    assert.ok(Math.abs(feet - 3) < 1e-10);
    // The retired distance/baseMovement path is fractional. It is not a discrete step tariff.
    assert.ok(Math.abs(movementInjuryTiming(feet / 4, []).initiativeCost - 0.75) < 1e-10);
    assert.ok(Math.abs(movementInjuryTiming(feet / 4, [
      { key: "L", name: "Left leg", disabled: true }, { key: "R", name: "Right leg", disabled: false },
    ]).initiativeCost - 1.5) < 1e-10);
  }
});
