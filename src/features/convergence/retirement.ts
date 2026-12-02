export const combatComingSoonMessage = "Combat — Coming Soon. The Serrian Tide combat engine is being rebuilt. Combat preparation remains available.";

export function assertNoncombatEncounterType(encounterType: string): void {
  if (encounterType === "combat") throw new Error(combatComingSoonMessage);
}

export function assertNoncombatRollRequest(input: {
  purposeKind?: unknown;
  pendingActionId?: unknown;
  reactionId?: unknown;
}): void {
  if (input.purposeKind === "attack" || input.purposeKind === "defense"
    || input.pendingActionId != null || input.reactionId != null) throw new Error(combatComingSoonMessage);
}
