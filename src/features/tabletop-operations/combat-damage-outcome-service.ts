import { effectiveCreatureSnapshotInTransaction } from '@/features/forms/effective-form-service';
import "server-only";
import { and, eq } from "drizzle-orm";
import type { db } from "@/db";
import { campaignCharacter, campaignCreatureNpcProfile } from "@/db/realm-schema";
import { campaignSessionEncounterParticipant } from "@/db/tabletop-operations-schema";
import { readActiveHealthInTransaction, addInjuryInTransaction } from "@/features/active-state/active-health-service";
import type { OwnedEncounterRuntimeContext } from "./runtime-integration-service";
import { combatConditionState, headDamageCondition, wholeBodyDamageCondition } from "./combat-condition-state";
import { recordCombatConditionInTransaction } from "./combat-condition-service";
import { combatLimbConditions, limbDamageIncapacitates } from "./combat-limb-state";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export async function recordCombatDamageOutcomeInTransaction(tx: Transaction, context: OwnedEncounterRuntimeContext,
  effect: { id: number | `hazard:${string}` | `admission:${number}`; targetParticipantId: number; finalValueJson: unknown }, result: Record<string, unknown>) {
  const final = object(effect.finalValueJson);
  if (object(final.effect).kind !== "health.damage") return result;
  const application = object(final.application);
  const ordinary = object(application.ordinaryAttack);
  const ruling = object(ordinary.ruling);
  const [participant] = await tx.select({ local: campaignSessionEncounterParticipant.localStateJson, snapshot: campaignSessionEncounterParticipant.creatureSnapshotJson,
    npcKind: campaignCharacter.npcKind, persistentSnapshot: campaignCreatureNpcProfile.currentSnapshotJson }).from(campaignSessionEncounterParticipant)
    .leftJoin(campaignCharacter, eq(campaignCharacter.id, campaignSessionEncounterParticipant.characterId))
    .leftJoin(campaignCreatureNpcProfile, eq(campaignCreatureNpcProfile.characterId, campaignSessionEncounterParticipant.characterId))
    .where(and(eq(campaignSessionEncounterParticipant.encounterId, context.encounterId), eq(campaignSessionEncounterParticipant.characterId, effect.targetParticipantId)))
    .limit(1).for("update", { of: campaignSessionEncounterParticipant });
  if (!participant) throw new Error("Damage outcome requires the exact Encounter participant.");
  const local = structuredClone(object(participant.local));
  const previousOutcome = (Array.isArray(local.damageOutcomes) ? local.damageOutcomes.map(object) : []).find((entry) => entry.effectId === effect.id);
  if (previousOutcome) return { ...result, combatOutcome: previousOutcome };
  let totalDamage: number;
  let totalMaximumHp: number | null;
  let poolMaximumHp: number | null = null;
  let poolDamage = 0;
  let poolCount = 0;
  let locations: { number: number; name: string; poolKey: string | null; specialEffect?: unknown }[] = [];
  let poolKey = typeof application.poolKey === "string" ? application.poolKey : typeof result.poolKey === "string" ? result.poolKey : null;
  type Part = { poolKey: string; poolName: string; maximumHp: number | null; poolDamage: number };
  let parts: Part[];
  if (effect.targetParticipantId < 0) {
    totalDamage = Number(object(local.health).totalDamage ?? 0);
    const maximum = object(object(participant.snapshot).core).totalHp;
    totalMaximumHp = typeof maximum === "number" ? maximum : null;
    const snapshot = object(participant.snapshot);
    const pools = Array.isArray(snapshot.hpPools) ? snapshot.hpPools.map(object) : [];
    parts = pools.map(p => ({
      poolKey: String(p.canonicalId), poolName: String(p.poolName ?? ""),
      maximumHp: typeof p.maximumHp === "number" ? p.maximumHp : null,
      poolDamage: Number(object(object(local.health).poolDamage)[String(p.canonicalId)] ?? 0),
    }));
    poolCount = pools.length;
    locations = (Array.isArray(snapshot.hitLocations) ? snapshot.hitLocations.map(object) : []).map((entry) => ({
      number: Number(entry.hitLocationNumber), name: String(entry.locationName ?? ""),
      poolKey: typeof entry.hpPoolCanonicalId === "string" ? entry.hpPoolCanonicalId : null, specialEffect: entry.locationEffect,
    }));
  } else {
    const health = await readActiveHealthInTransaction(tx, effect.targetParticipantId, participant.npcKind ?? "race");
    totalDamage = health.view.totalDamage;
    totalMaximumHp = health.anatomy.totalMaximumHp;
    parts = health.anatomy.pools.map(p => ({
      poolKey: p.key, poolName: p.name, maximumHp: p.maximumHp,
      poolDamage: health.state.pools.find(state => state.poolKey === p.key)?.damage ?? 0,
    }));
    poolCount = parts.length;
    locations = health.anatomy.hitLocations.map((entry) => ({ number: entry.result, name: entry.name, poolKey: entry.poolKey, specialEffect: entry.locationEffect }));
    if (participant.npcKind === "creature" && participant.persistentSnapshot) {
      const snapshot = object(await effectiveCreatureSnapshotInTransaction(tx, effect.targetParticipantId, JSON.parse(participant.persistentSnapshot)));
      const authored = Array.isArray(snapshot.hitLocations) ? snapshot.hitLocations.map(object) : [];
      locations = locations.map((location) => ({ ...location, specialEffect: authored.find((entry) => entry.hitLocationNumber === location.number)?.locationEffect }));
    }
  }
  const hit = locations.find(entry => entry.number === application.hitLocationNumber);
  poolKey ??= hit?.poolKey ?? null;
  const affected = poolKey ? parts.filter(part => part.poolKey === poolKey) : parts;
  const vitals = affected.flatMap(part => {
    const state = headDamageCondition({ ...part, locations, location: hit });
    return state ? [{ ...part, state }] : [];
  });
  const primary = vitals.find(part => part.state === "dead") ?? vitals[0] ?? (affected.length === 1 ? affected[0] : null);
  if (primary) ({poolKey,poolDamage,maximumHp:poolMaximumHp} = primary);
  const injuries = Array.isArray(local.injuries) ? [...local.injuries] : [];
  if (typeof ruling.injuryName === "string" && ruling.injuryName.trim()) {
    if (effect.targetParticipantId > 0) await addInjuryInTransaction(tx, { characterId: effect.targetParticipantId,
      name: ruling.injuryName, notes: String(ruling.reason), poolKey: String(application.poolKey),
      hitLocationNumber: Number(application.hitLocationNumber), damageAmount: Number(object(final.effect).amount) }, participant.npcKind ?? "race");
    injuries.push({ effectId: effect.id, name: ruling.injuryName, reason: ruling.reason, damageAmount: object(final.effect).amount,
      hitLocationNumber: application.hitLocationNumber, poolKey: application.poolKey, recordedByUserId: context.ownerUserId });
    local.injuries = injuries;
  }
  const headCondition = vitals.find(part => part.state === "dead")?.state ?? vitals[0]?.state ?? null;
  const fatalHead = headCondition === "dead";
  const wholeBodyCondition = effect.targetParticipantId < 0 || participant.npcKind === "creature"
    ? wholeBodyDamageCondition({ poolKey, poolCount, poolDamage, maximumHp: poolMaximumHp, totalMaximumHp, locations }) : null;
  const fatalBody = wholeBodyCondition === "dead";
  const limbs = affected.filter(part => limbDamageIncapacitates({ ...part, locations }));
  const limbIncapacitated = limbs.length > 0;
  const limbConditions = combatLimbConditions(local);
  for (const part of limbs) {
    if (!limbConditions.some(entry => entry.poolKey === part.poolKey && !entry.recoveredAt)) {
      limbConditions.push({poolKey: part.poolKey, name: part.poolName, sourceEffectId: effect.id, incapacitatedAt: new Date().toISOString()});
    }
  }
  if (limbIncapacitated) local.limbConditions = limbConditions;
  const exhausted = totalMaximumHp !== null && totalMaximumHp > 0 && totalDamage >= totalMaximumHp;
  const fatalTotal = exhausted && totalMaximumHp !== null && totalDamage >= totalMaximumHp + 1;
  const defeated = ruling.defeated === true || fatalHead || fatalBody || fatalTotal;
  const unconscious = !defeated && (headCondition === "unconscious" || exhausted);
  const incapacitated = !defeated && (unconscious || wholeBodyCondition === "incapacitated" );
  const reason = fatalHead ? "Vital Health reached -1 or lower. The combatant is dead."
    : fatalBody ? "The creature's whole-body HP reached -1 or lower; the combatant is dead."
    : fatalTotal ? "Total Health reached -1 or lower. The combatant is dead."
    : defeated ? String(ruling.reason) : headCondition === "unconscious" ? "Vital Health reached 0. The combatant is unconscious."
    : wholeBodyCondition === "incapacitated" ? "The creature's whole-body HP reached 0; the combatant is incapacitated."
    : "Total Health reached 0. The combatant is unconscious.";
  if (typeof effect.id === "string" && effect.id.startsWith("admission:") && !defeated && !incapacitated && !limbIncapacitated) return result;
  const evidence = { effectId: effect.id, damageAmount: object(final.effect).amount, totalDamage, totalMaximumHp,
    location: application.hitLocationNumber, poolKey, locationMaximumHp: poolMaximumHp, locationDamage: poolDamage,
    locationRemainingHp: poolMaximumHp === null ? null : poolMaximumHp - poolDamage,
    rule: fatalHead ? "fatal-head" : fatalBody ? "fatal-whole-body" : fatalTotal ? "fatal-total" : defeated ? "god-ruling" : headCondition === "unconscious" ? "head-hp-zero"
      : wholeBodyCondition === "incapacitated" ? "whole-body-hp-zero" : incapacitated ? "total-hp-exhausted" : null,
    ruling: Object.keys(ruling).length ? ruling : null, defeated, dead: defeated, incapacitated, unconscious,
    limbIncapacitated, limbName: limbs[0]?.poolName ?? null, vitalKeys: vitals.map(part => part.poolKey), limbKeys: limbs.map(part => part.poolKey),
    locationConsequenceRequiresGodRuling: !defeated && !unconscious && !wholeBodyCondition && !limbIncapacitated && poolMaximumHp !== null && poolDamage >= poolMaximumHp };
  const outcomes = Array.isArray(local.damageOutcomes) ? [...local.damageOutcomes] : [];
  outcomes.push(evidence);
  local.damageOutcomes = outcomes;
  if (defeated && !local.defeat) local.defeat = { effectId: effect.id, recordedByUserId: context.ownerUserId,
    reason,
    defeatValueXp: typeof ruling.defeatValueXp === "number" ? ruling.defeatValueXp : null,
    credit: null, distribution: null, awards: [], recordedAt: new Date().toISOString() };
  await tx.update(campaignSessionEncounterParticipant).set({ localStateJson: local, updatedAt: new Date() })
    .where(and(eq(campaignSessionEncounterParticipant.encounterId, context.encounterId), eq(campaignSessionEncounterParticipant.characterId, effect.targetParticipantId)));
  if ((defeated || incapacitated) && combatConditionState(participant.local).status !== "dead") await recordCombatConditionInTransaction(tx, context, {
    participantId: effect.targetParticipantId, status: defeated ? "dead" : "incapacitated", reason,
    requestKey: `damage-effect:${effect.id}`, initiativeTreatment: unconscious ? "zero" : "preserve", evidence,
  });
  if (typeof effect.id === "number" && (defeated || incapacitated) && combatConditionState(participant.local).status !== "dead"
    && (defeated || combatConditionState(participant.local).status !== "incapacitated")) {
    const { recordCreatureDefeatFameInTransaction } = await import("./combat-fame-service");
    await recordCreatureDefeatFameInTransaction(tx, context, { participantId: effect.targetParticipantId, effectId: effect.id,
      requestKey: "automatic-kill-fame:" + effect.id, reason, automatic: true });
  }
  return { ...result, combatOutcome: evidence };
}
