"use client";
import { FrequentSkills } from "@/features/convergence/workspace/favorites";
import { characterCampaignSkillAccess, characterSkillChoiceAccess } from "@/features/characters/character-campaign-skill-access";
import { VesselCompanionLookup } from "./companion-management-history";
import { CurrentFormPanel } from "@/components/forms/current-form-panel";
import { IndividualEvolutionPanel } from "@/app/heavens/individual-evolution-panel";

import { GuidedField } from "@/components/field-guidance";
import { fieldHelp } from "@/features/guidance/field-help";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

import "./character-sheet.css";

import { getAllowedRaceForCharacter, getCharacter, saveCharacter, rollStartingFate } from "./actions";
import {fateLabels, fatePolicy} from "@/features/characters/fate-rules";
import { getActiveHealth } from "./active-health-actions";
import { getActiveMana } from "./active-mana-actions";
import { getActiveEffects } from "./active-effects-actions";
import { getCharacterEquipmentState } from "./equipment-state-actions";
import { getCharacterItemChargeState } from "./item-charge-actions";
import { CharacterFormPreviewViewer } from "./character-form-preview";
import { CharacterSheet } from "./character-sheet";
import { AppearancePanel } from "@/features/appearances/appearance-panel";
import { ItemIllustrationImage, useItemIllustrations } from "@/features/appearances/item-illustrations";
import { CharacterPrintCenter } from "./character-print-center";
import { useCharacterCreationRecovery } from "./use-character-creation-recovery";
import type { StoredCreationAutosave } from "@/features/characters/character-creation-autosave";
import { ActiveHealthPanel } from "./active-health-panel";
import { ActiveManaPanel } from "./active-mana-panel";
import { ActiveEffectsPanel } from "./active-effects-panel";
import type { ActiveHealthView } from "@/features/active-state/models";
import type { ActiveManaView } from "@/features/active-state/active-mana";
import type { ActiveEffectsView } from "@/features/active-state/active-effects";
import type { CharacterEquipmentStateView } from "@/features/items/equipment-state";
import type { CharacterItemChargeStateView } from "@/features/items/item-charge";
import { useInPlaceScrollPreservation } from "@/lib/in-place-scroll";
import {
  getCharacterCreationTabs,
  type CharacterCreationTab,
} from "@/features/characters/character-creation";
import { getCharacterAttributeCardDetails } from "@/features/characters/character-attribute-card";
import {
  CHARACTER_ATTRIBUTE_KEYS,
  CHARACTER_ATTRIBUTE_LABELS,
  type CharacterAggregate,
  type CharacterAttributeKey,
  type CharacterDraft,
  type CharacterRaceAggregate,
  type CharacterReadiness,
  type CharacterSkillReference,
} from "@/features/characters/models";
import {
  SPECIAL_ABILITY_EFFECTIVE_MAXIMUM,
  canAccessSupernaturalSkillAtLevel,
  characterAggregateToDraft,
  evaluateCharacterReadiness,
  getCreationPurchaseBudget,
  getAttributeModifier,
  getAttributePointsUsed,
  getAttributeRollTarget,
  getCharacterBaseMagic,
  getCharacterBaseMagicBonus,
  getCharacterBaseMovementBonus,
  getCharacterHp,
  getCharacterHpMultiplier,
  getCharacterMagicSystem,
  getCharacterManaProfiles,
  getCharacterMovementBaseValue,
  getCharacterSkillGroupKey,
  getCharacterSkillRanks,
  getCreationPurchasedSkillMaximum,
  getEffectiveSkillPoints,
  getPurchasedSkillMaximum,
  getRaceAttributeCap,
  getRacialSkillGrant,
  getSkillPointsUsed,
  getSkillRank,
  getSkillRollTarget,
  getSkillTierLabel,
  getSkillUnlockThreshold,
  getSpecialAbilityRollTarget,
  getStartingFundsRemaining,
  hasSkillPoints,
  isSkillAllowedByCampaign,
  isSpecialAbilitySkill,
  normalizeSkillAttributeKey,
  reconcileRacialSkillAnchors,
  removeSkillAllocationDescendants,
  requiresCastingLevel,
  type CharacterManaProfile,
} from "@/features/characters/character-rules";
import {
  formatCampaignMoney,
  getCampaignMoneyBreakdown,
  getCanonicalCreditsFromHoldings,
  getStoredCampaignMoneyBreakdown,
} from "@/features/characters/currency-rules";
import { getCharacterWeaponDamage } from "@/features/characters/character-sheet-rules";
import {
  getItemChargeDisplay,
  getItemOwnershipStrategy,
  getOwnedItemPurchaseCost,
  getStartingStackUnitCost,
  getOwnedItemQuantity,
  removeDraftOwnedItemInstance,
  resizeDraftOwnedItemInstances,
} from "@/features/items/item-ownership";

type EquipmentFilter = "all" | "weapon" | "armor" | "general" | "inventory";

function displayNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function signedNumber(value: number): string {
  return value > 0 ? `+${displayNumber(value)}` : displayNumber(value);
}

function numericValue(value: string, fallback = 0): number {
  if (!value.trim()) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function allocationFor(
  draft: CharacterDraft,
  skillId: number,
  parentDraftId: number | null,
) {
  return draft.skillAllocations.find(
    (allocation) =>
      allocation.skillId === skillId && allocation.parentDraftId === parentDraftId,
  );
}

function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <GuidedField label={label} help={fieldHelp("character", label)} className={wide ? "character-field character-field--wide" : "character-field"}>
      {children}
    </GuidedField>
  );
}

function OptionalNumber({
  value,
  onChange,
  ...props
}: {
  value: number | null;
  onChange: (value: number | null) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <input
      {...props}
      type="number"
      value={value ?? ""}
      onChange={(event) =>
        onChange(event.target.value === "" ? null : Number(event.target.value))
      }
    />
  );
}

function SectionHeading({
  eyebrow,
  title,
  detail,
  wide = false,
}: {
  eyebrow: string;
  title: string;
  detail?: string;
  wide?: boolean;
}) {
  return (
    <header
      className={wide ? "character-section-heading character-field--wide" : "character-section-heading"}
    >
      <div>
        <p>{eyebrow}</p>
        <h2 className="font-sans">{title}</h2>
      </div>
      {detail ? <span>{detail}</span> : null}
    </header>
  );
}

type SkillBranchProps = {
  skill: CharacterSkillReference;
  rootSkill: CharacterSkillReference;
  parentDraftId: number | null;
  parentRank: number | null;
  depth: number;
  visited: ReadonlySet<number>;
  aggregate: CharacterAggregate;
  draft: CharacterDraft;
  ranks: ReadonlyMap<number, number>;
  childrenByParent: ReadonlyMap<number, CharacterSkillReference[]>;
  selectedRace: CharacterRaceAggregate | null;
  administrativeOverride: boolean;
  enforceCampaignTierLimits: boolean;
  manaProfiles: readonly CharacterManaProfile[];
  disabled: boolean;
  onPointsChange: (
    skillId: number,
    parentDraftId: number | null,
    points: number,
    specialAbilityGranted?: boolean,
  ) => void;
  onShowDescription: (skill: CharacterSkillReference) => void;
};

