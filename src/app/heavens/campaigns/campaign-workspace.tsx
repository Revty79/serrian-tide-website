"use client";

import { CampaignSkillSelector } from "./campaign-skill-selector";
import { CampaignWorldContexts } from "@/features/worlds/campaign-world-contexts";
import { GuidedField } from "@/components/field-guidance";
import { fieldHelp } from "@/features/guidance/field-help";

import "./campaign-lifecycle.css";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  CAMPAIGN_SETTINGS_TABS,
  getCampaignControlHref,
  type CampaignSettingsTab,
} from "@/features/campaigns/campaign-workflow";
import { useInPlaceScrollPreservation } from "@/lib/in-place-scroll";
import { campaignAccessLabel } from "@/features/campaigns/campaign-access-designation";
import { LifecycleControls } from "@/app/heavens/lifecycle-controls";
import {
  getCampaignAdmin,
  getCampaignReferenceData,
  listCampaignsForGod,
  saveCampaignAdmin,
  type CampaignAdminDraft,
  type CampaignAdminSummary,
  type CampaignReferenceData,
} from "./actions";
import { CampaignInventorySelector } from "./campaign-inventory-selector";
import {CampaignCreatures} from "./campaign-creature-selector";
import { CampaignRaceSelector } from "./campaign-race-selector";
import { campaignPlayableRaceIds } from "@/features/campaigns/campaign-race-tree";

const SYSTEMS = ["Tier 1", "Tier 2", "Tier 3", "Spellcraft", "Talismanism", "Faith", "Psyonics", "Special Abilities", "Bardic Resonance", "Derived Abilities"] as const;

