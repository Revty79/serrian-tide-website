"use client";
import { DamageTypeSelect } from "@/components/damage-type-select";
import { ArmorCoverageEditor } from "./armor-coverage-editor";
import { armorCoverageEntries } from "@/features/items/armor-coverage";
import { ARMOR_DAMAGE_TYPE_HELP } from "@/features/damage-types/damage-types";
import { overlappingArmorDamageTypes, parseArmorSoakModifier } from "@/features/items/armor-damage-modifiers";
import { CatalogBrowseControl } from "@/features/catalog-visibility/catalog-browse-control";
import { CatalogSourceBadge } from "@/features/catalog-visibility/catalog-source-badge";
import { CanonDesignationControl } from "@/features/catalog-visibility/canon-designation-control";

import { GuidedField } from "@/components/field-guidance";
import { fieldHelp } from "@/features/guidance/field-help";
import { CreatureGrantFields } from "./creature-grant-fields";
import { ContainerRuleFields } from "./container-rule-fields";
import { CONTAINER_CLASSIFICATIONS, emptyContainerPhysicalProfile, normalizeContainerPhysicalProfile } from "@/features/items/container-physics";

import { decimalAdd } from "@/lib/decimal";
import Link from "next/link";
import { isSupportedAmmunitionWeaponType, projectileWeaponFamily } from "@/features/items/firearm-classification";
import { WEAPON_RANGE_MODES, type WeaponRangeMode } from "@/features/items/weapon-range";
import { defaultWeaponProfileRecordType, isSupportedWeaponHandedness, isSupportedWeaponType, WEAPON_DAMAGE_SOURCE_CHOICES, WEAPON_HANDEDNESS_CHOICES, WEAPON_PROFILE_RECORD_TYPES, WEAPON_TYPE_CHOICES } from "@/features/items/weapon-profile-authoring";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LifecycleControls } from "@/app/heavens/lifecycle-controls";
import { EQUIPMENT_GROUPS, type EquipmentCatalogGroup, type ItemCatalogScope } from "@/db/item-schema";
import {
  DEFAULT_ITEM_RUNTIME_PROFILE,
  formatItemActivatedUse,
  validateItemRuntimeProfile,
  type ItemRuntimeProfile,
  type ItemUseMode,
} from "@/features/items/item-runtime";
import {
  FIREARM_DELIVERY_CADENCES,
  resolveFirearmFiringMode,
  type FirearmFiringModeDraft,
} from "@/features/items/firearm-timing";
import {
  PASSIVE_REQUIRED_EQUIPMENT_STATES,
  passiveLifecycleLabel,
  validatePassiveItemEffect,
  type ItemPassiveEffectDefinition,
  type PassiveRequiredEquipmentState,
} from "@/features/items/equipment-state";
import {
  getItemPowerResolutionModes,
  ITEM_POWER_RESOURCE_COSTS,
  formatItemPowerTrigger,
  transitionItemPowerTrigger,
  type ItemPower,
} from "@/features/items/item-powers";
import { resolveItemPowerConstruction } from "@/features/items/item-powers";
import { PRACTITIONER_LEVELS } from "@/features/spell-construction/models/rules";
import { createEmptySpell } from "@/features/spell-construction/utilities/spellFactory";
import { calculateSpell } from "@/features/spell-construction/engine/calculateSpell";
import { SpellConstructionEditor } from "@/app/heavens/skills/spell-construction-editor";
import { listSpellFrameworkSkills } from "@/app/heavens/skills/actions";
import { MechanicalEffectEditor } from "./mechanical-effect-editor";
import {
  formatMechanicalEffectSummary,
  MODIFIER_ATTRIBUTE_KEYS,
  TEMPORARY_MODIFIER_CHANNELS,
  validateMechanicalEffect,
  type MechanicalEffect,
} from "@/features/mechanical-effects";
import { useInPlaceScrollPreservation } from "@/lib/in-place-scroll";

import {
  createItemTag,
  createItemVariant,
  findRelatedCreatures,
  findRelatedItems,
  findMagazineItems,
  getItem,
  getWeaponSkillGovernance,
  listItemAuthoringReferences,
  listItemFacets,
  listItems,
  saveItem,
  saveCanonicalWeaponSkillGovernance,
  type ItemAuthoringReferences,
  type ItemAggregate,
  type ItemDraft,
  type ItemFacets,
  type ItemLibraryFilters,
  type ItemLibraryResult,
  type ItemSummary,
  type RelatedCreatureCandidate,
  type RelatedItemCandidate,
} from "./actions";
import type {
  WeaponSkillGovernanceReadModel,
  WeaponSkillPathMappingDraft,
} from "@/features/items/weapon-skill-governance-service";
import { createItemWorkspaceOperationGuard, type ItemWorkspaceOperation, type ItemWorkspaceOperationKind } from "@/features/items/item-workspace-operation";
import { shouldApplyGovernanceRead } from "@/features/items/weapon-governance-draft";
import { EquipmentAppearancePanel } from "@/features/appearances/appearance-panel";
import { CatalogItemIllustration } from "@/features/appearances/item-illustrations";
import { suggestedEquippedArtwork } from "@/features/appearances/artwork-suggestions";

type Tab = "overview" | "properties" | "abilities" | "magazine" | "weapon" | "armor" | "appearance" | "tags" | "variants" | "preview";

type GovernanceDraftState = Readonly<{
  itemId: number;
  profileKey: string;
  mappings: readonly WeaponSkillPathMappingDraft[];
  scope: string;
  dirty: boolean;
  saving: boolean;
  saveError: string | null;
  saveMessage: string | null;
}>;

type WorkspaceOperation = ItemWorkspaceOperation;

type PendingNavigation =
  | { kind: "open"; item: Pick<ItemSummary, "id"> }
  | { kind: "new" }
  | { kind: "variant"; parentId: number; variantName: string };

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "properties", label: "Properties" },
  { id: "abilities", label: "Abilities" },
  { id: "weapon", label: "Weapon / Ammunition" },
  { id: "magazine", label: "Magazine" },
  { id: "armor", label: "Armor" },
  { id: "appearance", label: "Appearance" },
  { id: "tags", label: "Tags" },
  { id: "variants", label: "Variants" },
  { id: "preview", label: "Preview" },
];

function titleFor(scope: ItemCatalogScope) {
  return scope === "equipment" ? "Equipment" : "Inventory";
}

function itemRuntimeIndicators(entry: Pick<ItemSummary, "isMagical" | "useMode">): string[] {
  const indicators: string[] = [];
  if (entry.isMagical) indicators.push("Magical");
  if (entry.useMode === "consume-item") indicators.push("Consumable");
  if (entry.useMode === "charges") indicators.push("Charged");
  if (entry.useMode === "unlimited") indicators.push("Unlimited");
  return indicators;
}

function newItemDraft(scope: ItemCatalogScope): ItemDraft {
  return {
    isMagical: false,
    runtimeProfile: { ...DEFAULT_ITEM_RUNTIME_PROFILE },
    effects: [],
    passiveEffects: [],
    powers: [],
    powerResource: null,
    creatureGrant: null,
    creatureVessel: false,
    containerProfile: null,
    core: {
      canonicalId: "",
      name: "",
      catalogScope: scope,
      equipmentGroup: scope === "equipment" ? "general" : null,
      recordType: scope === "equipment" ? "Equipment" : "Item",
      family: scope === "equipment" ? "General Equipment" : "General Inventory",
      category: "General",
      subtype: "",
      description: "",
      weight: null,
      weightUnit: "",
      size: "",
      volumeL: null,
      physicalForm: null,
      longestDimensionCm: null,
      durability: null,
      credits: null,
      priceBasis: "per item",
      parentItemId: null,
      parentItemName: null,
      sourceSystem: null,
      sourceExternalId: null,
    },
    properties: [],
    weaponProfile: null,
    armorProfile: null,
    tags: [],
    variants: [],
  };
}

function weaponGovernanceProfileKey(value: ItemDraft | ItemAggregate | null): string | null {
  if (!value?.id || !value.weaponProfile) return null;
  const profile = value.weaponProfile;
  const modeIdentity = profile.firingModes.map(({ id }) => id ?? "new").sort().join(",");
  return `${value.id}:${profile.profileRecordType.trim().toLocaleLowerCase("en-US")}:${modeIdentity}`;
}

function ammunitionProfile(value: ItemDraft | ItemAggregate): boolean {
  return value.weaponProfile?.profileRecordType.trim().toLocaleLowerCase("en-US") === "ammunition"
    || value.core.recordType.trim().toLocaleLowerCase("en-US") === "ammunition";
}

function invalidatesGovernanceDraft(
  previous: ItemDraft | ItemAggregate | null,
  next: ItemDraft,
  mappings: readonly WeaponSkillPathMappingDraft[],
): boolean {
  if (!previous?.weaponProfile || !next.weaponProfile) return mappings.length > 0;
  if (ammunitionProfile(next) && !ammunitionProfile(previous)) return mappings.length > 0;
  const modeIds = new Set(next.weaponProfile.firingModes.flatMap(({ id }) => id === null ? [] : [id]));
  return mappings.some(({ firingModeId }) => firingModeId !== null && !modeIds.has(firingModeId));
}

function Field({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <GuidedField label={label} help={fieldHelp("item", label)} className={wide ? "item-field item-field--wide" : "item-field"}>{children}</GuidedField>;
}

function MechanicalChoiceField({ label, value, options, onChange, isRecognized = (current: string, option: string) => current.trim().toLocaleLowerCase("en-US") === option.trim().toLocaleLowerCase("en-US") }: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  isRecognized?: (current: string, option: string) => boolean;
}) {
  const current = value.trim();
  const exact = options.some((option) => option === value);
  const recognized = options.some((option) => isRecognized(value, option));
  return <Field label={label}><select value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">Unconfigured</option>
    {current && !exact ? <option value={value}>{recognized ? `${value} (recognized)` : `Needs review: ${value}`}</option> : null}
    {options.map((option) => <option key={option} value={option}>{option}</option>)}
  </select></Field>;
}

function OptionalNumber({ value, onChange, ...props }: { value: number | null; onChange: (value: number | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return <input {...props} type="number" value={value ?? ""} onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))} />;
}

function moveFiringMode(modes: readonly FirearmFiringModeDraft[], index: number, direction: -1 | 1): FirearmFiringModeDraft[] {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= modes.length) return [...modes];
  const next = modes.map((mode) => ({ ...mode }));
  [next[index], next[nextIndex]] = [next[nextIndex]!, next[index]!];
  return next.map((mode, sortOrder) => ({ ...mode, sortOrder }));
}