function SkillBranch({
  skill,
  rootSkill,
  parentDraftId,
  parentRank,
  depth,
  visited,
  aggregate,
  draft,
  ranks,
  childrenByParent,
  selectedRace,
  administrativeOverride,
  enforceCampaignTierLimits,
  manaProfiles,
  disabled,
  onPointsChange,
  onShowDescription,
}: SkillBranchProps) {
  if (visited.has(skill.id)) return null;
  const racialGrant = getRacialSkillGrant(selectedRace, skill.id);
  const allocation = allocationFor(draft, skill.id, parentDraftId);
  const pathAccess = characterSkillChoiceAccess(aggregate, draft.skillAllocations, skill.id, parentDraftId);
  const creationAllowed = isSkillAllowedByCampaign(skill, rootSkill, aggregate.campaign.allowedSystems, enforceCampaignTierLimits);
  if ((!pathAccess.allowed || !creationAllowed) && !allocation) return null;

  const points = allocation?.points ?? 0;
  const effectivePoints = getEffectiveSkillPoints(points, selectedRace, skill.id);
  const hasPoints = hasSkillPoints(effectivePoints);
  const attributeKey = normalizeSkillAttributeKey(skill.primaryAttribute);
  const attributeScore = attributeKey ? draft.attributes[attributeKey] : 0;
  const rank = hasPoints && allocation
    ? ranks.get(allocation.draftId) ?? 0
    : hasPoints
      ? getSkillRank(
          effectivePoints,
          attributeKey ? getAttributeModifier(attributeScore) : 0,
          parentRank,
          skill.tier,
        )
      : 0;
  const unlockThreshold = getSkillUnlockThreshold(
    rootSkill,
    aggregate.campaign.pointsToUnlockNextTier,
  );
  const nextVisited = new Set(visited).add(skill.id);
  const children = childrenByParent.get(skill.id) ?? [];
  const magicSystem = getCharacterMagicSystem(rootSkill);
  const spellAccessLevel = magicSystem
    ? manaProfiles.find((profile) => profile.system === magicSystem)?.spellAccessLevel ?? null
    : null;
  const visibleChildren = children.filter(
    (child) =>
      (!child.archived || draft.skillAllocations.some(({ skillId }) => skillId === child.id)) &&
      (draft.skillAllocations.some(row => row.skillId === child.id && row.parentDraftId === allocation?.draftId) || effectivePoints >= unlockThreshold ||
        getRacialSkillGrant(selectedRace, child.id).granted) &&
      (administrativeOverride ||
        canAccessSupernaturalSkillAtLevel(child, rootSkill, spellAccessLevel)),
  );
  const hiddenSpellCount =
    children.filter((child) => requiresCastingLevel(child, rootSkill)).length -
    visibleChildren.filter((child) => requiresCastingLevel(child, rootSkill)).length;
  const maxPurchased = administrativeOverride
    ? getPurchasedSkillMaximum(
        skill,
        aggregate.campaign.maxPointsInSkill,
        racialGrant.minimum,
      )
    : getCreationPurchasedSkillMaximum(
        skill,
        aggregate.campaign.maxStartingSkill,
        aggregate.campaign.maxPointsInSkill,
        racialGrant.minimum,
      );
  const maxTotal = racialGrant.minimum + maxPurchased;
  const rollTarget = !hasPoints
    ? null
    : attributeKey
      ? getSkillRollTarget(attributeScore, rank)
      : isSpecialAbilitySkill(skill)
        ? getSpecialAbilityRollTarget(rank)
        : null;

  return (
    <div
      className="character-skill-branch"
      style={{ "--skill-depth": depth } as CSSProperties}
    >
      <div className="character-skill-row">
        <div className="character-skill-row__identity">
          <div>
            <strong>{skill.name}</strong>
            <button
              type="button"
              aria-label={`Read ${skill.name} description`}
              title={`Read ${skill.name} description`}
              onClick={() => onShowDescription(skill)}
            >
              ?
            </button>
          </div>
          <span>
            {getSkillTierLabel(skill)}
            {skill.manaCost !== null ? ` · ${displayNumber(skill.manaCost)} Mana` : ""}
            {attributeKey ? ` · ${attributeKey}` : ""}
            {racialGrant.granted
              ? racialGrant.minimum > 0
                ? ` · Racial +${displayNumber(racialGrant.minimum)}`
                : " · Racially granted"
              : ""}
          </span>
        </div>
        <div>
        <label>
          <span>{racialGrant.granted ? "Total Points" : "Points"}</span>
          <input
            aria-label={`${skill.name} Points Invested`}
            type="number"
            min={racialGrant.minimum}
            max={maxTotal}
            step={1}
            disabled={disabled || skill.archived || !pathAccess.allowed || !creationAllowed}
            value={effectivePoints}
            onChange={(event) =>
              onPointsChange(
                skill.id,
                parentDraftId,
                Math.max(0, numericValue(event.target.value) - racialGrant.minimum),
              )
            }
          />
          {!pathAccess.allowed ? <small>{pathAccess.reason} Historical points are frozen.</small> : null}
          {racialGrant.granted ? <small>{displayNumber(points)} purchased</small> : null}
          {allocation?.specialAbilityGranted ? <small>Assigned by G.O.D.; possession remains at zero.</small> : null}
        </label>
          {administrativeOverride && isSpecialAbilitySkill(skill) ? <button className="st-button" type="button" title="Grant this Special Ability even at zero points. Removing the grant retains any invested points." disabled={disabled || skill.archived || !pathAccess.allowed || !creationAllowed} onClick={() => onPointsChange(skill.id, parentDraftId, points, !allocation?.specialAbilityGranted)}>{allocation?.specialAbilityGranted ? "Remove G.O.D. grant" : "Assign possession"}</button> : null}
        </div>
        <div><span>Rank</span><strong>{displayNumber(rank)}</strong></div>
        <div><span>Roll Target</span><strong>{rollTarget === null ? "N/A" : `${displayNumber(rollTarget)}%`}</strong></div>
      </div>
      {allocation && visibleChildren.length > 0 ? (
        <div className="character-skill-children">
          {visibleChildren.map((child) => (
            <SkillBranch
              key={`${allocation.draftId}:${child.id}`}
              skill={child}
              rootSkill={rootSkill}
              parentDraftId={allocation.draftId}
              parentRank={rank}
              depth={depth + 1}
              visited={nextVisited}
              aggregate={aggregate}
              draft={draft}
              ranks={ranks}
              childrenByParent={childrenByParent}
              selectedRace={selectedRace}
              administrativeOverride={administrativeOverride}
              enforceCampaignTierLimits={enforceCampaignTierLimits}
              manaProfiles={manaProfiles}
              disabled={disabled}
              onPointsChange={onPointsChange}
              onShowDescription={onShowDescription}
            />
          ))}
        </div>
      ) : null}
      {allocation && !administrativeOverride && hiddenSpellCount > 0 ? (
        <p className="character-spell-access-note">
          Higher-level {magicSystem ?? "supernatural"} spells remain hidden at{" "}
          {spellAccessLevel ?? "Below Apprentice"} spell access.
        </p>
      ) : null}
    </div>
  );
}

