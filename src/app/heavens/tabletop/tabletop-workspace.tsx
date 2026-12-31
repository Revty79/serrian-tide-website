"use client";
import {Hazards} from "@/features/tabletop-environment/hazard-controls";
import {MapLibrary,WorldMapPanel,type MapLaunch} from "@/features/tabletop-map/prepare";
import { LiveControls } from "@/features/tabletop-multiplayer/panel";

import Link from "next/link";
import { getCampaignSettingsHref } from "@/features/campaigns/campaign-workflow";
import { Launch, Players } from "@/features/tabletop-session/welcome";
import { Opening, Notebook, CopyEncounter, Staging } from "@/features/tabletop-session/planning";
import { Conversation, Handouts, Hand } from "@/features/tabletop-session/story";
import { Chronicle } from "@/features/tabletop-session/history";
import type { Director } from "@/features/tabletop-session/read";
import { useEffect, useRef, useState } from "react";
import { Adventures } from "@/features/tabletop-adventure/editor";
import { TableFrame, canLeaveTable, ContextPicker, usePanel } from "@/features/convergence/workspace/frame";
import { Preparation, Party } from "@/features/convergence/workspace/preparation";
import { PlayTable, type Tool } from "@/features/convergence/workspace/play-table";
import { useRouter } from "next/navigation";
import { useConvergenceTabletop } from "@/features/convergence/tabletop-navigation";

import { getNextSessionSequence, type SessionMetadataInput } from "@/features/tabletop-operations/session-foundation";
import type { SessionRosterEntityKind } from "@/features/tabletop-operations/session-roster";
import { SavedSpecialAbilityInspector } from "@/features/special-abilities/saved-inspector";
import type { RollWorkspaceView } from "@/features/tabletop-operations/roll-runtime-service";
import type { SessionCloseoutView } from "@/features/tabletop-operations/session-closeout-service";
import type { CalledCheckWorkspaceView } from "@/features/tabletop-operations/called-check-service";
import { campaignAccessLabel } from "@/features/campaigns/campaign-access-designation";
import type { TabletopLifecyclePreview } from "@/features/lifecycle/tabletop-lifecycle-types";
import { TabletopLiveRefresh } from "@/features/tabletop-operations/tabletop-live-refresh";
import { useInPlaceScrollPreservation } from "@/lib/in-place-scroll";

import {
  addSessionRosterMember,
  createCampaignSession,
  deleteCampaignSession,
  moveSessionRosterMember,
  removeSessionRosterMember,
  reopenCampaignSession,
  startCampaignSession,
  updateCampaignSession,
  updateSessionRosterPrepNotes,
  type CampaignSessionSummary,
  type SessionPrepWorkspaceData,
  type SessionRosterEntryView,
  type TabletopWorkspaceData,
} from "./actions";
import type { SceneWorkspaceData } from "./scene-actions";
import type { LocationPlacementWorkspace } from "@/features/tabletop-operations/location-placement-service";
import type { GodShopVisitWorkspace } from "@/features/tabletop-operations/shop-visit-service";
import { SceneWorkspace } from "./scene-workspace";
import { SessionRollWorkspace } from "./roll-ledger";
import { SessionCloseout } from "./session-closeout";
import { CalledCheckWorkspace } from "./called-check-workspace";
import { SourceUseQueue } from "@/features/tabletop-operations/source-use-queue";
import type { SourceUseRequestView } from "@/features/tabletop-operations/source-use";
import { LifecycleConfirmationDialog } from "./lifecycle-confirmation-dialog";
import { SceneLocationWorkspace, SessionLocationPreparation } from "./location-workspace";
import { previewTabletopLifecycleEntity } from "./lifecycle-actions";

type Feedback = { kind: "success" | "error"; message: string };
type WorkspaceTab = "record" | "prep" | "scenes" | "rolls" | "checks" | "requests" | "closeout";

const rosterGroups: { kind: SessionRosterEntityKind; title: string }[] = [
  { kind: "pc", title: "Player Characters" },
  { kind: "race-npc", title: "Race NPCs" },
  { kind: "creature-npc", title: "Creature NPCs" },
];

function metadataFromSession(session: CampaignSessionSummary): SessionMetadataInput {
  return {
    title: session.title,
    sequenceNumber: session.sequenceNumber,
    plannedFor: session.plannedFor,
    godNotes: session.godNotes,
  };
}

function emptyMetadata(sessions: CampaignSessionSummary[]): SessionMetadataInput {
  return {
    title: "",
    sequenceNumber: getNextSessionSequence(sessions),
    plannedFor: null,
    godNotes: "",
  };
}