export function ItemWorkspace({
  canManageCanon = false,
  scope,
  initialLibrary,
  initialFacets,
  initialReferences,
  initialItem = null,
  initialTab = "overview",
  username,
  actorId,
}: {
  canManageCanon?: boolean;
  scope: ItemCatalogScope;
  initialLibrary: ItemLibraryResult;
  initialFacets: ItemFacets;
  initialReferences: ItemAuthoringReferences;
  initialItem?: ItemAggregate | null;
  initialTab?: Tab;
  username: string;
  actorId?: string;
}) {
  const label = titleFor(scope);
  const [filters, setFilters] = useState<ItemLibraryFilters>({ catalogScope: scope, page: 1, pageSize: 40 });
  const [library, setLibrary] = useState(initialLibrary);
  const libraryRequest = useRef(0);
  const [facets, setFacets] = useState(initialFacets);
  const [references, setReferences] = useState(initialReferences);
  const [draft, setDraft] = useState<ItemDraft | ItemAggregate | null>(initialItem);
  const [activeTab, setActiveTab] = useState<Tab>(initialTab);
  const [dirty, setDirty] = useState(false);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [loadingEditor, setLoadingEditor] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [pending, setPending] = useState<PendingNavigation | null>(null);
  const [governanceDraft, setGovernanceDraft] = useState<GovernanceDraftState | null>(null);
  const [governanceRefreshToken, setGovernanceRefreshToken] = useState(0);
  const operationGuard = useRef(createItemWorkspaceOperationGuard());
  const [activeOperation, setActiveOperation] = useState<WorkspaceOperation | null>(null);
  const preserveScroll = useInPlaceScrollPreservation();
  const archivedAt = draft && "archivedAt" in draft ? draft.archivedAt : null;
  const archiveReason = draft && "archiveReason" in draft ? draft.archiveReason : "";
  const isArchived = Boolean(archivedAt);
  const governanceProfileKey = weaponGovernanceProfileKey(draft);
  const governanceDirty = governanceDraft?.profileKey === governanceProfileKey && governanceDraft.dirty;
  const itemSaving = activeOperation?.kind === "item-save";
  const workspaceBusy = activeOperation !== null;
  const hasUnsavedWork = dirty || Boolean(governanceDirty);

  function beginOperation(kind: ItemWorkspaceOperationKind): WorkspaceOperation | null {
    const operation = operationGuard.current.begin(kind);
    if (operation) setActiveOperation(operation);
    return operation;
  }

  function isCurrentOperation(operation: WorkspaceOperation) {
    return operationGuard.current.active()?.id === operation.id;
  }

  function finishOperation(operation: WorkspaceOperation) {
    if (operationGuard.current.finish(operation)) setActiveOperation((current) => current?.id === operation.id ? null : current);
  }

  function operationBlocked(message = "Wait for the current Item operation to finish.") {
    if (!operationGuard.current.active()) return false;
    setFeedback({ kind: "error", message });
    return true;
  }

  const loadLibrary = useCallback(async (next: ItemLibraryFilters) => {
    const request = ++libraryRequest.current;
    setLoadingLibrary(true);
    try {
      const [result, nextFacets] = await Promise.all([listItems(next), listItemFacets(scope, Boolean(next.archived), Boolean(next.needsCanonReview), next.adminBrowse)]);
      if (request === libraryRequest.current) { setLibrary(result); setFacets(nextFacets); }
    } catch (error) {
      if (request === libraryRequest.current) setFeedback({ kind: "error", message: error instanceof Error ? error.message : `The ${label} Library could not be loaded.` });
    } finally {
      if (request === libraryRequest.current) setLoadingLibrary(false);
    }
  }, [label, scope]);

  useEffect(() => {
    const timer = window.setTimeout(() => void preserveScroll(() => loadLibrary(filters)), 180);
    return () => window.clearTimeout(timer);
  }, [filters, loadLibrary, preserveScroll]);

  async function refreshReferences(forItemId?: number) {
    const nextReferences = await listItemAuthoringReferences(forItemId, scope);
    setReferences(nextReferences);
  }

  async function createSharedTag(input: { name: string; tagGroup: string; description: string }): Promise<ItemAuthoringReferences["tags"][number] | null> {
    if (!draft || isArchived || loadingEditor) return null;
    const operation = beginOperation("tag-create");
    if (!operation) {
      operationBlocked();
      return null;
    }
    setFeedback(null);
    try {
      const created = await createItemTag(input);
      if (!isCurrentOperation(operation)) return null;
      setReferences((current) => ({
        ...current,
        tags: [
          ...current.tags.filter((tag) => tag.name.toLocaleLowerCase("en-US") !== created.name.toLocaleLowerCase("en-US")),
          created,
        ].sort((left, right) => left.tagGroup.localeCompare(right.tagGroup) || left.name.localeCompare(right.name)),
      }));
      if (!draft.tags.includes(created.name)) {
        setDraft((current) => current ? { ...current, tags: [...new Set([...current.tags, created.name])] } : current);
        setDirty(true);
      }
      setFeedback({ kind: "success", message: `Tag "${created.name}" was created and attached to this Item.` });
      return created;
    } catch (error) {
      if (isCurrentOperation(operation)) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "The shared Item Tag could not be created." });
      }
      return null;
    } finally {
      finishOperation(operation);
    }
  }

  async function openItem(summary: Pick<ItemSummary, "id">) {
    await preserveScroll(async () => {
      setLoadingEditor(true);
      setFeedback(null);
      try {
        const [aggregate, nextReferences] = await Promise.all([
          getItem(summary.id),
          listItemAuthoringReferences(summary.id, scope),
        ]);
        if (!aggregate) throw new Error("Item not found.");
        setDraft(aggregate);
        setReferences(nextReferences);
        setDirty(false);
        setGovernanceDraft(null);
        setActiveTab("overview");
      } catch (error) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "That Item could not be loaded." });
      } finally {
        setLoadingEditor(false);
      }
    });
  }

  function chooseItem(summary: Pick<ItemSummary, "id">) {
    if (operationBlocked("Wait for the current Item operation to finish before opening another Item.")) return;
    if (hasUnsavedWork) void preserveScroll(() => setPending({ kind: "open", item: summary }));
    else void openItem(summary);
  }

  async function createNew() {
    try {
      const nextReferences = await listItemAuthoringReferences(undefined, scope);
      setDraft(newItemDraft(scope));
      setFilters((current) => ({ ...current, archived: false, page: 1 }));
      setReferences(nextReferences);
      setDirty(false);
      setGovernanceDraft(null);
      setFeedback(null);
      setActiveTab("overview");
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof Error ? error.message : "Item authoring references could not be loaded." });
    }
  }

  function beginNew() {
    if (operationBlocked("Wait for the current Item operation to finish before creating a new Item.")) return;
    if (hasUnsavedWork) void preserveScroll(() => setPending({ kind: "new" }));
    else void preserveScroll(createNew);
  }

  async function createVariantNow(parentId: number, variantName: string): Promise<boolean> {
    const operation = beginOperation("variant-create");
    if (!operation) {
      operationBlocked("Wait for the current Item operation to finish before creating a variant.");
      return false;
    }
    setFeedback(null);
    try {
      const saved = await createItemVariant(parentId, variantName);
      if (!isCurrentOperation(operation)) return false;
      setDraft(saved);
      setDirty(false);
      setGovernanceDraft(null);
      setFeedback({ kind: "success", message: `${saved.core.name} was created as a variant.` });
      await loadLibrary(filters);
      await refreshReferences(saved.id);
      return true;
    } catch (error) {
      if (isCurrentOperation(operation)) setFeedback({ kind: "error", message: error instanceof Error ? error.message : "The Item variant could not be created." });
      return false;
    } finally {
      finishOperation(operation);
    }
  }

  async function requestVariantCreation(variantName: string): Promise<boolean> {
    if (!draft?.id) return false;
    if (operationBlocked("Wait for the current Item operation to finish before creating a variant.")) return false;
    if (hasUnsavedWork) {
      setPending({ kind: "variant", parentId: draft.id, variantName });
      return false;
    }
    return createVariantNow(draft.id, variantName);
  }

  function requestVariantOpen(summary: ItemDraft["variants"][number]) {
    chooseItem(summary);
  }

  async function discardAndContinue() {
    const next = pending;
    setPending(null);
    if (!next) return;
    if (next.kind === "new") void createNew();
    else if (next.kind === "variant") await createVariantNow(next.parentId, next.variantName);
    else void openItem(next.item);
  }

  function change(next: ItemDraft) {
    if (operationBlocked()) return;
    if (governanceDirty && governanceDraft && invalidatesGovernanceDraft(draft, next, governanceDraft.mappings)) {
      setFeedback({ kind: "error", message: "Save or discard the pending Governing Skill Path edits before removing their Weapon Profile or Firing Mode scope." });
      return;
    }
    const nextProfileKey = weaponGovernanceProfileKey(next);
    if (governanceDirty && governanceDraft && nextProfileKey && governanceDraft.profileKey !== nextProfileKey) {
      setGovernanceDraft({ ...governanceDraft, profileKey: nextProfileKey });
    }
    setDraft(next);
    setDirty(true);
    setFeedback(null);
  }

  async function persist() {
    if (!draft) return;
    const operation = beginOperation("item-save");
    if (!operation) {
      operationBlocked();
      return;
    }
    const draftToSave = draft;
    await preserveScroll(async () => {
      setFeedback(null);
      try {
        if (draftToSave.containerProfile) normalizeContainerPhysicalProfile(draftToSave.containerProfile);
        const saved = await saveItem(draftToSave);
        if (!isCurrentOperation(operation)) return;
        setDraft(saved);
        setDirty(false);
        const savedProfileKey = weaponGovernanceProfileKey(saved);
        setGovernanceDraft((current) => current && savedProfileKey && current.itemId === saved.id
          ? { ...current, profileKey: savedProfileKey }
          : current);
        setGovernanceRefreshToken((current) => current + 1);
        setFeedback({ kind: "success", message: `${saved.core.name} was saved.` });
        await Promise.all([loadLibrary(filters), refreshReferences(saved.id)]);
      } catch (error) {
        if (isCurrentOperation(operation)) setFeedback({ kind: "error", message: error instanceof Error ? error.message : "The Item could not be saved." });
      } finally {
        finishOperation(operation);
      }
    });
  }

  function changeArchiveView(archived: boolean) {
    if (operationBlocked()) return;
    void preserveScroll(async () => {
      setFilters((current) => ({ ...current, archived, page: 1 }));
      setDraft(null);
      setDirty(false);
      setGovernanceDraft(null);
      setFeedback(null);
      try {
        const nextReferences = await listItemAuthoringReferences(undefined, scope);
        setReferences(nextReferences);
      } catch (error) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "Item authoring references could not be loaded." });
      }
    });
  }

  async function lifecycleCompleted(event: { action: "archive" | "restore" | "delete" }) {
    const name = draft?.core.name || "Item";
    setDraft(null);
    setDirty(false);
    setGovernanceDraft(null);
    setFeedback({
      kind: "success",
      message: event.action === "archive"
        ? `${name} was archived.`
        : event.action === "restore"
          ? `${name} was restored.`
          : `${name} was permanently deleted.`,
    });
    await Promise.all([loadLibrary(filters), refreshReferences()]);
  }

  return <main className="skills-page items-page">
    <header className="skills-page__header">
      <div className="skills-page__brand"><Link href="/heavens" className="font-evanescent item-brand">SERRIAN<br />TIDE</Link></div>
      <div className="skills-page__title"><p>THE HEAVENS / {label.toUpperCase()}</p><h1>{label}</h1><span>G.O.D. archive · {username}</span></div>
      <div className="skills-page__navigation"><Link href="/heavens">Back to The Heavens</Link></div>
    </header>

    <div className="skills-workspace items-workspace">
      <aside className="skill-library" data-preserve-scroll="master-content">
        <div className="skill-library__heading"><div><p>MASTER CONTENT</p><h2>{label} Library</h2></div><button className="skills-primary-button" type="button" disabled={workspaceBusy} onClick={beginNew}>New {scope === "equipment" ? "Equipment" : "Item"}</button></div>
        <CatalogBrowseControl adminBrowse={filters.adminBrowse} onAdminBrowseChange={(adminBrowse) => setFilters((current) => ({ ...current, adminBrowse, page: 1, needsCanonReview: false }))} catalog={scope} visibility={library.visibility} canManageActivation={canManageCanon} onSaved={async () => {
          await preserveScroll(async () => { setFilters((current) => ({ ...current, page: 1 })); await loadLibrary({ ...filters, page: 1 }); await refreshReferences(draft?.id); });
        }} />
        {canManageCanon ? <div className="item-canon-review"><label className="st-field"><span>Administrative review</span><select className="st-control" value={filters.needsCanonReview ? "review" : "browse"} onChange={(event) => setFilters((current) => ({ ...current, needsCanonReview: event.target.value === "review", page: 1, tag: undefined, category: undefined, recordType: undefined }))}><option value="browse">Browse with my preference</option><option value="review">Needs Canon Review</option></select></label><p>Review non-canon Items in this scope. Homebrew may stay non-canon; this view does not change your saved preference.</p></div> : null}
        <div className="skill-library__search"><label htmlFor="item-search">Search</label><input id="item-search" type="search" value={filters.search ?? ""} placeholder="Name or canonical ID" onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })} /></div>
        <div className="skill-library__filters item-library-filters">
          {scope === "equipment" ? <label><span>Group</span><select value={filters.equipmentGroup ?? ""} onChange={(e) => setFilters({ ...filters, equipmentGroup: e.target.value as EquipmentCatalogGroup | "", page: 1 })}><option value="">All</option>{EQUIPMENT_GROUPS.map((value) => <option key={value} value={value}>{value}</option>)}</select></label> : null}
          <label><span>Record Type</span><select value={filters.recordType ?? ""} onChange={(e) => setFilters({ ...filters, recordType: e.target.value || undefined, page: 1 })}><option value="">All</option>{facets.recordTypes.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label><span>Category</span><select value={filters.category ?? ""} onChange={(e) => setFilters({ ...filters, category: e.target.value || undefined, page: 1 })}><option value="">All</option>{facets.categories.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label><span>Tag</span><select value={filters.tag ?? ""} onChange={(e) => setFilters({ ...filters, tag: e.target.value || undefined, page: 1 })}><option value="">All</option>{facets.tags.map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        <div className="skill-library__toolbar">
          <div className="skill-library__view-toggle" aria-label={`${label} lifecycle view`}>
            <button type="button" className={!filters.archived ? "is-active" : ""} aria-pressed={!filters.archived} disabled={workspaceBusy || hasUnsavedWork} onClick={() => changeArchiveView(false)}>Active</button>
            <button type="button" className={filters.archived ? "is-active" : ""} aria-pressed={Boolean(filters.archived)} disabled={workspaceBusy || hasUnsavedWork} onClick={() => changeArchiveView(true)}>Archived</button>
          </div>
          <span>{library.total.toLocaleString()} records</span>
        </div>
        <div data-preserve-scroll={`${scope}-library-results`} className={`skill-library__results${loadingLibrary ? " is-loading" : ""}`}>
          {library.items.map((entry) => <button key={entry.id} type="button" disabled={workspaceBusy} style={{ paddingInlineStart: `${1 + Math.min(entry.depth, 4) * 0.6}rem` }} className={`skill-library__row${draft?.id === entry.id ? " is-selected" : ""}`} onClick={() => chooseItem(entry)}>
            <span className="skill-library__row-name">{entry.name}</span>
            <CatalogSourceBadge source={entry.catalogSource} creatorLabel={entry.creatorLabel} />
            {entry.parentName ? <span className="skill-library__row-parents">Variant of {entry.parentName}</span> : null}
            {entry.archivedAt ? <span className="skill-library__row-status">Archived</span> : null}
            <span className="skill-library__row-meta">{entry.recordType} · {entry.category}{entry.equipmentGroup ? ` · ${entry.equipmentGroup}` : ""}</span>
            <span className="skill-library__row-parents">{entry.canonicalId}{entry.tags.length ? ` · ${entry.tags.join(", ")}` : ""}{itemRuntimeIndicators(entry).length ? ` · ${itemRuntimeIndicators(entry).join(" · ")}` : ""}</span>
          </button>)}
          {!library.items.length && !loadingLibrary ? <p className="skill-library__empty">No records match this view.</p> : null}
        </div>
        <nav className="skill-library__pagination"><button type="button" disabled={library.page <= 1 || loadingLibrary} onClick={() => setFilters({ ...filters, page: library.page - 1 })}>Previous</button><span>Page {library.page} of {library.pageCount}</span><button type="button" disabled={library.page >= library.pageCount || loadingLibrary} onClick={() => setFilters({ ...filters, page: library.page + 1 })}>Next</button></nav>
      </aside>

      {loadingEditor ? <section className="skill-editor skill-editor--empty"><p>LOADING ITEM</p></section> : draft ? <section className="skill-editor item-editor">
        <header className="skill-editor__header"><div><p>{draft.id ? `${label.toUpperCase()} ${draft.id}` : `NEW ${label.toUpperCase()} DRAFT`}</p><h2>{draft.core.name || `Untitled ${label}`}</h2><span>{isArchived ? `Archived${archiveReason ? ` · ${archiveReason}` : ""}` : hasUnsavedWork ? "Unsaved changes" : draft.id ? "Saved" : "Not yet persisted"}</span></div><div className="skill-editor__actions">{canManageCanon && draft.id && "isSystemCanon" in draft ? <CanonDesignationControl key={draft.id} root="item" id={draft.id} isSystemCanon={draft.isSystemCanon} disabled={workspaceBusy || hasUnsavedWork} onChanged={async (isSystemCanon, id) => {
          setDraft((current) => current?.id === id ? { ...current, isSystemCanon } : current);
          await preserveScroll(() => loadLibrary(filters));
        }} /> : null}{draft.id ? <LifecycleControls target={{ entityKind: "item", entityId: draft.id }} archived={isArchived} disabled={workspaceBusy || hasUnsavedWork} onCompleted={lifecycleCompleted} /> : null}<button className="skills-primary-button" type="button" disabled={workspaceBusy || isArchived} onClick={() => void persist()}>{itemSaving ? "Saving…" : "Save Item"}</button></div></header>
        {feedback ? <p className={`skill-editor__feedback is-${feedback.kind}`}>{feedback.message}</p> : null}
        {activeOperation?.kind === "tag-create" ? <p className="skill-editor__feedback" role="status">Creating tag… Item editing and saving will be available when it finishes.</p> : null}
        <nav className="skill-editor__tabs">{TABS.map((tab) => <button key={tab.id} type="button" className={activeTab === tab.id ? "is-active" : ""} onClick={() => void preserveScroll(() => setActiveTab(tab.id))}>{tab.label}</button>)}</nav>
        <fieldset className="skill-editor__content item-editor__content lifecycle-editor-fields" disabled={isArchived || workspaceBusy}>
          {activeTab === "overview" ? <>{draft.id&&<CatalogItemIllustration itemId={draft.id}/>}<Overview draft={draft} references={references} onCreateTag={createSharedTag} onChange={change} /></> : null}
          {activeTab === "properties" ? <Properties draft={draft} onChange={change} /> : null}
          {activeTab === "abilities" ? <Abilities draft={draft} references={references} onChange={change} /> : null}
          {activeTab === "weapon" ? <Weapon draft={draft} references={references} itemDirty={dirty} workspaceBusy={workspaceBusy} governanceProfileKey={governanceProfileKey} governanceDraft={governanceDraft} governanceRefreshToken={governanceRefreshToken} beginOperation={beginOperation} isCurrentOperation={isCurrentOperation} finishOperation={finishOperation} onGovernanceHydrated={(profileKey, itemId, mappings) => setGovernanceDraft((current) => current?.profileKey === profileKey && current.dirty ? current : { itemId, profileKey, mappings, scope: current?.profileKey === profileKey ? current.scope : "weapon", dirty: false, saving: false, saveError: null, saveMessage: null })} onGovernanceChanged={(profileKey, itemId, mappings) => { if (!operationBlocked()) setGovernanceDraft((current) => ({ itemId, profileKey, mappings, scope: current?.profileKey === profileKey ? current.scope : "weapon", dirty: true, saving: false, saveError: null, saveMessage: null })); }} onGovernanceScopeChanged={(profileKey, scope) => { if (!operationBlocked()) setGovernanceDraft((current) => current?.profileKey === profileKey ? { ...current, scope } : current); }} onGovernanceSaveStarted={(profileKey, operation) => { if (isCurrentOperation(operation)) setGovernanceDraft((current) => current?.profileKey === profileKey ? { ...current, saving: true, saveError: null, saveMessage: null } : current); }} onGovernanceSaveFailed={(profileKey, message, operation) => { if (isCurrentOperation(operation)) setGovernanceDraft((current) => current?.profileKey === profileKey ? { ...current, saving: false, saveError: message, saveMessage: null, dirty: true } : current); }} onGovernanceSaved={(profileKey, itemId, mappings, operation) => { if (isCurrentOperation(operation)) setGovernanceDraft((current) => current?.profileKey === profileKey ? { ...current, itemId, mappings, dirty: false, saving: false, saveError: null, saveMessage: "Canonical Governing Skill Paths were saved." } : current); }} onChange={change} /> : null}
          {activeTab === "magazine" ? <Magazine draft={draft} onChange={change} /> : null}
          {activeTab === "armor" ? <Armor draft={draft} references={references} onChange={change} /> : null}
          {activeTab === "appearance" && actorId && (draft.id
            ? <EquipmentAppearancePanel key={draft.id} actorId={actorId} itemId={draft.id} name={draft.core.name} inventoryOnly={scope !== "equipment"} disabled={isArchived || workspaceBusy}
              equipment={suggestedEquippedArtwork(draft.core.equipmentGroup, [draft.core.name,draft.core.category,draft.core.family,draft.core.subtype].join(" "))}/>
            : <p>Save this equipment before assigning artwork.</p>)}
          {activeTab === "tags" ? <Tags draft={draft} references={references} onCreateTag={createSharedTag} onChange={change} /> : null}
          {activeTab === "variants" ? <Variants draft={draft} creating={activeOperation?.kind === "variant-create"} onOpen={requestVariantOpen} onCreate={requestVariantCreation} /> : null}
          {activeTab === "preview" ? <Preview draft={draft} /> : null}
        </fieldset>
      </section> : <section className="skill-editor skill-editor--empty"><p>{label.toUpperCase()} EDITOR</p><h2>Select a record or begin a new one.</h2><span>The shared Item engine powers both authoring libraries.</span></section>}
    </div>

    {pending ? <div className="skills-page__discard-confirm"><div><p>Unsaved changes</p><span>Leave this Item draft and discard the unsaved changes?</span></div><div className="skills-page__discard-actions"><button type="button" onClick={() => void preserveScroll(() => setPending(null))}>Keep Editing</button><button className="skills-danger-button" type="button" onClick={() => void preserveScroll(discardAndContinue)}>Discard Changes</button></div></div> : null}
  </main>;
}

type ItemTagReference = ItemAuthoringReferences["tags"][number];

function TagAssignmentEditor({
  draft,
  references,
  onCreateTag,
  onChange,
  compact = false,
}: {
  draft: ItemDraft;
  references: ItemAuthoringReferences;
  onCreateTag: (input: { name: string; tagGroup: string; description: string }) => Promise<ItemTagReference | null>;
  onChange: (draft: ItemDraft) => void;
  compact?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState("Genre");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const normalizedSearch = search.trim().toLocaleLowerCase("en-US");
  const visibleTags = useMemo(
    () => [...references.tags, ...draft.tags.filter((name) => !references.tags.some((tag) => tag.name === name)).map((name) => ({ name, tagGroup: "Selected tags", description: "Retained on this Item." }))].filter((tag) => !normalizedSearch || [tag.name, tag.tagGroup, tag.description]
      .some((value) => value.toLocaleLowerCase("en-US").includes(normalizedSearch))),
    [normalizedSearch, references.tags, draft.tags],
  );
  const groups = useMemo(() => {
    const map = new Map<string, ItemTagReference[]>();
    for (const tag of visibleTags) map.set(tag.tagGroup, [...(map.get(tag.tagGroup) ?? []), tag]);
    return [...map.entries()];
  }, [visibleTags]);

  const toggle = (name: string, checked: boolean) => {
    onChange({
      ...draft,
      tags: checked
        ? [...new Set([...draft.tags, name])]
        : draft.tags.filter((tag) => tag !== name),
    });
  };

  async function createAndAssign() {
    if (!newName.trim() || creating) return;
    setCreating(true);
    try {
      const created = await onCreateTag({
        name: newName,
        tagGroup: newGroup,
        description: newDescription,
      });
      if (!created) return;
      setNewName("");
      setNewDescription("");
      setSearch("");
    } finally {
      setCreating(false);
    }
  }

  return <div className={compact ? "item-tag-editor is-compact" : "item-tag-editor"}>
    <div className="item-tag-editor__create">
      <input aria-label="New tag name" placeholder="Create tag, e.g. Modern" value={newName} onChange={(event) => setNewName(event.target.value)} />
      <input aria-label="Tag group" placeholder="Group" value={newGroup} onChange={(event) => setNewGroup(event.target.value)} />
      {!compact ? <input aria-label="Tag description" placeholder="Description (optional)" value={newDescription} onChange={(event) => setNewDescription(event.target.value)} /> : null}
      <button type="button" disabled={!newName.trim() || creating} onClick={() => void createAndAssign()}>{creating ? "Creating…" : "Create & Add"}</button>
    </div>
    <input className="item-tag-editor__search" aria-label="Search tags" placeholder="Search existing tags" value={search} onChange={(event) => setSearch(event.target.value)} />
    {draft.tags.length ? <p className="item-tag-editor__selected"><strong>Included:</strong> {draft.tags.join(", ")}</p> : <p className="item-tag-editor__selected">No tags selected yet.</p>}
    {groups.length ? groups.map(([group, tags]) => <section className="item-tag-group" key={group}>
      <h3>{group || "General"}</h3>
      <div>{tags.map((tag) => <label key={tag.name} className={draft.tags.includes(tag.name) ? "is-selected" : ""} title={tag.description}>
        <input type="checkbox" checked={draft.tags.includes(tag.name)} onChange={(event) => toggle(tag.name, event.target.checked)} />
        <strong>{tag.name}</strong>
        <span>{tag.description}</span>
      </label>)}</div>
    </section>) : <p className="skill-library__empty">{normalizedSearch ? "No tags match this search." : "No tags exist yet. Create the first one above."}</p>}
  </div>;
}

function Overview({
  draft,
  references,
  onCreateTag,
  onChange,
}: {
  draft: ItemDraft;
  references: ItemAuthoringReferences;
  onCreateTag: (input: { name: string; tagGroup: string; description: string }) => Promise<ItemTagReference | null>;
  onChange: (draft: ItemDraft) => void;
}) {
  const core = draft.core;
  const setCore = (update: Partial<ItemDraft["core"]>) => onChange({ ...draft, core: { ...core, ...update } });
  return <div className="item-section item-form-grid">
    <Field label="Name" wide><input value={core.name} onChange={(e) => setCore({ name: e.target.value })} /></Field>
    <label className="item-magical-toggle item-field--wide"><input type="checkbox" checked={draft.isMagical} onChange={(event) => onChange({ ...draft, isMagical: event.target.checked })} /><span><strong>Magical Item</strong><small>Explicit classification only; this does not add effects or charges.</small></span></label>
    <Field label="Record ID"><input value={core.canonicalId} disabled placeholder={draft.id ? "" : "Assigned on first save"} /></Field>
    {core.catalogScope === "equipment" ? <Field label="Equipment Group"><select value={core.equipmentGroup ?? "general"} onChange={(e) => setCore({ equipmentGroup: e.target.value as EquipmentCatalogGroup })}>{EQUIPMENT_GROUPS.map((group) => <option key={group} value={group}>{group}</option>)}</select></Field> : null}
    <Field label="Record Type"><input value={core.recordType} onChange={(e) => setCore({ recordType: e.target.value })} /></Field>
    <Field label="Family"><input value={core.family} onChange={(e) => setCore({ family: e.target.value })} /></Field>
    <Field label="Category"><input value={core.category} onChange={(e) => setCore({ category: e.target.value })} /></Field>
    <Field label="Subtype"><input value={core.subtype} onChange={(e) => setCore({ subtype: e.target.value })} /></Field>
    <Field label="Credits"><OptionalNumber value={core.credits} min={0} onChange={(credits) => setCore({ credits })} /></Field>
    <CreatureGrantFields value={draft.creatureGrant ?? null} onChange={creatureGrant => onChange({ ...draft, creatureGrant })} />
    <section className="item-field--wide item-vessel-capability">
      <Field label="Creature Vessel"><input type="checkbox" checked={draft.creatureVessel ?? false} onChange={event => onChange({ ...draft, creatureVessel: event.target.checked })} /></Field>
      <p>Allows an exact copy of this Item to be bound to one exact owned Creature. This defines storage capability only. Release, recall and combat behavior are not implemented here.</p>
      <p>Existing quantity stacks must be resolved first. Disabling requires unbinding all Creatures; existing exact copies keep their identity and tracking.</p>
    </section>
    <Field label="Price Basis"><input value={core.priceBasis} onChange={(e) => setCore({ priceBasis: e.target.value })} /></Field>
    <Field label="Weight"><OptionalNumber value={core.weight} min={0} onChange={(weight) => setCore({ weight })} /></Field>
    <Field label="Weight Unit"><input value={core.weightUnit} onChange={(e) => setCore({ weightUnit: e.target.value })} /></Field>
    <Field label="Size"><input value={core.size} onChange={(e) => setCore({ size: e.target.value })} /></Field>
    <Field label="External volume (L)"><OptionalNumber value={core.volumeL ?? null} min={0} onChange={(volumeL) => setCore({ volumeL })} /></Field>
    <Field label="Longest dimension (cm)"><OptionalNumber value={core.longestDimensionCm ?? null} min={0} onChange={(longestDimensionCm) => setCore({ longestDimensionCm })} /></Field>
    <Field label="Physical form"><select value={core.physicalForm ?? ""} onChange={event => setCore({ physicalForm: event.target.value ? event.target.value as "solid" | "liquid" : null })}><option value="">Not authored</option><option value="solid">Solid</option><option value="liquid">Liquid</option></select></Field>
    <label className="item-magical-toggle item-field--wide"><input type="checkbox" checked={!!draft.containerProfile} onChange={event => onChange({ ...draft, containerProfile: event.target.checked ? emptyContainerPhysicalProfile() : null })} /><span><strong>Is Container</strong><small>Each owned copy has separate contents. Existing stacks must be resolved before enabling this.</small></span></label>
    {draft.containerProfile ? <>
      <Field label="Container classification"><select value={draft.containerProfile.classification} onChange={event => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, classification: event.target.value as NonNullable<ItemDraft["containerProfile"]>["classification"] } })}>{CONTAINER_CLASSIFICATIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></Field>
      {draft.containerProfile.weightCapacityMode !== "unlimited" ? <Field label="Contents weight capacity (lb)"><OptionalNumber value={draft.containerProfile.maxWeightLb} min={0} onChange={maxWeightLb => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, maxWeightLb } })} /></Field> : null}
      {draft.containerProfile.volumeCapacityMode !== "unlimited" ? <Field label="Internal volume capacity (L)"><OptionalNumber value={draft.containerProfile.volumeCapacityL} min={0} onChange={volumeCapacityL => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, volumeCapacityL } })} /></Field> : null}
      <Field label="Maximum item dimension (cm)"><OptionalNumber value={draft.containerProfile.maxItemDimensionCm} min={0} onChange={maxItemDimensionCm => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, maxItemDimensionCm } })} /></Field>
      <Field label="Allow nested containers"><input type="checkbox" checked={draft.containerProfile.allowsNestedContainers} onChange={event => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, allowsNestedContainers: event.target.checked } })} /></Field>
      <Field label="Liquid only"><input type="checkbox" checked={draft.containerProfile.liquidOnly} onChange={event => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, liquidOnly: event.target.checked } })} /></Field>
      <Field label="Allowed content categories"><input value={draft.containerProfile.allowedCategories.join(",")} onChange={event => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, allowedCategories: event.target.value.split(",") } })} /></Field>
      <Field label="Allowed content record types"><input value={draft.containerProfile.allowedRecordTypes.join(",")} onChange={event => onChange({ ...draft, containerProfile: { ...draft.containerProfile!, allowedRecordTypes: event.target.value.split(",") } })} /></Field>
      <ContainerRuleFields profile={draft.containerProfile} onChange={containerProfile => onChange({ ...draft, containerProfile })} />
      <p className="item-field--wide">Choose finite limits or explicitly select Unlimited for each capacity you want to override. Blank normal limits are unauthored; zero allows no load of that measurement. A finite substance-only source may use its maximum quantity as capacity. External weight and time rules are independent. Required missing physical data blocks storage. All selected content restrictions apply together to directly stored Items.</p>
    </> : null}
    <Field label="Durability"><OptionalNumber value={core.durability} min={0} onChange={(durability) => setCore({ durability })} /></Field>
    {core.parentItemId ? <Field label="Variant Of" wide><input disabled value={core.parentItemName ?? `Item ${core.parentItemId}`} /></Field> : null}
    <div className="item-field item-field--wide"><span className="item-tag-editor__heading">Genre / Library Tags</span><small>Create a new tag here or reuse any tag already created in Serrian Tide.</small><TagAssignmentEditor draft={draft} references={references} onCreateTag={onCreateTag} onChange={onChange} compact /></div>
    <Field label="Description" wide><textarea rows={8} value={core.description} onChange={(e) => setCore({ description: e.target.value })} /></Field>
  </div>;
}