export function CharacterEditor({
  initialAggregate,
  viewerUserId,
  initialActiveHealth,
  initialActiveMana,
  initialActiveEffects,
  initialEquipmentState,
  initialChargeState,
  godMode: accessAsManager,
  equipmentContent,
  canOperateRuntime,
  itemUseTimingBlocked = false,
  backHref,
  backLabel = "Back",
}: {
  initialAggregate: CharacterAggregate;
  viewerUserId: string;
  initialActiveHealth: ActiveHealthView;
  initialActiveMana: ActiveManaView;
  initialActiveEffects: ActiveEffectsView;
  initialEquipmentState: CharacterEquipmentStateView;
  initialChargeState: CharacterItemChargeStateView;
  godMode: boolean;
  equipmentContent?: ReactNode;
  canOperateRuntime: boolean;
  itemUseTimingBlocked?: boolean;
  backHref?: string;
  backLabel?: string;
}) {
  const nextDraftId = useRef(-1_000_000);
  const nextItemInstanceDraftId = useRef(-2_000_000);
  const [aggregate, setAggregate] = useState(initialAggregate);
  const canAccessPrivateGod = aggregate.sheetAccess?.canAccessPrivateGod === true;
  const godMode = accessAsManager || canAccessPrivateGod;
  const [activeHealth, setActiveHealth] = useState(initialActiveHealth);
  const [activeMana, setActiveMana] = useState(initialActiveMana);
  const [activeEffects, setActiveEffects] = useState(initialActiveEffects);
  const [equipmentState, setEquipmentState] = useState(initialEquipmentState);
  const [chargeState, setChargeState] = useState(initialChargeState);
  const [selectedRace, setSelectedRace] = useState(initialAggregate.selectedRace);
  const [appearanceRaceNotice, setAppearanceRaceNotice] = useState(false);

  function acceptChargeState(next: CharacterItemChargeStateView) {
    const charges = new Map(next.instances.map((entry) => [entry.instanceId, entry.currentCharges]));
    setChargeState(next);
    setAggregate((current) => ({
      ...current,
      itemInstances: current.itemInstances.map((entry) => ({
        ...entry,
        currentCharges: charges.get(entry.id) ?? entry.currentCharges,
      })),
    }));
    setEquipmentState((current) => ({
      ...current,
      instances: current.instances.map((entry) => ({
        ...entry,
        currentCharges: charges.get(entry.instanceId) ?? entry.currentCharges,
      })),
    }));
  }
  const [draft, setDraft] = useState<CharacterDraft>(() => {
    const initial = characterAggregateToDraft(initialAggregate);
    let initialDraftId = -1;
    return {
      ...initial,
      skillAllocations: reconcileRacialSkillAnchors(
        initial.skillAllocations,
        initialAggregate.selectedRace,
        initialAggregate.skillRelationships,
        () => initialDraftId--,
        characterCampaignSkillAccess(initialAggregate),
      ),
    };
  });
  const [activeTab, setActiveTab] = useState<CharacterCreationTab>(() =>
    "identity",
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [raceLoading, setRaceLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [confirmCompletion, setConfirmCompletion] = useState(false);
  const [exitHref, setExitHref] = useState<string | null>(null);
  const [describedSkill, setDescribedSkill] = useState<CharacterSkillReference | null>(null);
  const [equipmentSearch, setEquipmentSearch] = useState("");
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentFilter>("all");
  const [activeSkillGroup, setActiveSkillGroup] = useState("STR");
  const preserveScroll = useInPlaceScrollPreservation();

  const playerLocked = !godMode && Boolean(aggregate.profile.creationCompletedAt);
  const enforceCampaignTierLimits = !godMode && !aggregate.profile.creationCompletedAt;
  const isNpc = aggregate.character.isNpc;
  const archivedNpc = isNpc && aggregate.character.archivedAt !== null;
  const creationAutosaveEnabled = !isNpc && !aggregate.profile.creationCompletedAt && !archivedNpc;
  const creationBase = useMemo(() => characterAggregateToDraft(aggregate), [aggregate]);
  const recoveryScope = useMemo(() => ({ viewerId: viewerUserId, characterId: aggregate.character.id, campaignId: aggregate.campaign.id,
    access: canAccessPrivateGod ? "owner" as const : accessAsManager ? "manager" as const : "player" as const }),
  [viewerUserId, aggregate.character.id, aggregate.campaign.id, canAccessPrivateGod, accessAsManager]);
  const creationRecovery = useCharacterCreationRecovery({ scope: recoveryScope, enabled: creationAutosaveEnabled,
    base: creationBase, draft, dirty, tab: activeTab, onRestore: restoreCreationDraft });
  const recoveryBusy = !creationRecovery.ready || creationRecovery.restoring;
  const editorDisabled = playerLocked || archivedNpc || saving || recoveryBusy;

  async function restoreCreationDraft(entry: StoredCreationAutosave, isCurrent: () => boolean) {
    try {
      const recovered = entry.value.draft;
      const race = recovered.profile.raceId === null ? null : recovered.profile.raceId === aggregate.profile.raceId ? aggregate.selectedRace
        : await getAllowedRaceForCharacter(aggregate.character.id, recovered.profile.raceId, accessAsManager);
      if (!isCurrent()) return false;
      nextDraftId.current = Math.min(-1_000_000, ...recovered.skillAllocations.map(row => row.draftId - 1));
      nextItemInstanceDraftId.current = Math.min(-2_000_000, ...recovered.itemInstances.map(row => row.draftId - 1));
      setSelectedRace(race); setDraft(recovered); setDirty(true);
      setActiveTab(entry.value.tab === "god" && !canAccessPrivateGod ? "identity" : entry.value.tab);
      setFeedback({ kind: "success", message: "Recovered your autosaved creation draft from this device. Save Character updates the saved record." });
      return true;
    } catch (error) {
      if (isCurrent()) setFeedback({ kind: "error", message: error instanceof Error ? `Your draft is retained. ${error.message}` : "Your draft is retained, but its Race could not be loaded." });
      return false;
    }
  }
  const returnHref = backHref ?? (accessAsManager ? "/heavens" : "/realms");
  function confirmNavigation(event: MouseEvent<HTMLAnchorElement>, destination: string) {
    if (!dirty) return;
    event.preventDefault();
    void preserveScroll(() => setExitHref(destination));
  }
  const visibleTabs = getCharacterCreationTabs(canAccessPrivateGod);
  const readiness = useMemo(
    () => evaluateCharacterReadiness(draft, aggregate, selectedRace),
    [aggregate, draft, selectedRace],
  );
  const manaProfiles = useMemo(
    () => getCharacterManaProfiles(
      draft,
      aggregate.skillCatalog,
      selectedRace,
      draft.profile.baseMagicSteps,
    ),
    [aggregate.skillCatalog, draft, selectedRace],
  );
  const ranks = useMemo(
    () => getCharacterSkillRanks(draft, aggregate.skillCatalog, selectedRace),
    [aggregate.skillCatalog, draft, selectedRace],
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const childrenByParent = useMemo(() => {
    const result = new Map<number, CharacterSkillReference[]>();
    const skills = new Map(aggregate.skillCatalog.map((skill) => [skill.id, skill]));
    for (const relationship of aggregate.skillRelationships) {
      if (relationship.relationshipType.toLowerCase() !== "parent") continue;
      const child = skills.get(relationship.skillId);
      if (!child) continue;
      const children = result.get(relationship.relatedSkillId) ?? [];
      if (!children.some((candidate) => candidate.id === child.id)) children.push(child);
      result.set(relationship.relatedSkillId, children);
    }
    for (const children of result.values()) {
      children.sort((left, right) => left.name.localeCompare(right.name));
    }
    return result;
  }, [aggregate.skillCatalog, aggregate.skillRelationships]);

  const skillGroups = useMemo(() => {
    const childIds = new Set(
      aggregate.skillRelationships
        .filter((relationship) => relationship.relationshipType.toLowerCase() === "parent")
        .map((relationship) => relationship.skillId),
    );
    const groups = new Map<string, CharacterSkillReference[]>();
    for (const skill of aggregate.skillCatalog) {
      if (skill.archived && !draft.skillAllocations.some(({ skillId }) => skillId === skill.id)) continue;
      if (childIds.has(skill.id) || (skill.tier !== null && skill.tier > 1)) continue;
      if (!characterSkillChoiceAccess(aggregate, draft.skillAllocations, skill.id, null).allowed && !draft.skillAllocations.some(row => row.skillId === skill.id)) continue;
      const key = getCharacterSkillGroupKey(skill);
      const rows = groups.get(key) ?? [];
      rows.push(skill);
      groups.set(key, rows);
    }
    return [
      ...CHARACTER_ATTRIBUTE_KEYS.map((key) => ({
        key,
        label: CHARACTER_ATTRIBUTE_LABELS[key],
        skills: (groups.get(key) ?? []).sort((left, right) => left.name.localeCompare(right.name)),
      })),
      { key: "SPECIAL", label: "Special Abilities", skills: (groups.get("SPECIAL") ?? []).sort((left, right) => left.name.localeCompare(right.name)) },
      { key: "OTHER", label: "Other Skills", skills: (groups.get("OTHER") ?? []).sort((left, right) => left.name.localeCompare(right.name)) },
    ].filter((group) => group.skills.length > 0);
  }, [aggregate, draft.skillAllocations]);

  function change(updater: (current: CharacterDraft) => CharacterDraft) {
    if (editorDisabled) return;
    setDraft((current) => updater(current));
    setDirty(true);
    setFeedback(null);
  }

  async function chooseRace(value: string) {
    if (editorDisabled) return;
    await preserveScroll(async () => {
      if (!value) {
        setSelectedRace(null);
        if (draft.spriteAppearance?.document?.primary) setAppearanceRaceNotice(true);
        change((current) => ({
          ...current,
          ...(current.spriteAppearance?.document ? { spriteAppearance: { ...current.spriteAppearance, document: { ...current.spriteAppearance.document, primary: null, forms: current.spriteAppearance.document.forms.map(form => ({ id: form.id, name: form.name, artwork: form.artwork })) } } } : {}),
          profile: { ...current.profile, raceId: null },
          skillAllocations: reconcileRacialSkillAnchors(current.skillAllocations, null, aggregate.skillRelationships, () => nextDraftId.current--, characterCampaignSkillAccess(aggregate)),
        }));
        return;
      }
      setRaceLoading(true);
      setFeedback(null);
      try {
        const race = await getAllowedRaceForCharacter(aggregate.character.id, Number(value), accessAsManager);
        const changesBodyFamily = selectedRace?.spriteFoundation?.bodyFamily !== race.spriteFoundation?.bodyFamily;
        if (changesBodyFamily && draft.spriteAppearance?.document?.primary) setAppearanceRaceNotice(true);
        setSelectedRace(race);
        change((current) => {
          const attributes = { ...current.attributes };
          for (const key of CHARACTER_ATTRIBUTE_KEYS) {
            const cap = getRaceAttributeCap(race, key);
            if (cap !== null) attributes[key] = Math.min(attributes[key], cap);
          }
          return {
            ...current,
            attributes,
            profile: { ...current.profile, raceId: race.race.id },
            ...(current.spriteAppearance?.document && current.profile.raceId !== race.race.id ? { spriteAppearance: { ...current.spriteAppearance, document: { ...current.spriteAppearance.document, primary: changesBodyFamily ? null : current.spriteAppearance.document.primary, forms: current.spriteAppearance.document.forms.map(form => ({ id: form.id, name: form.name, artwork: form.artwork })) } } } : {}),
            skillAllocations: reconcileRacialSkillAnchors(current.skillAllocations, race, aggregate.skillRelationships, () => nextDraftId.current--, characterCampaignSkillAccess(aggregate)),
          };
        });
      } catch (error) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "The selected Race could not be loaded." });
      } finally {
        setRaceLoading(false);
      }
    });
  }

  function setAttribute(key: CharacterAttributeKey, requested: number) {
    if (playerLocked || archivedNpc) return;
    const otherPoints = getAttributePointsUsed(draft) - draft.attributes[key];
    const budgetMaximum = Math.max(0, aggregate.campaign.attributePoints - otherPoints);
    const cap = getRaceAttributeCap(selectedRace, key);
    const maximum = godMode ? Number.MAX_SAFE_INTEGER : cap === null ? budgetMaximum : Math.min(budgetMaximum, cap);
    const value = Math.min(Math.max(0, requested), maximum);
    change((current) => ({ ...current, attributes: { ...current.attributes, [key]: value } }));
  }

  function getRootSkillForPath(skillId: number, parentDraftId: number | null) {
    let rootSkillId = skillId;
    let cursor = parentDraftId;
    const visited = new Set<number>();
    while (cursor !== null && !visited.has(cursor)) {
      visited.add(cursor);
      const parent = draft.skillAllocations.find((allocation) => allocation.draftId === cursor);
      if (!parent) break;
      rootSkillId = parent.skillId;
      cursor = parent.parentDraftId;
    }
    return aggregate.skillCatalog.find((skill) => skill.id === rootSkillId) ?? null;
  }

  function setSkillPoints(skillId: number, parentDraftId: number | null, requested: number, assigned?: boolean) {
    if (playerLocked || archivedNpc) return;
    const currentAllocation = allocationFor(draft, skillId, parentDraftId);
    const currentPoints = currentAllocation?.points ?? 0;
    const skill = aggregate.skillCatalog.find((candidate) => candidate.id === skillId);
    if (!skill) return;
    if (assigned !== undefined && !godMode) return;
    const specialAbilityGranted = assigned ?? (currentAllocation?.specialAbilityGranted === true || godMode && isSpecialAbilitySkill(skill));
    const racialGrant = getRacialSkillGrant(selectedRace, skillId);
    const remainingWithCurrent = aggregate.campaign.skillPoints - getSkillPointsUsed(draft) + currentPoints;
    const rulesMaximum = godMode
      ? getPurchasedSkillMaximum(skill, aggregate.campaign.maxPointsInSkill, racialGrant.minimum)
      : getCreationPurchasedSkillMaximum(skill, aggregate.campaign.maxStartingSkill, aggregate.campaign.maxPointsInSkill, racialGrant.minimum);
    const maximum = Math.min(rulesMaximum, godMode ? rulesMaximum : Math.max(0, remainingWithCurrent));
    const points = Math.min(Math.max(0, requested), maximum);
    const rootSkill = getRootSkillForPath(skillId, parentDraftId);
    const unlockThreshold = rootSkill ? getSkillUnlockThreshold(rootSkill, aggregate.campaign.pointsToUnlockNextTier) : aggregate.campaign.pointsToUnlockNextTier;

    change((current) => {
      let allocations = [...current.skillAllocations];
      const existing = allocationFor(current, skillId, parentDraftId);
      if (!existing && (points > 0 || racialGrant.minimum > 0 || specialAbilityGranted)) {
        allocations.push({ draftId: nextDraftId.current--, skillId, parentDraftId, points, ...(specialAbilityGranted ? { specialAbilityGranted: true } : {}) });
      } else if (existing && points <= 0) {
        if (racialGrant.minimum > 0 || specialAbilityGranted) {
          if (racialGrant.minimum < unlockThreshold) allocations = removeSkillAllocationDescendants(allocations, existing.draftId);
          allocations = allocations.map((allocation) => allocation.draftId === existing.draftId ? { ...allocation, points: 0, specialAbilityGranted } : allocation);
        } else {
          allocations = removeSkillAllocationDescendants(allocations, existing.draftId).filter((allocation) => allocation.draftId !== existing.draftId);
        }
      } else if (existing) {
        allocations = allocations.map((allocation) => allocation.draftId === existing.draftId ? { ...allocation, points, specialAbilityGranted } : allocation);
        if (points + racialGrant.minimum < unlockThreshold) allocations = removeSkillAllocationDescendants(allocations, existing.draftId);
      }
      return { ...current, skillAllocations: allocations };
    });
  }

  function currentFunds() {
    return godMode || Boolean(aggregate.profile.creationCompletedAt)
      ? draft.profile.creditsRemaining
      : getStartingFundsRemaining(draft, getCreationPurchaseBudget(aggregate));
  }

  function characterPurse(canonicalCredits = currentFunds()) {
    return godMode || Boolean(aggregate.profile.creationCompletedAt)
      ? getStoredCampaignMoneyBreakdown(canonicalCredits, aggregate.campaign.currencySystem, aggregate.campaign.derivedCurrencies, draft.currencyHoldings)
      : getCampaignMoneyBreakdown(canonicalCredits, aggregate.campaign.currencySystem, aggregate.campaign.derivedCurrencies);
  }

  function campaignMoney(canonicalCredits: number) {
    return formatCampaignMoney(canonicalCredits, aggregate.campaign.currencySystem, aggregate.campaign.derivedCurrencies);
  }

  function changeItemQuantity(itemId: number, requestedQuantity: number) {
    if (playerLocked || archivedNpc) return;
    const catalogItem = aggregate.authorizedItems.find((item) => item.id === itemId);
    if (!catalogItem || (catalogItem.credits !== null && catalogItem.credits < 0)) return;
    const existing = draft.items.find((item) => item.itemId === itemId);
    const existingInstance = draft.itemInstances.find((instance) => instance.itemId === itemId);
    const unitCostCredits = catalogItem.credits ?? existing?.unitCostCredits ?? existingInstance?.unitCostCredits ?? 0;
    if (!godMode && catalogItem.credits === null) return;
    const spentWithoutItem = getOwnedItemPurchaseCost({
      stacks: draft.items.filter((item) => item.itemId !== itemId),
      instances: draft.itemInstances.filter((instance) => instance.itemId !== itemId),
    });
    const savedStack = aggregate.items.find(item => item.itemId === itemId);
    const savedQuantity = getOwnedItemQuantity(itemId, aggregate.items, aggregate.itemInstances);
    const savedCost = getOwnedItemPurchaseCost({ stacks: aggregate.items.filter(item => item.itemId === itemId), instances: aggregate.itemInstances.filter(item => item.itemId === itemId) });
    const maximumQuantity = godMode ? Number.MAX_SAFE_INTEGER : unitCostCredits === 0 ? 999 : Math.max(0, savedQuantity + Math.floor((getCreationPurchaseBudget(aggregate) - spentWithoutItem - savedCost) / unitCostCredits));
    const quantity = Math.min(Math.max(0, Math.trunc(requestedQuantity)), maximumQuantity);
    if (getItemOwnershipStrategy(catalogItem.runtimeProfile, catalogItem.isFirearm === true || catalogItem.isMagazine === true || catalogItem.isContainer === true || catalogItem.isCreatureVessel === true, catalogItem.powerResource) === "instance") {
      change((current) => ({
        ...current,
        items: current.items.filter((item) => item.itemId !== itemId),
        itemInstances: resizeDraftOwnedItemInstances({
          current: current.itemInstances,
          itemId,
          quantity,
          unitCostCredits,
          runtimeProfile: catalogItem.runtimeProfile,
          requiresExactInstance: catalogItem.isFirearm === true || catalogItem.isMagazine === true || catalogItem.isContainer === true || catalogItem.isCreatureVessel === true,
          powerResource: catalogItem.powerResource,
          createDraftId: () => nextItemInstanceDraftId.current--,
        }),
      }));
      return;
    }
    const stackCost = getStartingStackUnitCost(savedStack, quantity, catalogItem.credits) ?? unitCostCredits;
    change((current) => ({
      ...current,
      items: quantity === 0
        ? current.items.filter((item) => item.itemId !== itemId)
        : existing
          ? current.items.map((item) => item.itemId === itemId ? { ...item, quantity, unitCostCredits: stackCost } : item)
          : [...current.items, { itemId, quantity, unitCostCredits: stackCost }],
    }));
  }

  function removeItemInstance(draftId: number) {
    if (playerLocked || archivedNpc) return;
    change((current) => ({
      ...current,
      itemInstances: removeDraftOwnedItemInstance(current.itemInstances, draftId),
    }));
  }

  function changeAdministrativeNumber(field: "fame" | "experience" | "totalExperience" | "quintessence" | "totalQuintessence" | "hpMultiplierSteps" | "baseMovementSteps" | "baseMagicSteps" | "creditsRemaining", value: number) {
    if (!canAccessPrivateGod) return;
    change((current) => ({
      ...current,
      profile: {
        ...current.profile,
        [field]: ["hpMultiplierSteps", "baseMovementSteps", "baseMagicSteps"].includes(field)
          ? Math.max(0, Math.trunc(value))
          : Math.max(0, value),
      },
    }));
  }

  function changeCurrency(currencyId: number, requested: number) {
    if (!canAccessPrivateGod) return;
    const purse = characterPurse(draft.profile.creditsRemaining);
    const currencyHoldings = purse.entries.map((entry) => ({ currencyId: entry.id, quantity: entry.id === currencyId ? Math.max(0, Math.trunc(requested)) : entry.quantity }));
    const creditsRemaining = getCanonicalCreditsFromHoldings(aggregate.campaign.derivedCurrencies, currencyHoldings, purse.remainderCredits);
    change((current) => ({ ...current, profile: { ...current.profile, creditsRemaining }, currencyHoldings }));
  }

  async function rollFate() {
    if (saving || !aggregate.campaign.fatePolicy) return;
    setSaving(true);
    try {
      const result = await rollStartingFate(aggregate.character.id,aggregate.campaign.fatePolicy);
      setAggregate(current=>({...current,profile:{...current.profile,fatePoints:result.award}}));
      change(current=>({...current,profile:{...current.profile,fatePoints:result.award}}));
      setFeedback({kind:"success",message:"Rolled " + result.face + " on 1d10. Saved " + result.award + " Fate Points."});
    } catch(error) {
      setFeedback({kind:"error",message:error instanceof Error ? error.message : "Could not confirm this roll. Reload before retrying."});
    } finally {setSaving(false);}
  }

  async function persist(completeCreation = false) {
    if (saving || playerLocked || !creationRecovery.ready || creationRecovery.restoring || raceLoading) return;
    await preserveScroll(async () => {
      setSaving(true);
      setFeedback(null);
      try {
        const saved = await saveCharacter(aggregate.character.id, draft, completeCreation, accessAsManager);
        const [refreshedHealth, refreshedMana, refreshedEffects, refreshedEquipmentState, refreshedChargeState] = await Promise.all([
          getActiveHealth(aggregate.character.id),
          getActiveMana(aggregate.character.id),
          getActiveEffects(aggregate.character.id, godMode),
          getCharacterEquipmentState(aggregate.character.id),
          getCharacterItemChargeState(aggregate.character.id),
        ]);
        const savedDraft = characterAggregateToDraft(saved);
        setAggregate(saved);
        setActiveHealth(refreshedHealth);
        setActiveMana(refreshedMana);
        setActiveEffects(refreshedEffects);
        setEquipmentState(refreshedEquipmentState);
        setChargeState(refreshedChargeState);
        setSelectedRace(saved.selectedRace);
        setDraft({
          ...savedDraft,
          skillAllocations: reconcileRacialSkillAnchors(savedDraft.skillAllocations, saved.selectedRace, saved.skillRelationships, () => nextDraftId.current--, characterCampaignSkillAccess(saved)),
        });
        setDirty(false);
        creationRecovery.clearSaved();
        setConfirmCompletion(false);
        if (completeCreation) setActiveTab("identity");
        setFeedback({
          kind: "success",
          message: completeCreation
            ? "Character creation is complete. The Player creation record is now permanently locked."
            : godMode ? "G.O.D. changes were saved to the Character record." : "Character draft saved.",
        });
      } catch (error) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "The Character could not be saved." });
      } finally {
        setSaving(false);
      }
    });
  }

  async function refreshAfterRuntimeMutation() {
    await preserveScroll(async () => {
      const [refreshed, refreshedHealth, refreshedMana, refreshedEffects, refreshedEquipmentState, refreshedChargeState] = await Promise.all([
        getCharacter(aggregate.character.id, accessAsManager),
        getActiveHealth(aggregate.character.id),
        getActiveMana(aggregate.character.id),
        getActiveEffects(aggregate.character.id, godMode),
        getCharacterEquipmentState(aggregate.character.id),
        getCharacterItemChargeState(aggregate.character.id),
      ]);
      const refreshedDraft = characterAggregateToDraft(refreshed);
      setAggregate(refreshed);
      setActiveHealth(refreshedHealth);
      setActiveMana(refreshedMana);
      setActiveEffects(refreshedEffects);
      setEquipmentState(refreshedEquipmentState);
      setChargeState(refreshedChargeState);
      setSelectedRace(refreshed.selectedRace);
      setDraft({
        ...refreshedDraft,
        skillAllocations: reconcileRacialSkillAnchors(
          refreshedDraft.skillAllocations,
          refreshed.selectedRace,
          refreshed.skillRelationships,
          () => nextDraftId.current--,
          characterCampaignSkillAccess(refreshed),
        ),
      });
      setFeedback({ kind: "success", message: "Character runtime state was refreshed." });
    });
  }

  const statusPurse = characterPurse();

  return (
    <main className="character-page character-page--sheet">
      <header className="character-header">
        <Link href={returnHref} className="font-evanescent character-logo" onClick={(event) => confirmNavigation(event, returnHref)}>SERRIAN<br />TIDE</Link>
        <div className="character-header__identity">
          <p>{isNpc ? "NPC CHARACTER SHEET" : "CHARACTER SHEET"}</p>
          <h1 className="font-sans">{draft.name || (isNpc ? "New NPC" : "New Character")}</h1>
          <span>Campaign: {aggregate.campaign.name} · {isNpc ? `Role: ${draft.npcRoleLabel || "Not set"} · ${archivedNpc ? "Archived NPC" : "Active NPC"}` : `Player: ${aggregate.character.playerUsername}`}</span>
        </div>
        <div className="character-header__actions"><Link href={returnHref} onClick={(event) => confirmNavigation(event, returnHref)}>← {backLabel}</Link></div>
      </header>

      <CharacterPrintCenter aggregate={aggregate} dirty={dirty} godMode={accessAsManager} />

      <section className="character-status-strip" aria-live="polite">
        {!aggregate.profile.creationCompletedAt ? <><div><span>Attributes</span><strong>{displayNumber(readiness.attributesUsed)}{isNpc ? " total" : ` / ${displayNumber(aggregate.campaign.attributePoints)}`}</strong></div>
        <div><span>Skills</span><strong>{displayNumber(readiness.skillPointsUsed)}{isNpc ? " invested" : ` / ${displayNumber(aggregate.campaign.skillPoints)}`}</strong></div>
        <div><span>Race</span><strong>{readiness.raceComplete ? "✓" : "—"}</strong></div>
        <div><span>Story</span><strong>{readiness.storyComplete ? "✓" : "—"}</strong></div>
        <div><span>Equipment</span><strong>{readiness.equipmentComplete ? "✓" : "—"}</strong></div>
        </> : null}
        <div><span>{aggregate.profile.creationCompletedAt || godMode ? "Current Funds" : "Starting Funds"}</span><strong>{statusPurse.formatted}</strong></div>
        <div className="character-status-strip__state"><span>Status</span><strong>{godMode ? canAccessPrivateGod ? "Campaign Owner" : "Admin Record Access" : playerLocked ? "Creation Complete" : readiness.ready ? "Character Ready" : "Character Draft"}</strong><small>{dirty ? creationAutosaveEnabled && creationRecovery.savedAt ? "Draft autosaved on this device" : "Unsaved changes" : "Saved record"}</small></div>
        {!playerLocked ? <div className="character-status-strip__actions"><button type="button" disabled={saving || !dirty || archivedNpc || !creationRecovery.ready || creationRecovery.restoring || raceLoading} onClick={() => void persist(false)}>{saving ? "Saving…" : isNpc ? "Save NPC" : "Save Character"}</button>{!isNpc && readiness.ready && !aggregate.profile.creationCompletedAt ? <button type="button" className="is-primary" disabled={editorDisabled || raceLoading} onClick={() => void preserveScroll(() => setConfirmCompletion(true))}>Complete Character</button> : null}</div> : null}
      </section>

      {feedback ? <p className={`character-feedback is-${feedback.kind}`}>{feedback.message}</p> : null}
      {creationAutosaveEnabled ? <p className="character-creation-autosave" role="status">
        {creationRecovery.restoring ? "Recovering your creation draft…" : !creationRecovery.ready ? "Checking your device for a creation draft…"
          : dirty && !creationRecovery.savedAt && creationRecovery.error ? "Device draft backup is unavailable. Use Save Character before leaving."
          : dirty && creationRecovery.savedAt ? "Draft autosaved on this device. Save Character updates the saved record."
          : "Creation drafts autosave on this device as you edit. Save Character updates the saved record."}
      </p> : null}
      {creationRecovery.error ? <p className="character-feedback is-error" role="alert">{creationRecovery.error}</p> : null}
      {creationRecovery.candidates.length ? <section className="character-draft-recovery" aria-label="Recover Character draft">
        <h2>Recover a creation draft</h2>
        <p>The saved Character has changed or several drafts are available. Choose the work you want to continue. Other drafts remain on this device.</p>
        <div>{creationRecovery.candidates.map(entry => <button key={entry.key} type="button" disabled={creationRecovery.restoring} onClick={() => void creationRecovery.restore(entry)}>
          Recover {entry.value.draft.name || "unnamed Character"} · {new Date(entry.value.savedAt).toLocaleString()}
        </button>)}<button type="button" disabled={creationRecovery.restoring} onClick={() => creationRecovery.useSaved()}>Discard listed drafts and use saved Character</button></div>
      </section> : null}
      {archivedNpc ? <p className="character-feedback is-error">This NPC is archived and read-only. Restore it from the NPC Master Sheet before saving changes.</p> : null}

      {<CharacterFormPreviewViewer key={`${aggregate.character.id}:${draft.profile.raceId}`} aggregate={aggregate} draft={draft} race={selectedRace} />}

      <CurrentFormPanel characterId={aggregate.character.id} disabled={dirty || saving || recoveryBusy || raceLoading || archivedNpc} onChanged={refreshAfterRuntimeMutation} />

      <div className="character-workspace">
        <nav className="character-tabs" role="tablist" aria-label="Character sheet sections" onKeyDown={(event) => {
          const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
          if (!keys.includes(event.key)) return;
          event.preventDefault();
          const index = visibleTabs.findIndex((tab) => tab.id === activeTab);
          const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? visibleTabs.length - 1
            : (index + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1) + visibleTabs.length) % visibleTabs.length;
          const next = visibleTabs[nextIndex].id;
          void preserveScroll(() => { setActiveTab(next); document.getElementById(`character-tab-${next}`)?.focus({ preventScroll: true }); });
        }}>
          {visibleTabs.map((tab) => <button key={tab.id} id={`character-tab-${tab.id}`} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls={`character-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1} className={activeTab === tab.id ? "is-active" : ""} onClick={() => void preserveScroll(() => setActiveTab(tab.id))}><span>{tab.label}</span>{!aggregate.profile.creationCompletedAt && tabStatus(tab.id, readiness) ? <i aria-hidden="true">✓</i> : null}</button>)}
        </nav>
        <section className="character-editor" role="tabpanel" id={`character-panel-${activeTab}`} aria-labelledby={`character-tab-${activeTab}`} tabIndex={0}>
          {godMode ? canOperateRuntime ? <aside className="character-admin-notice"><strong>G.O.D. administrative access is active.</strong><span>You may edit the full record even after Player creation is complete.</span></aside> : <aside className="character-admin-notice is-locked"><strong>Administrator record access is active.</strong><span>Live Campaign state is read-only. Only a G.O.D. who owns this Campaign can operate Health, Mana, effects, Equipment State, Item Charges, Items, or Abilities.</span></aside> : playerLocked ? <aside className="character-admin-notice is-locked"><strong>Character creation is complete.</strong><span>Identity, Attributes, starting Skills, Story, and starting Equipment are read-only.</span></aside> : null}
          {activeTab === "identity" ? <IdentityTab rollFate={rollFate} draft={draft} aggregate={aggregate} selectedRace={selectedRace} disabled={editorDisabled} godMode={godMode} raceLoading={raceLoading} onChange={change} onChooseRace={chooseRace} /> : null}
          {activeTab === "appearance" && <>
            {appearanceRaceNotice && <p role="status">The previous body doesn’t fit the new race. Choose a compatible sprite, or leave the appearance unassigned.</p>}
            <AppearancePanel key={`${aggregate.character.id}:${aggregate.spriteAppearance?.revision ?? 0}`} actorId={viewerUserId} subject={{ kind: "character", id: aggregate.character.id }} disabled={saving || recoveryBusy || raceLoading || archivedNpc} draftFoundation={selectedRace?.spriteFoundation ?? null}
              staged={playerLocked ? undefined : draft.spriteAppearance} onStage={playerLocked ? undefined : value => change(current => ({ ...current, spriteAppearance: value }))} />
          </>}
          {activeTab === "attributes" && !playerLocked ? <AttributesTab draft={draft} aggregate={aggregate} race={selectedRace} disabled={editorDisabled} godMode={godMode} onSetAttribute={setAttribute} /> : null}
          {activeTab === "skills" && !playerLocked ? <SkillsTab draft={draft} aggregate={aggregate} race={selectedRace} disabled={editorDisabled} godMode={godMode} enforceCampaignTierLimits={enforceCampaignTierLimits} ranks={ranks} manaProfiles={manaProfiles} childrenByParent={childrenByParent} skillGroups={skillGroups} activeSkillGroup={activeSkillGroup} onSelectSkillGroup={(group) => void preserveScroll(() => setActiveSkillGroup(group))} onSetSkillPoints={setSkillPoints} onShowDescription={(skill) => void preserveScroll(() => setDescribedSkill(skill))} /> : null}
          {activeTab === "story" ? <StoryTab draft={draft} disabled={editorDisabled} onChange={change} /> : null}
          {activeTab === "equipment" && !aggregate.profile.creationCompletedAt ? <EquipmentTab draft={draft} aggregate={aggregate} disabled={editorDisabled} godMode={godMode} filter={equipmentFilter} search={equipmentSearch} purse={characterPurse()} onFilter={(filter) => void preserveScroll(() => setEquipmentFilter(filter))} onSearch={setEquipmentSearch} onQuantityChange={(itemId, quantity) => void preserveScroll(() => changeItemQuantity(itemId, quantity))} onRemoveInstance={(draftId) => void preserveScroll(() => removeItemInstance(draftId))} campaignMoney={campaignMoney} /> : null}
          {activeTab === "god" && canAccessPrivateGod ? <>{canOperateRuntime ? <IndividualEvolutionPanel characterId={aggregate.character.id} disabled={dirty || saving || recoveryBusy || raceLoading} onChanged={refreshAfterRuntimeMutation} /> : null}<GodControlsTab disabled={editorDisabled} draft={draft} aggregate={aggregate} selectedRace={selectedRace} purse={characterPurse(draft.profile.creditsRemaining)} onNumberChange={changeAdministrativeNumber} onCurrencyChange={changeCurrency} />
            <ActiveHealthPanel health={activeHealth} disabled={dirty || saving || recoveryBusy || archivedNpc} onHealthChange={setActiveHealth} />
            <ActiveManaPanel mana={activeMana} disabled={dirty || saving || recoveryBusy || archivedNpc} onManaChange={setActiveMana} />
            <ActiveEffectsPanel state={activeEffects} godMode={canOperateRuntime} disabled={dirty || saving || recoveryBusy || archivedNpc} skillOptions={aggregate.skillCatalog.filter(({ archived }) => !archived).map(({ id, name }) => ({ id, name }))} movementModes={selectedRace?.movementModes.map(({ movementMode }) => movementMode) ?? []} onChange={setActiveEffects} />
          </> : null}
          {activeTab === "skills" && !godMode && !isNpc && <FrequentSkills account={viewerUserId} character={aggregate.character.id}
            skills={aggregate.skillAllocations.map(s=>({id:s.id,name:s.skillName,points:s.points}))}/>}
          {activeTab === "attributes" || activeTab === "skills" || activeTab === "equipment" ? <CharacterSheet viewerUserId={viewerUserId} onInventoryVersionChange={(version) => { setAggregate(current => ({ ...current, profile: { ...current.profile, commerceVersion: version } })); setDraft(current => ({ ...current, expectedCommerceVersion: version })); }} section={activeTab} showAttributeTable={playerLocked} showSkillTable={playerLocked} aggregate={aggregate} draft={draft} selectedRace={selectedRace} activeHealth={activeHealth} onActiveHealthChange={setActiveHealth} activeMana={activeMana} onActiveManaChange={setActiveMana} activeManaDisabled={dirty || saving || recoveryBusy} itemUseDisabled={dirty || saving || recoveryBusy || itemUseTimingBlocked || !canOperateRuntime} itemUseDisabledReason={!canOperateRuntime ? "Live Campaign state is read-only for administrators who do not own this Campaign as a G.O.D." : itemUseTimingBlocked ? "G.O.D. TIMING RULING REQUIRED: direct Item use is unavailable while Initiative is active." : undefined} onItemUseComplete={refreshAfterRuntimeMutation} onDerivedAbilityChange={refreshAfterRuntimeMutation} activeEffects={activeEffects} onActiveEffectsChange={setActiveEffects} equipmentState={equipmentState} onEquipmentStateChange={setEquipmentState} equipmentStateDisabled={dirty || saving || recoveryBusy} chargeState={chargeState} onChargeStateChange={acceptChargeState} chargeStateDisabled={dirty || saving || recoveryBusy} godMode={godMode} canOperateRuntime={canOperateRuntime} /> : null}
          {activeTab === "equipment" && equipmentContent ? <details className="character-equipment-disclosure"><summary>Weapon Checks</summary>{equipmentContent}</details> : null}
          {!godMode && !playerLocked && !readiness.ready && readiness.issues.length ? <aside className="character-issues"><h3>Before this Character is ready</h3><ul>{readiness.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul></aside> : null}
        </section>
      </div>

      {confirmCompletion ? <div className="character-dialog-backdrop" role="presentation"><section role="alertdialog" aria-modal="true" aria-labelledby="complete-character-title"><h2 id="complete-character-title">Complete this Character?</h2><p>This permanently locks Player Character creation. Later changes use their controlled workflows.</p><div><button type="button" onClick={() => void preserveScroll(() => setConfirmCompletion(false))}>Keep Editing</button><button type="button" className="is-primary" disabled={editorDisabled || raceLoading} onClick={() => void persist(true)}>Complete Character</button></div></section></div> : null}
      {exitHref ? <div className="character-dialog-backdrop" role="presentation"><section role="alertdialog" aria-modal="true" aria-labelledby="exit-character-title"><h2 id="exit-character-title">Unsaved changes</h2><p>{creationAutosaveEnabled && creationRecovery.savedAt ? "Your creation draft is saved on this device. You can leave and recover it when you return." : "Leave this Character and discard the changes you have not saved?"}</p><div><button type="button" onClick={() => void preserveScroll(() => setExitHref(null))}>Keep Editing</button>{creationAutosaveEnabled && creationRecovery.savedAt ? <Link href={exitHref}>Leave and Keep Draft</Link> : null}<Link href={exitHref} onClick={() => creationRecovery.discard()}>Discard Changes</Link></div></section></div> : null}
      {describedSkill ? <div className="character-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) void preserveScroll(() => setDescribedSkill(null)); }}><section className="character-skill-description" role="dialog" aria-modal="true" aria-labelledby="skill-description-title"><header><div><p>SKILL DESCRIPTION</p><h2 id="skill-description-title">{describedSkill.name}</h2></div><button type="button" aria-label="Close Skill description" onClick={() => void preserveScroll(() => setDescribedSkill(null))}>×</button></header><div className="character-skill-description__facts"><span>{getSkillTierLabel(describedSkill)}</span>{describedSkill.primaryAttribute ? <span>Primary: {normalizeSkillAttributeKey(describedSkill.primaryAttribute) ?? describedSkill.primaryAttribute}</span> : null}{describedSkill.secondaryAttribute ? <span>Secondary: {normalizeSkillAttributeKey(describedSkill.secondaryAttribute) ?? describedSkill.secondaryAttribute}</span> : null}{describedSkill.spellLevel ? <span>Spell Level: {describedSkill.spellLevel}</span> : null}{describedSkill.manaCost !== null ? <span>Mana Cost: {displayNumber(describedSkill.manaCost)}</span> : null}</div><p>{describedSkill.definition.trim() || "No description is currently recorded for this Skill."}</p><footer><button type="button" onClick={() => void preserveScroll(() => setDescribedSkill(null))}>Close</button></footer></section></div> : null}
    </main>
  );
}

function tabStatus(tab: CharacterCreationTab, readiness: CharacterReadiness) {
  if (tab === "identity") return readiness.identityComplete && readiness.raceComplete;
  if (tab === "appearance") return false;
  if (tab === "attributes") return readiness.attributesComplete;
  if (tab === "skills") return readiness.skillsComplete;
  if (tab === "story") return readiness.storyComplete;
  if (tab === "equipment") return readiness.equipmentComplete;
  if (tab === "god") return true;
  return readiness.ready;
}

function IdentityTab({ rollFate, draft, aggregate, selectedRace, disabled, godMode, raceLoading, onChange, onChooseRace }: { rollFate:()=>Promise<void>; draft: CharacterDraft; aggregate: CharacterAggregate; selectedRace: CharacterRaceAggregate | null; disabled: boolean; godMode: boolean; raceLoading: boolean; onChange: (updater: (current: CharacterDraft) => CharacterDraft) => void; onChooseRace: (value: string) => Promise<void> }) {
  const profile = draft.profile;
  const setProfile = (update: Partial<CharacterDraft["profile"]>) => onChange((current) => ({ ...current, profile: { ...current.profile, ...update } }));
  const race = selectedRace?.race;
  return <div className="character-section character-form-grid">
    <SectionHeading eyebrow="PERSONAL RECORD" title="Identity" detail="Fields marked Required determine readiness." wide />
    <section className="character-tracking character-field--wide" aria-label="Character tracking totals">
      <p>Progression totals. Read-only here; your Campaign creator manages adjustments.</p>
      <dl>{([["Fame", profile.fame], ["Experience", profile.experience], ["Total Experience", profile.totalExperience], ["Quintessence", profile.quintessence], ["Total Quintessence", profile.totalQuintessence]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayNumber(value)}</dd></div>)}</dl>
    </section>
    <Field label={`${aggregate.character.isNpc ? "NPC Name" : "Character Name"} · Required`}><input disabled={disabled} value={draft.name} onChange={(event) => onChange((current) => ({ ...current, name: event.target.value }))} /></Field>
    {aggregate.character.isNpc ? <Field label="Role / Label · Required"><input disabled={disabled} value={draft.npcRoleLabel ?? ""} onChange={(event) => onChange((current) => ({ ...current, npcRoleLabel: event.target.value }))} /></Field> : null}
    <Field label={aggregate.character.isNpc ? "Record Type" : "Player"}><input readOnly value={aggregate.character.isNpc ? "Non-Player Character" : aggregate.character.playerUsername} /></Field>
    <Field label="Campaign"><input readOnly value={aggregate.campaign.name} /></Field>
    <Field label="Race · Required"><select disabled={disabled || raceLoading} value={draft.profile.raceId ?? ""} onChange={(event) => void onChooseRace(event.target.value)}><option value="">Choose a Campaign Race</option>{aggregate.allowedRaces.map((entry) => <option key={entry.id} value={entry.id} disabled={entry.archived}>{entry.name}{entry.archived ? " · Archived" : ""}</option>)}</select></Field>
    <Field label="Age · Required"><OptionalNumber disabled={disabled} min={0} value={profile.age} onChange={(age) => setProfile({ age })} /></Field>
    <Field label="Sex · Required"><input disabled={disabled} value={profile.sex} onChange={(event) => setProfile({ sex: event.target.value })} /></Field>
    <div className="character-height-field"><span>Height · Required</span><div><Field label="Feet"><OptionalNumber aria-label="Height in feet" disabled={disabled} min={0} step={1} value={profile.heightFeet} onChange={(heightFeet) => setProfile({ heightFeet: heightFeet === null ? null : Math.max(0, Math.trunc(heightFeet)) })} /></Field><Field label="Inches"><OptionalNumber aria-label="Additional height in inches" disabled={disabled} min={0} max={11} step={1} value={profile.heightInches} onChange={(heightInches) => setProfile({ heightInches: heightInches === null ? null : Math.min(11, Math.max(0, Math.trunc(heightInches))) })} /></Field></div></div>
    <Field label="Weight · Required"><OptionalNumber disabled={disabled} min={0} step="0.01" value={profile.weight} onChange={(weight) => setProfile({ weight })} /></Field>
    <Field label="Skin Color · Required"><input disabled={disabled} value={profile.skinColor} onChange={(event) => setProfile({ skinColor: event.target.value })} /></Field>
    <Field label="Eye Color · Required"><input disabled={disabled} value={profile.eyeColor} onChange={(event) => setProfile({ eyeColor: event.target.value })} /></Field>
    <Field label="Hair Color · Required"><input disabled={disabled} value={profile.hairColor} onChange={(event) => setProfile({ hairColor: event.target.value })} /></Field>
    <Field label="Deity · Required"><input disabled={disabled} value={profile.deity} placeholder="Enter None if the Character has no deity" onChange={(event) => setProfile({ deity: event.target.value })} /></Field>
    <Field label="Fate Points">
      <OptionalNumber disabled={disabled || !godMode} min={0} step={1} value={godMode ? profile.fatePoints : aggregate.profile.fatePoints} onChange={(fatePoints) => setProfile({ fatePoints: fatePoints === null ? null : Math.max(0, Math.trunc(fatePoints)) })} />
      {aggregate.campaign.fatePointMethod === "Assigned" ? <small>Assigned by this Campaign.</small> :
        !godMode && aggregate.profile.fatePoints===null && (aggregate.campaign.fatePolicy ? <>
          <small>{fateLabels[fatePolicy(aggregate.campaign.fatePolicy)]}. This saves your result immediately. You can roll once.</small>
          <button type="button" className="st-button" disabled={disabled} onClick={()=>void rollFate()}>Roll 1d10</button>
        </> : <small>Ask the G.O.D. to choose full or half rolls in Campaign settings.</small>)}
    </Field>
    <Field label="Defining Marks & Character Quirks · Required" wide><textarea disabled={disabled} rows={3} value={profile.definingMarks} placeholder="Enter None if there are no defining marks or quirks" onChange={(event) => setProfile({ definingMarks: event.target.value })} /></Field>
    {race ? <section className="character-race-card character-field--wide"><header><div><p>RACE RECORD</p><h3>{race.name}</h3></div></header><div className="character-race-summary"><div><span>Size</span><strong>{race.size || "Not recorded"}</strong></div><div><span>Base Magic</span><strong>{displayNumber(getCharacterBaseMagic(race.baseMagic, profile.baseMagicSteps))}</strong><small>Racial {race.baseMagic ?? "not recorded"} · Character +{displayNumber(getCharacterBaseMagicBonus(profile.baseMagicSteps))}</small></div><div className="is-wide"><span>Racial Quirk</span><strong>{race.racialQuirkName || "None recorded"}</strong><small>{[race.quirkSuccessEffect, race.quirkFailureEffect].filter(Boolean).join(" · ")}</small></div></div><div className="character-race-grid"><section><h4>Movement Modes</h4>{selectedRace.movementModes.length ? selectedRace.movementModes.map((mode) => <p key={mode.movementMode}>{mode.movementMode} · Base {displayNumber(getCharacterMovementBaseValue(mode.baseValue, profile.baseMovementSteps))} <small>Racial {displayNumber(mode.baseValue)} · Character +{displayNumber(getCharacterBaseMovementBonus(profile.baseMovementSteps))}</small>{mode.notes ? ` · ${mode.notes}` : ""}</p>) : <p>No movement modes recorded.</p>}</section><section><h4>Racial Skill Links</h4>{selectedRace.skillLinks.length ? selectedRace.skillLinks.map((link) => <p key={`${link.skillId}:${link.linkType}`}>{link.skillName} · {link.linkType}{link.value === null ? "" : ` ${displayNumber(link.value)}`}</p>) : <p>No racial Skill links recorded.</p>}</section></div></section> : null}
  </div>;
}

function AttributesTab({
  draft,
  aggregate,
  race,
  disabled,
  godMode,
  onSetAttribute,
}: {
  draft: CharacterDraft;
  aggregate: CharacterAggregate;
  race: CharacterRaceAggregate | null;
  disabled: boolean;
  godMode: boolean;
  onSetAttribute: (key: CharacterAttributeKey, value: number) => void;
}) {
  const used = getAttributePointsUsed(draft);

  return (
    <div className="character-section">
      <SectionHeading
        eyebrow="CAMPAIGN ALLOCATION"
        title="Attributes"
        detail={
          godMode
            ? `${displayNumber(used)} total points`
            : `${displayNumber(used)} used · ${displayNumber(aggregate.campaign.attributePoints - used)} remaining`
        }
      />
      {!race ? (
        <p className="character-notice">
          Choose a Race to apply its recorded Attribute caps. Missing Race caps
          are never replaced with an invented maximum.
        </p>
      ) : null}
      <div className="character-attribute-grid">
        {CHARACTER_ATTRIBUTE_KEYS.map((key) => {
          const score = draft.attributes[key];
          const cap = getRaceAttributeCap(race, key);
          const details = getCharacterAttributeCardDetails(
            aggregate.attributeReferenceCatalog,
            key,
            score,
            race?.movementModes ?? [],
            draft.profile.hpMultiplierSteps,
            draft.profile.baseMovementSteps,
          );

          return (
            <article key={key}>
              <header>
                <div>
                  <span>{key}</span>
                  <h3>{CHARACTER_ATTRIBUTE_LABELS[key]}</h3>
                </div>
                <small>
                  {cap === null
                    ? "No recorded cap"
                    : `Race cap ${displayNumber(cap)}`}
                </small>
              </header>
              <label>
                <span>Score</span>
                <input
                  aria-label={`${CHARACTER_ATTRIBUTE_LABELS[key]} Score`}
                  disabled={disabled}
                  type="number"
                  min={0}
                  step={1}
                  value={score}
                  onChange={(event) =>
                    onSetAttribute(key, numericValue(event.target.value))
                  }
                />
              </label>
              <dl>
                <div>
                  <dt>Modifier</dt>
                  <dd>{signedNumber(getAttributeModifier(score))}</dd>
                </div>
                <div>
                  <dt>Roll Target</dt>
                  <dd>{displayNumber(getAttributeRollTarget(score))}%</dd>
                </div>
                {details.stats.map((stat) => (
                  <div
                    className={
                      stat.source === "canon"
                        ? "character-attribute-reference-stat"
                        : "character-attribute-derived-stat"
                    }
                    key={stat.key}
                  >
                    <dt>{stat.label}</dt>
                    <dd>
                      {stat.value === null ? "—" : displayNumber(stat.value)}
                    </dd>
                  </div>
                ))}
              </dl>
              {details.movements.length ? (
                <section className="character-attribute-movement">
                  <h4>Current Movement</h4>
                  {details.movements.map((movement) => (
                    <div key={movement.movementMode}>
                      <strong>{movement.movementMode}</strong>
                      <span>
                        Base {displayNumber(movement.baseMovement)}
                      </span>
                      <span>
                        Initiative {displayNumber(movement.initiative)}
                      </span>
                    </div>
                  ))}
                </section>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function SkillsTab({ draft, aggregate, race, disabled, godMode, enforceCampaignTierLimits, ranks, manaProfiles, childrenByParent, skillGroups, activeSkillGroup, onSelectSkillGroup, onSetSkillPoints, onShowDescription }: { draft: CharacterDraft; aggregate: CharacterAggregate; race: CharacterRaceAggregate | null; disabled: boolean; godMode: boolean; enforceCampaignTierLimits: boolean; ranks: ReadonlyMap<number, number>; manaProfiles: readonly CharacterManaProfile[]; childrenByParent: ReadonlyMap<number, CharacterSkillReference[]>; skillGroups: Array<{ key: string; label: string; skills: CharacterSkillReference[] }>; activeSkillGroup: string; onSelectSkillGroup: (group: string) => void; onSetSkillPoints: (skillId: number, parentDraftId: number | null, points: number) => void; onShowDescription: (skill: CharacterSkillReference) => void }) {
  const used = getSkillPointsUsed(draft);
  const selectedGroup = skillGroups.find((group) => group.key === activeSkillGroup) ?? skillGroups[0];
  const activeManaProfiles = manaProfiles.filter((profile) => aggregate.campaign.allowedSystems.includes(profile.system));
  return <div className="character-section"><SectionHeading eyebrow="CURRENT SKILL CATALOG" title="Skills & Abilities" detail={godMode ? `${displayNumber(used)} invested points` : `${displayNumber(used)} / ${displayNumber(aggregate.campaign.skillPoints)} points`} /><div className="character-rule-ledger"><span>Max Starting Points per Skill <strong>{displayNumber(aggregate.campaign.maxStartingSkill)}</strong></span><span>Unlock Next Tier <strong>{displayNumber(aggregate.campaign.pointsToUnlockNextTier)}</strong><small>Supernatural systems require 1.</small></span><span>Standard Skill Maximum <strong>{displayNumber(aggregate.campaign.maxPointsInSkill)}</strong></span><span>Special Ability Maximum <strong>{displayNumber(SPECIAL_ABILITY_EFFECTIVE_MAXIMUM)}</strong></span><span>Allowed <strong>{aggregate.campaign.allowedSystems.join(" · ") || "None"}</strong></span></div><p className="character-notice">Ordinary branches use the Campaign Tier permissions. Supernatural branches unlock at 1 parent point, then use their authorized system and Mana/mastery access.</p>{activeManaProfiles.length ? <section className="character-mana-ledger"><header><div><p>SUPERNATURAL CAPACITY</p><h3>Mana & Spell Access</h3></div><span>Base Magic {displayNumber(getCharacterBaseMagic(race?.race.baseMagic, draft.profile.baseMagicSteps))}</span></header><div>{activeManaProfiles.map((profile) => <article key={profile.system}><span>{profile.system}</span><strong>{displayNumber(profile.manaPool)} Mana</strong><small>{profile.spellAccessLevel ?? "Below Apprentice"} spell access · {displayNumber(profile.sourceSkillPoints)} {profile.sourceSkillName}</small>{profile.nextLevel && profile.nextRequiredMana !== null ? <em>{displayNumber(profile.nextRequiredMana - profile.manaPool)} more Mana to unlock {profile.nextLevel} spells</em> : <em>All spell levels unlocked</em>}</article>)}</div></section> : null}{!aggregate.campaign.allowedSystems.includes("Special Abilities") ? <p className="character-notice">General Special Ability purchasing is disabled. Existing grants remain recorded; restricted paths cannot receive new investment.</p> : null}<nav className="character-skill-group-tabs" role="tablist" aria-label="Skill Attribute groups">{skillGroups.map((group) => <button key={group.key} type="button" role="tab" aria-selected={selectedGroup?.key === group.key} className={selectedGroup?.key === group.key ? "is-active" : ""} onClick={() => onSelectSkillGroup(group.key)}><span>{group.label}</span><small>{group.skills.length}</small></button>)}</nav><div className="character-skill-groups" role="tabpanel">{selectedGroup ? <section className="character-skill-group"><header><span>{selectedGroup.label}</span><small>{selectedGroup.skills.length} root {selectedGroup.skills.length === 1 ? "Skill" : "Skills"}</small></header><div>{selectedGroup.skills.map((skill) => <SkillBranch key={skill.id} skill={skill} rootSkill={skill} parentDraftId={null} parentRank={null} depth={0} visited={new Set()} aggregate={aggregate} draft={draft} ranks={ranks} childrenByParent={childrenByParent} selectedRace={race} administrativeOverride={godMode} enforceCampaignTierLimits={enforceCampaignTierLimits} manaProfiles={manaProfiles} disabled={disabled} onPointsChange={onSetSkillPoints} onShowDescription={onShowDescription} />)}</div></section> : <p className="character-notice">This Campaign does not currently authorize any root Skills.</p>}</div></div>;
}

function StoryTab({ draft, disabled, onChange }: { draft: CharacterDraft; disabled: boolean; onChange: (updater: (current: CharacterDraft) => CharacterDraft) => void }) {
  const fields = [["personality", "Personality Summary"], ["goals", "Goals"], ["secrets", "Secrets"], ["backstory", "Backstory"], ["motivations", "Motivations"]] as const;
  return <div className="character-section"><SectionHeading eyebrow="REQUIRED NARRATIVE RECORD" title="Story & Personality" detail="Every field is required before completion." /><div className="character-story-grid">{fields.map(([field, label]) => <Field key={field} label={`${label} · Required`}><textarea disabled={disabled} rows={field === "backstory" ? 8 : 5} value={draft.profile[field]} onChange={(event) => onChange((current) => ({ ...current, profile: { ...current.profile, [field]: event.target.value } }))} /></Field>)}</div></div>;
}

function EquipmentTab({ draft, aggregate, disabled, godMode, filter, search, purse, onFilter, onSearch, onQuantityChange, onRemoveInstance, campaignMoney }: { draft: CharacterDraft; aggregate: CharacterAggregate; disabled: boolean; godMode: boolean; filter: EquipmentFilter; search: string; purse: ReturnType<typeof getCampaignMoneyBreakdown>; onFilter: (filter: EquipmentFilter) => void; onSearch: (search: string) => void; onQuantityChange: (itemId: number, quantity: number) => void; onRemoveInstance: (draftId: number) => void; campaignMoney: (credits: number) => string }) {
  const normalizedSearch = search.trim().toLowerCase();
  const options: Array<[EquipmentFilter, string]> = [["all", "All Items"], ["weapon", "Weapons"], ["armor", "Armor"], ["general", "General Equipment"], ["inventory", "Inventory"]];
  const matchesFilter = (item: CharacterAggregate["authorizedItems"][number], target: EquipmentFilter) => target === "all" || (target === "inventory" && item.catalogScope.toLowerCase() === "inventory") || item.equipmentGroup?.toLowerCase() === target;
  const available = aggregate.authorizedItems.filter((item) => item.campaignAvailable !== false && (!item.archived || getOwnedItemQuantity(item.id, draft.items, draft.itemInstances) > 0) && matchesFilter(item, filter) && (!normalizedSearch || [item.name, item.canonicalId, item.category, item.recordType, item.description, item.weaponType, item.damageType, item.ammunitionItemName, item.ammunitionDamageType, item.armorType, item.coverage].some((value) => value?.toLowerCase().includes(normalizedSearch))));
  const remaining = godMode ? draft.profile.creditsRemaining : getStartingFundsRemaining(draft, getCreationPurchaseBudget(aggregate));
  const images = useItemIllustrations(available.map(item=>item.id),aggregate.character.campaignId);
  return <div className="character-section"><SectionHeading eyebrow="CAMPAIGN-AUTHORIZED CATALOG" title="Starting Equipment Store" detail={`${purse.formatted} ${godMode ? "currently held" : "remaining"}`} />{aggregate.campaign.currencySystem === "Derived Currency" ? <><div className="character-currency-ledger">{purse.entries.map((currency) => <div key={currency.id}><strong>{displayNumber(currency.quantity)} {currency.name}</strong><span>{currency.description || "Campaign currency"}</span></div>)}</div>{!purse.fullyRepresented ? <p className="character-notice">Any value left over stays available to spend.</p> : null}</> : null}<div className="character-equipment-toolbar"><Field label="Search permitted Items"><input type="search" value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Name, ID, category, damage, armor, or type" /></Field><nav>{options.map(([value, label]) => <button key={value} type="button" className={filter === value ? "is-active" : ""} onClick={() => onFilter(value)}><span>{label}</span><strong>{aggregate.authorizedItems.filter((item) => matchesFilter(item, value)).length}</strong></button>)}</nav></div>{!godMode && ![...draft.items, ...draft.itemInstances].some((owned) => aggregate.authorizedItems.find((item) => item.id === owned.itemId)?.catalogScope.toLowerCase() === "equipment") ? <p className="character-notice">Purchase at least one Equipment item before completing Character creation. Inventory supplies alone do not satisfy starting equipment.</p> : null}<div className="character-equipment-list">{available.map((item) => {
    const quantity = getOwnedItemQuantity(item.id, draft.items, draft.itemInstances); const itemInstances = draft.itemInstances.filter((entry) => entry.itemId === item.id); const details: Array<[string, string]> = []; const damageProfile = getCharacterWeaponDamage(item);
    if (item.weaponType) details.push(["Weapon", item.weaponType]); if (item.handedness) details.push(["Hands", item.handedness]); if (damageProfile.damage) details.push(["Damage", `${damageProfile.damage}${damageProfile.damageType ? ` ${damageProfile.damageType}` : ""}`]); if (damageProfile.sourceName) details.push(["Ammunition", damageProfile.sourceName]); if (item.rangeText) details.push(["Range", item.rangeText]); if (item.reachText) details.push(["Reach", item.reachText]); if (item.armorType) details.push(["Armor", item.armorType]); if (item.coverage) details.push(["Coverage", item.coverage]); if (item.baseSoak !== null) details.push(["Base Soak", displayNumber(item.baseSoak)]); if (item.armorDamageModifiers) details.push(["Damage Modifiers", item.armorDamageModifiers]); if (item.weight !== null) details.push(["Weight", `${displayNumber(item.weight)} ${item.weightUnit}`.trim()]); if (item.durability !== null) details.push(["Durability", displayNumber(item.durability)]);
    return <article key={item.id} className={quantity > 0 ? "is-owned" : ""}><div className="character-equipment-list__identity"><ItemIllustrationImage image={images.get(item.id)}/><p>{item.canonicalId} · {item.recordType}</p><h3>{item.name}</h3><span>{item.category}{item.equipmentGroup ? ` · ${item.equipmentGroup}` : " · Inventory"}{item.isMagical ? " · Magical" : ""}</span>{item.description ? <small>{item.description}</small> : null}</div>{details.length ? <dl>{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <p className="character-equipment-list__empty">No additional mechanics recorded.</p>}{item.weaponRulesText || item.armorRulesText ? <p className="character-equipment-list__rules">{item.weaponRulesText || item.armorRulesText}</p> : null}<div className="character-equipment-list__purchase"><div><span>Cost</span><strong>{item.credits === null ? "Not priced" : campaignMoney(item.credits)}</strong><small>{item.priceBasis}</small></div><label><span>{getItemOwnershipStrategy(item.runtimeProfile, item.isFirearm === true || item.isMagazine === true || item.isContainer === true || item.isCreatureVessel === true, item.powerResource) === "instance" ? "Copies" : "Owned"}</span><input aria-label={`${item.name} Quantity`} type="number" min={0} step={1} disabled={disabled || (!godMode && item.credits === null)} value={quantity} onChange={(event) => onQuantityChange(item.id, numericValue(event.target.value))} /></label><button type="button" disabled={disabled || (!godMode && (item.credits === null || (item.credits > remaining && quantity === 0)))} onClick={() => onQuantityChange(item.id, quantity + 1)}>Buy One</button></div>{itemInstances.length ? <div className="character-item-instances">{itemInstances.map((owned, index) => { const persisted = owned.instanceId === null ? null : aggregate.itemInstances.find(({ id }) => id === owned.instanceId); const maximumCharges = item.powerResource?.maximumCharges ?? item.runtimeProfile.maximumCharges; const chargeDisplay = getItemChargeDisplay({ currentCharges: persisted?.currentCharges ?? maximumCharges ?? 0, maximumCharges }); return <div key={owned.draftId}><span>{owned.instanceId === null ? `New copy ${index + 1}` : `Copy #${owned.instanceId}`}</span><strong>{item.isCreatureVessel ? "Exact Creature Vessel copy" : item.isContainer ? "Exact container copy" : item.isMagazine ? "Magazine copy (starts empty)" : item.isFirearm && item.runtimeProfile.useMode !== "charges" ? "Exact firearm copy" : chargeDisplay.label}</strong>{chargeDisplay.exceedsCurrentMaximum ? <small>Above the current template maximum; saved state preserved.</small> : null}<button type="button" disabled={disabled} onClick={() => onRemoveInstance(owned.draftId)}>Remove this copy</button>{item.isCreatureVessel && owned.instanceId !== null ? <VesselCompanionLookup disabled={disabled} key={owned.instanceId} holderCharacterId={aggregate.character.id} instanceId={owned.instanceId} /> : null}</div>; })}</div> : null}</article>;
  })}{!available.length ? <p className="character-notice">No Campaign-authorized Items match this search.</p> : null}</div></div>;
}