function Field({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <GuidedField label={label} help={fieldHelp("campaign", label)} className={wide ? "campaign-field campaign-field--wide" : "campaign-field"}>{children}</GuidedField>;
}

export function CampaignWorkspace({
  initialCampaigns,
  initialCampaignId,
  initialTab="rules",
  actorId,
}: {
  initialCampaigns: CampaignAdminSummary[];
  initialCampaignId: number | null;
  initialTab?: CampaignSettingsTab;
  actorId:string;
}) {
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [libraryView, setLibraryView] = useState<"active" | "archived">("active");
  const [selectedId, setSelectedId] = useState<number | null>(initialCampaignId);
  const [draft, setDraft] = useState<CampaignAdminDraft | null>(null);
  const [references, setReferences] = useState<CampaignReferenceData | null>(null);
  const [tab, setTab] = useState<CampaignSettingsTab>(initialTab);
  const [loading, setLoading] = useState(Boolean(initialCampaignId));
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [raceSearch, setRaceSearch] = useState("");
  const [pendingCampaignId, setPendingCampaignId] = useState<number | null>(null);
  const discardDialogRef = useRef<HTMLDialogElement>(null);
  const preserveScroll = useInPlaceScrollPreservation();

  useEffect(() => {
    const dialog = discardDialogRef.current;
    if (pendingCampaignId !== null && dialog && !dialog.open) dialog.showModal();
  }, [pendingCampaignId]);

  useEffect(() => {
    if (!initialCampaignId) return;
    let active = true;
    Promise.all([
      getCampaignAdmin(initialCampaignId),
      getCampaignReferenceData(initialCampaignId),
    ])
      .then(([nextDraft, nextRefs]) => {
        if (!active) return;
        setDraft(nextDraft);
        setReferences(nextRefs);
        setDirty(false);
        setTab(initialTab);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFeedback({
          kind: "error",
          message: error instanceof Error ? error.message : "Campaign could not be loaded.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialCampaignId,initialTab]);

  async function loadCampaign(id: number) {
    await preserveScroll(async () => {
      setSelectedId(id);
      setLoading(true);
      setFeedback(null);
      try {
        const [nextDraft, nextRefs] = await Promise.all([
          getCampaignAdmin(id),
          getCampaignReferenceData(id),
        ]);
        setDraft(nextDraft);
        setReferences(nextRefs);
        setDirty(false);
        setTab("rules");
      } catch (error) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "Campaign could not be loaded." });
      } finally { setLoading(false); }
    });
  }

  async function openCampaign(id: number) {
    if (dirty) {
      await preserveScroll(() => setPendingCampaignId(id));
      return;
    }
    await loadCampaign(id);
  }

  async function closeDiscardDialog(): Promise<void> {
    await preserveScroll(() => {
      discardDialogRef.current?.close();
      setPendingCampaignId(null);
    });
  }

  async function discardAndOpen(): Promise<void> {
    const nextId = pendingCampaignId;
    if (nextId === null) return;
    await preserveScroll(async () => {
      discardDialogRef.current?.close();
      setPendingCampaignId(null);
      setDirty(false);
      await loadCampaign(nextId);
    });
  }

  async function changeLibraryView(nextView: "active" | "archived"): Promise<void> {
    if (nextView === libraryView || dirty) return;
    await preserveScroll(async () => {
      setLoading(true);
      setFeedback(null);
      try {
        const nextCampaigns = await listCampaignsForGod({ archived: nextView === "archived" });
        setCampaigns(nextCampaigns);
        setLibraryView(nextView);
        setSelectedId(null);
        setDraft(null);
        setReferences(null);
      } catch (error) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "Campaign archive could not be loaded." });
      } finally {
        setLoading(false);
      }
    });
  }

  async function handleLifecycleCompleted(action: "archive" | "restore" | "delete"): Promise<void> {
    const affectedName = draft?.name ?? "Campaign";
    const nextCampaigns = await listCampaignsForGod({ archived: libraryView === "archived" });
    setCampaigns(nextCampaigns);
    setSelectedId(null);
    setDraft(null);
    setReferences(null);
    setDirty(false);
    setFeedback({
      kind: "success",
      message: action === "delete"
        ? `${affectedName} was permanently deleted.`
        : action === "archive"
          ? `${affectedName} was archived.`
          : `${affectedName} was restored.`,
    });
  }

  function change(next: CampaignAdminDraft) {
    setDraft(next);
    setDirty(true);
    setFeedback(null);
  }

  async function persist() {
    if (!draft) return;
    await preserveScroll(async () => {
      setSaving(true);
      setFeedback(null);
      try {
        const saved = await saveCampaignAdmin(draft);
        setDraft(saved);
        setDirty(false);
        setFeedback({ kind: "success", message: `${saved.name} was saved.` });
      } catch (error) {
        setFeedback({ kind: "error", message: error instanceof Error ? error.message : "Campaign could not be saved." });
      } finally { setSaving(false); }
    });
  }

  const selectedSummary = campaigns.find(({ id }) => id === selectedId) ?? null;

  return <main className="campaign-page">
    <header className="campaign-header"><Link href={getCampaignControlHref({ campaignId: selectedId })} className="font-evanescent campaign-logo">SERRIAN<br />TIDE</Link><div><p>THE HEAVENS / CAMPAIGN SETTINGS</p><h1 className="font-sans">Edit Campaign</h1><span>Creator-owned rules, access, currency, and authorized content.</span></div><nav><Link href={getCampaignControlHref({ campaignId: selectedId })}>← Return to Campaign Control</Link><Link className="is-primary" href="/heavens/campaigns/new">New Campaign</Link></nav></header>
    {feedback ? <p className={`campaign-feedback is-${feedback.kind}`}>{feedback.message}</p> : null}
    <div className="campaign-workspace">
      <aside className="campaign-library"><header><div><p>CAMPAIGN WORLDS</p><h2>Campaign Library</h2></div><div className="campaign-library-filters" aria-label="Campaign lifecycle view"><button type="button" className={libraryView === "active" ? "is-active" : ""} disabled={dirty || loading} onClick={() => void changeLibraryView("active")}>Active</button><button type="button" className={libraryView === "archived" ? "is-active" : ""} disabled={dirty || loading} onClick={() => void changeLibraryView("archived")}>Archived</button></div></header><div>{campaigns.map((entry) => <button key={entry.id} type="button" className={selectedId === entry.id ? "is-selected" : ""} onClick={() => void openCampaign(entry.id)}><div className="campaign-library-card-heading"><strong>{entry.name}</strong><em className={`campaign-access-badge is-${entry.accessKind}`}>{entry.accessKind === "owner" ? "Yours" : "Admin access"}</em></div><span>{entry.playerCount} Players · {entry.characterCount} Characters · {entry.npcCount} NPCs</span><small>{entry.archivedAt ? "Archived · " : ""}{entry.currencySystem} · {campaignAccessLabel(entry)}</small></button>)}{!campaigns.length ? <p>No {libraryView} Campaigns.</p> : null}</div></aside>
      {loading ? <section className="campaign-editor campaign-empty"><p>LOADING CAMPAIGN SETTINGS</p></section> : draft && references ? <section className="campaign-editor"><header className="campaign-editor-header"><div><p>CAMPAIGN {draft.id}</p><h2>{draft.name}</h2><span>{selectedSummary?.archivedAt ? "Archived" : dirty ? "Unsaved changes" : "Saved"}{selectedSummary ? ` · ${campaignAccessLabel(selectedSummary)}` : ""}</span></div><div className="campaign-editor-actions"><button type="button" disabled={saving || !dirty} onClick={() => void persist()}>{saving ? "Saving…" : "Save Campaign"}</button>{selectedSummary ? <LifecycleControls target={{ entityKind: "campaign", entityId: draft.id }} archived={Boolean(selectedSummary.archivedAt)} disabled={saving || dirty} onCompleted={({ action }) => handleLifecycleCompleted(action)} /> : null}</div></header><nav className="campaign-tabs">{CAMPAIGN_SETTINGS_TABS.map((entry) => <button key={entry.id} type="button" className={tab === entry.id ? "is-active" : ""} onClick={() => void preserveScroll(() => setTab(entry.id))}>{entry.label}</button>)}</nav><div className="campaign-editor-content">
        {draft.skillConflicts.length ? <details className="campaign-notice"><summary>{draft.skillConflicts.length} saved Skill restriction conflicts</summary><p>These records are retained. No allocations, investment, or points were removed or refunded. Restricted paths are frozen for new investment.</p><ul>{draft.skillConflicts.map((conflict, index) => <li key={index}>{conflict.subject}: {conflict.skillName} ({conflict.source}): {conflict.path}. {conflict.reason}</li>)}</ul></details> : null}
        {tab === "skills" ? <CampaignSkillSelector library={references.skillLibrary} allowedSystems={draft.allowedSystems} exclusions={draft.skillExclusions} disabled={saving} onChange={skillExclusions => change({ ...draft, skillExclusions })} /> : null}
        {tab === "rules" ? <Rules draft={draft} onChange={change} /> : null}
        {tab === "rules" ? <CampaignWorldContexts key={`${actorId}:${draft.id}`} actorId={actorId} campaignId={draft.id} owner={selectedSummary?.accessKind === "owner"}/> : null}
        {tab==="creatures"&&<div className="campaign-section">
          <CampaignCreatures catalog={draft.creatureSelection?references.creatures:null} campaign={draft.id}
            selected={draft.creatureSelection?.ids??[]} disabled={saving||Boolean(selectedSummary?.archivedAt)}
            change={ids=>change({...draft,creatureSelection:{revision:draft.creatureSelection!.revision,ids}})}/>
        </div>}
        {tab === "races" ? <Races draft={draft} races={references.races} search={raceSearch} onSearch={setRaceSearch} onChange={change} /> : null}
        {tab === "inventory" ? <CampaignInventorySelector key={draft.id} campaignId={draft.id} tags={references.tags} selectedTagIds={draft.inventoryTagIds} selectedItemIds={draft.inventoryItemIds} onSelectedTagIdsChange={(inventoryTagIds) => void preserveScroll(() => change({ ...draft, inventoryTagIds }))} onSelectedItemIdsChange={(inventoryItemIds) => void preserveScroll(() => change({ ...draft, inventoryItemIds }))} /> : null}
      </div></section> : <section className="campaign-editor campaign-empty"><p>CAMPAIGN SETTINGS</p><h2>Select a Campaign to edit, or create a new one.</h2></section>}
    </div>
    {pendingCampaignId !== null ? <dialog ref={discardDialogRef} className="campaign-discard-dialog" aria-labelledby="campaign-discard-title" onCancel={(event) => { event.preventDefault(); void closeDiscardDialog(); }} onMouseDown={(event) => { if (event.target === event.currentTarget) void closeDiscardDialog(); }}><section><p>UNSAVED CAMPAIGN</p><h2 id="campaign-discard-title">Discard unsaved changes?</h2><span>Opening another Campaign will discard changes that have not been saved.</span><footer><button type="button" onClick={() => void closeDiscardDialog()}>Keep Editing</button><button type="button" className="is-danger" onClick={() => void discardAndOpen()}>Discard Changes</button></footer></section></dialog> : null}
  </main>;
}

function Rules({ draft, onChange }: { draft: CampaignAdminDraft; onChange: (draft: CampaignAdminDraft) => void }) {
  const set = (update: Partial<CampaignAdminDraft>) => onChange({ ...draft, ...update });
  const preserveScroll = useInPlaceScrollPreservation();
  return <div className="campaign-section"><div className="campaign-form-grid"><Field label="Campaign Name" wide><input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field><Field label="Campaign Overview" wide><textarea rows={8} className="min-h-40 w-full resize-y rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm leading-6 text-slate-100 outline-none focus:border-amber-300/50" value={draft.overview} onChange={(e) => set({ overview: e.target.value })} /><small className="mt-2 block text-xs leading-5 text-slate-400">Player-visible introduction to the Campaign, its setting, premise, tone, and starting context.</small></Field><Field label="Attribute Points"><input type="number" min={0} value={draft.attributePoints} onChange={(e) => set({ attributePoints: Number(e.target.value) })} /></Field><Field label="Skill Points"><input type="number" min={0} value={draft.skillPoints} onChange={(e) => set({ skillPoints: Number(e.target.value) })} /></Field><Field label="Max Starting Points per Skill"><input type="number" min={0} value={draft.maxStartingSkill} onChange={(e) => set({ maxStartingSkill: Number(e.target.value) })} /></Field><Field label="Points to Unlock Next Tier"><input type="number" min={0} value={draft.pointsToUnlockNextTier} onChange={(e) => set({ pointsToUnlockNextTier: Number(e.target.value) })} /></Field><Field label="Max Points in Standard Skill"><input type="number" min={0} value={draft.maxPointsInSkill} onChange={(e) => set({ maxPointsInSkill: Number(e.target.value) })} /></Field><Field label="Starting Credits"><input type="number" min={0} value={draft.startingCreditAmount} onChange={(e) => set({ startingCreditAmount: Number(e.target.value) })} /></Field><Field label="Fate Method"><select value={draft.fatePointMethod} onChange={(e) => set({ fatePointMethod: e.target.value as CampaignAdminDraft["fatePointMethod"] })}><option>Assigned</option><option>Rolled</option></select></Field>{draft.fatePointMethod === "Assigned" ? <Field label="Assigned Fate Points"><input type="number" min={0} step={1} value={draft.assignedFatePoints ?? 0} onChange={(e) => set({ assignedFatePoints: Math.max(0, Math.trunc(Number(e.target.value))) })} /></Field> : <Field label="Player rolls 1d10"><select required value={draft.fatePolicy ?? ""} onChange={e=>set({fatePolicy:e.target.value})}><option value="">Choose how to award points</option><option value="full">Full roll (7 gives 7)</option><option value="half-up">Half, rounded up (7 gives 4)</option><option value="half-down">Half, rounded down (7 gives 3)</option></select><small>Applies to future rolls. Existing awards stay the same.</small></Field>}<Field label="Currency System"><select value={draft.currencySystem} onChange={(e) => set({ currencySystem: e.target.value as CampaignAdminDraft["currencySystem"] })}><option>Credits</option><option>Derived Currency</option></select></Field></div>
    <SectionHeading eyebrow="RULE AVAILABILITY" title="Allowed Systems" /><div className="campaign-check-grid">{SYSTEMS.map((system) => <label key={system} className={draft.allowedSystems.includes(system) ? "is-selected" : ""}><input type="checkbox" checked={draft.allowedSystems.includes(system)} onChange={(e) => set({ allowedSystems: e.target.checked ? [...draft.allowedSystems, system] : draft.allowedSystems.filter((entry) => entry !== system) })} /><span>{system}</span></label>)}</div>
    {draft.currencySystem === "Derived Currency" ? <><SectionHeading eyebrow="DENOMINATIONS" title="Derived Currencies" action="Add Currency" onAction={() => set({ derivedCurrencies: [...draft.derivedCurrencies, { name: "", description: "", creditsPerUnit: 1 }] })} /><div className="campaign-currency-list">{draft.derivedCurrencies.map((currency, index) => <article key={currency.id ?? `new-${index}`}><input placeholder="Name" value={currency.name} onChange={(e) => set({ derivedCurrencies: draft.derivedCurrencies.map((entry, i) => i === index ? { ...entry, name: e.target.value } : entry) })} /><input placeholder="Description" value={currency.description} onChange={(e) => set({ derivedCurrencies: draft.derivedCurrencies.map((entry, i) => i === index ? { ...entry, description: e.target.value } : entry) })} /><input type="number" min={0.000001} step="any" value={currency.creditsPerUnit} onChange={(e) => set({ derivedCurrencies: draft.derivedCurrencies.map((entry, i) => i === index ? { ...entry, creditsPerUnit: Number(e.target.value) } : entry) })} /><button type="button" onClick={() => void preserveScroll(() => set({ derivedCurrencies: draft.derivedCurrencies.filter((_, i) => i !== index) }))}>Remove</button></article>)}</div></> : null}
  </div>;
}

function Races({ draft, races, search, onSearch, onChange }: { draft: CampaignAdminDraft; races: CampaignReferenceData["races"]; search: string; onSearch: (value: string) => void; onChange: (draft: CampaignAdminDraft) => void }) {
  const isCampaignRace = (raceId: number) => draft.campaignRaceIds.includes(raceId);
  const isPlayableRace = (raceId: number) => draft.allowedRaceIds.includes(raceId);

  const addCampaignRace = (raceId: number) => {
    if (isCampaignRace(raceId)) return;
    onChange({
      ...draft,
      campaignRaceIds: [...draft.campaignRaceIds, raceId],
      allowedRaceIds: draft.allowedRaceIds,
    });
  };

  const removeCampaignRace = (raceId: number) => {
    if (!isCampaignRace(raceId)) return;
    onChange({
      ...draft,
      campaignRaceIds: draft.campaignRaceIds.filter((id) => id !== raceId),
      allowedRaceIds: draft.allowedRaceIds.filter((id) => id !== raceId),
    });
  };

  const togglePlayableRace = (raceId: number) => {
    if (!isCampaignRace(raceId)) return;
    onChange({
      ...draft,
      allowedRaceIds: isPlayableRace(raceId)
        ? draft.allowedRaceIds.filter((id) => id !== raceId)
        : [...draft.allowedRaceIds, raceId],
    });
  };

  return <div className="campaign-section"><SectionHeading eyebrow="CHARACTER CREATION" title="Race Access" />
    <p className="campaign-help">Open a parent Race to see its variants. Check each Race you want to include, then choose which Campaign Races are playable.</p>
    <Field label="Search Races"><input className="campaign-search" type="search" value={search} placeholder="Search Races" onChange={(e) => onSearch(e.target.value)} /></Field><div className="campaign-selection-grid">
    <CampaignRaceSelector title="All Races" subtitle="Creator's visible catalog" races={races} search={search} selectedIds={draft.campaignRaceIds} onToggle={(raceId) => (isCampaignRace(raceId) ? removeCampaignRace(raceId) : addCampaignRace(raceId))} />
    <CampaignRaceSelector title="Campaign Races" subtitle="World availability" races={races} search={search} availableIds={draft.campaignRaceIds} selectedIds={draft.campaignRaceIds} onToggle={(raceId) => removeCampaignRace(raceId)} />
    <CampaignRaceSelector title="Playable Races" subtitle="Character creation subset" races={races} search={search} availableIds={campaignPlayableRaceIds(races, draft.campaignRaceIds)} selectedIds={draft.allowedRaceIds} onToggle={togglePlayableRace} />
  </div></div>;
}

function SectionHeading({ eyebrow, title, action, onAction }: { eyebrow: string; title: string; action?: string; onAction?: () => void }) {
  const preserveScroll = useInPlaceScrollPreservation();
  return <header className="campaign-section-heading"><div><p>{eyebrow}</p><h3 className="font-sans">{title}</h3></div>{action && onAction ? <button type="button" onClick={() => void preserveScroll(onAction)}>{action}</button> : null}</header>;
}
