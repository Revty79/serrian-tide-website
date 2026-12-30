"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createCampaignSessionEncounter, updateCampaignSessionEncounter, addCampaignSessionEncounterParticipant,
  removeCampaignSessionEncounterParticipant, moveCampaignSessionEncounterParticipant, updateEncounterParticipantPrepNotes,
  startCampaignSessionEncounter, completeCampaignSessionEncounter,
  type CampaignEncounterDetail, type EncounterParticipantView, type EncounterWorkspaceData,
} from "@/app/heavens/tabletop/encounter-actions";
import { ENCOUNTER_TYPES, type EncounterMetadataInput, type EncounterType } from "@/features/tabletop-operations/encounter-foundation";
import { useConvergenceTabletop } from "@/features/convergence/tabletop-navigation";
import { CombatComingSoon } from "@/features/convergence/combat-coming-soon";
import styles from "./encounter-library.module.css";
import { CreaturePicker } from "./creature-picker";

function metadata(encounter: CampaignEncounterDetail): EncounterMetadataInput {
  return { title: encounter.title, sequenceNumber: encounter.sequenceNumber, encounterType: encounter.encounterType, description: encounter.description, godNotes: encounter.godNotes };
}
function Participant({ entry, encounter, first, last, onChanged }: { entry: EncounterParticipantView; encounter: CampaignEncounterDetail; first: boolean; last: boolean; onChanged: () => void }) {
  const [notes, setNotes] = useState(entry.prepNotes), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  async function perform(work: () => Promise<void>, success: string) {
    setBusy(true); setMessage("");
    try { await work(); setMessage(success); onChanged(); } catch (error) { setMessage(error instanceof Error ? error.message : "The participant could not be changed."); } finally { setBusy(false); }
  }
  return <article data-table-draft={notes !== entry.prepNotes} className="tabletop-scene-member" aria-label={`Encounter participant: ${entry.name}`}>
    <div><span>{entry.kindLabel}</span><strong>{entry.name}</strong>{entry.creatureTemplateName && <small>{entry.creatureTemplateName}</small>}</div>
    <label className="st-field">Participant preparation notes<textarea className="st-control" value={notes} disabled={!encounter.editable || busy} onChange={event => setNotes(event.target.value)}/></label>
    {encounter.editable ? <div className={styles.actions}>
      <button type="button" className="st-button is-secondary" disabled={busy || notes === entry.prepNotes} onClick={() => void perform(() => updateEncounterParticipantPrepNotes(encounter.id, entry.characterId, notes), "Participant notes saved.")}>Save participant notes</button>
      <button type="button" className="st-button is-secondary" aria-label={`Move ${entry.name} up`} disabled={busy || first} onClick={() => void perform(() => moveCampaignSessionEncounterParticipant(encounter.id, entry.characterId, "up"), "Participant moved.")}>↑</button>
      <button type="button" className="st-button is-secondary" aria-label={`Move ${entry.name} down`} disabled={busy || last} onClick={() => void perform(() => moveCampaignSessionEncounterParticipant(encounter.id, entry.characterId, "down"), "Participant moved.")}>↓</button>
      {encounter.status === "planned" ? <button type="button" className="st-button is-secondary" disabled={busy} onClick={() => { if (window.confirm(`Remove ${entry.name} from this planned Encounter? The source Character or Creature is retained.`)) void perform(() => removeCampaignSessionEncounterParticipant(encounter.id, entry.characterId), "Participant removed."); }}>Remove from Encounter</button> : null}
    </div> : null}
    {message && <p role="status">{message}</p>}
  </article>;
}
function EncounterEditor({ encounter, onChanged }: { encounter: CampaignEncounterDetail; onChanged: () => void }) {
  const [savedMetadata,keepMetadata]=useState(()=>metadata(encounter));
  const [draft, setDraft] = useState(() => metadata(encounter)), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  return <form data-table-draft={JSON.stringify(draft) !== JSON.stringify(metadata(encounter))} aria-label="Encounter preparation" onSubmit={async event => {
    event.preventDefault(); if (busy) return; setBusy(true); setMessage("");
    try { const saved = await updateCampaignSessionEncounter({ id: encounter.id, expected:savedMetadata, ...draft }); keepMetadata(saved); setDraft({ title: saved.title, sequenceNumber: saved.sequenceNumber, encounterType: saved.encounterType, description: saved.description, godNotes: saved.godNotes }); setMessage("Encounter preparation saved."); onChanged(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Preparation could not be saved. Your entered draft is retained."); } finally { setBusy(false); }
  }}>
    <div className={styles.fields}>
      <label className="st-field">Encounter number<input className="st-control" type="number" min="1" step="1" required disabled={!encounter.editable || busy} value={draft.sequenceNumber} onChange={event => setDraft({ ...draft, sequenceNumber: Number(event.target.value) })}/></label>
      <label className="st-field">Encounter title<input className="st-control" required disabled={!encounter.editable || busy} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })}/></label>
      <label className="st-field">Encounter type<select aria-label="Encounter type" className="st-control" disabled={!encounter.editable || busy || encounter.status !== "planned"} value={draft.encounterType} onChange={event => setDraft({ ...draft, encounterType: event.target.value as EncounterType })}>{ENCOUNTER_TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
      <label className="st-field">Description<textarea aria-label="Description" className="st-control" disabled={!encounter.editable || busy} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })}/></label>
      <label className="st-field">Private G.O.D. encounter notes<textarea aria-label="Private G.O.D. encounter notes" className="st-control" disabled={!encounter.editable || busy} value={draft.godNotes} onChange={event => setDraft({ ...draft, godNotes: event.target.value })}/></label>
    </div>
    {encounter.editable ? <div className={styles.actions}><button className="st-button is-primary" disabled={busy}>Save Encounter</button><button type="button" className="st-button is-secondary" disabled={busy} onClick={() => { setDraft(metadata(encounter)); setMessage("Unsaved Encounter edits cancelled."); }}>Cancel edits</button></div> : <p className="tabletop-readonly-notice">This Encounter is retained as read-only history.</p>}
    {message && <p role="status">{message}</p>}
  </form>;
}