function CampaignIntroductionDialog({
  campaignName,
  introduction,
  onDismiss,
}: {
  campaignName: string;
  introduction: string;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return <dialog
    id="tabletop-campaign-intro-dialog"
    ref={dialogRef}
    className="tabletop-campaign-intro-dialog"
    aria-labelledby="tabletop-campaign-intro-title"
    onCancel={(event) => {
      event.preventDefault();
      onDismiss();
    }}
    onMouseDown={(event) => {
      if (event.target === event.currentTarget) onDismiss();
    }}
  >
    <article className="tabletop-campaign-intro-panel">
      <header>
        <div>
          <p>CAMPAIGN INTRODUCTION</p>
          <h2 id="tabletop-campaign-intro-title" className="font-sans">{campaignName}</h2>
        </div>
        <button className="st-button" type="button" onClick={onDismiss} aria-label="Close campaign introduction">Close</button>
      </header>
      <div id="tabletop-campaign-intro-copy" className="tabletop-campaign-intro-copy">{introduction}</div>
      <footer>
        <span>Campaign reference</span>
        <button className="st-button" type="button" onClick={onDismiss}>Return to Tabletop Operations</button>
      </footer>
    </article>
  </dialog>;
}

function displayTimestamp(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function SessionRosterCard({
  sessionId,
  entry,
  editable,
  first,
  last,
  onChanged,
}: {
  sessionId: number;
  entry: SessionRosterEntryView;
  editable: boolean;
  first: boolean;
  last: boolean;
  onChanged: (feedback: Feedback) => void;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(entry.prepNotes);
  const [busy, setBusy] = useState(false);

  async function perform(work: () => Promise<void>, success: string): Promise<void> {
    setBusy(true);
    try {
      await work();
      onChanged({ kind: "success", message: success });
      router.refresh();
    } catch (error) {
      onChanged({ kind: "error", message: error instanceof Error ? error.message : "The roster action failed." });
    } finally {
      setBusy(false);
    }
  }

  const identityDetail = entry.kind === "pc"
    ? entry.playerName ? `Player: ${entry.playerName}` : "Player Character"
    : entry.kind === "creature-npc" && entry.creatureTemplateName
      ? `Creature: ${entry.creatureTemplateName}`
      : entry.kindLabel;

  return <article className="tabletop-roster-card" data-table-draft={editable && notes !== entry.prepNotes}>
    <header>
      <div>
        <span>{entry.kindLabel}</span>
        <strong>{entry.name}</strong>
        <small>{identityDetail}</small>
      </div>
      {editable ? <div className="tabletop-roster-order" aria-label={`Reorder ${entry.name}`}>
        <button
          type="button"
          disabled={busy || first}
          aria-label={`Move ${entry.name} up`}
          onClick={() => void perform(
            () => moveSessionRosterMember(sessionId, entry.characterId, "up"),
            `${entry.name} was moved up.`,
          )}
        >↑</button>
        <button
          type="button"
          disabled={busy || last}
          aria-label={`Move ${entry.name} down`}
          onClick={() => void perform(
            () => moveSessionRosterMember(sessionId, entry.characterId, "down"),
            `${entry.name} was moved down.`,
          )}
        >↓</button>
      </div> : null}
    </header>
    <SavedSpecialAbilityInspector characterId={entry.characterId} />
    <label className="st-field">
      <span>Private prep notes</span>
      <textarea
        rows={4}
        value={notes}
        disabled={!editable || busy}
        placeholder="Role, motive, reminders, or table notes for this Session."
        onChange={(event) => setNotes(event.target.value)}
      />
    </label>
    {editable ? <footer>
      <button
        type="button"
        disabled={busy || notes === entry.prepNotes}
        onClick={() => void perform(
          () => updateSessionRosterPrepNotes(sessionId, entry.characterId, notes),
          `${entry.name}'s prep notes were saved.`,
        )}
      >Save Notes</button>
      <button
        type="button"
        className="st-button is-danger"
        disabled={busy}
        onClick={() => void perform(
          () => removeSessionRosterMember(sessionId, entry.characterId),
          `${entry.name} was removed from this Session roster.`,
        )}
      >Remove</button>
    </footer> : null}
  </article>;
}

export function TabletopWorkspace({
  account = "", encounterCount = 0, encounterLibrary, direction, quick,
  initialData,
  initialPrepData,
  initialSceneData,
  initialLocationData,
  initialShopVisitData,
  initialRollWorkspace,
  initialSessionCloseout,
  initialCalledChecks,
  initialSourceUses,
  requestedSessionId,
  requestedWorkspace,
}: {
  direction?:Director; quick?:boolean; initialData: TabletopWorkspaceData;
  account?: string; encounterCount?: number;
  encounterLibrary?: React.ReactNode;
  initialPrepData: SessionPrepWorkspaceData | null;
  initialSceneData: SceneWorkspaceData | null;
  initialLocationData: LocationPlacementWorkspace | null;
  initialShopVisitData: GodShopVisitWorkspace | null;
  initialRollWorkspace: RollWorkspaceView | null;
  initialSessionCloseout: SessionCloseoutView | null;
  initialCalledChecks: CalledCheckWorkspaceView | null;
  initialSourceUses: SourceUseRequestView[];
  requestedSessionId: number | null;
  requestedWorkspace: WorkspaceTab | null;
}) {
  const router = useRouter();
  const { godPath, preparation } = useConvergenceTabletop();
  const selectedCampaign = initialData.campaigns.find(({ id }) => id === initialData.selectedCampaignId) ?? null;
  const selectedSession = initialData.sessions.find(({ id }) => id === requestedSessionId)
    ?? initialData.sessions[0]
    ?? null;
  const [draft, setDraft] = useState<SessionMetadataInput>(() => selectedSession
    ? metadataFromSession(selectedSession)
    : emptyMetadata(initialData.sessions));
  const [savedMetadata, keepMetadata] = useState(draft);
  const [creating, setCreating] = useState(
    initialData.canAuthor
      && initialData.sessions.length === 0
      && selectedCampaign !== null,
  );
  const [rosterSearch, setRosterSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [campaignIntroOpen, setCampaignIntroOpen] = useState(false);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [deletePreview, setDeletePreview] = useState<TabletopLifecyclePreview | null>(null);
  const [transitionMode, setTransitionMode] = useState<"start" | "reopen" | null>(null);
  const [transitionPreview, setTransitionPreview] = useState<TabletopLifecyclePreview | null>(null);
  const preserveScroll = useInPlaceScrollPreservation();
  const filteredAvailable = initialPrepData?.available.filter((entry) => {
    const search = rosterSearch.trim().toLocaleLowerCase();
    return !search || [entry.name, entry.kindLabel, entry.playerName, entry.creatureTemplateName]
      .filter(Boolean)
      .some((value) => value!.toLocaleLowerCase().includes(search));
  }) ?? [];
  const sessionEditable = initialData.canAuthor
    && (creating || selectedSession?.status !== "completed");

  function campaignHref(campaignId: number): string {
    return `${godPath}?campaign=${campaignId}`;
  }

  function sessionHref(sessionId: number): string {
    return `${godPath}?campaign=${initialData.selectedCampaignId}&session=${sessionId}`;
  }

  function beginCreate(): void {
    if (!initialData.canAuthor || !canLeaveTable()) return;
    setDraft(emptyMetadata(initialData.sessions));
    setCreating(true);
    select("record");
    setFeedback(null);
  }

  async function perform(work: () => Promise<void>): Promise<void> {
    setBusy(true);
    setFeedback(null);
    try {
      await work();
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof Error ? error.message : "The Session action failed." });
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<void> {
    if (initialData.selectedCampaignId === null) return;
    await perform(async () => {
      if (creating) {
        const created = await createCampaignSession({ campaignId: initialData.selectedCampaignId!, ...draft });
        setFeedback({ kind: "success", message: `Session ${created.sequenceNumber} was created.` });
        setCreating(false);
        router.push(sessionHref(created.id), { scroll: false });
      } else if (selectedSession) {
        const updated = await updateCampaignSession({ id: selectedSession.id, expected:savedMetadata, ...draft });
        keepMetadata(metadataFromSession(updated));
        setDraft(metadataFromSession(updated));
        setFeedback({ kind: "success", message: `Session ${updated.sequenceNumber} was saved.` });
        router.refresh();
      }
    });
  }

  async function lifecycle(action: "start" | "reopen"): Promise<void> {
    if (!initialData.canOperate || !selectedSession) return;
    await perform(async () => {
      const updated = action === "start"
        ? await startCampaignSession(selectedSession.id)
        : await reopenCampaignSession(selectedSession.id);
      setFeedback({ kind: "success", message: `Session ${updated.sequenceNumber} is now ${updated.status}.` });
      setTransitionMode(null);
      setTransitionPreview(null);
      router.refresh();
    });
  }

  async function openTransitionConfirmation(action: "start" | "reopen"): Promise<void> {
    if (!initialData.canOperate || !selectedSession) return;
    await preserveScroll(() => perform(async () => {
      const preview = await previewTabletopLifecycleEntity({
        entityKind: "campaign-session",
        entityId: selectedSession.id,
      });
      setTransitionPreview(preview);
      setTransitionMode(action);
    }));
  }

  async function removeSelected(): Promise<void> {
    if (!selectedSession) return;
    await perform(async () => {
      await deleteCampaignSession(selectedSession.id);
      setDeleteConfirmationOpen(false);
      setDeletePreview(null);
      setFeedback({ kind: "success", message: `Session ${selectedSession.sequenceNumber} was deleted.` });
      router.push(campaignHref(selectedSession.campaignId), { scroll: false });
    });
  }

  async function openDeleteConfirmation(): Promise<void> {
    if (!selectedSession) return;
    await preserveScroll(() => perform(async () => {
      const preview = await previewTabletopLifecycleEntity({
        entityKind: "campaign-session",
        entityId: selectedSession.id,
      });
      setDeletePreview(preview);
      setDeleteConfirmationOpen(true);
    }));
  }

  async function addRosterMember(characterId: number, name: string): Promise<void> {
    if (!selectedSession) return;
    await perform(async () => {
      await addSessionRosterMember(selectedSession.id, characterId);
      setFeedback({ kind: "success", message: `${name} was added to this Session roster.` });
      router.refresh();
    });
  }

  function recordRosterFeedback(nextFeedback: Feedback): void {
    setFeedback(nextFeedback);
  }

  const mapLibrary=useRef<MapLaunch|null>(null);
  const [panel, select] = usePanel("workspace", preparation ? requestedWorkspace ?? "overview" : "");
  if (!selectedCampaign || !direction) return <main className="tabletop-page">No Campaign selected. <Link href="/convergence/god">Choose a Campaign</Link></main>;
  const session = creating ? null : selectedSession;
  const scene = initialSceneData?.selectedScene;
  const other = initialData.sessions.find(entry => entry.status === "active" && entry.id !== session?.id);
  const dirty = JSON.stringify(draft) !== JSON.stringify(session ? metadataFromSession(session) : emptyMetadata(initialData.sessions));
  const query = `?campaign=${selectedCampaign.id}${session ? `&session=${session.id}` : ""}`;
  const sceneHref = (id: number) => `${godPath}${query}&scene=${id}${preparation ? "&workspace=scenes" : ""}`;
  const focus = scene ? `&scene=${scene.id}` : "";
  const runHref = `/convergence/god/run-active${query}${focus}`;
  const prepareHref = `/convergence/god/prepare${query}${focus}`;
  const introduction = <button type="button" className="st-button" aria-haspopup="dialog"
    aria-controls="tabletop-campaign-intro-dialog" disabled={!selectedCampaign.overview.trim()}
    onClick={() => setCampaignIntroOpen(true)}>View Campaign Intro</button>;
  const scope={campaign:selectedCampaign.id,session:session?.id,scene:session?scene?.id:undefined};
  const host={data:direction,scope};
  const activeSession=initialData.sessions.find(entry=>entry.status==="active");
  const start=<Launch {...host} campaignName={selectedCampaign.name} disabled={busy || dirty || !!other}/>;
  const context = <>
    <ContextPicker label="Campaign" id={selectedCampaign.id} options={initialData.campaigns.map(entry => ({
      id: entry.id, name: `${entry.name} — ${campaignAccessLabel(entry, "Admin view")}`,
    }))} href={campaignHref}/>
    {session && <ContextPicker label="Session" id={session.id} href={sessionHref}
      options={initialData.sessions.map(entry => ({ id: entry.id, name: `${entry.sequenceNumber} · ${entry.title} — ${entry.status}` }))}/>}
    {!preparation && session && scene && <ContextPicker label="Scene focus" id={scene.id} href={sceneHref}
      options={initialSceneData!.scenes.map(item => ({id: item.id, name: `${item.title} — ${item.status}`}))}/>}
  </>;
  const live = <TabletopLiveRefresh mode="god" campaignId={selectedCampaign.id} />;
  const notices = <>
    {feedback && <p role="status" className={`tabletop-feedback is-${feedback.kind}`}>{feedback.message}</p>}
    {campaignIntroOpen && selectedCampaign.overview.trim() ? <CampaignIntroductionDialog
      campaignName={selectedCampaign.name} introduction={selectedCampaign.overview} onDismiss={() => setCampaignIntroOpen(false)}/> : null}
  </>;
  const links = <>
    <span className="tabletop-campaign-access">{campaignAccessLabel(selectedCampaign, "Admin view")}</span>
    <span role="status" data-table-draft={dirty}>{busy ? "Working…" : dirty ? "Unsaved Session" : creating ? "New draft" : "✓ Saved"}</span>
    <Link className="st-button" href={`/convergence/communication?campaign=${selectedCampaign.id}`}>Campaign Communication</Link>
    {preparation ? <>
      {activeSession ? <Link className="st-button is-primary" href={"/convergence/god/run-active?campaign="+selectedCampaign.id+"&session="+activeSession.id}>Resume Session</Link> :
        <Launch {...host} quick initial={quick} campaignName={selectedCampaign.name} disabled={busy}/>}
      <MapLibrary library={mapLibrary} returnToMaps={()=>select("maps")} ready={direction.mapAccess} campaign={selectedCampaign.id} maps={direction.maps}/>
      {session?.status==="planned" && start}
      {initialData.canAuthor && session && <button className="st-button" onClick={beginCreate}>New Session</button>}
      {session && session.status!=="active" && <Link href={runHref} className="st-button">Run Active</Link>}
    </> : <Link className="st-button is-secondary" href={prepareHref}>Prepare</Link>}
  </>;
  const record = <div className="tabletop-editor">
    <h3>{creating ? "Plan a Session" : session?.title}</h3>
            {!sessionEditable ? <p className="tabletop-readonly-notice">{initialData.canOperate
              ? "This completed Session is historical and read-only. Reopen it to edit the record or roster."
              : "Administrative read-only live view. Starting, completing, reopening, and operating this Session remain with the Campaign-owning G.O.D."}</p> : null}
            <div className="tabletop-form-grid">
              <label className="st-field"><span>Session Number</span><input className="st-control" disabled={!sessionEditable || busy} type="number" min={1} step={1} value={draft.sequenceNumber} onChange={(event) => setDraft({ ...draft, sequenceNumber: Number(event.target.value) })} /></label>
              <label className="st-field"><span>Planned Date</span><input className="st-control" disabled={!sessionEditable || busy} type="date" value={draft.plannedFor ?? ""} onChange={(event) => setDraft({ ...draft, plannedFor: event.target.value || null })} /></label>
              <label className="st-field is-wide"><span>Title</span><input className="st-control" disabled={!sessionEditable || busy} value={draft.title} placeholder="The Session title" onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
    {creating && <label className="st-field is-wide"><span>Private G.O.D. Notes</span><textarea className="st-control" disabled={!sessionEditable || busy} rows={12} value={draft.godNotes} placeholder="What do I need to remember for this Session?" onChange={(event) => setDraft({ ...draft, godNotes: event.target.value })} /></label>}
            </div>
            {session && !dirty && !feedback && <p className="ct-save-time" role="status">Session {session.sequenceNumber} was saved · {displayTimestamp(session.updatedAt)}</p>}
    {!creating && selectedSession ? <div className="tabletop-timestamps">
              <div><span>Created</span><strong>{displayTimestamp(selectedSession.createdAt)}</strong></div>
              <div><span>Started</span><strong>{displayTimestamp(selectedSession.startedAt)}</strong></div>
              <div><span>Completed</span><strong>{displayTimestamp(selectedSession.completedAt)}</strong></div>
            </div> : null}
            <div className="tabletop-actions">
              {sessionEditable ? <button type="button" className="st-button is-primary" disabled={busy || (!creating && !dirty)} onClick={() => void save()}>{busy ? "Working…" : creating ? "Create Planned Session" : "Save Session"}</button> : null}
              {creating ? <button className="st-button" type="button" disabled={busy} onClick={() => {
                if (!canLeaveTable()) return;
                setCreating(!selectedSession);
                const original=selectedSession ? metadataFromSession(selectedSession) : emptyMetadata(initialData.sessions);
                setDraft(original);
                keepMetadata(original);
                setFeedback(null);
              }}>Cancel</button> : null}
              {!preparation && initialData.canOperate && !creating && selectedSession?.status === "planned" ? <button className="st-button" type="button" disabled={busy} onClick={() => void openTransitionConfirmation("start")}>Start this Session</button> : null}
              {!preparation && initialData.canOperate && !creating && selectedSession?.status === "active" ? <button className="st-button" type="button" disabled={busy} onClick={() => select("closeout")}>Review Session Closeout</button> : null}
              {!preparation && initialData.canOperate && !creating && selectedSession?.status === "completed" ? <button className="st-button" type="button" disabled={busy} onClick={() => void openTransitionConfirmation("reopen")}>Reopen Session</button> : null}
              {!creating && selectedSession?.status === "planned" ? <button type="button" className="st-button is-danger" disabled={busy} onClick={() => void openDeleteConfirmation()}>Delete Planned Session</button> : null}
    </div>
  </div>;
  const notes = session ? <section className="tabletop-prep-notes ct-glass">
    <header><h3>Private G.O.D. Notes</h3></header>
    <label className="st-field">Session notes<textarea className="st-control" rows={10} value={draft.godNotes}
      disabled={!sessionEditable || busy} onChange={event => setDraft({ ...draft, godNotes: event.target.value })}/></label>
    {sessionEditable && <button className="st-button is-primary" disabled={busy} onClick={() => void save()}>Save Session Notes</button>}
  </section> : null;
  const roster = session && selectedSession && initialPrepData ? <div className="tabletop-prep-workspace">
            {!initialPrepData.editable ? <p className="tabletop-readonly-notice">This is the preserved historical roster. Reopen the Session before changing members, order, or prep notes.</p> : null}
            <section className="tabletop-roster-section">
              <header>
                <div><span>SESSION ROSTER</span><h3 className="font-sans">At this table</h3></div>
                <strong>{initialPrepData.roster.length} {initialPrepData.roster.length === 1 ? "member" : "members"}</strong>
              </header>
              <div className="tabletop-roster-list">
                {initialPrepData.roster.map((entry, index) => <SessionRosterCard
                  key={entry.characterId}
                  sessionId={selectedSession.id}
                  entry={entry}
                  editable={initialPrepData.editable}
                  first={index === 0}
                  last={index === initialPrepData.roster.length - 1}
                  onChanged={recordRosterFeedback}
                />)}
                {!initialPrepData.roster.length ? <p className="tabletop-empty">No one is on this Session roster yet. Add existing Campaign Characters and NPCs below.</p> : null}
              </div>
            </section>

            {initialPrepData.editable ? <section className="tabletop-available-section">
              <header><div><span>CAMPAIGN CHARACTERS</span><h3 className="font-sans">Add to this Session</h3></div><input className="st-control" type="search" value={rosterSearch} placeholder="Find a Character or NPC" onChange={(event) => setRosterSearch(event.target.value)} /></header>
              {rosterGroups.map((group) => {
                const entries = filteredAvailable.filter(({ kind }) => kind === group.kind);
                if (!entries.length) return null;
                return <div className="tabletop-available-group" key={group.kind}>
                  <h4>{group.title}</h4>
                  <div>{entries.map((entry) => <article key={entry.characterId}>
                    <div><strong>{entry.name}</strong><small>{entry.playerName ? `Player: ${entry.playerName}` : entry.creatureTemplateName ? `Creature: ${entry.creatureTemplateName}` : entry.kindLabel}</small></div>
                    <button className="st-button" type="button" disabled={busy} onClick={() => void addRosterMember(entry.characterId, entry.name)}>Add</button>
                  </article>)}</div>
                </div>;
              })}
              {!filteredAvailable.length ? <p className="tabletop-empty">{initialPrepData.available.length ? "No available Characters match that search." : "Every Campaign Character and NPC is already on this roster."}</p> : null}
            </section> : null}
          </div> : null;
  const scenes = session && selectedSession && initialSceneData ? <SceneWorkspace
    key={initialSceneData.selectedSceneId ?? "no-scene"} initialData={initialSceneData}
    session={selectedSession} campaignName={selectedCampaign.name}/> : null;
  const maps = <div className="ct-glass ct-pad">
    <WorldMapPanel locations={initialLocationData} campaign={selectedCampaign.id} library={mapLibrary} ready={direction.mapAccess} maps={direction.maps}/>
    {session&&scene&&direction.mapAccess&&direction.sceneStatus==="planned"&&
      <Hazards scope={scope} maps={direction.maps} items={direction.items} hazards={direction.hazards}/>}
    {!session&&<p>Choose or plan a Session to add Campaign towns and places.</p>}
    {initialLocationData && <SessionLocationPreparation data={initialLocationData} canOperate={initialData.canOperate}/>}
  </div>;
  const shops = <div className="ct-glass ct-pad">
    <h3>Shops &amp; Loot</h3><p>Manage placements and visits. Planning rewards does not change inventory.</p><Staging {...host} rewards/>
    {scene && initialLocationData ? <SceneLocationWorkspace data={initialLocationData} visits={initialShopVisitData} canOperate={initialData.canOperate}/> : <p>Choose a Scene for shop placements.</p>}
  </div>;
  const encounters = encounterLibrary ?? <p>Plan a Scene first. Each Encounter belongs to a Scene.</p>;
  const npcs = <div className="ct-glass ct-pad"><h3>Campaign NPCs &amp; Creatures</h3>
    {session && session.status !== "completed" && initialData.canOperate && <section className="ct-arrival">
      <h4>Add a Creature to this Session</h4>
      <p>Choose which Creatures are available in Campaign settings. Save your selection there and return here.</p>
      <Link className="st-button is-secondary" href={getCampaignSettingsHref(scope.campaign)+"&section=creatures"}
        target="_blank" rel="noopener">Choose Campaign Creatures (opens a new tab)</Link>
      <p>{scene
        ? "In Encounters, open an editable Encounter or prepare a new one. Expand Add Creatures, choose a Creature and quantity, then select Add Creatures to Encounter."
        : "First create or choose a Scene. Then open Encounters and prepare an Encounter for that Scene."}</p>
      <button type="button" className="st-button is-primary" onClick={() => select(scene ? "encounters" : "scenes")}>
        {scene ? "Open Encounters" : "Choose Scene"}
      </button>
    </section>}
    <Staging {...host}/>
    {[...(initialPrepData?.roster ?? []),...(initialPrepData?.available ?? [])].filter(entry => entry.kind !== "pc").map(entry =>
      <details key={entry.characterId}><summary>{entry.name} · {entry.kindLabel}</summary>
        <p>{entry.creatureTemplateName}</p>
        {initialPrepData?.roster.some(item => item.characterId === entry.characterId)
          ? <button className="st-button" onClick={() => select("prep")}>Inspect in roster</button>
          : initialPrepData?.editable && <button className="st-button" disabled={busy} onClick={() => void addRosterMember(entry.characterId,entry.name)}>Add to roster</button>}
      </details>)}
    <button className="st-button is-secondary" onClick={() => select("prep")}>Manage full roster</button></div>;
  const people=<><Players {...host} account={account}/>{roster}</>;
  const journal=<>{notes}{session && <Notebook {...host} sessionNotes={draft.godNotes} people={initialPrepData?.roster??[]}/>}</>;
  const history=session && <Chronicle {...host}/>;
  const handouts=session && <Handouts {...host}/>;
  const dialogs = <>
      {selectedSession ? <LifecycleConfirmationDialog
        open={initialData.canOperate && transitionMode !== null}
        titleId="transition-tabletop-session-title"
        eyebrow="Session Lifecycle"
        title={transitionMode === "start" ? `Start Session ${selectedSession.sequenceNumber}?` : `Reopen Session ${selectedSession.sequenceNumber}?`}
        entityType="Campaign Session"
        preview={transitionPreview}
        consequence={transitionMode === "start"
          ? "This changes the planned Session to active so its table runtime can begin. Existing Campaign and Character state is preserved."
          : "This changes the completed Session back to active for corrections. Its deeper history and living Character state are preserved."}
        dependencies={(transitionPreview?.dependencies ?? [])
          .filter(({ count }) => count > 0)
          .map(({ label, count }) => `${label}: ${count}`)}
        notice="Cancel makes no changes. The server locks and rechecks the Session and its Campaign before applying this transition."
        confirmLabel={transitionMode === "start" ? "Start Session" : "Reopen Session"}
        confirmDisabled={!transitionPreview || (transitionMode === "start"
          ? transitionPreview.status !== "planned"
          : !transitionPreview.canReopen)}
        busy={busy}
        error={feedback?.kind === "error" ? feedback.message : undefined}
        onCancel={() => { setTransitionMode(null); setTransitionPreview(null); setFeedback(null); }}
        onConfirm={() => transitionMode ? lifecycle(transitionMode) : undefined}
      /> : null}
      {selectedSession ? <LifecycleConfirmationDialog
        open={deleteConfirmationOpen}
        titleId="delete-tabletop-session-title"
        eyebrow="Permanent Session Deletion"
        title={`Delete planned Session ${selectedSession.sequenceNumber}?`}
        entityType="Campaign Session"
        preview={deletePreview}
        consequence="The planned Session and its preparation-only children will be permanently removed. Roll or runtime history blocks this operation."
        dependencies={(deletePreview?.dependencies ?? [])
          .filter(({ count }) => count > 0)
          .map(({ label, count, blocking }) => `${label}: ${count}${blocking ? " (blocks deletion)" : ""}`)}
        notice={deletePreview?.blockers.length
          ? deletePreview.blockers.join(" ")
          : "Cancel makes no changes. The server locks and rechecks the complete dependency graph before deletion."}
        confirmLabel="Permanently Delete Session"
        confirmDisabled={!deletePreview?.canDelete}
        busy={busy}
        error={feedback?.kind === "error" ? feedback.message : undefined}
        onCancel={() => { setDeleteConfirmationOpen(false); setDeletePreview(null); setFeedback(null); }}
        onConfirm={removeSelected}
      /> : null}
  </>;
  if (preparation || !session || !selectedSession) return <TableFrame title={preparation ? "Prepare" : "Run Active"}
    live={live} context={context} actions={links} notice={notices}>
    <Preparation direction={direction} active={panel} select={select} session={session} prep={initialPrepData} scenes={initialSceneData}
      other={other} introduction={introduction} runHref={runHref} sceneHref={sceneHref}
      notes={draft.godNotes} encounters={encounterCount}
      panels={{ adventures: <Adventures active={panel==="adventures"} key={selectedCampaign.id} campaign={selectedCampaign.id} session={session?.id}/>,record, prep: people, scenes: <>{session && <Opening {...host}/>}{scenes}</>,
        encounters:<>{session && <CopyEncounter {...host}/>}{encounters}</>, npcs, maps, shops, notes:journal,chronicle:history,handouts }}/>
    {dialogs}
  </TableFrame>;

  function openRollWorkspace() { select("rolls"); }
  function openCalledChecks() { select("checks"); }
  const tools: Tool[] = [
    {id:"record", label:"Session Record", body:record}, {id:"prep",label:"Roster & Prep",body:people},
    {id:"scenes",label:"Scenes",body:scenes}, {id:"encounters",label:"Encounters",body:encounters},
    {id:"npcs", label:"NPCs & Creatures",body:npcs}, {id:"maps",label:"Locations",body:maps},
    {id:"shops",label:"Shops & Loot",body:shops}, {id:"notes",label:"Private notes",body:journal},
    {id:"handouts",label:"Handouts",body:handouts},{id:"chronicle",label:"Chronicle",body:history},
    {id:"conversation",label:"Session Chat",body:<Conversation key={scene?.id} scope={scope} host={direction} lines={direction.lines}/>},
  ];
  if (direction.live) tools.push({id:"live",label:"Live controls",count:direction.live.pending.length,body:<LiveControls scope={scope}/>});
  if (initialRollWorkspace && initialData.canAuthor) tools.push({id:"rolls",label:"Dice tray",body:
    <SessionRollWorkspace key={scene?.id} workspace={initialRollWorkspace}/>});
  if (initialCalledChecks && initialData.canAuthor) tools.push({id:"checks",label:"Called Checks",
    count:initialCalledChecks.batches.reduce((n,batch) => n+batch.summary.pending,0),
    body:<CalledCheckWorkspace key={selectedSession.id} view={initialCalledChecks} sceneId={scene?.id ?? null} encounterId={null}/>});
  if (initialData.canOperate) tools.push({id:"requests",label:"Requests",count:initialSourceUses.filter(item => item.status === "pending").length,
    body:<SourceUseQueue requests={initialSourceUses} role="god"/>});
  if (initialSessionCloseout) tools.push({id:"closeout",label:"Session Closeout",count:initialSessionCloseout.blockers.length,
    body:<SessionCloseout canOperate={initialData.canOperate} data={initialSessionCloseout} onOpenScenes={() => select("scenes")} onOpenRolls={openRollWorkspace} onOpenCalledChecks={openCalledChecks}/>});
  return <PlayTable role="god" scope={scope} maps={direction.mapAccess?direction.maps:undefined} party={direction.present} account={account} title="Run Active" context={context} live={live} notice={notices} actions={links}
    campaign={selectedCampaign.id} tools={tools} selected={panel} select={select} rolls={initialRollWorkspace?.initialHistory.rolls ?? []}
    status={<><strong>{session.title}</strong> · {session.status}
      {direction.live && <button className="st-button" onClick={()=>select("live")}>{direction.live.paused?"Play paused":"Live controls"}{direction.live.pending.length?" · "+direction.live.pending.length+" waiting":""}</button>}
      {session.status === "planned" && (direction.opening?start:<button className="st-button is-primary" disabled={busy || !!other || dirty} onClick={() => void openTransitionConfirmation("start")}>Start Session</button>)}
      {other && <Link href={sessionHref(other.id)}>Resume {other.title}</Link>}</>}
    story={<><span className="ct-kicker">{scene ? `Scene in focus · ${scene.status}` : "Narrative"}</span>
      <h2>{scene?.title || session.title}</h2><strong>{scene?.locationLabel}</strong>
      <p>{scene?.description || "Set the scene aloud or write a description in Scenes."}</p>
      <button className="st-button is-primary" onClick={() => select("scenes")}>Manage Scenes</button>
      {direction.packs.filter(card=>card.kind==="handout" && card.picture && card.audience.length && (!card.scene || card.scene===scene?.id)).slice(0,1)
        .map(card=><Hand key={card.id} scope={scope} card={card}/>)}
      {direction.lines[0] && <p><b>{direction.lines[0].speaker} · {direction.lines[0].author}</b> {direction.lines[0].content}</p>}
      <div className="ct-actions"><button className="st-button" onClick={()=>select("conversation")}>Open Session Chat</button>
        <button className="st-button" onClick={()=>select("handouts")}>Present handout</button></div></>}
    partyList={(focus,current)=><><h3>Party</h3><Party prep={initialPrepData} scenes={initialSceneData}
      focus={focus} current={current} present={direction.present}/></>}
    inspector={<>
      <button className="st-button" onClick={() => select("prep")}>Inspect roster</button>
      <hr/><h3>Active Scenes</h3>
      {initialSceneData?.scenes.filter(item => item.status === "active").map(item =>
        <Link key={item.id} className="ct-row" href={sceneHref(item.id)} aria-current={scene?.id === item.id}>{item.title}<small>{item.memberCount} present</small></Link>)}
      <button className="st-button" onClick={() => select("encounters")}>Encounters · {encounterCount}</button>
      <button className="st-button" onClick={openCalledChecks}>Request check</button>
      <hr/>{introduction}
    </>} materials={<><div className="stt-flow">
      <button className="st-button" onClick={()=>select("handouts")}>Manage handouts</button>
      {direction.packs.filter(p=>p.kind==="handout"&&p.audience.length&&(!p.scene||p.scene===scene?.id)).map(p=><Hand key={p.id} card={p} scope={scope}/>)}
    </div><h3>{scene?.title || session.title}</h3><p>{scene?.description}</p>
      <button className="st-button" onClick={() => select("shops")}>Review placements and visibility</button></>}>
    {dialogs}
  </PlayTable>;
}