function GodControlsTab({ disabled, draft, aggregate, selectedRace, purse, onNumberChange, onCurrencyChange }: { disabled: boolean; draft: CharacterDraft; aggregate: CharacterAggregate; selectedRace: CharacterRaceAggregate | null; purse: ReturnType<typeof getCampaignMoneyBreakdown>; onNumberChange: (field: "fame" | "experience" | "totalExperience" | "quintessence" | "totalQuintessence" | "hpMultiplierSteps" | "baseMovementSteps" | "baseMagicSteps" | "creditsRemaining", value: number) => void; onCurrencyChange: (currencyId: number, quantity: number) => void }) {
  const fields = [["fame", "Fame"], ["experience", "Available Experience"], ["totalExperience", "Lifetime Experience"], ["quintessence", "Available Quintessence"], ["totalQuintessence", "Lifetime Quintessence"], ["hpMultiplierSteps", "HP Multiplier Steps"], ["baseMovementSteps", "Base Movement Steps"], ["baseMagicSteps", "Base Magic Steps"]] as const;
  const hpMultiplier = getCharacterHpMultiplier(draft.profile.hpMultiplierSteps);
  const hp = getCharacterHp(draft.attributes.CON, draft.profile.hpMultiplierSteps);
  const baseMagic = getCharacterBaseMagic(selectedRace?.race.baseMagic, draft.profile.baseMagicSteps);
  const movementSummary = (selectedRace?.movementModes ?? [])
    .map((mode) => `${mode.movementMode} ${displayNumber(getCharacterMovementBaseValue(mode.baseValue, draft.profile.baseMovementSteps))}`)
    .join(" · ");
  return <div className="character-section"><SectionHeading eyebrow="ADMINISTRATIVE OVERRIDE" title="G.O.D. Controls" detail="Changes apply to the permanent Character record." /><p className="character-notice">Identity, Attributes, Skills, and Story remain editable from their tabs after creation. Equipment shows the Character&apos;s owned items; the starting store is available during creation.</p><div className="character-god-grid">{fields.map(([field, label]) => <Field key={field} label={label}><input disabled={disabled} type="number" min={0} step={1} value={draft.profile[field]} onChange={(event) => onNumberChange(field, numericValue(event.target.value))} /></Field>)}</div><p className="character-notice">Effective HP Multiplier: ×{hpMultiplier.toFixed(2)} · Total HP: {displayNumber(hp)} · Effective Base Magic: {displayNumber(baseMagic)}</p><p className="character-notice">Effective Base Movement: {movementSummary || "No racial movement modes recorded."}</p><section className="character-god-currency"><header><div><p>CURRENT CAMPAIGN MONEY</p><h3>{purse.formatted}</h3></div><span>Saved independently from inventory changes.</span></header>{aggregate.campaign.currencySystem === "Credits" ? <Field label="Current Credits"><input disabled={disabled} type="number" min={0} step="0.01" value={draft.profile.creditsRemaining} onChange={(event) => onNumberChange("creditsRemaining", numericValue(event.target.value))} /></Field> : purse.entries.length ? <div className="character-god-grid">{purse.entries.map((currency) => <Field key={currency.id} label={currency.name}><input disabled={disabled} type="number" min={0} step={1} value={currency.quantity} onChange={(event) => onCurrencyChange(currency.id, numericValue(event.target.value))} /><small>{currency.description || "Campaign currency"}</small></Field>)}</div> : <p className="character-notice">This Campaign has no usable derived Currency denominations.</p>}{!purse.fullyRepresented ? <p className="character-notice">The configured denominations do not exactly represent the stored balance.</p> : null}</section></div>;
}