function Properties({ draft, onChange }: { draft: ItemDraft; onChange: (draft: ItemDraft) => void }) {
  const [relationSearch, setRelationSearch] = useState<Record<number, string>>({});
  const [itemCandidates, setItemCandidates] = useState<Record<number, RelatedItemCandidate[]>>({});
  const [creatureCandidates, setCreatureCandidates] = useState<Record<number, RelatedCreatureCandidate[]>>({});
  const preserveScroll = useInPlaceScrollPreservation();

  useEffect(() => {
    const timers = draft.properties.map((property, index) => window.setTimeout(() => {
      const search = relationSearch[index] ?? "";
      if (!search.trim()) return;
      if (property.relationKind === "item") {
        void findRelatedItems(search, draft.id).then((rows) => setItemCandidates((current) => ({ ...current, [index]: rows })));
      }
      if (property.relationKind === "creature") {
        void findRelatedCreatures(search).then((rows) => setCreatureCandidates((current) => ({ ...current, [index]: rows })));
      }
    }, 180));
    return () => timers.forEach(window.clearTimeout);
  }, [relationSearch, draft.id, draft.properties]);

  return <div className="item-section">
    <SectionHeading eyebrow="STRUCTURED DETAILS" title="Properties" action="Add Property" onAction={() => onChange({ ...draft, properties: [...draft.properties, { propertyName: "", value: "", unit: "", quantity: null, relationKind: "none", relatedItemId: null, relatedItemName: null, relatedCreatureCanonicalId: null, relatedCreatureName: null, notes: "", sortOrder: draft.properties.length }] })} />
    <div className="item-card-list">{draft.properties.map((property, index) => <article className="item-edit-card" key={index}>
      <header><strong>{property.propertyName || `Property ${index + 1}`}</strong><button className="is-danger" type="button" onClick={() => void preserveScroll(() => onChange({ ...draft, properties: draft.properties.filter((_, i) => i !== index) }))}>Remove</button></header>
      <div className="item-form-grid">
        <Field label="Property Name"><input value={property.propertyName} onChange={(e) => patchProperty(draft, onChange, index, { propertyName: e.target.value })} /></Field>
        <Field label="Value"><input value={property.value} onChange={(e) => patchProperty(draft, onChange, index, { value: e.target.value })} /></Field>
        <Field label="Unit"><input value={property.unit} onChange={(e) => patchProperty(draft, onChange, index, { unit: e.target.value })} /></Field>
        <Field label="Quantity"><OptionalNumber value={property.quantity} min={0} onChange={(quantity) => patchProperty(draft, onChange, index, { quantity })} /></Field>
        <Field label="Relation"><select value={property.relationKind} onChange={(e) => patchProperty(draft, onChange, index, { relationKind: e.target.value as "none" | "item" | "creature", relatedItemId: null, relatedItemName: null, relatedCreatureCanonicalId: null, relatedCreatureName: null })}><option value="none">None</option><option value="item">Related Item</option><option value="creature">Related Creature</option></select></Field>
        {property.relationKind !== "none" ? <Field label="Find Relation"><input value={relationSearch[index] ?? ""} placeholder={property.relationKind === "item" ? "Search Items" : "Search Creatures"} onChange={(e) => setRelationSearch((current) => ({ ...current, [index]: e.target.value }))} /></Field> : null}
        {property.relationKind === "item" ? <Field label="Related Item" wide><select value={property.relatedItemId ?? ""} onChange={(e) => { const id = Number(e.target.value); const candidate = (itemCandidates[index] ?? []).find((row) => row.id === id); patchProperty(draft, onChange, index, { relatedItemId: id || null, relatedItemName: candidate?.name ?? null }); }}><option value="">None selected</option>{property.relatedItemId && property.relatedItemName ? <option value={property.relatedItemId}>{property.relatedItemName}</option> : null}{(itemCandidates[index] ?? []).filter((row) => row.id !== property.relatedItemId).map((row) => <option key={row.id} value={row.id}>{row.name} · {row.canonicalId}</option>)}</select></Field> : null}
        {property.relationKind === "creature" ? <Field label="Related Creature" wide><select value={property.relatedCreatureCanonicalId ?? ""} onChange={(e) => { const candidate = (creatureCandidates[index] ?? []).find((row) => row.canonicalId === e.target.value); patchProperty(draft, onChange, index, { relatedCreatureCanonicalId: e.target.value || null, relatedCreatureName: candidate?.name ?? null }); }}><option value="">None selected</option>{property.relatedCreatureCanonicalId && property.relatedCreatureName ? <option value={property.relatedCreatureCanonicalId}>{property.relatedCreatureName}</option> : null}{(creatureCandidates[index] ?? []).filter((row) => row.canonicalId !== property.relatedCreatureCanonicalId).map((row) => <option key={row.canonicalId} value={row.canonicalId}>{row.name} · {row.family || row.creatureType}</option>)}</select></Field> : null}
        <Field label="Notes" wide><textarea rows={3} value={property.notes} onChange={(e) => patchProperty(draft, onChange, index, { notes: e.target.value })} /></Field>
      </div>
    </article>)}</div>
  </div>;
}

function runtimeProfileForMode(
  profile: ItemRuntimeProfile,
  useMode: ItemUseMode,
): ItemRuntimeProfile {
  const base = {
    useMode,
    activationLabel: profile.activationLabel,
    useNotes: profile.useNotes,
    rechargeNotes: useMode === "charges" ? profile.rechargeNotes : "",
  };
  if (useMode === "consume-item") {
    return {
      ...base,
      quantityPerUse: profile.quantityPerUse && profile.quantityPerUse > 0
        ? profile.quantityPerUse
        : 1,
      maximumCharges: null,
      chargesPerUse: null,
    };
  }
  if (useMode === "charges") {
    const maximumCharges = profile.maximumCharges && profile.maximumCharges > 0
      ? profile.maximumCharges
      : 1;
    const chargesPerUse = profile.chargesPerUse
      && profile.chargesPerUse > 0
      && profile.chargesPerUse <= maximumCharges
      ? profile.chargesPerUse
      : 1;
    return {
      ...base,
      quantityPerUse: null,
      maximumCharges,
      chargesPerUse,
    };
  }
  return {
    ...base,
    quantityPerUse: null,
    maximumCharges: null,
    chargesPerUse: null,
  };
}

function newMechanicalEffect(
  kind: MechanicalEffect["kind"],
  healthDamageApplication: "localized" | "area" | "full-body" = "area",
): MechanicalEffect {
  if (kind === "health.heal") return { kind, amount: 1, scope: "full-body" };
  if (kind === "health.damage") return { kind, amount: 1, application: healthDamageApplication };
  if (kind === "condition.apply") return { kind, name: "", description: "", duration: { kind: "until-removed", value: null } };
  if (kind === "modifier.apply") return { kind, label: "", channel: "initiative", targetKey: "self", amount: 1, duration: { kind: "until-removed", value: null } };
  return { kind, title: "", description: "" };
}