export function EncounterLibrary({ data }: { data: EncounterWorkspaceData }) {
  const router = useRouter(), { godPath, preparation } = useConvergenceTabletop();
  const [title, setTitle] = useState(""), [kind, setKind] = useState<EncounterType>("combat"), [description, setDescription] = useState(""), [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [arrival, setArrival] = useState("");
  const sceneLink = (id: number) => `${godPath}?campaign=${data.campaignId}&session=${data.sessionId}&scene=${data.sceneId}&workspace=encounters&encounter=${id}`;
  const raw = data.selectedEncounter;
  const selected = raw ? { ...raw, editable: raw.editable && (raw.encounterType !== "combat" || raw.status === "planned") } : null;
  return <section className={styles.library} aria-label="Encounter library">
    <section className="tabletop-scene-library" aria-label="Encounter selector">
      <header><div><span>ENCOUNTER LIBRARY</span><h3 className="font-sans">Scene Encounters</h3></div></header>
      <div>{data.encounters.map(entry => <Link key={entry.id} scroll={false} href={sceneLink(entry.id)} className={selected?.id === entry.id ? "is-selected" : undefined} aria-current={selected?.id === entry.id ? "true" : undefined}><span><b>Encounter {entry.sequenceNumber}</b><em className={`is-${entry.status}`}>{entry.status}</em></span><strong>{entry.title}</strong><small>{entry.encounterType}</small></Link>)}</div>
      {!data.encounters.length && <p className="tabletop-empty">No Encounters are prepared for this Scene.</p>}
    </section>
    {selected ? <article className="tabletop-scene-editor" aria-label={`Encounter: ${selected.title}`}>
      <header><div><span>ENCOUNTER RECORD</span><h3 className="font-sans">{selected.title}</h3></div><em className={`tabletop-status is-${selected.status}`}>{selected.status}</em></header>
      <EncounterEditor key={selected.id} encounter={selected} onChanged={() => router.refresh()}/>
      {selected.encounterType === "combat" && <CombatComingSoon campaignId={data.campaignId} sessionId={data.sessionId} sceneId={data.sceneId}/>}
      {!preparation && selected.encounterType !== "combat" && data.canOperate && data.sessionStatus === "active" && data.sceneStatus === "active" && selected.status !== "completed" ? <div className={styles.actions}>
        <button type="button" className="st-button" disabled={busy} onClick={async () => {
          const start = selected.status === "planned";
          if (!window.confirm(`${start ? "Start" : "Complete"} this noncombat Encounter? Existing Character state and history are retained. Completion grants no automatic rewards.`)) return;
          setBusy(true); setMessage("");
          try { await (start ? startCampaignSessionEncounter : completeCampaignSessionEncounter)(selected.id); setMessage(`Noncombat Encounter ${start ? "started" : "completed"}.`); router.refresh(); }
          catch (error) { setMessage(error instanceof Error ? error.message : "The Encounter transition could not be completed."); }
          finally { setBusy(false); }
        }}>{selected.status === "planned" ? "Start Noncombat Encounter" : "Complete Noncombat Encounter"}</button>
      </div> : null}
      <section className="tabletop-scene-members"><header><h4 className="font-sans">Participants</h4><strong>{selected.participants.length}</strong></header>
        <div className="tabletop-scene-member-list">{selected.participants.map((entry, index) => <Participant key={entry.participantId} entry={entry} encounter={selected} first={index === 0} last={index === selected.participants.length - 1} onChanged={() => router.refresh()}/>)}</div>
        {!selected.participants.length && <p className="tabletop-empty">No participants added yet.</p>}
      </section>
      {selected.editable && data.canOperate ? <div className="tabletop-scene-available"><form className={styles.addMember} onSubmit={async event => {
        event.preventDefault(); if (busy || !arrival) return; setBusy(true); setMessage("");
        try { await addCampaignSessionEncounterParticipant(selected.id, Number(arrival)); setArrival(""); setMessage("Participant added to the Encounter."); router.refresh(); } catch (error) { setMessage(error instanceof Error ? error.message : "Participant could not be added."); } finally { setBusy(false); }
      }}><label className="st-field">Scene member<select aria-label="Scene member" className="st-control" value={arrival} onChange={event => setArrival(event.target.value)}><option value="">Choose a Character or NPC</option>{selected.availableSceneMembers.map(entry => <option key={entry.characterId} value={entry.characterId}>{entry.name}</option>)}</select></label><button className="st-button" disabled={busy || !arrival}>Add to Encounter</button></form><CreaturePicker key={selected.id} campaignId={data.campaignId} encounterId={selected.id} preparationOnly disabled={busy} onAdded={() => router.refresh()}/></div> : null}
    </article> : null}
    {data.canCreate ? <details className="tabletop-scene-editor"><summary>Prepare an Encounter</summary><form data-table-draft={!!(title || description || notes)} aria-label="New Encounter" onSubmit={async event => {
      event.preventDefault(); if (busy) return; setBusy(true); setMessage("");
      try { const entry = await createCampaignSessionEncounter({ sceneId: data.sceneId, title, encounterType: kind, sequenceNumber: Math.max(0, ...data.encounters.map(item => item.sequenceNumber)) + 1, description, godNotes: notes }); setTitle(""); setDescription(""); setNotes(""); router.push(sceneLink(entry.id), { scroll: false }); } catch (error) { setMessage(error instanceof Error ? error.message : "Encounter could not be prepared. Your entered draft is retained."); } finally { setBusy(false); }
    }}><div className={styles.fields}>
      <label className="st-field">New Encounter title<input className="st-control" required value={title} onChange={event => setTitle(event.target.value)}/></label>
      <label className="st-field">Type<select aria-label="Type" className="st-control" value={kind} onChange={event => setKind(event.target.value as EncounterType)}>{ENCOUNTER_TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
      <label className="st-field">New Encounter description<textarea className="st-control" value={description} onChange={event => setDescription(event.target.value)}/></label>
      <label className="st-field">New Encounter private notes<textarea className="st-control" value={notes} onChange={event => setNotes(event.target.value)}/></label>
    </div><button className="st-button is-primary" disabled={busy}>Create Planned Encounter</button><button type="button" className="st-button is-secondary" disabled={busy} onClick={() => { setTitle(""); setDescription(""); setNotes(""); }}>Clear new Encounter</button></form></details> : null}
    {message && <p className="tabletop-readonly-notice" role="status">{message}</p>}
  </section>;
}