function Effects({ draft, skills, onChange }: { draft: ItemDraft; skills: ItemAuthoringReferences["skills"]; onChange: (draft: ItemDraft) => void }) {
  const preserveScroll = useInPlaceScrollPreservation();
  const profile = draft.runtimeProfile;
  const profileValidation = validateItemRuntimeProfile(profile);
  const patchProfile = (update: Partial<ItemRuntimeProfile>) => onChange({
    ...draft,
    runtimeProfile: { ...profile, ...update },
  });
  const replaceEffect = (index: number, effect: MechanicalEffect) => onChange({
    ...draft,
    effects: draft.effects.map((entry, effectIndex) => effectIndex === index ? effect : entry),
  });
  const moveEffect = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.effects.length) return;
    const effects = [...draft.effects];
    [effects[index], effects[target]] = [effects[target], effects[index]];
    onChange({ ...draft, effects });
  };

  return <div className="item-section item-effects-editor">
    <SectionHeading eyebrow="ACTIVATION / USE" title="Runtime Use Profile" />
    <div className="item-form-grid">
      <Field label="Use Mode"><select value={profile.useMode} onChange={(event) => onChange({ ...draft, runtimeProfile: runtimeProfileForMode(profile, event.target.value as ItemUseMode) })}><option value="none">No Activated Use</option><option value="consume-item">Consume Item</option>{profile.useMode === "charges" ? <option value="charges" disabled>Legacy Charges — Needs rebuilding</option> : null}<option value="unlimited">Unlimited</option></select></Field>
      <Field label="Activation Label"><input value={profile.activationLabel} placeholder="Use" onChange={(event) => patchProfile({ activationLabel: event.target.value })} /></Field>
      {profile.useMode === "consume-item" ? <Field label="Quantity Consumed Per Use"><OptionalNumber value={profile.quantityPerUse} min={1} step={1} onChange={(quantityPerUse) => patchProfile({ quantityPerUse })} /></Field> : null}
      {profile.useMode === "charges" ? <><p className="item-runtime-note item-field--wide"><strong>Needs rebuilding</strong><br />Legacy charged Item Use is preserved for inspection, but it cannot activate. Rebuild this Item with Abilities and a Shared Power Charge Pool.</p><Field label="Legacy Maximum Charges"><OptionalNumber value={profile.maximumCharges} min={1} step={1} disabled onChange={(maximumCharges) => patchProfile({ maximumCharges })} /></Field><Field label="Legacy Charges Per Use"><OptionalNumber value={profile.chargesPerUse} min={1} step={1} disabled onChange={(chargesPerUse) => patchProfile({ chargesPerUse })} /></Field><Field label="Legacy Recharge Rule / Notes" wide><textarea rows={4} value={profile.rechargeNotes} disabled placeholder="Legacy descriptive data" onChange={(event) => patchProfile({ rechargeNotes: event.target.value })} /></Field></> : null}
      <Field label="Use Notes" wide><textarea rows={4} value={profile.useNotes} placeholder="Optional runtime-use guidance" onChange={(event) => patchProfile({ useNotes: event.target.value })} /></Field>
    </div>
    {profile.useMode === "charges" ? <p className="item-runtime-note">Recharge rules are descriptive. The program does not roll, schedule, or detect when recharge occurs; authorized users update each owned copy manually.</p> : null}
    {profile.useMode === "unlimited" ? <p className="item-runtime-note">Activating this Item does not consume Item quantity or charges.</p> : null}
    {!profileValidation.valid ? <ul className="item-validation-list">{profileValidation.issues.map((issue) => <li key={`${issue.path}-${issue.message}`}>{issue.message}</li>)}</ul> : null}

    <SectionHeading eyebrow="ACTIVATED MECHANICAL EFFECTS" title="Ordered Effects" action="Add Effect" onAction={() => onChange({ ...draft, effects: [...draft.effects, newMechanicalEffect("health.heal")] })} />
    {!draft.effects.length ? <div className="item-empty-profile"><p>NO EFFECTS DEFINED</p><h3>This Item may still retain a descriptive use profile for future behavior.</h3></div> : null}
    <div className="item-card-list">{draft.effects.map((effect, index) => {
      const validation = validateMechanicalEffect(effect);
      return <article className="item-edit-card item-effect-card" key={index}>
        <header><div><strong>{validation.valid ? formatMechanicalEffectSummary(validation.effect) : `Effect ${index + 1}`}</strong><span>Effect {index + 1}</span></div><div className="item-effect-card__actions"><button type="button" disabled={index === 0} onClick={() => void preserveScroll(() => moveEffect(index, -1))}>Up</button><button type="button" disabled={index === draft.effects.length - 1} onClick={() => void preserveScroll(() => moveEffect(index, 1))}>Down</button><button className="is-danger" type="button" onClick={() => void preserveScroll(() => onChange({ ...draft, effects: draft.effects.filter((_, effectIndex) => effectIndex !== index) }))}>Remove</button></div></header>
        <div className="item-form-grid">
          <Field label="Effect"><select value={effect.kind} onChange={(event) => replaceEffect(index, newMechanicalEffect(event.target.value as MechanicalEffect["kind"]))}><option value="health.heal">Health Healing</option><option value="health.damage">Health Damage</option><option value="condition.apply">Apply Condition</option><option value="modifier.apply">Apply Temporary Modifier</option><option value="manual">Manual / G.O.D. Resolution</option></select></Field>
          {effect.kind === "health.heal" ? <><Field label="Amount"><input type="number" min={0} step="any" value={effect.amount} onChange={(event) => replaceEffect(index, { ...effect, amount: Number(event.target.value) })} /></Field><Field label="Application"><select value={effect.scope} onChange={(event) => replaceEffect(index, { ...effect, scope: event.target.value as "full-body" | "area" })}><option value="full-body">Full Body</option><option value="area">Specific HP Area</option></select></Field></> : null}
          {effect.kind === "health.damage" ? <><Field label="Amount"><input type="number" min={0} step="any" value={effect.amount} onChange={(event) => replaceEffect(index, { ...effect, amount: Number(event.target.value) })} /></Field><Field label="Application"><select value={effect.application} onChange={(event) => replaceEffect(index, { ...effect, application: event.target.value as "localized" | "area" | "full-body" })}><option value="localized">Hit / Chosen Area</option><option value="area">Specific HP Area</option><option value="full-body">Full Body</option></select></Field></> : null}
          {effect.kind === "condition.apply" ? <><Field label="Condition Name"><input value={effect.name} onChange={(event) => replaceEffect(index, { ...effect, name: event.target.value })} /></Field><Field label="Duration"><select value={effect.duration.kind} onChange={(event) => { const kind = event.target.value as "until-removed" | "scene" | "combat-steps" | "combat-rounds"; replaceEffect(index, { ...effect, duration: kind === "combat-steps" || kind === "combat-rounds" ? { kind, value: 1 } : { kind, value: null } }); }}><option value="until-removed">Until Removed</option><option value="scene">Scene</option><option value="combat-steps">Combat Steps</option><option value="combat-rounds">Combat Rounds</option></select></Field>{effect.duration.kind === "combat-steps" || effect.duration.kind === "combat-rounds" ? <Field label="Duration Count"><input type="number" min={1} step={1} value={effect.duration.value ?? 1} onChange={(event) => replaceEffect(index, { ...effect, duration: { ...effect.duration, value: Number(event.target.value) } })} /></Field> : null}<Field label="Description" wide><textarea rows={4} value={effect.description} onChange={(event) => replaceEffect(index, { ...effect, description: event.target.value })} /></Field></> : null}
          {effect.kind === "modifier.apply" ? <>
            <Field label="Label"><input value={effect.label} onChange={(event) => replaceEffect(index, { ...effect, label: event.target.value })} /></Field>
            <Field label="Channel"><select value={effect.channel} onChange={(event) => {
              const channel = event.target.value as typeof effect.channel;
              const targetKey = channel === "attribute" ? "STR" : channel === "skill" ? `skill:${skills[0]?.id ?? ""}` : channel === "movement" ? "movement:Land" : "self";
              replaceEffect(index, { ...effect, channel, targetKey });
            }}>{TEMPORARY_MODIFIER_CHANNELS.map((channel) => <option key={channel} value={channel}>{channel}</option>)}</select></Field>
            {effect.channel === "attribute" ? <Field label="Attribute"><select value={effect.targetKey} onChange={(event) => replaceEffect(index, { ...effect, targetKey: event.target.value })}>{MODIFIER_ATTRIBUTE_KEYS.map((key) => <option key={key}>{key}</option>)}</select></Field> : null}
            {effect.channel === "skill" ? <Field label="Skill"><select value={effect.targetKey} onChange={(event) => replaceEffect(index, { ...effect, targetKey: event.target.value })}><option value="">Choose Skill</option>{skills.map((entry) => <option key={entry.id} value={`skill:${entry.id}`}>{entry.name} · #{entry.id}</option>)}</select></Field> : null}
            {effect.channel === "movement" ? <Field label="Movement Mode"><input value={effect.targetKey.replace("movement:", "")} onChange={(event) => replaceEffect(index, { ...effect, targetKey: `movement:${event.target.value}` })} /></Field> : null}
            <Field label="Amount"><input type="number" step={1} value={effect.amount} onChange={(event) => replaceEffect(index, { ...effect, amount: Number(event.target.value) })} /></Field>
            <Field label="Duration"><select value={effect.duration.kind} onChange={(event) => {
              const kind = event.target.value as "until-removed" | "scene" | "combat-steps" | "combat-rounds";
              replaceEffect(index, { ...effect, duration: kind === "combat-steps" || kind === "combat-rounds" ? { kind, value: 1 } : { kind, value: null } });
            }}><option value="until-removed">Until Removed</option><option value="scene">Scene</option><option value="combat-steps">Combat Steps</option><option value="combat-rounds">Combat Rounds</option></select></Field>
            {effect.duration.kind === "combat-steps" || effect.duration.kind === "combat-rounds" ? <Field label="Duration Count"><input type="number" min={1} step={1} value={effect.duration.value ?? 1} onChange={(event) => replaceEffect(index, { ...effect, duration: { ...effect.duration, value: Number(event.target.value) } })} /></Field> : null}
          </> : null}
          {effect.kind === "manual" ? <><Field label="Title"><input value={effect.title} onChange={(event) => replaceEffect(index, { ...effect, title: event.target.value })} /></Field><Field label="Description" wide><textarea rows={5} value={effect.description} onChange={(event) => replaceEffect(index, { ...effect, description: event.target.value })} /></Field><p className="item-runtime-note item-field--wide">Manual effects are shown during runtime but are resolved by the G.O.D. rather than automatically applied by the software.</p></> : null}
        </div>
        {!validation.valid ? <ul className="item-validation-list">{validation.issues.map((issue) => <li key={`${issue.path}-${issue.message}`}>{issue.message}</li>)}</ul> : null}
      </article>;
    })}</div>
    <PassiveEffectsEditor draft={draft} skills={skills} onChange={onChange} />
  </div>;
}

type PassiveEffectKind = "condition.apply" | "modifier.apply" | "manual";

function newPassiveMechanicalEffect(
  kind: PassiveEffectKind,
  requiredEquipmentState: PassiveRequiredEquipmentState,
): MechanicalEffect {
  const lifecycle = { kind: "until-removed" as const, value: null, label: passiveLifecycleLabel(requiredEquipmentState) };
  if (kind === "condition.apply") return { kind, name: "", description: "", duration: lifecycle };
  if (kind === "modifier.apply") return { kind, label: "", channel: "attribute", targetKey: "STR", amount: 1, duration: lifecycle };
  return { kind, title: "", description: "" };
}

function withPassiveLifecycle(
  effect: MechanicalEffect,
  requiredEquipmentState: PassiveRequiredEquipmentState,
): MechanicalEffect {
  return effect.kind === "condition.apply" || effect.kind === "modifier.apply"
    ? { ...effect, duration: { kind: "until-removed", value: null, label: passiveLifecycleLabel(requiredEquipmentState) } }
    : effect;
}

function PassiveEffectsEditor({
  draft,
  skills,
  onChange,
}: {
  draft: ItemDraft;
  skills: ItemAuthoringReferences["skills"];
  onChange: (draft: ItemDraft) => void;
}) {
  const preserveScroll = useInPlaceScrollPreservation();
  if (draft.core.catalogScope !== "equipment") {
    return <section className="item-passive-effects"><SectionHeading eyebrow="PASSIVE EFFECTS" title="Equipment State Passives" /><p className="item-runtime-note">Inventory-only Items cannot define Equipment State passives.</p></section>;
  }
  const replace = (index: number, entry: ItemPassiveEffectDefinition) => onChange({
    ...draft,
    passiveEffects: draft.passiveEffects.map((current, entryIndex) => entryIndex === index ? entry : current),
  });
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.passiveEffects.length) return;
    const passiveEffects = [...draft.passiveEffects];
    [passiveEffects[index], passiveEffects[target]] = [passiveEffects[target], passiveEffects[index]];
    onChange({ ...draft, passiveEffects });
  };
  return <section className="item-passive-effects">
    <SectionHeading eyebrow="PASSIVE EFFECTS" title="Equipment State Passives" action="Add Passive" onAction={() => onChange({
      ...draft,
      passiveEffects: [...draft.passiveEffects, {
        id: null,
        requiredEquipmentState: "equipped",
        effect: newPassiveMechanicalEffect("modifier.apply", "equipped"),
      }],
    })} />
    <p className="item-runtime-note">Passive Conditions and Modifiers remain active only while at least one owned copy satisfies the selected Equipment State. Identical copies do not multiply the same passive definition.</p>
    {!draft.passiveEffects.length ? <div className="item-empty-profile"><p>NO PASSIVE EFFECTS</p><h3>This Equipment creates no automatic state merely because it is equipped.</h3></div> : null}
    <div className="item-card-list">{draft.passiveEffects.map((entry, index) => {
      let validationMessage: string | null = null;
      try { validatePassiveItemEffect(entry); } catch (error) { validationMessage = error instanceof Error ? error.message : "Passive Effect is invalid."; }
      const effect = entry.effect;
      return <article className="item-edit-card item-effect-card" key={entry.id ?? `new-${index}`}>
        <header><div><strong>{effect.kind === "manual" ? effect.title || `Passive ${index + 1}` : formatMechanicalEffectSummary(effect)}</strong><span>{passiveLifecycleLabel(entry.requiredEquipmentState)} · {entry.id ? `Stable effect #${entry.id}` : "New definition"}</span></div><div className="item-effect-card__actions"><button type="button" disabled={index === 0} onClick={() => void preserveScroll(() => move(index, -1))}>Up</button><button type="button" disabled={index === draft.passiveEffects.length - 1} onClick={() => void preserveScroll(() => move(index, 1))}>Down</button><button className="is-danger" type="button" onClick={() => void preserveScroll(() => onChange({ ...draft, passiveEffects: draft.passiveEffects.filter((_, effectIndex) => effectIndex !== index) }))}>Remove</button></div></header>
        <div className="item-form-grid">
          <Field label="Required Equipment State"><select value={entry.requiredEquipmentState} onChange={(event) => {
            const requiredEquipmentState = event.target.value as PassiveRequiredEquipmentState;
            replace(index, { ...entry, requiredEquipmentState, effect: withPassiveLifecycle(entry.effect, requiredEquipmentState) });
          }}>{PASSIVE_REQUIRED_EQUIPMENT_STATES.map((state) => <option key={state} value={state}>{state[0].toUpperCase() + state.slice(1)}</option>)}</select></Field>
          <Field label="Passive Effect"><select value={effect.kind} onChange={(event) => replace(index, { ...entry, effect: newPassiveMechanicalEffect(event.target.value as PassiveEffectKind, entry.requiredEquipmentState) })}><option value="condition.apply">Apply Condition</option><option value="modifier.apply">Apply Temporary Modifier</option><option value="manual">Manual / G.O.D. Resolution</option></select></Field>
          {effect.kind === "condition.apply" ? <><Field label="Condition Name"><input value={effect.name} onChange={(event) => replace(index, { ...entry, effect: { ...effect, name: event.target.value } })} /></Field><Field label="Lifecycle"><input disabled value={passiveLifecycleLabel(entry.requiredEquipmentState)} /></Field><Field label="Description" wide><textarea rows={4} value={effect.description} onChange={(event) => replace(index, { ...entry, effect: { ...effect, description: event.target.value } })} /></Field></> : null}
          {effect.kind === "modifier.apply" ? <>
            <Field label="Label"><input value={effect.label} onChange={(event) => replace(index, { ...entry, effect: { ...effect, label: event.target.value } })} /></Field>
            <Field label="Channel"><select value={effect.channel} onChange={(event) => {
              const channel = event.target.value as typeof effect.channel;
              const targetKey = channel === "attribute" ? "STR" : channel === "skill" ? `skill:${skills[0]?.id ?? ""}` : channel === "movement" ? "movement:Land" : "self";
              replace(index, { ...entry, effect: { ...effect, channel, targetKey } });
            }}>{TEMPORARY_MODIFIER_CHANNELS.map((channel) => <option key={channel} value={channel}>{channel}</option>)}</select></Field>
            {effect.channel === "attribute" ? <Field label="Attribute"><select value={effect.targetKey} onChange={(event) => replace(index, { ...entry, effect: { ...effect, targetKey: event.target.value } })}>{MODIFIER_ATTRIBUTE_KEYS.map((key) => <option key={key}>{key}</option>)}</select></Field> : null}
            {effect.channel === "skill" ? <Field label="Skill"><select value={effect.targetKey} onChange={(event) => replace(index, { ...entry, effect: { ...effect, targetKey: event.target.value } })}><option value="">Choose Skill</option>{skills.map((skill) => <option key={skill.id} value={`skill:${skill.id}`}>{skill.name} · #{skill.id}</option>)}</select></Field> : null}
            {effect.channel === "movement" ? <Field label="Movement Mode"><input value={effect.targetKey.replace("movement:", "")} onChange={(event) => replace(index, { ...entry, effect: { ...effect, targetKey: `movement:${event.target.value}` } })} /></Field> : null}
            <Field label="Amount"><input type="number" step={1} value={effect.amount} onChange={(event) => replace(index, { ...entry, effect: { ...effect, amount: Number(event.target.value) } })} /></Field>
            <Field label="Lifecycle"><input disabled value={passiveLifecycleLabel(entry.requiredEquipmentState)} /></Field>
          </> : null}
          {effect.kind === "manual" ? <><Field label="Title"><input value={effect.title} onChange={(event) => replace(index, { ...entry, effect: { ...effect, title: event.target.value } })} /></Field><Field label="Lifecycle"><input disabled value={passiveLifecycleLabel(entry.requiredEquipmentState)} /></Field><Field label="Instructions" wide><textarea rows={4} value={effect.description} onChange={(event) => replace(index, { ...entry, effect: { ...effect, description: event.target.value } })} /></Field></> : null}
        </div>
        {validationMessage ? <ul className="item-validation-list"><li>{validationMessage}</li></ul> : null}
      </article>;
    })}</div>
  </section>;
}

function skillPathSummary(path: ItemAuthoringReferences["skills"][number]["canonicalPath"]): string {
  if (!path.rootToEndpoint.length) return "No canonical path available.";
  const chain = path.rootToEndpoint.map(({ id, name }) => `${name} (#${id})`).join(" → ");
  return `${chain}${path.fallbackAttribute ? ` → fallback Attribute: ${path.fallbackAttribute}` : ""}`;
}

function WeaponGovernanceEditor({
  itemId,
  references,
  itemDirty,
  workspaceBusy,
  profileKey,
  governanceDraft,
  refreshToken,
  beginOperation,
  isCurrentOperation,
  finishOperation,
  onHydrated,
  onChanged,
  onScopeChanged,
  onSaveStarted,
  onSaveFailed,
  onSaved,
}: {
  itemId: number | undefined;
  references: ItemAuthoringReferences;
  itemDirty: boolean;
  workspaceBusy: boolean;
  profileKey: string | null;
  governanceDraft: GovernanceDraftState | null;
  refreshToken: number;
  beginOperation: (kind: ItemWorkspaceOperationKind) => WorkspaceOperation | null;
  isCurrentOperation: (operation: WorkspaceOperation) => boolean;
  finishOperation: (operation: WorkspaceOperation) => void;
  onHydrated: (profileKey: string, itemId: number, mappings: WeaponSkillPathMappingDraft[]) => void;
  onChanged: (profileKey: string, itemId: number, mappings: WeaponSkillPathMappingDraft[]) => void;
  onScopeChanged: (profileKey: string, scope: string) => void;
  onSaveStarted: (profileKey: string, operation: WorkspaceOperation) => void;
  onSaveFailed: (profileKey: string, message: string, operation: WorkspaceOperation) => void;
  onSaved: (profileKey: string, itemId: number, mappings: WeaponSkillPathMappingDraft[], operation: WorkspaceOperation) => void;
}) {
  const [governance, setGovernance] = useState<WeaponSkillGovernanceReadModel | null>(null);
  const [skillSearch, setSkillSearch] = useState("");
  const [selectedSkillId, setSelectedSkillId] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const preserveScroll = useInPlaceScrollPreservation();
  const governanceDraftRef = useRef(governanceDraft);
  const profileKeyRef = useRef(profileKey);
  const onHydratedRef = useRef(onHydrated);
  useEffect(() => {
    governanceDraftRef.current = governanceDraft;
    profileKeyRef.current = profileKey;
    onHydratedRef.current = onHydrated;
  }, [governanceDraft, profileKey, onHydrated]);

  const activeDraft = governanceDraft?.profileKey === profileKey ? governanceDraft : null;
  const mappings = [...(activeDraft?.mappings ?? [])];
  const scope = activeDraft?.scope ?? "weapon";
  const governanceDirty = activeDraft?.dirty === true;
  const governanceSaving = activeDraft?.saving === true;

  const replaceFromReadModel = useCallback((model: WeaponSkillGovernanceReadModel) => {
    setGovernance(model);
    const nextMappings = [
      ...model.weaponDefault.options,
      ...model.modes.flatMap(({ scope: modeScope }) => modeScope.options),
    ].map(({ id, firingModeId, endpointSkillId, reviewState, notes }) => ({
      id,
      firingModeId,
      endpointSkillId,
      reviewState,
      notes,
    }));
    const currentProfileKey = profileKeyRef.current;
    if (currentProfileKey && shouldApplyGovernanceRead(currentProfileKey, governanceDraftRef.current, currentProfileKey)) {
      onHydratedRef.current(currentProfileKey, model.itemId, nextMappings);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!itemId || !profileKey) {
      return () => { active = false; };
    }
    void getWeaponSkillGovernance(itemId).then((model) => {
      if (!active) return;
      if (model) {
        replaceFromReadModel(model);
        setLoadError(null);
        setFeedback(null);
      }
      else {
        setGovernance(null);
        setFeedback(null);
        setLoadError("Save the Weapon Profile before authoring canonical Skill eligibility.");
      }
    }).catch((error) => {
      if (active) {
        setGovernance(null);
        const message = error instanceof Error ? error.message : "Weapon governance could not be loaded.";
        setLoadError(message);
        setFeedback({ kind: "error", message });
      }
    });
    return () => { active = false; };
  }, [itemId, profileKey, refreshToken, retryToken, replaceFromReadModel]);

  if (!itemId || !profileKey) {
    return <section className="item-weapon-governance item-field--wide">
      <SectionHeading eyebrow="CANONICAL ELIGIBILITY" title="Governing Skill Paths" />
      <p>Save this Weapon Profile first. New profiles begin Unreviewed with a missing path; no Skill is guessed from the weapon or firing-mode name.</p>
    </section>;
  }
  if (!governance) return <section className="item-weapon-governance item-field--wide"><p>{loadError ?? "Loading Governing Skill Paths…"}</p>{loadError ? <button type="button" onClick={() => { setLoadError(null); setRetryToken((current) => current + 1); }}>Retry Governing Skill Paths</button> : null}</section>;
  const persistedItemId = itemId;
  const persistedProfileKey = profileKey;

  const firingModeId = scope === "weapon" ? null : Number(scope.slice(5));
  const scopedMappings = mappings.filter((mapping) => mapping.firingModeId === firingModeId);
  const scopedValidation = scopedMappings.map((mapping) => ({
    mapping,
    skill: references.skills.find(({ id }) => id === mapping.endpointSkillId) ?? null,
  }));
  const scopeStatus = !scopedMappings.length
    ? "missing"
    : scopedValidation.some(({ skill }) => !skill?.canonicalPath.valid)
      ? "invalid"
      : scopedMappings.every(({ reviewState }) => reviewState === "approved")
        ? "approved"
        : "review-required";
  const approvedModeOptions = firingModeId === null
    ? 0
    : scopedValidation.filter(({ mapping, skill }) => mapping.reviewState === "approved" && skill?.canonicalPath.valid).length;
  const filteredSkills = references.skills.filter(({ id, name }) => {
    const needle = skillSearch.trim().toLocaleLowerCase("en-US");
    return !needle || name.toLocaleLowerCase("en-US").includes(needle) || String(id).includes(needle);
  }).slice(0, 100);

  function addPath() {
    const endpointSkillId = Number(selectedSkillId);
    if (!Number.isSafeInteger(endpointSkillId) || endpointSkillId <= 0) {
      setFeedback({ kind: "error", message: "Select an exact canonical Skill before adding a path." });
      return;
    }
    if (scopedMappings.some((mapping) => mapping.endpointSkillId === endpointSkillId)) {
      setFeedback({ kind: "error", message: `Skill #${endpointSkillId} is already present in this scope.` });
      return;
    }
    onChanged(persistedProfileKey, persistedItemId, [...mappings, {
      id: null,
      firingModeId,
      endpointSkillId,
      reviewState: "review-required",
      notes: "",
    }]);
    setSelectedSkillId("");
    setFeedback(null);
  }

  function patchMapping(target: WeaponSkillPathMappingDraft, update: Partial<WeaponSkillPathMappingDraft>) {
    onChanged(persistedProfileKey, persistedItemId, mappings.map((mapping) => mapping === target ? { ...mapping, ...update } : mapping));
    setFeedback(null);
  }

  function removeMapping(target: WeaponSkillPathMappingDraft) {
    onChanged(persistedProfileKey, persistedItemId, mappings.filter((mapping) => mapping !== target));
    setFeedback(null);
  }

  function moveMapping(target: WeaponSkillPathMappingDraft, direction: -1 | 1) {
    const next = (() => {
      const indexes = mappings.flatMap((mapping, index) => mapping.firingModeId === firingModeId ? [index] : []);
      const scopedIndex = indexes.findIndex((index) => mappings[index] === target);
      const destination = scopedIndex + direction;
      if (scopedIndex < 0 || destination < 0 || destination >= indexes.length) return mappings;
      const next = [...mappings];
      const left = indexes[scopedIndex]!;
      const right = indexes[destination]!;
      [next[left], next[right]] = [next[right]!, next[left]!];
      return next;
    })();
    onChanged(persistedProfileKey, persistedItemId, next);
  }

  async function saveGovernance() {
    const operation = beginOperation("governance-save");
    if (!operation) return;
    await preserveScroll(async () => {
      onSaveStarted(persistedProfileKey, operation);
      setFeedback(null);
      try {
        const saved = await saveCanonicalWeaponSkillGovernance(persistedItemId, mappings);
        if (!isCurrentOperation(operation)) return;
        replaceFromReadModel(saved);
        onSaved(persistedProfileKey, persistedItemId, [
          ...saved.weaponDefault.options,
          ...saved.modes.flatMap(({ scope: modeScope }) => modeScope.options),
        ].map(({ id, firingModeId, endpointSkillId, reviewState, notes }) => ({ id, firingModeId, endpointSkillId, reviewState, notes })), operation);
        setFeedback({ kind: "success", message: "Canonical Governing Skill Paths were saved." });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Weapon governance could not be saved.";
        if (isCurrentOperation(operation)) {
          onSaveFailed(persistedProfileKey, message, operation);
          setFeedback({ kind: "error", message });
        }
      } finally {
        finishOperation(operation);
      }
    });
  }

  const controlsDisabled = workspaceBusy || governanceSaving;
  return <section className="item-weapon-governance item-field--wide">
    <SectionHeading eyebrow="CANONICAL ELIGIBILITY" title="Governing Skill Paths" />
    <p>The endpoint identifies one exact authored branch. Parent Skills and the root Attribute are read from the canonical Skill hierarchy; Character ownership and percentages are not evaluated here.</p>
    <div className="item-governance-toolbar">
      <Field label="Authoring Scope"><select disabled={controlsDisabled} value={scope} onChange={(event) => onScopeChanged(profileKey, event.target.value)}><option value="weapon">Weapon Profile Default</option>{governance.modes.map((mode) => <option key={mode.id} value={`mode:${mode.id}`}>{mode.name} · Mode #{mode.id}</option>)}</select></Field>
      <div className={`item-governance-status is-${scopeStatus}`}><span>Review state</span><strong>{scopeStatus}</strong>{firingModeId !== null ? <small>{approvedModeOptions ? "Own approved paths override the weapon default." : "No approved mode path; inherits the weapon default."}</small> : null}</div>
    </div>
    <div className="item-governance-add">
      <Field label="Search canonical Skills"><input disabled={controlsDisabled} type="search" value={skillSearch} onChange={(event) => setSkillSearch(event.target.value)} placeholder="Skill name or exact ID" /></Field>
      <Field label="Exact endpoint Skill"><select disabled={controlsDisabled} value={selectedSkillId} onChange={(event) => setSelectedSkillId(event.target.value)}><option value="">Select a Skill</option>{filteredSkills.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name} · #{candidate.id} · Tier {candidate.tier ?? "N/A"}</option>)}</select></Field>
      <button type="button" disabled={controlsDisabled} onClick={() => void preserveScroll(addPath)}>Add Path</button>
    </div>
    <div className="item-card-list">{scopedValidation.map(({ mapping, skill }, index) => {
      const path = skill?.canonicalPath;
      const stored = mapping.id === null ? null : [governance.weaponDefault, ...governance.modes.map(({ scope: modeScope }) => modeScope)]
        .flatMap(({ options }) => options).find(({ id }) => id === mapping.id) ?? null;
      return <article className={`item-edit-card item-governance-path${path?.valid ? "" : " is-review-required"}`} key={mapping.id ?? `new-${firingModeId ?? "weapon"}-${mapping.endpointSkillId}`}>
        <header><div><strong>{skill ? `${skill.name} · Skill #${skill.id}` : `Missing Skill #${mapping.endpointSkillId}`}</strong><span>{mapping.reviewState}</span></div><button className="is-danger" type="button" disabled={controlsDisabled} onClick={() => void preserveScroll(() => removeMapping(mapping))}>Remove</button></header>
        <p>{path ? skillPathSummary(path) : "The endpoint Skill is missing."}</p>
        {path && !path.valid ? <ul>{path.problems.map((problem) => <li key={`${problem.code}-${problem.skillId}`}>{problem.message}</li>)}</ul> : null}
        <Field label="Authoring Notes" wide><textarea disabled={controlsDisabled} maxLength={1000} rows={3} value={mapping.notes} onChange={(event) => patchMapping(mapping, { notes: event.target.value })} /></Field>
        {stored ? <small>Last authored by {stored.updatedByName} · {new Date(stored.updatedAt).toLocaleString()}</small> : <small>New unsaved path.</small>}
        <footer><div><button type="button" disabled={controlsDisabled || index === 0} onClick={() => void preserveScroll(() => moveMapping(mapping, -1))}>Move Up</button><button type="button" disabled={controlsDisabled || index === scopedMappings.length - 1} onClick={() => void preserveScroll(() => moveMapping(mapping, 1))}>Move Down</button></div><button type="button" disabled={controlsDisabled || !path?.valid || mapping.reviewState === "approved"} onClick={() => patchMapping(mapping, { reviewState: "approved" })}>Approve Valid Path</button><button type="button" disabled={controlsDisabled || mapping.reviewState === "review-required"} onClick={() => patchMapping(mapping, { reviewState: "review-required" })}>Return to Review</button></footer>
      </article>;
    })}{!scopedMappings.length ? <p className="item-governance-empty">Unreviewed · Missing path · Requires G.O.D. review. No mapping has been inferred.</p> : null}</div>
    {governanceDirty ? <p className="skill-editor__feedback is-error">Unsaved Governing Skill Path edits.</p> : null}
    {activeDraft?.saveMessage ? <p className="skill-editor__feedback is-success">{activeDraft.saveMessage}</p> : null}
    {activeDraft?.saveError ? <p className="skill-editor__feedback is-error">{activeDraft.saveError} Retry the path save.</p> : null}
    {feedback ? <p className={`skill-editor__feedback is-${feedback.kind}`}>{feedback.message}</p> : null}
    <footer className="item-governance-save"><button className="skills-primary-button" type="button" disabled={controlsDisabled || itemDirty} onClick={() => void saveGovernance()}>{controlsDisabled ? "Saving…" : "Save Governing Skill Paths"}</button>{itemDirty ? <small>Save Item and Firing Mode changes before saving these dependent Skill Paths.</small> : null}</footer>
  </section>;
}

function Weapon({ draft, references, itemDirty, workspaceBusy, governanceProfileKey, governanceDraft, governanceRefreshToken, beginOperation, isCurrentOperation, finishOperation, onGovernanceHydrated, onGovernanceChanged, onGovernanceScopeChanged, onGovernanceSaveStarted, onGovernanceSaveFailed, onGovernanceSaved, onChange }: {
  draft: ItemDraft;
  references: ItemAuthoringReferences;
  itemDirty: boolean;
  workspaceBusy: boolean;
  governanceProfileKey: string | null;
  governanceDraft: GovernanceDraftState | null;
  governanceRefreshToken: number;
  beginOperation: (kind: ItemWorkspaceOperationKind) => WorkspaceOperation | null;
  isCurrentOperation: (operation: WorkspaceOperation) => boolean;
  finishOperation: (operation: WorkspaceOperation) => void;
  onGovernanceHydrated: (profileKey: string, itemId: number, mappings: WeaponSkillPathMappingDraft[]) => void;
  onGovernanceChanged: (profileKey: string, itemId: number, mappings: WeaponSkillPathMappingDraft[]) => void;
  onGovernanceScopeChanged: (profileKey: string, scope: string) => void;
  onGovernanceSaveStarted: (profileKey: string, operation: WorkspaceOperation) => void;
  onGovernanceSaveFailed: (profileKey: string, message: string, operation: WorkspaceOperation) => void;
  onGovernanceSaved: (profileKey: string, itemId: number, mappings: WeaponSkillPathMappingDraft[], operation: WorkspaceOperation) => void;
  onChange: (draft: ItemDraft) => void;
}) {
  const [ammoSearch, setAmmoSearch] = useState("");
  const [ammoCandidates, setAmmoCandidates] = useState<RelatedItemCandidate[]>([]);
  const preserveScroll = useInPlaceScrollPreservation();
  const profile = draft.weaponProfile;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (ammoSearch.trim()) void findRelatedItems(ammoSearch, draft.id).then(setAmmoCandidates);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [ammoSearch, draft.id]);
  if (!profile) return <div className="item-section item-empty-profile"><p>WEAPON / AMMUNITION PROFILE</p><h3>This Item has no weapon or ammunition mechanics yet.</h3><button className="skills-primary-button" type="button" onClick={() => void preserveScroll(() => onChange({ ...draft, weaponProfile: { profileRecordType: defaultWeaponProfileRecordType(draft.core.recordType), weaponType: "", handedness: "", damageSource: "", damage: "", initiativeCost: null, damageType: "", range: "", reach: "", rangeMode: null, distanceUnit: null, reachDistance: null, shortRangeDistance: null, mediumRangeDistance: null, longRangeDistance: null, ammunitionItemId: null, ammunitionItemName: null, compatibility: "", capacity: "", capacityRounds: null, readinessMode: null, drawInitiativeCost: null, readyInitiativeCost: null, reloadInitiativeCost: null, unloadInitiativeCost: null, firingModeChangeInitiativeCost: null, firingModes: [], resolvedFiringModes: [], rateOfFire: "", reloadInitiative: "", ammunitionCyclingInitiativeModifier: 0, ammunitionRecoilResetInitiativeModifier: 0, referencedAmmunition: null, rulesText: "" } }))}>Add Weapon / Ammunition Profile</button></div>;
  const patch = (update: Partial<NonNullable<ItemDraft["weaponProfile"]>>) => onChange({ ...draft, weaponProfile: { ...profile, ...update } });
  const ammunitionProfile = profile.profileRecordType.trim().toLowerCase() === "ammunition" || draft.core.recordType.trim().toLowerCase() === "ammunition";
  const projectileFamily = projectileWeaponFamily(profile.weaponType);
  const firearmChecklist = !ammunitionProfile && isSupportedAmmunitionWeaponType(profile.weaponType) ? [
    { label: "1. Ammunition and loading", href: "#firearm-loading", missing: [!profile.ammunitionItemId && "Ammunition Item", !profile.reloadType && "Reload Type", profile.reloadType === "Magazine" && !profile.compatibleMagazines?.length && "compatible magazine models"].filter(Boolean) },
    { label: "2. Drawing and reload costs", href: "#firearm-readying", missing: [profile.reloadType !== "Magazine" && profile.capacityRounds === null && "Capacity (Rounds)", profile.drawInitiativeCost === null && "Draw Initiative", profile.reloadInitiativeCost === null && "Load / Reload Initiative", profile.unloadInitiativeCost === null && "Unload Initiative", profile.firingModes.length > 1 && profile.firingModeChangeInitiativeCost === null && "Change Mode Initiative"].filter(Boolean) },
    { label: "3. Firing modes", href: "#firearm-firing-modes", missing: projectileFamily ? profile.firingModes.some((mode) => mode.name.trim().toLowerCase() === "single") ? [] : ["Single mode"] : !profile.firingModes.length ? ["at least one firing mode"] : profile.firingModes.flatMap((mode) => mode.baseCyclingInitiativeCost === null || mode.baseRecoilResetInitiativeCost === null || !mode.deliveryCadence || !mode.roundsPerCadence ? [`${mode.name || "Unnamed mode"}: cycling cost, recoil recovery cost, delivery and rounds`] : []) },
  ] : null;
  return <div className="item-section item-form-grid">
    <div className="item-profile-banner item-field--wide"><div><p>WEAPON / AMMUNITION PROFILE</p><h3>{ammunitionProfile ? "Ammunition Damage & Mechanics" : "Combat Equipment"}</h3></div><button className="skills-danger-button" type="button" onClick={() => void preserveScroll(() => onChange({ ...draft, weaponProfile: null }))}>Remove Profile</button></div>
    {firearmChecklist ? <section className="item-firearm-timing item-field--wide" aria-label="Firearm setup checklist"><h3>{projectileFamily ? "Ranged weapon setup" : "Get this firearm ready for combat"}</h3>
      <p>Complete these item settings, save the item, then prepare an owned copy. Blank means unresolved; enter 0 when a step is free.</p>
      <ol>{firearmChecklist.map((step) => <li key={step.href}><a href={step.href}>{step.label.slice(3)}</a>: {step.missing.length ? `Missing ${step.missing.join(", ")}.` : "Fields filled."}</li>)}</ol>
      <p>Also review approved weapon Skill paths and the linked ammunition&apos;s damage profile. Each magazine model needs its own capacity, ammunition compatibility and Fill Initiative per Round.</p>
      <p>After saving, return to combat, choose the weapon and use Refresh weapon. Apply updated item settings if offered, then load and prepare the copy. Outside combat, use the Character&apos;s Firearm setup.</p>
    </section> : null}
    {!ammunitionProfile ? <div id="firearm-loading" className="item-field--wide"><Field label="Reload Type"><select className="st-control" aria-label="Reload Type" value={profile.reloadType ?? ""} onChange={(event) => patch({ reloadType: event.target.value === "Single" || event.target.value === "Magazine" ? event.target.value : null })}><option value="">Unconfigured</option><option>Single</option><option>Magazine</option></select></Field><p>Single: reload cost per inserted round, shell or projectile. Magazine: reload cost for a complete magazine swap. Completed Single insertions stay loaded if interrupted; a replacement magazine becomes usable when its swap completes.</p><MagazineLinks kind="magazine" excludeItemId={draft.id} selected={profile.compatibleMagazines ?? []} onChange={(compatibleMagazines) => patch({ compatibleMagazines })} /><p>Single-loading capacity belongs to the weapon. Each magazine model has its own capacity, including extended models. Combat uses the attached magazine capacity; existing internal rounds must be unloaded before attaching a magazine.</p></div> : null}
    <MechanicalChoiceField label="Profile Record Type" value={profile.profileRecordType} options={WEAPON_PROFILE_RECORD_TYPES} onChange={(profileRecordType) => patch({ profileRecordType })} />
    <MechanicalChoiceField label="Weapon Type" value={profile.weaponType} options={WEAPON_TYPE_CHOICES} isRecognized={(current) => isSupportedWeaponType(current)} onChange={(weaponType) => patch({ weaponType })} />
    <MechanicalChoiceField label="Handedness" value={profile.handedness} options={WEAPON_HANDEDNESS_CHOICES} isRecognized={(current) => isSupportedWeaponHandedness(current)} onChange={(handedness) => patch({ handedness })} />
    <MechanicalChoiceField label="Damage Source" value={profile.damageSource} options={WEAPON_DAMAGE_SOURCE_CHOICES} onChange={(damageSource) => patch({ damageSource })} />
    <Field label="Damage"><input value={profile.damage} onChange={(e) => patch({ damage: e.target.value })} /></Field>
    <Field label="Damage Type"><DamageTypeSelect multiple value={profile.damageType} onChange={damageType => patch({ damageType })} /></Field><Field label="Initiative Cost"><OptionalNumber value={profile.initiativeCost} min={1} step={1} onChange={(initiativeCost) => patch({ initiativeCost })} /></Field>
    <section className="item-firearm-timing item-field--wide"><SectionHeading eyebrow="STRUCTURED RANGE" title="Distance limits used by combat" /><p className="item-firearm-help">Legacy text remains descriptive only. Enter positive limits and an explicit unit for combat range resolution; unfinished records stay inspectable but ranged attacks will be blocked.</p><div className="item-form-grid"><Field label="Range Mode"><select value={profile.rangeMode ?? ""} onChange={(event) => patch({ rangeMode: (event.target.value || null) as WeaponRangeMode | null })}><option value="">Unconfigured</option>{WEAPON_RANGE_MODES.map((mode) => <option key={mode} value={mode}>{mode[0]!.toUpperCase() + mode.slice(1)}</option>)}</select></Field><Field label="Distance Unit"><input value={profile.distanceUnit ?? ""} placeholder="feet, meters, or another explicit unit" onChange={(event) => patch({ distanceUnit: event.target.value || null })} /></Field>{profile.rangeMode !== "ranged" ? <Field label="Reach"><OptionalNumber value={profile.reachDistance} min={0.01} step="any" onChange={(reachDistance) => patch({ reachDistance })} /></Field> : null}{profile.rangeMode !== "melee" ? <><Field label="Short Range"><OptionalNumber value={profile.shortRangeDistance} min={0.01} step="any" onChange={(shortRangeDistance) => patch({ shortRangeDistance })} /></Field><Field label="Medium Range"><OptionalNumber value={profile.mediumRangeDistance} min={0.01} step="any" onChange={(mediumRangeDistance) => patch({ mediumRangeDistance })} /></Field><Field label="Long Range"><OptionalNumber value={profile.longRangeDistance} min={0.01} step="any" onChange={(longRangeDistance) => patch({ longRangeDistance })} /></Field></> : null}</div></section>
    <Field label="Rate of Fire"><input value={profile.rateOfFire} onChange={(e) => patch({ rateOfFire: e.target.value })} /></Field><Field label="Legacy Reload Initiative Text"><input value={profile.reloadInitiative} onChange={(e) => patch({ reloadInitiative: e.target.value })} /></Field>
    {!ammunitionProfile ? <section id="firearm-readying" className="item-firearm-timing item-field--wide">
      <SectionHeading eyebrow="WEAPON PREPARATION" title="Drawing and reloading" />
      <p className="item-firearm-help">Preparation costs accept decimals, such as 0.25 or 1.5 Initiative. Leave a cost blank until configured; zero means instantaneous. Capacity counts whole rounds.</p>
      <div className="item-form-grid">
        <Field label="Capacity (Rounds)"><OptionalNumber value={profile.capacityRounds} min={1} step={1} onChange={(capacityRounds) => patch({ capacityRounds })} /></Field>
        <Field label="Draw Initiative"><OptionalNumber value={profile.drawInitiativeCost} min={0} step="any" onChange={(drawInitiativeCost) => patch({ drawInitiativeCost })} /></Field>
        <Field label={projectileFamily === "bow" ? "Nock / Draw / Shoot Initiative" : projectileFamily === "crossbow" ? profile.reloadType === "Magazine" ? "Magazine Swap Initiative" : "Load / Cock Initiative" : "Load / Reload Initiative"}><OptionalNumber value={profile.reloadInitiativeCost} min={projectileFamily === "bow" ? 0.01 : 0} step="any" onChange={(reloadInitiativeCost) => patch({ reloadInitiativeCost })} /></Field>
        <Field label="Unload Initiative"><OptionalNumber value={profile.unloadInitiativeCost} min={0} step="any" onChange={(unloadInitiativeCost) => patch({ unloadInitiativeCost })} /></Field>
        <Field label="Change Mode Initiative"><OptionalNumber value={profile.firingModeChangeInitiativeCost} min={0} step="any" onChange={(firingModeChangeInitiativeCost) => patch({ firingModeChangeInitiativeCost })} /></Field>
      </div>
    </section> : null}
    {ammunitionProfile ? <section className="item-firearm-timing item-field--wide">
      <SectionHeading eyebrow="AMMUNITION TIMING" title="Firearm Timing Modifiers" />
      <p className="item-firearm-help">These signed numbers, including decimals, modify the firing mode authored on the weapon. Zero leaves that part of the weapon unchanged; for example, +1 increases its cost and -1 reduces it. Each effective component is clamped at zero.</p>
      <div className="item-form-grid">
        <Field label="Cycling Initiative Modifier"><input type="number" step="any" value={profile.ammunitionCyclingInitiativeModifier} onChange={(e) => patch({ ammunitionCyclingInitiativeModifier: Number(e.target.value) })} /></Field>
        <Field label="Recoil Reset Initiative Modifier"><input type="number" step="any" value={profile.ammunitionRecoilResetInitiativeModifier} onChange={(e) => patch({ ammunitionRecoilResetInitiativeModifier: Number(e.target.value) })} /></Field>
      </div>
    </section> : <>
      <Field label="Find Ammunition"><input value={ammoSearch} onChange={(e) => setAmmoSearch(e.target.value)} /></Field><Field label="Ammunition Item"><select value={profile.ammunitionItemId ?? ""} onChange={(e) => { const id = Number(e.target.value); const candidate = ammoCandidates.find((row) => row.id === id); patch({ ammunitionItemId: id || null, ammunitionItemName: candidate?.name ?? null, referencedAmmunition: candidate ? { itemId: candidate.id, name: candidate.name, cyclingInitiativeModifier: candidate.ammunitionCyclingInitiativeModifier, recoilResetInitiativeModifier: candidate.ammunitionRecoilResetInitiativeModifier } : null }); }}><option value="">None</option>{profile.ammunitionItemId && profile.ammunitionItemName ? <option value={profile.ammunitionItemId}>{profile.ammunitionItemName}</option> : null}{ammoCandidates.filter((row) => row.id !== profile.ammunitionItemId).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
      <section id="firearm-firing-modes" className="item-firearm-timing item-field--wide">
        {projectileFamily ? <><h3>Single shot</h3><p>1 {projectileFamily === "bow" ? "arrow" : "bolt"} per shot &middot; {projectileFamily === "bow" ? "Release included in Nock / Draw / Shoot" : "Release: 1 Initiative"}</p>
          {!profile.firingModes.some((mode) => mode.name.trim().toLowerCase() === "single") ? <button type="button" onClick={() => patch({ firingModes: [...profile.firingModes, { id: null, name: "Single", sortOrder: profile.firingModes.length, baseCyclingInitiativeCost: 0, baseRecoilResetInitiativeCost: 0, deliveryCadence: "per-trigger", roundsPerCadence: 1, mechanicsReviewRequired: false }] })}>Add Single mode</button> : null}
        </> : <>
        <SectionHeading eyebrow="FIRING MODES" title="Shots and preparation between shots" action="Add Mode" onAction={() => patch({ firingModes: [...profile.firingModes, { id: null, name: "", sortOrder: profile.firingModes.length, baseCyclingInitiativeCost: null, baseRecoilResetInitiativeCost: null, deliveryCadence: null, roundsPerCadence: null, mechanicsReviewRequired: false }] })} />
        <p className="item-firearm-help">Cycling is the time required for the weapon to prepare, chamber, or reset its firing mechanism. Recoil reset is the time required for the wielder to recover control. These values are added before another trigger pull. Delivery cadence records either rounds per trigger pull or rounds per Initiative spent holding the trigger. Examples: Semiautomatic can deliver 1 round per trigger, a three-round burst 3 rounds per trigger, and fully automatic fire 5 rounds per Initiative. Trigger pull (normally 1 Initiative), Aim, Reload, and live ammunition use are handled separately.</p>
        <div className="item-card-list">{profile.firingModes.map((mode, index) => {
          const ready = mode.baseCyclingInitiativeCost !== null && mode.baseRecoilResetInitiativeCost !== null && mode.deliveryCadence !== null && mode.roundsPerCadence !== null;
          const baseTiming = ready ? resolveFirearmFiringMode(mode).timing : null;
          const replace = (update: Partial<FirearmFiringModeDraft>) => patch({ firingModes: profile.firingModes.map((entry, i) => i === index ? { ...entry, ...update } : entry) });
          return <article className={mode.mechanicsReviewRequired && !ready ? "item-edit-card item-firearm-mode is-review-required" : "item-edit-card item-firearm-mode"} key={mode.id ?? `new-${index}`}>
            <header><div><strong>Mode {index + 1}</strong>{mode.mechanicsReviewRequired && !ready ? <span>Mechanical review required</span> : null}</div><button className="is-danger" type="button" onClick={() => void preserveScroll(() => patch({ firingModes: profile.firingModes.filter((_, i) => i !== index).map((entry, sortOrder) => ({ ...entry, sortOrder })) }))}>Remove</button></header>
            <div className="item-form-grid"><Field label="Mode Name" wide><input value={mode.name} placeholder="Single, Burst, or another authored mode" onChange={(e) => replace({ name: e.target.value })} /></Field><Field label="Cycling Initiative Cost"><OptionalNumber value={mode.baseCyclingInitiativeCost} min={0} step="any" onChange={(baseCyclingInitiativeCost) => replace({ baseCyclingInitiativeCost })} /></Field><Field label="Recoil Reset Initiative Cost"><OptionalNumber value={mode.baseRecoilResetInitiativeCost} min={0} step="any" onChange={(baseRecoilResetInitiativeCost) => replace({ baseRecoilResetInitiativeCost })} /></Field><Field label="Delivery Cadence"><select aria-label="Delivery Cadence" value={mode.deliveryCadence ?? ""} onChange={(e) => replace({ deliveryCadence: e.target.value ? e.target.value as FirearmFiringModeDraft["deliveryCadence"] : null })}><option value="">Choose cadence</option>{FIREARM_DELIVERY_CADENCES.map((cadence) => <option key={cadence} value={cadence}>{cadence === "per-trigger" ? "Per trigger" : "Sustained per Initiative"}</option>)}</select></Field><Field label="Rounds Per Cadence"><OptionalNumber value={mode.roundsPerCadence} min={1} step={1} onChange={(roundsPerCadence) => replace({ roundsPerCadence })} /></Field></div>
            <footer><span>Base follow-up preparation: <strong>{baseTiming?.followUpPreparationInitiativeCost ?? "Review required"}</strong>{ready ? <> · Delivery: <strong>{mode.roundsPerCadence} {mode.roundsPerCadence === 1 ? "round" : "rounds"} {mode.deliveryCadence === "per-trigger" ? "per trigger" : "per Initiative"}</strong></> : null}</span><div><button type="button" disabled={index === 0} onClick={() => void preserveScroll(() => patch({ firingModes: moveFiringMode(profile.firingModes, index, -1) }))}>Move Up</button><button type="button" disabled={index === profile.firingModes.length - 1} onClick={() => void preserveScroll(() => patch({ firingModes: moveFiringMode(profile.firingModes, index, 1) }))}>Move Down</button></div></footer>
          </article>;
        })}</div></>}
      </section>
    </>}
    {!ammunitionProfile ? <WeaponGovernanceEditor itemId={draft.id} references={references} itemDirty={itemDirty} workspaceBusy={workspaceBusy} profileKey={governanceProfileKey} governanceDraft={governanceDraft} refreshToken={governanceRefreshToken} beginOperation={beginOperation} isCurrentOperation={isCurrentOperation} finishOperation={finishOperation} onHydrated={onGovernanceHydrated} onChanged={onGovernanceChanged} onScopeChanged={onGovernanceScopeChanged} onSaveStarted={onGovernanceSaveStarted} onSaveFailed={onGovernanceSaveFailed} onSaved={onGovernanceSaved} /> : null}
    <Field label="Compatibility" wide><textarea rows={3} value={profile.compatibility} onChange={(e) => patch({ compatibility: e.target.value })} /></Field>
    <Field label="Weapon Rules" wide><textarea rows={6} value={profile.rulesText} onChange={(e) => patch({ rulesText: e.target.value })} /></Field>
  </div>;
}

function Armor({ draft, references, onChange }: { draft: ItemDraft; references: ItemAuthoringReferences; onChange: (draft: ItemDraft) => void }) {
  const profile = draft.armorProfile;
  const core = { ...draft.core, equipmentGroup: draft.core.catalogScope === "equipment" ? "armor" as const : null };
  const preserveScroll = useInPlaceScrollPreservation();
  if (!profile) return <div className="item-section item-empty-profile"><p>ARMOR PROFILE</p><h3>This Item is not configured as armor.</h3><button className="skills-primary-button" type="button" onClick={() => void preserveScroll(() => onChange({ ...draft, core, armorProfile: { armorType: "", coverage: "", baseSoak: null, damageModifiersSourceText: "", damageModifiers: [], coveredBodyLocationKeys: [], rulesText: "" } }))}>Add Armor Profile</button></div>;
  const patch = (update: Partial<NonNullable<ItemDraft["armorProfile"]>>) => onChange({ ...draft, core, armorProfile: { ...profile, ...update } });
  return <div className="item-section">
    <div className="item-profile-banner"><div><p>ARMOR PROFILE</p><h3>Protection & Coverage</h3></div><button className="skills-danger-button" type="button" onClick={() => void preserveScroll(() => onChange({ ...draft, armorProfile: null }))}>Remove Profile</button></div>
    <div className="item-form-grid"><Field label="Protection layer"><input maxLength={80} value={profile.layer ?? ""} placeholder="For example, padding or plate" onChange={e=>patch({layer:e.target.value})}/><small>Pieces covering the same part need different layers. Leave blank to wear this piece alone.</small></Field><Field label="Armor Type"><input value={profile.armorType} onChange={(e) => patch({ armorType: e.target.value })} /></Field><Field label="Base Soak"><OptionalNumber value={profile.baseSoak} min={0} onChange={(baseSoak) => patch({ baseSoak })} /></Field><Field label="Coverage" wide><input value={profile.coverage} onChange={(e) => patch({ coverage: e.target.value })} /></Field></div>
    <SectionHeading eyebrow="HIT LOCATION COVERAGE" title="Covered Body Locations" />
    <ArmorCoverageEditor key={draft.id ?? "new"} value={profile.coveredBodyLocationKeys} references={references.armorBodyLocations} onChange={(coveredBodyLocationKeys) => patch({ coveredBodyLocationKeys })} />
    <SectionHeading eyebrow="DAMAGE INTERACTIONS" title="Damage Modifiers" action="Add Modifier" onAction={() => patch({ damageModifiers: [...profile.damageModifiers, { modifierText: "", damageType: "", modifier: "", notes: "", sortOrder: profile.damageModifiers.length }] })} />
    <p className="item-muted">{ARMOR_DAMAGE_TYPE_HELP}</p>
    {overlappingArmorDamageTypes(profile.damageModifiers).length > 0 && <p role="alert">More than one Modifier names {overlappingArmorDamageTypes(profile.damageModifiers).join(", ")}. New duplicates cannot be saved; unchanged historical duplicates require a G.O.D. ruling.</p>}
    <div className="item-row-list">{profile.damageModifiers.map((row, index) => <div className="item-repeat-row item-modifier-row" key={index}>
      <Field label="Damage Type"><DamageTypeSelect value={row.damageType} onChange={damageType => patch({ damageModifiers: profile.damageModifiers.map((entry, i) => i === index ? { ...entry, damageType } : entry) })} /></Field>
      <GuidedField label="Modifier" help="Enter a signed numerical adjustment to Base Soak, such as +2 or -2. Effective armor Soak cannot fall below zero.">
        <input className="st-control" aria-invalid={parseArmorSoakModifier(row.modifier) === null || undefined} placeholder="+2 or -2" value={row.modifier} onChange={(e) => patch({ damageModifiers: profile.damageModifiers.map((entry, i) => i === index ? { ...entry, modifier: e.target.value } : entry) })} />
        {parseArmorSoakModifier(row.modifier) === null && <small role="alert">Enter a finite signed number. An unchanged historical value may be retained for a G.O.D. ruling.</small>}
      </GuidedField>
      <GuidedField label="Source Text" help="Original wording or provenance only. It does not supply the numerical Modifier."><input className="st-control" value={row.modifierText} onChange={(e) => patch({ damageModifiers: profile.damageModifiers.map((entry, i) => i === index ? { ...entry, modifierText: e.target.value } : entry) })} /></GuidedField>
      <GuidedField label="Notes" help="Explanation or manual guidance only. Notes do not change automatic protection."><input className="st-control" value={row.notes} onChange={(e) => patch({ damageModifiers: profile.damageModifiers.map((entry, i) => i === index ? { ...entry, notes: e.target.value } : entry) })} /></GuidedField>
      <button className="is-danger" type="button" onClick={() => void preserveScroll(() => patch({ damageModifiers: profile.damageModifiers.filter((_, i) => i !== index) }))}>Remove</button>
    </div>)}</div>
    <div className="item-form-grid"><Field label="Damage Modifier Source" wide><textarea rows={4} value={profile.damageModifiersSourceText} onChange={(e) => patch({ damageModifiersSourceText: e.target.value })} /></Field><Field label="Armor Rules" wide><textarea rows={6} value={profile.rulesText} onChange={(e) => patch({ rulesText: e.target.value })} /></Field></div>
  </div>;
}

function Tags({
  draft,
  references,
  onCreateTag,
  onChange,
}: {
  draft: ItemDraft;
  references: ItemAuthoringReferences;
  onCreateTag: (input: { name: string; tagGroup: string; description: string }) => Promise<ItemTagReference | null>;
  onChange: (draft: ItemDraft) => void;
}) {
  return <div className="item-section">
    <div className="skill-editor__intro"><p>Tags are shared Item metadata. Choose a tag used by visible Items or create one. Tags already attached to this Item stay available.</p></div>
    <TagAssignmentEditor draft={draft} references={references} onCreateTag={onCreateTag} onChange={onChange} />
  </div>;
}

function newPower(sortOrder: number): ItemPower {
  return {
    id: null,
    name: "",
    description: "",
    trigger: "activated",
    activationLabel: "Activate",
    initiativeCost: null,
    resourceCostKind: "none",
    resourceCostAmount: null,
    requiredEquipmentState: null,
    resolutionMode: "automatic",
    fixedRollTarget: null,
    fixedPowerLevel: null,
    source: null,
    customConstruction: null,
    effects: [],
    sortOrder,
  };
}

const ABILITY_WHEN_OPTIONS = [
  { value: "activated", label: "Activated" },
  { value: "weapon-hit", label: "On Weapon Hit" },
  { value: "equipped", label: "While Equipped" },
  { value: "worn", label: "While Worn" },
  { value: "wielded", label: "While Wielded" },
] as const;

function abilityWhen(power: ItemPower): string {
  if (power.trigger === "activated") return "activated";
  if (power.trigger === "weapon-hit") return "weapon-hit";
  return power.requiredEquipmentState ?? "equipped";
}

function abilityMagicMode(power: ItemPower): "none" | "existing" | "custom" | "conflict" {
  if (power.source && power.customConstruction) return "conflict";
  if (power.customConstruction) return "custom";
  if (power.source) return "existing";
  return "none";
}

function legacyBehaviorExists(draft: ItemDraft): boolean {
  return draft.runtimeProfile.useMode !== "none" || draft.effects.length > 0 || draft.passiveEffects.length > 0;
}

function Abilities({ draft, references, onChange }: { draft: ItemDraft; references: ItemAuthoringReferences; onChange: (draft: ItemDraft) => void }) {
  return <Powers draft={draft} references={references} onChange={onChange} simple showHeading headingTitle="What can this Item do?">
    {legacyBehaviorExists(draft) ? <details className="item-legacy-advanced"><summary>Advanced / Legacy Item Use</summary><p className="item-runtime-note"><strong>Legacy Item Use</strong><br />This Item contains behavior created with the original Item Use system.</p><Effects draft={draft} skills={references.skills} onChange={onChange} /></details> : null}
  </Powers>;
}

function Powers({ draft, references, onChange, simple = false, showHeading = !simple, headingTitle = "Abilities", children }: { draft: ItemDraft; references: ItemAuthoringReferences; onChange: (draft: ItemDraft) => void; simple?: boolean; showHeading?: boolean; headingTitle?: string; children?: React.ReactNode }) {
  const preserveScroll = useInPlaceScrollPreservation();
  const itemId = draft.id ?? null;
  const [expandedState, setExpandedState] = useState<{ itemId: number | null; indices: Set<number> }>({ itemId, indices: new Set() });
  const expanded = expandedState.itemId === itemId ? expandedState.indices : new Set<number>();
  const powers = draft.powers;
  const patch = (index: number, update: Partial<ItemPower>) => onChange({ ...draft, powers: powers.map((power, powerIndex) => powerIndex === index ? { ...power, ...update } : power) });
  const add = () => {
    const index = powers.length;
    onChange({ ...draft, powers: [...powers, newPower(index)] });
    setExpandedState({ itemId, indices: new Set([index]) });
  };
  const toggleExpanded = (index: number) => setExpandedState((current) => {
    const indices = current.itemId === itemId ? current.indices : new Set<number>();
    return { itemId, indices: indices.has(index) ? new Set() : new Set([index]) };
  });
  const remove = (index: number) => {
    onChange({ ...draft, powers: powers.filter((_, powerIndex) => powerIndex !== index).map((power, sortOrder) => ({ ...power, sortOrder })) });
    setExpandedState((current) => {
      const indices = current.itemId === itemId ? current.indices : new Set<number>();
      return { itemId, indices: new Set([...indices].flatMap((expandedIndex) => expandedIndex === index ? [] : [expandedIndex > index ? expandedIndex - 1 : expandedIndex])) };
    });
  };
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= powers.length) return;
    const next = [...powers];
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange({ ...draft, powers: next.map((power, sortOrder) => ({ ...power, sortOrder })) });
    setExpandedState((current) => {
      const nextExpanded = new Set(current.itemId === itemId ? current.indices : []);
      const indexExpanded = nextExpanded.has(index);
      const targetExpanded = nextExpanded.has(target);
      if (indexExpanded) nextExpanded.add(target); else nextExpanded.delete(target);
      if (targetExpanded) nextExpanded.add(index); else nextExpanded.delete(index);
      return { itemId, indices: nextExpanded };
    });
  };
  return <div className="item-section item-powers-editor">
    {showHeading ? <SectionHeading eyebrow="ABILITIES" title={headingTitle} action="+ Add Ability" onAction={add} /> : null}
    <section className="item-power-resource"><h4>Shared Charges</h4><div className="item-form-grid"><label className="item-field"><span>Maximum Charges</span><OptionalNumber value={draft.powerResource?.maximumCharges ?? null} min={1} step={1} onChange={(maximumCharges) => onChange({ ...draft, powerResource: maximumCharges === null ? null : { maximumCharges, rechargeNotes: draft.powerResource?.rechargeNotes ?? "" } })} /></label><label className="item-field item-field--wide"><span>Recharge Rule / Notes</span><textarea rows={2} value={draft.powerResource?.rechargeNotes ?? ""} disabled={!draft.powerResource} onChange={(event) => onChange({ ...draft, powerResource: draft.powerResource ? { ...draft.powerResource, rechargeNotes: event.target.value } : null })} /></label></div><p className="item-runtime-note">Shared Charges are separate from legacy Runtime Use. Each Ability defines its own cost.</p></section>
    {!simple ? <p className="item-editor-help">Powers are authored capabilities shared by mundane and magical Items.</p> : null}
    {powers.length && expanded.size ? <div className="item-powers-toolbar"><button type="button" onClick={() => void preserveScroll(() => setExpandedState({ itemId, indices: new Set() }))}>Collapse All</button></div> : null}
    {powers.length === 0 ? <p className="skill-library__empty">No Abilities authored. This Item remains valid with zero Abilities.</p> : <div className="item-card-list">{powers.map((power, index) => {
      const isExpanded = expanded.has(index);
      const summary = power.trigger === "activated" ? "Activated" : power.trigger === "weapon-hit" ? "On Weapon Hit" : `While ${power.requiredEquipmentState === "wielded" ? "Wielded" : power.requiredEquipmentState === "worn" ? "Worn" : "Equipped"}`;
      const effectSummary = power.effects.map((entry) => formatMechanicalEffectSummary(entry.effect)).join(" · ");
      return <article className={isExpanded ? "item-edit-card item-ability-card is-expanded" : "item-edit-card item-ability-card"} key={power.id ?? `new-power-${index}`}>
      <header><div><strong>{power.name || `Ability ${index + 1}`}</strong><span>{summary}{power.initiativeCost !== null ? ` · ${power.initiativeCost} Initiative` : ""}{power.resourceCostKind !== "none" ? ` · ${power.resourceCostKind === "shared-charges" ? `${power.resourceCostAmount ?? "?"} ${power.resourceCostAmount === 1 ? "Charge" : "Charges"}` : `Consume ${power.resourceCostAmount ?? "?"} Item${power.resourceCostAmount === 1 ? "" : "s"}`}` : ""}{effectSummary ? ` · ${effectSummary}` : ""}</span></div><div><button type="button" onClick={() => void preserveScroll(() => toggleExpanded(index))}>{isExpanded ? "Close" : "Edit"}</button><button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Move Up</button><button type="button" disabled={index === powers.length - 1} onClick={() => move(index, 1)}>Move Down</button><button className="is-danger" type="button" onClick={() => void preserveScroll(() => remove(index))}>Remove</button></div></header>
      {isExpanded ? <>
      <div className="item-form-grid">
        <Field label={simple ? "Ability Name" : "Power Name"} wide><input value={power.name} onChange={(event) => patch(index, { name: event.target.value })} /></Field>
        <Field label="When does it happen?"><select value={abilityWhen(power)} onChange={(event) => { const value = event.target.value; const trigger = value === "activated" ? "activated" : value === "weapon-hit" ? "weapon-hit" : "passive"; const requiredEquipmentState = trigger === "passive" ? value as ItemPower["requiredEquipmentState"] : undefined; patch(index, transitionItemPowerTrigger(power, trigger, requiredEquipmentState ?? undefined)); }}>{ABILITY_WHEN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>
        {!simple ? <Field label="Resolution Mode"><select value={power.resolutionMode} onChange={(event) => patch(index, { resolutionMode: event.target.value as ItemPower["resolutionMode"] })}>{getItemPowerResolutionModes(power.trigger).map((mode) => <option key={mode} value={mode}>{mode}</option>)}</select></Field> : null}
        {power.trigger === "activated" ? <><Field label="Activation Label"><input value={power.activationLabel} onChange={(event) => patch(index, { activationLabel: event.target.value })} /></Field><Field label="Initiative Cost"><OptionalNumber value={power.initiativeCost} min={0.01} step="any" onChange={(initiativeCost) => patch(index, { initiativeCost })} /></Field></> : null}
        {power.trigger === "passive" ? <Field label="Required Equipment State"><select value={power.requiredEquipmentState ?? "equipped"} onChange={(event) => patch(index, { requiredEquipmentState: event.target.value as ItemPower["requiredEquipmentState"] })}>{PASSIVE_REQUIRED_EQUIPMENT_STATES.map((state) => <option key={state} value={state}>{passiveLifecycleLabel(state)}</option>)}</select></Field> : null}
        {power.trigger !== "passive" ? <Field label="Resource Cost"><select value={power.resourceCostKind} onChange={(event) => patch(index, { resourceCostKind: event.target.value as ItemPower["resourceCostKind"], resourceCostAmount: event.target.value === "none" ? null : power.resourceCostAmount ?? 1 })}>{(power.trigger === "activated" ? ITEM_POWER_RESOURCE_COSTS : ["none", "shared-charges"] as const).map((cost) => <option key={cost} value={cost}>{cost === "shared-charges" ? "Shared Charges" : cost === "consume-item" ? "Consume Item Quantity" : "No Cost"}</option>)}</select></Field> : null}
        {power.resourceCostKind !== "none" ? <Field label="Resource Amount"><OptionalNumber value={power.resourceCostAmount} min={1} step={1} onChange={(resourceCostAmount) => patch(index, { resourceCostAmount })} /></Field> : null}
        {!simple && power.resolutionMode === "fixed-roll" ? <Field label="Fixed Roll Target"><OptionalNumber value={power.fixedRollTarget} min={1} step={1} onChange={(fixedRollTarget) => patch(index, { fixedRollTarget })} /></Field> : null}
        {power.trigger === "activated" ? <Field label="Magic" wide><select value={abilityMagicMode(power)} onChange={(event) => { const mode = event.target.value; if (mode === "none") patch(index, { source: null, customConstruction: null }); if (mode === "existing" && !power.customConstruction) { const source = references.powerSources.find((candidate) => !candidate.archived); patch(index, { source: source ? { sourceSkillId: source.skillId, sourceSkillName: source.skillName, sourceExtensionType: "spell-construction", sourceSchemaVersion: source.schemaVersion, archived: source.archived } : null }); } if (mode === "custom" && !power.source) patch(index, { customConstruction: { document: { ...createEmptySpell(), name: power.name || "Item Ability" } } }); }}><option value="none">No Magic</option><option value="existing">Use Existing Magic</option><option value="custom">Build Custom Magic</option>{abilityMagicMode(power) === "conflict" ? <option value="conflict">Resolve source conflict</option> : null}</select></Field> : power.source || power.customConstruction ? <div className="item-field item-field--wide"><span>Magic</span><small>Existing Magic is preserved but only Activated Powers execute Item Magic.</small></div> : null}
        {power.trigger === "activated" && power.source ? <Field label="Existing Magic" wide><select value={power.source.sourceSkillId} onChange={(event) => { const source = references.powerSources.find((candidate) => candidate.skillId === Number(event.target.value)); patch(index, { source: source ? { sourceSkillId: source.skillId, sourceSkillName: source.skillName, sourceExtensionType: "spell-construction", sourceSchemaVersion: source.schemaVersion, archived: source.archived } : null }); }}><option value="">Choose existing magic</option>{references.powerSources.map((source) => <option key={source.skillId} value={source.skillId} disabled={source.archived}>{source.skillName}{source.archived ? " · Archived" : ""}</option>)}</select></Field> : null}
        {power.trigger === "activated" && power.source ? <Field label="Fixed Item Power Level"><select value={power.fixedPowerLevel ?? ""} onChange={(event) => patch(index, { fixedPowerLevel: event.target.value || null })}><option value="">Not configured</option>{PRACTITIONER_LEVELS.map((level) => <option key={level}>{level}</option>)}</select></Field> : null}
        {power.trigger === "activated" && power.customConstruction ? <Field label="Fixed Custom Magic Power Level"><select value={power.fixedPowerLevel ?? ""} onChange={(event) => patch(index, { fixedPowerLevel: event.target.value || null })}><option value="">Not configured</option>{PRACTITIONER_LEVELS.map((level) => <option key={level}>{level}</option>)}</select></Field> : null}
        {power.trigger === "activated" && power.source && power.customConstruction ? <div className="item-field item-field--wide"><span>Choose one primary magical construction</span><div><button type="button" onClick={() => patch(index, { source: null })}>Clear Existing Magic</button><button type="button" onClick={() => patch(index, { customConstruction: null })}>Clear Custom Magic</button></div></div> : null}
        <Field label="Description / Authoring Notes" wide><textarea rows={3} value={power.description} onChange={(event) => patch(index, { description: event.target.value })} /></Field>
      </div>
      <div className="item-power-construction">{power.trigger === "activated" && power.customConstruction ? <><SectionHeading eyebrow="CUSTOM MAGIC" title="Build Custom Magic" /> <SpellConstructionEditor document={power.customConstruction.document} onChange={(document) => patch(index, { customConstruction: { document } })} findFrameworkSkills={listSpellFrameworkSkills} /></> : null}</div>
      <div className="item-power-effects"><SectionHeading eyebrow="RESULTS" title={power.trigger === "activated" ? "What happens when used?" : power.trigger === "weapon-hit" ? "What happens when it hits?" : "What does it provide while active?"} action="+ Add Another Effect" onAction={() => patch(index, { effects: [...power.effects, { id: null, effect: newMechanicalEffect("manual") }] })} />{power.effects.map((entry, effectIndex) => <article className="item-edit-card item-effect-card" key={entry.id ?? effectIndex}><header><strong>{formatMechanicalEffectSummary(entry.effect)}</strong><div className="item-effect-card__actions"><button type="button" disabled={effectIndex === 0} onClick={() => patch(index, { effects: power.effects.map((current, currentIndex, effects) => currentIndex === effectIndex - 1 ? effects[effectIndex]! : currentIndex === effectIndex ? effects[effectIndex - 1]! : current) })}>Move Up</button><button type="button" disabled={effectIndex === power.effects.length - 1} onClick={() => patch(index, { effects: power.effects.map((current, currentIndex, effects) => currentIndex === effectIndex ? effects[effectIndex + 1]! : currentIndex === effectIndex + 1 ? effects[effectIndex]! : current) })}>Move Down</button><button className="is-danger" type="button" onClick={() => patch(index, { effects: power.effects.filter((_, currentIndex) => currentIndex !== effectIndex) })}>Remove</button></div></header><MechanicalEffectEditor effect={entry.effect} skills={references.skills} allowedKinds={power.trigger === "passive" ? ["condition.apply", "modifier.apply", "manual"] : undefined} passiveRequiredEquipmentState={power.trigger === "passive" ? power.requiredEquipmentState ?? "equipped" : undefined} onKindChange={(kind) => patch(index, { effects: power.effects.map((current, currentIndex) => currentIndex === effectIndex ? { ...current, effect: newMechanicalEffect(kind, power.trigger === "weapon-hit" ? "localized" : "area") } : current) })} onChange={(effect) => patch(index, { effects: power.effects.map((current, currentIndex) => currentIndex === effectIndex ? { ...current, effect } : current) })} /></article>)}</div>
      <details className="item-ability-advanced"><summary>Advanced Ability Settings</summary><div className="item-form-grid"><Field label="Resolution Mode"><select value={power.resolutionMode} onChange={(event) => patch(index, { resolutionMode: event.target.value as ItemPower["resolutionMode"] })}>{getItemPowerResolutionModes(power.trigger).map((mode) => <option key={mode} value={mode}>{mode}</option>)}</select></Field>{power.resolutionMode === "fixed-roll" ? <Field label="Fixed Roll Target"><OptionalNumber value={power.fixedRollTarget} min={1} step={1} onChange={(fixedRollTarget) => patch(index, { fixedRollTarget })} /></Field> : null}</div></details>
    </> : null}</article>; })}</div>}
    {children}
  </div>;
}

function Variants({ draft, creating, onOpen, onCreate }: { draft: ItemDraft; creating: boolean; onOpen: (summary: ItemDraft["variants"][number]) => void; onCreate: (variantName: string) => Promise<boolean> }) {
  const [variantName, setVariantName] = useState("");
  const [cloning, setCloning] = useState(false);
  async function clone() {
    if (!draft.id || !variantName.trim()) return;
    setCloning(true);
    try { if (await onCreate(variantName)) setVariantName(""); } finally { setCloning(false); }
  }
  return <div className="item-section"><SectionHeading eyebrow="INHERITANCE" title="Item Variants" />{draft.id ? <div className="item-variant-create"><input placeholder="Variant name" value={variantName} onChange={(e) => setVariantName(e.target.value)} /><button className="skills-primary-button" type="button" disabled={!variantName.trim() || cloning || creating} onClick={() => void clone()}>{cloning || creating ? "Cloning…" : "Clone as Variant"}</button></div> : <p className="skill-library__empty">Save this Item before creating variants.</p>}<div className="item-variant-list">{draft.variants.map((variant) => <button key={variant.id} type="button" disabled={creating} onClick={() => onOpen(variant)}><strong>{variant.name}</strong><span>{variant.archivedAt ? "Archived · " : ""}{variant.canonicalId} · {variant.catalogScope}</span></button>)}</div></div>;
}

function Preview({ draft }: { draft: ItemDraft }) {
  return <article className="item-preview">
    <header><p>{draft.core.catalogScope}{draft.core.equipmentGroup ? ` / ${draft.core.equipmentGroup}` : ""}</p><h3>{draft.core.name || "Untitled Item"}</h3><span>{draft.core.canonicalId || "Record ID assigned on save"} · {draft.core.recordType} · {draft.core.category}</span><div className="item-preview__classification"><span>{draft.isMagical ? "Magical Item" : "Mundane Item"}</span>{draft.runtimeProfile.useMode !== "none" ? <span>{draft.runtimeProfile.useMode === "consume-item" ? "Consumable" : draft.runtimeProfile.useMode === "charges" ? "Charged" : "Unlimited"}</span> : null}</div></header>
    <div className="item-preview__facts"><div><dt>Credits</dt><dd>{draft.core.credits ?? "—"}</dd></div><div><dt>Price Basis</dt><dd>{draft.core.priceBasis || "—"}</dd></div><div><dt>Weight</dt><dd>{draft.core.weight === null ? "—" : `${draft.core.weight} ${draft.core.weightUnit}`}</dd></div><div><dt>Size</dt><dd>{draft.core.size || "—"}</dd></div><div><dt>Durability</dt><dd>{draft.core.durability ?? "—"}</dd></div></div>
    <section><h4>Description</h4><p>{draft.core.description || "No description."}</p></section>
    {draft.creatureVessel ? <section><h4>Creature Vessel</h4><p>An exact copy can bind one owned Creature. Release, recall and combat behavior are not connected.</p></section> : null}
    {draft.creatureGrant ? <section><h4>Grants Creature on Purchase</h4><p>{draft.creatureGrant.creatureName ?? `Creature definition #${draft.creatureGrant.creatureId}`} ? One persistent individual per purchased unit.</p></section> : null}
    <section><h4>Runtime Use</h4><p><strong>Activated Use:</strong> {formatItemActivatedUse(draft.runtimeProfile)}</p><p><strong>Activation:</strong> {draft.runtimeProfile.activationLabel || "Use"}</p>{draft.runtimeProfile.useNotes ? <p>{draft.runtimeProfile.useNotes}</p> : null}</section>
    <section><h4>Activated Mechanical Effects</h4>{draft.effects.length ? <ul>{draft.effects.map((effect, index) => <li key={index}><strong>{formatMechanicalEffectSummary(effect)}</strong>{effect.kind === "manual" ? <span> — {effect.description}</span> : null}</li>)}</ul> : <p>No activated Mechanical Effects.</p>}</section>
    <section><h4>Passive Equipment Effects</h4>{draft.passiveEffects.length ? <ul>{draft.passiveEffects.map((entry, index) => <li key={entry.id ?? index}><strong>{passiveLifecycleLabel(entry.requiredEquipmentState)} · {formatMechanicalEffectSummary(entry.effect)}</strong>{entry.effect.kind === "manual" ? <span> — {entry.effect.description}</span> : null}</li>)}</ul> : <p>No passive Equipment Effects.</p>}</section>
    <section><h4>Powers ({draft.powers.length})</h4>{draft.powers.length ? <ol>{draft.powers.map((power, index) => <li key={power.id ?? index}><strong>{power.name || "Untitled Power"}</strong> · {formatItemPowerTrigger(power.trigger)}{power.initiativeCost !== null ? ` · ${power.initiativeCost} Initiative` : ""}{power.resourceCostKind !== "none" ? ` · ${power.resourceCostAmount ?? "?"} ${power.resourceCostKind === "shared-charges" ? "Charges" : "Item"}` : ""}{power.requiredEquipmentState ? ` · ${passiveLifecycleLabel(power.requiredEquipmentState)}` : ""}{power.source ? ` · Canonical ${power.source.sourceSkillName}` : ""}{power.fixedPowerLevel ? ` · ${power.fixedPowerLevel}` : ""}<small>{power.effects.length ? ` · ${power.effects.map((entry) => formatMechanicalEffectSummary(entry.effect)).join("; ")}` : " · No custom effects"}</small></li>)}</ol> : <p>No Powers authored.</p>}</section>
    {draft.powers.filter((power) => power.customConstruction).map((power, index) => { const document = power.customConstruction!.document; const calculation = calculateSpell(document); let resolved = "manual review required"; try { resolved = String(resolveItemPowerConstruction(document, power.fixedPowerLevel).adapter.valid ? resolveItemPowerConstruction(document, power.fixedPowerLevel).adapter.effects.length : "manual review required"); } catch { resolved = "manual review required"; } return <section key={`custom-magic-${index}`}><h4>{power.name || "Power"} Custom Magic</h4><p><strong>{document.name || "Untitled Construction"}</strong> · {document.tradition} · Calculator Mana {calculation.baseSpellManaCost} · Normal casting time {calculation.baseCombatCastingTime} Initiative</p><p>Item activation remains {power.initiativeCost ?? "unconfigured"} Initiative and {power.resourceCostKind === "none" ? "no resource cost" : `${power.resourceCostAmount ?? "?"} ${power.resourceCostKind}`}. Level-aware adapted effects: {resolved}.</p></section>; })}
    {draft.weaponProfile ? <section><h4>Weapon Profile</h4><p>{draft.weaponProfile.weaponType || "Weapon"} · {draft.weaponProfile.damage || "—"} {draft.weaponProfile.damageType} · Range {draft.weaponProfile.range || "—"}</p>{draft.weaponProfile.profileRecordType.trim().toLowerCase() === "ammunition" || draft.core.recordType.trim().toLowerCase() === "ammunition" ? <p><strong>Ammunition timing:</strong> Cycling {draft.weaponProfile.ammunitionCyclingInitiativeModifier >= 0 ? "+" : ""}{draft.weaponProfile.ammunitionCyclingInitiativeModifier}; Recoil reset {draft.weaponProfile.ammunitionRecoilResetInitiativeModifier >= 0 ? "+" : ""}{draft.weaponProfile.ammunitionRecoilResetInitiativeModifier} Initiative.</p> : <>{draft.weaponProfile.firingModes.length ? <ul>{draft.weaponProfile.firingModes.map((mode, index) => {
        const ammunition = draft.weaponProfile?.referencedAmmunition;
        const resolved = resolveFirearmFiringMode(mode, ammunition?.cyclingInitiativeModifier ?? 0, ammunition?.recoilResetInitiativeModifier ?? 0);
        return <li key={mode.id ?? index}><strong>{mode.name || `Mode ${index + 1}`}</strong>: {resolved.timing && mode.deliveryCadence && mode.roundsPerCadence ? <>base {mode.baseCyclingInitiativeCost} cycling + {mode.baseRecoilResetInitiativeCost} recoil = {decimalAdd(mode.baseCyclingInitiativeCost!, mode.baseRecoilResetInitiativeCost!)} follow-up; delivers {mode.roundsPerCadence} {mode.roundsPerCadence === 1 ? "round" : "rounds"} {mode.deliveryCadence === "per-trigger" ? "per trigger" : "per Initiative"}{ammunition ? <>; with {ammunition.name}, {resolved.timing.effectiveCyclingInitiativeCost} + {resolved.timing.effectiveRecoilResetInitiativeCost} = {resolved.timing.followUpPreparationInitiativeCost} follow-up, {resolved.timing.totalThroughNextTriggerPullInitiativeCost} through the next trigger pull</> : <>; {resolved.timing.totalThroughNextTriggerPullInitiativeCost} through the next trigger pull</>}</> : "mechanical review required"}</li>;
      })}</ul> : <p>No firing modes authored.</p>}</>}<p><strong>Rate of Fire:</strong> {draft.weaponProfile.rateOfFire || "Not recorded"} · <strong>Reload Initiative:</strong> {draft.weaponProfile.reloadInitiative || "Not recorded"}</p><p>{draft.weaponProfile.rulesText || "No additional weapon rules."}</p></section> : null}
    {draft.armorProfile ? <section><h4>Armor Profile</h4><p>{draft.armorProfile.armorType || "Armor"} · Soak {draft.armorProfile.baseSoak ?? "—"} · {draft.armorProfile.coverage || "No coverage description"}</p><p>Covered locations: {armorCoverageEntries(draft.armorProfile.coveredBodyLocationKeys).map(({ label }) => label).join(", ") || "None selected"}</p><p>{draft.armorProfile.rulesText || "No additional armor rules."}</p></section> : null}
    <section><h4>Properties</h4>{draft.properties.length ? <ul>{draft.properties.map((property, index) => <li key={index}><strong>{property.propertyName}</strong>: {property.value || "—"}{property.unit ? ` ${property.unit}` : ""}{property.quantity ? ` ×${property.quantity}` : ""}</li>)}</ul> : <p>No properties.</p>}</section>
    <section><h4>Tags</h4><div className="item-preview__chips">{draft.tags.length ? draft.tags.map((tag) => <span key={tag}>{tag}</span>) : <span>None</span>}</div></section>
  </article>;
}

function SectionHeading({ eyebrow, title, action, onAction }: { eyebrow: string; title: string; action?: string; onAction?: () => void }) {
  const preserveScroll = useInPlaceScrollPreservation();
  return <div className="item-subheading"><div><p>{eyebrow}</p><h3>{title}</h3></div>{action && onAction ? <button type="button" onClick={() => void preserveScroll(onAction)}>{action}</button> : null}</div>;
}

function patchProperty(draft: ItemDraft, onChange: (draft: ItemDraft) => void, index: number, update: Partial<ItemDraft["properties"][number]>) {
  onChange({ ...draft, properties: draft.properties.map((entry, i) => i === index ? { ...entry, ...update } : entry) });
}

function MagazineLinks({ kind, excludeItemId, selected, onChange }: { kind: "ammunition" | "magazine"; excludeItemId?: number; selected: { id: number; name: string }[]; onChange: (items: { id: number; name: string }[]) => void }) {
  const [search, setSearch] = useState(""), [candidates, setCandidates] = useState<{ id: number; name: string }[]>([]), [error, setError] = useState("");
  useEffect(() => { let active = true; const timer = setTimeout(() => { void findMagazineItems(kind, search, excludeItemId).then((rows) => { if (active) { setCandidates(rows); setError(""); } }).catch((caught) => { if (active) setError(caught.message); }); }, 180); return () => { active = false; clearTimeout(timer); }; }, [kind, search, excludeItemId]);
  const label = kind === "magazine" ? "Compatible Magazines" : "Compatible Ammunition";
  return <fieldset><legend>{label}</legend><label className="st-field">Search {label}<input className="st-control" type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <label className="st-field">Add {label}<select className="st-control" aria-label={`Add ${label}`} value="" onChange={(event) => { const chosen = candidates.find((row) => row.id === Number(event.target.value)); if (chosen && !selected.some((row) => row.id === chosen.id)) onChange([...selected, chosen]); }}><option value="">Choose an exact item</option>{candidates.filter((row) => !selected.some((entry) => entry.id === row.id)).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
    {selected.map((row) => <p key={row.id}>{row.name} <button type="button" className="st-button" onClick={() => onChange(selected.filter((entry) => entry.id !== row.id))}>Remove {row.name}</button></p>)}{error ? <p role="alert">{error}</p> : null}</fieldset>;
}
function Magazine({ draft, onChange }: { draft: ItemDraft; onChange: (draft: ItemDraft) => void }) {
  const profile = draft.magazineProfile;
  if (!profile) return <section className="item-section"><h3>Magazine Profile</h3><p>A magazine is an individual equipment copy with its own capacity and exact ammunition compatibility.</p><button type="button" className="st-button is-primary" disabled={!!draft.weaponProfile || !!draft.armorProfile || draft.runtimeProfile.useMode !== "none"} onClick={() => onChange({ ...draft, core: { ...draft.core, recordType: "Magazine" }, magazineProfile: { capacityRounds: 1, ammunition: [] } })}>Add Magazine Profile</button>{draft.weaponProfile || draft.armorProfile || draft.runtimeProfile.useMode !== "none" ? <p>Use a separate item without weapon, armor, or Item-use mechanics for a magazine model.</p> : null}</section>;
  return <section className="item-section"><h3>Magazine Profile</h3><label className="st-field">Capacity (Rounds)<input className="st-control" type="number" min={1} step={1} required value={profile.capacityRounds} onChange={(event) => onChange({ ...draft, magazineProfile: { ...profile, capacityRounds: Number(event.target.value) } })} /></label>
    <Field label="Fill Initiative per Round"><OptionalNumber value={profile.fillInitiativeCostPerRound ?? null} min={0} step="any" onChange={(fillInitiativeCostPerRound) => onChange({ ...draft, magazineProfile: { ...profile, fillInitiativeCostPerRound } })} /></Field><p>Cost of inserting one round into a detached magazine during combat. Leave blank until authored. The weapon reload cost covers swapping magazines.</p>
    <MagazineLinks kind="ammunition" excludeItemId={draft.id} selected={profile.ammunition} onChange={(ammunition) => onChange({ ...draft, magazineProfile: { ...profile, ammunition } })} /><p>Each copy starts empty. Only one ammunition type may be loaded at a time; empty it before changing types. Physical weapon compatibility is set separately in the weapon editor.</p>
    <button type="button" className="st-button is-danger" onClick={() => onChange({ ...draft, magazineProfile: null })}>Remove Magazine Profile</button></section>;
}
