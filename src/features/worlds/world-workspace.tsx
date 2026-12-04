"use client";
import {SourceRightsPanel} from "./source-rights-panel";
import { WorldCanonContext } from "./world-canon-client";
import { useWorldPermission, useWorldEditorBootstrap, WorldCollaborationBar } from "./world-collaboration-client";
import { WorldPermissionContext } from "./world-permission-context";
import { WorldAccessPanel } from "./world-access-panel";
import { WorldSourceReleasePanel } from "./world-source-release-panel";
import {WorldGameplayWorkspace} from "./world-gameplay-workspace";
import {WorldSourceUpdates} from "./world-continuity-update-workspace";
import {RegionDefinitionsWorkspace} from "./region-definitions-workspace";
import { WorldContinuityPanel } from "./world-continuity-panel";
import { hasWorldScope, type WorldScope } from "./world-permissions";
import { ordinaryKnowledge } from "./knowledge-preview";
import { WorldTownWorkspace } from "./world-town-workspace";
import { PixelMapWorkspace } from "./pixel-map-workspace";
import { normalizeWorldsQuery } from "./atlas-availability";
import { LinkDirtyContext } from "./linking-panel";
import { SkyWorkspace } from "./sky-workspace";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Feather, Plus, X } from "lucide-react";
import { accuracyLabels, narrativeLabels, type EntryRecord, type EraRecord, type TagReference, type WorldBundle, type WorldRecord } from "./history";
import { SaveError, worldApi } from "./client-api";
import { WorldEditor, type EditorTarget } from "./world-editor";
import { HistoricalTimeline } from "./historical-timeline";
import styles from "./worlds.module.css";
import { formatEra, formatTime, type DatingSystem } from "./chronology";
import { CalendarWorkspace } from "./calendar-workspace";
import type { CalendarBundle } from "./calendar";
import { ChronologyWorkspace } from "./chronology-workspace";
import { CalendarSourceDetails } from "./calendar-source-details";
import { TimelineManager } from "./timeline-manager";
import { historyContextLabel } from "./branching-history";
import { CampaignAssociationsWorkspace } from "./campaign-associations-workspace";
import { PeoplesWorkspace } from "./peoples-workspace";
import { HistoricalEntityLinks } from "./historical-entity-links";
import { HistoryBrowser } from "./history-browser";
import { Field } from "./world-field";
import type { HistoryIndex } from "./history-index";
import { AuthoringContextSummary } from "./authoring-context-summary";
import { WorldCover } from "./world-registry";
import { WorldAtlasContextProvider, WorldAtlasDateSelection, WorldAtlasReturn } from "./world-atlas-context-client";
import { worldAtlasYear,worldContextUrl } from "./world-atlas-context";
import {WorldRecordMapLinks} from "./world-atlas-discovery-client";
import { requestNativeWorkspaceNavigation } from "./native-map-history-client";
type Selected = {kind:"era";record:EraRecord} | {kind:"entry";record:EntryRecord};
function HistoryDetails({ ordinary=false,timelineId,onLinked,selected, eras, displaySystem, review, canEdit, pending, error, onClose, onEdit, onLifecycle }: { ordinary?:boolean;timelineId:string;onLinked:()=>Promise<unknown>;selected: Selected; eras: EraRecord[]; displaySystem?:DatingSystem|null; review:boolean; canEdit: boolean; pending: boolean; error: string; onClose: () => void; onEdit: () => void; onLifecycle: () => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [confirm,setConfirm] = useState(false);
  const sourceSearch=useSearchParams();
  useEffect(() => {ref.current?.showModal();},[]);
  const entry = selected.kind === "entry" ? selected.record : null;
  const era = selected.kind === "era" ? selected.record : null;
  return <dialog ref={ref} className={styles.editor} aria-labelledby="history-detail-title" onCancel={(event) => {if(pending) event.preventDefault(); else onClose();}}><header className={styles.editorHeader}><div><p className={styles.eyebrow}>{era ? "Historical era" : "Historical entry"} {selected.record.archived && "· Archived"}</p><h2 id="history-detail-title">{era?.name ?? entry?.title}</h2></div><button className="st-button is-ghost" aria-label="Close historical details" disabled={pending} onClick={onClose}><X size={20}/></button></header><div className={styles.reader}><p>{historyContextLabel(selected.record.historyContext)}</p>{entry&&entry.eraIds.some(id=>!eras.some(era=>era.id===id))&&<p className={styles.caption}>Some source era relationships are outside this timeline. Those original associations remain retained; their eras are not automatically adopted here.</p>}{selected.record.historyContext?.coveredUntil!==null&&selected.record.historyContext?.mode==="partial"&&<p>Known only through Year {selected.record.historyContext.coveredUntil}; the original ending is retained in source review.</p>}<p className={styles.dateHeading}>{era ? formatEra(era,displaySystem) : entry!.time.kind==="undated"&&entry!.calendarSource?"Canonical World year unknown":formatTime(entry!.time,displaySystem)}</p>{entry && <div className={styles.chips}><span data-planned={entry.narrative === "planned"}>{narrativeLabels[entry.narrative]}</span><span>{accuracyLabels[entry.accuracy]}</span><span>{historyContextLabel(entry.historyContext)}</span>{eras.filter((item) => entry.eraIds.includes(item.id)).map((item) => <span key={item.id}>{item.name}{item.archived ? " · archived era" : ""}</span>)}</div>}<div className={styles.prose}>{era?.description || entry?.account || "No historical account has been written yet."}</div>{selected.record.sourceDating && <aside className={styles.authorNotes}><h3>Original dating context</h3><p>{selected.record.sourceDating.name} · revision {selected.record.sourceDating.revision}</p><p>{selected.record.sourceDating.origin}</p><p>{era ? formatEra(era,selected.record.sourceDating) : formatTime(entry!.time,selected.record.sourceDating)}</p></aside>}{entry?.calendarSource&&<CalendarSourceDetails source={entry.calendarSource} worldId={entry.worldId} timelineId={timelineId} review={review} ordinary={ordinary}/>} {entry&&<WorldRecordMapLinks subject={{kind:"history",id:entry.id,versionId:entry.historyContext?.versionId}}/>} {entry&&<HistoricalEntityLinks versionId={entry.historyContext?.versionId} ordinary={ordinary} worldId={entry.worldId} timelineId={timelineId} entryId={entry.id} revision={entry.revision} review={review} canEdit={canEdit&&!entry.archived} onChanged={onLinked}/>} {entry?.notes && <aside className={styles.authorNotes}><h3>Author notes</h3><p className={styles.prose}>{entry.notes}</p></aside>}</div>{error && <p role="alert" className={styles.feedback}>{error}</p>}{confirm && <div className={styles.feedback}><p>{selected.record.archived ? "Restore this account to active history?" : era ? "Archive this era? Its entries and associations will be kept." : "Archive this entry? Its historical account will be kept."}</p><div className={styles.actions}><button className="st-button is-secondary" disabled={pending} onClick={() => setConfirm(false)}>Cancel</button><button className="st-button" disabled={pending} onClick={onLifecycle}>{pending ? "Saving…" : selected.record.archived ? "Restore history" : "Archive history"}</button></div></div>}<footer className={styles.editorFooter}><WorldAtlasReturn worldId={selected.record.worldId} returnTo={sourceSearch.get("worldReturn")}/><span className={styles.muted}>Private world material</span><div className={styles.actions}>{canEdit && <><button className="st-button is-secondary" disabled={pending} onClick={() => setConfirm(true)}>{selected.record.archived ? "Restore" : "Archive"}</button>{!selected.record.archived && <button className="st-button" disabled={pending} onClick={onEdit}><Feather size={16}/>Edit {era ? "era" : "entry"}</button>}</>}<button className="st-button is-secondary" disabled={pending} onClick={onClose}>Close</button></div></footer></dialog>;
}
type WorkspaceTab="updates"|"gameplay"|"regions"|"towns"|"atlas"|"overview"|"history"|"chronology"|"calendars"|"timelines"|"campaigns"|"peoples"|"individuals"|"politics"|"organizations"|"cosmology"|"stories";
function OpeningPages({text}:{text:string}){
  const [expanded,setExpanded]=useState(false),long=text.length>700;
  return <><div id="world-opening-pages" className={styles.prose}>{long&&!expanded?`${text.slice(0,700).trimEnd()}…`:text||"What kind of world is this? Begin with the story a newcomer should hear."}</div>{long&&<button className="st-button is-ghost" aria-expanded={expanded} aria-controls="world-opening-pages" onClick={()=>setExpanded(value=>!value)}>{expanded?"Show less":"Read full introduction"}</button>}</>;
}
const workspaceSections:{tab:WorkspaceTab;label:string;scope:WorldScope}[]=[
 {tab:"overview",label:"Overview",scope:"overview"},{tab:"regions",label:"Regions",scope:"atlas"},{tab:"history",label:"History",scope:"history"},{tab:"chronology",label:"Chronology",scope:"timekeeping"},{tab:"calendars",label:"Calendars",scope:"timekeeping"},{tab:"timelines",label:"Timelines",scope:"history"},{tab:"peoples",label:"Peoples",scope:"peoples"},{tab:"individuals",label:"Individuals",scope:"individuals"},{tab:"politics",label:"Politics",scope:"politics"},{tab:"organizations",label:"Organizations",scope:"organizations"},{tab:"cosmology",label:"Cosmology",scope:"cosmology"},{tab:"stories",label:"Lore, Stories & Legends",scope:"stories"},{tab:"atlas",label:"Atlas",scope:"atlas"},{tab:"towns",label:"Towns",scope:"settlements"},{tab:"updates",label:"Source updates",scope:"campaigns"},{tab:"gameplay",label:"Gameplay",scope:"campaigns"},{tab:"campaigns",label:"Campaigns",scope:"campaigns"}
];
function requestedWorkspaceTab(value:string|null):WorkspaceTab|null{return value&&["updates","gameplay","regions","towns","atlas","overview","history","chronology","calendars","timelines","campaigns","peoples","individuals","politics","organizations","cosmology","stories"].includes(value)?value as WorkspaceTab:null;}
function bundleUrl(worldId:string,timelineId:string,review:boolean,ordinary:boolean){const query=new URLSearchParams({timeline:timelineId});if(review)query.set("review","1");if(ordinary)query.set("ordinary","1");return `/api/worlds/${worldId}?${query}`;}
export function WorldWorkspace({ initialBundle, worlds, tags, review:initialReview,initialOrdinary=false,initialCalendars }: { initialBundle:WorldBundle;initialCalendars?:CalendarBundle;worlds:(Pick<WorldRecord,"id"|"name"|"archived"|"continuity">&{shared?:boolean})[];tags:TagReference[];review:boolean;initialOrdinary?:boolean }) {
  const router = useRouter(),routeParams=useSearchParams();
  // A cancelled Back action can briefly leave Next's snapshot behind the
  // restored URL. Keep the view tied to the actual browser context.
  const searchParams=typeof window==="undefined"?routeParams:new URL(window.location.href).searchParams;
  const [loadedBundle,setLoadedBundle] = useState(()=>({bundle:initialBundle,api:bundleUrl(initialBundle.world.id,initialBundle.selectedTimeline.id,initialReview,initialOrdinary)}));
  const {bundle}=loadedBundle;
  const permission=useWorldPermission(initialBundle.world.id,initialBundle.permission);
  useWorldEditorBootstrap(initialBundle.world.id,initialBundle.permission);
  const allowed=(scope:WorldScope)=>!permission||hasWorldScope(permission,scope);
  const timekeepingAllowed=allowed("timekeeping"),[timekeepingMounted,setTimekeepingMounted]=useState(timekeepingAllowed);
  useEffect(()=>{if(timekeepingAllowed)queueMicrotask(()=>setTimekeepingMounted(true));},[timekeepingAllowed]);
  const mapAllowed=(["atlas","settlements","interiors","underground","craft"] as WorldScope[]).some(allowed);
  const tabAllowed=(value:WorkspaceTab)=>(value==="gameplay"||value==="updates")?!!permission?.continuity&&allowed("campaigns"):value==="atlas"?mapAllowed:allowed(workspaceSections.find(item=>item.tab===value)!.scope);
  const firstTab=workspaceSections.find(item=>tabAllowed(item.tab))?.tab??"overview";
  const [accessOpen,setAccessOpen]=useState(false),[editingGeneration,setEditingGeneration]=useState(0);
  const bundleRequests=useRef<{generation:number;controller:AbortController|null}>({generation:0,controller:null});
  const review=searchParams.get("review")==="1";
  const [workspaceTab,setTab] = useState<WorkspaceTab>(()=>requestedWorkspaceTab(searchParams.get("tab"))??(searchParams.has("timeline")&&allowed("history")?"history":firstTab));
  const [timelineNavigation,setTimelineNavigation]=useState(0);
  const tab=requestedWorkspaceTab(searchParams.get("tab"))??workspaceTab;
  const [historyDirty,setHistoryDirty]=useState(false);
  const [atlasDirty,setAtlasDirty]=useState(false);
  const [linkDirty,setLinkDirty]=useState(false);
  const [associationDirty,setAssociationDirty]=useState(false);
  const [peoplesDirty,setPeoplesDirty]=useState(false);
  const [associationVersion,setAssociationVersion]=useState(0);
  useEffect(()=>{
    if(!atlasDirty)return;
    const guard=(event:MouseEvent)=>{const target=event.target instanceof Element?event.target.closest("a[href]"):null;if(!target||target.getAttribute("href")?.startsWith("#")||event.ctrlKey||event.metaKey||event.shiftKey||target.getAttribute("target")==="_blank")return;if(!window.confirm("Leave this workspace with unsaved terrain or Town/Shop changes? Save your work first.")){event.preventDefault();event.stopPropagation();}};
    document.addEventListener("click",guard,true);return()=>document.removeEventListener("click",guard,true);
  },[atlasDirty]);
  const timeline=bundle.selectedTimeline;
  function changeTab(next:typeof tab){if(next===tab)return;if(tab==="atlas"){requestNativeWorkspaceNavigation(`Open ${next}`,()=>applyTab(next));return;}applyTab(next);}
  function applyTab(next:typeof tab){setAtlasDirty(false);if(linkDirty)return;if(peoplesDirty&&!window.confirm("Leave this record workspace and discard the unsaved draft?"))return;if(associationDirty&&!window.confirm("Leave Campaign Associations and discard the unsaved draft?"))return;setAssociationDirty(false);setPeoplesDirty(false);const tabUrl=new URL(window.location.href);tabUrl.search=normalizeWorldsQuery(tabUrl.searchParams).toString();tabUrl.searchParams.set("tab",next);tabUrl.searchParams.delete("entry");window.history.pushState(null,"",`${tabUrl.pathname}${tabUrl.search}`);setTab(next);}
  useEffect(()=>{const url=new URL(window.location.href),normalized=normalizeWorldsQuery(url.searchParams);if(normalized.toString()!==url.searchParams.toString()){url.search=normalized.toString();window.history.replaceState(null,"",`${url.pathname}${url.search}`);}},[routeParams]);
  const [editor,setEditor] = useState<EditorTarget|null>(null);
  const [editorGeneration,setEditorGeneration]=useState(0);
  const [manualSelected,setSelected] = useState<Selected|null>(null),[readKey,setReadKey]=useState("");
  const primaryTimeline=initialBundle.timelines.find(item=>item.primary)!.id;
  const requestedTimeline=searchParams.get("timeline")??searchParams.get("atlasTimeline")??primaryTimeline;
  const viewingYear=worldAtlasYear(searchParams);
  const worldContext={worldId:bundle.world.id,timelineId:requestedTimeline,year:viewingYear,review,ordinary:ordinaryKnowledge(searchParams)};
  const requestedEntry=searchParams.get("entry"),requestedHistoryVersion=searchParams.get("historyVersion");
  const ordinaryHistory=ordinaryKnowledge(searchParams);
  const requestedApi=bundleUrl(initialBundle.world.id,requestedTimeline,review,ordinaryHistory);
  const bundleReady=loadedBundle.api===requestedApi;
  const [ordinaryOverview,setOrdinaryOverview]=useState<{timelineId:string;entries:EntryRecord[]}|null>(null);
  const linkedEntry=ordinaryHistory||requestedHistoryVersion?null:bundle.entries.find(e=>e.id===requestedEntry),linkedEra=bundle.eras.find(e=>e.id===requestedEntry);
  const expectedReadKey=`${requestedApi}:${requestedEntry}:${requestedHistoryVersion??""}`;
  const selected:Selected|null=bundleReady&&tab==="history"?(manualSelected?.record.id===requestedEntry&&readKey===expectedReadKey?manualSelected:linkedEntry?{kind:"entry",record:linkedEntry}:linkedEra?{kind:"era",record:linkedEra}:null):null;
  const [pending,setPending] = useState(false);
  const [contextError,setContextError] = useState<{api:string;message:string}|null>(null);
  const setError=useCallback((message:string)=>setContextError(message?{api:requestedApi,message}:null),[requestedApi]);
  const error=contextError?.api===requestedApi?contextError.message:"";
  const [detailError,setDetailError] = useState("");
  const [notice,setNotice] = useState("");
  const [displaySystemId,setDisplaySystemId] = useState(initialBundle.defaultDatingSystemId);
  const displaySystem = bundle.datingSystems.find((system)=>system.id===displaySystemId) ?? null;
  const world = bundle.world;
  const canWrite=(scope:WorldScope)=>bundleReady&&allowed(scope)&&(permission?permission.canEdit:bundle.canManageTimelines)&&!review&&!ordinaryHistory&&!world.archived;
  const canEdit = canWrite(workspaceSections.find(item=>item.tab===tab)!.scope)&&!timeline.archived;
  const apiUrl = `/api/worlds/${world.id}`;
  const currentBundleUrl=useCallback(()=>{const params=new URL(window.location.href).searchParams;return bundleUrl(initialBundle.world.id,params.get("timeline")??primaryTimeline,params.get("review")==="1",ordinaryKnowledge(params));},[initialBundle.world.id,primaryTimeline]);
  const requestBundle=useCallback(async(api:string)=>{
    const tracker=bundleRequests.current;
    tracker.controller?.abort();
    const controller=new AbortController(),generation=++tracker.generation;
    tracker.controller=controller;
    try{
      const fresh=await worldApi<WorldBundle>(api,"GET",undefined,controller.signal);
      if(controller.signal.aborted||generation!==tracker.generation||api!==currentBundleUrl())throw new SaveError("The selected history view changed while loading. Reload the current view.",409);
      if(fresh.world.id!==initialBundle.world.id||fresh.selectedTimeline.id!==new URL(api,window.location.origin).searchParams.get("timeline"))throw new SaveError("The selected history could not be loaded. Reload this view.",409);
      if(api!==loadedBundle.api){setSelected(null);setEditor(null);}
      // The payload and the context that authorized it must become valid together.
      setLoadedBundle({bundle:fresh,api});
      return fresh;
    }finally{if(generation===tracker.generation)tracker.controller=null;}
  },[currentBundleUrl,initialBundle.world.id,loadedBundle.api]);
  async function reload() {return requestBundle(currentBundleUrl());}
  function retryBundle(){const api=currentBundleUrl();requestBundle(api).then(()=>{if(api===currentBundleUrl())setError("");}).catch(failure=>{if(api===currentBundleUrl())setError(failure.message);});}
  useEffect(()=>{const tracker=bundleRequests.current;return()=>{tracker.controller?.abort();tracker.generation++;};},[]);
  function selectTimeline(id:string,next:WorkspaceTab="history",savedAssociation=false){
    if(tab==="atlas"){requestNativeWorkspaceNavigation("Switch World Timeline",()=>applyTimeline(id,next,savedAssociation));return;}applyTimeline(id,next,savedAssociation);
  }
  function applyTimeline(id:string,next:WorkspaceTab,savedAssociation:boolean){
    if((historyDirty||linkDirty||associationDirty||peoplesDirty)&&!savedAssociation&&!window.confirm("Switch timelines and discard unsaved changes?"))return;
    setAtlasDirty(false);setHistoryDirty(false);setAssociationDirty(false);setPeoplesDirty(false);setSelected(null);setEditor(null);setError("");
    const url=new URL(window.location.href);url.searchParams.set("timeline",id);url.searchParams.set("atlasTimeline",id);for(const key of ["atlasState","atlasVersion","atlasConnectionSource","atlasConnection","atlasGeographyVersion","atlasEditing"])url.searchParams.delete(key);const locationId=url.searchParams.get("pixelMapLocation");if(locationId)url.searchParams.set("pixelMap",locationId);url.searchParams.delete("pixelMapLocation");url.searchParams.delete("pixelMapExact");url.searchParams.set("tab",next);url.search=normalizeWorldsQuery(url.searchParams).toString();window.history.pushState(null,"",`${url.pathname}${url.search}`);setTab(next);
    // A selection within the same tab must commit even when every draft flag
    // and the tab itself already have their requested values.
    setTimelineNavigation(value=>value+1);
  }
  useEffect(()=>{
    if(!historyDirty&&!linkDirty&&!associationDirty&&!peoplesDirty&&!atlasDirty)return;
    const previousUrl=window.location.href;
    const guard=(event:PopStateEvent)=>{if(!window.confirm("Leave this view and discard the unsaved draft?")){window.history.pushState(null,"",previousUrl);event.stopImmediatePropagation();}else{setEditor(null);setAtlasDirty(false);setHistoryDirty(false);setAssociationDirty(false);setPeoplesDirty(false);}};
    // Restore a cancelled navigation before Next publishes its new URL context.
    window.addEventListener("popstate",guard,true);return()=>window.removeEventListener("popstate",guard,true);
  },[historyDirty,linkDirty,associationDirty,peoplesDirty,atlasDirty]);
  useEffect(()=>{
    if(bundleReady)return;
    if((historyDirty||linkDirty)&&requestedTimeline!==timeline.id&&!window.confirm("Leave this timeline and discard the unsaved draft?")){const url=new URL(window.location.href);url.searchParams.set("timeline",timeline.id);window.history.replaceState(null,"",`${url.pathname}${url.search}`);return;}
    let alive=true;const tracker=bundleRequests.current;
    const request=requestBundle(requestedApi),generation=tracker.generation;
    request.then(()=>{if(alive&&generation===tracker.generation&&requestedApi===currentBundleUrl()){setSelected(null);setEditor(null);setHistoryDirty(false);setError("");}}).catch(failure=>{if(alive&&generation===tracker.generation&&requestedApi===currentBundleUrl())setError(failure.message);});
    return()=>{alive=false;if(generation===tracker.generation){tracker.controller?.abort();tracker.generation++;}};
  },[bundleReady,requestedTimeline,timeline.id,requestedApi,requestBundle,currentBundleUrl,historyDirty,linkDirty,setError,timelineNavigation]);
  function selectEntry(record:EntryRecord) {selectEntryId(record.id);}
  function selectEntryId(id:string) {const url=new URL(window.location.href);url.searchParams.set("tab","history");url.searchParams.set("entry",id);url.searchParams.delete("historyVersion");window.history.pushState(null,"",url.pathname+url.search);setTab("history");}
  useEffect(()=>{if(!bundleReady||!requestedEntry||tab!=="history")return;const era=bundle.eras.find(e=>e.id===requestedEntry);if(era)return;let alive=true;const controller=new AbortController(),q=new URLSearchParams({timeline:timeline.id,record:requestedEntry});if(review)q.set("review","1");if(ordinaryHistory)q.set("ordinary","1");if(requestedHistoryVersion)q.set("version",requestedHistoryVersion);worldApi<EntryRecord>(`${apiUrl}/history?${q}`,"GET",undefined,controller.signal).then(record=>{if(alive&&requestedApi===currentBundleUrl()&&new URL(window.location.href).searchParams.get("entry")===requestedEntry){setSelected({kind:"entry",record});setReadKey(`${requestedApi}:${requestedEntry}:${requestedHistoryVersion??""}`);}}).catch(failure=>{if(alive&&requestedApi===currentBundleUrl())setError(failure.message);});return()=>{alive=false;controller.abort();};},[apiUrl,requestedEntry,requestedHistoryVersion,bundleReady,requestedApi,currentBundleUrl,timeline.id,ordinaryHistory,review,tab,bundle.eras,setError]);

  useEffect(()=>{if(!bundleReady||!ordinaryHistory)return;let alive=true;const q=new URLSearchParams({timeline:timeline.id,ordinary:"1"});if(review)q.set("review","1");worldApi<HistoryIndex>(`${apiUrl}/history?${q}`).then(result=>{if(alive&&requestedApi===currentBundleUrl())setOrdinaryOverview({timelineId:timeline.id,entries:result.entries});}).catch(failure=>{if(alive&&requestedApi===currentBundleUrl())setError(failure.message);});return()=>{alive=false;};},[apiUrl,bundleReady,requestedApi,currentBundleUrl,timeline.id,ordinaryHistory,review,world.updatedAt,setError]);

  function selectEra(record:EraRecord) {setDetailError("");const url=new URL(window.location.href);url.searchParams.set("tab","history");url.searchParams.set("entry",record.id);window.history.pushState(null,"",url.pathname+url.search);setSelected({kind:"era",record});}
  const archived=searchParams.get("archived")==="1",eras=bundle.eras.filter(e=>e.archived===archived);
  const activeEntries = (ordinaryHistory?(ordinaryOverview?.timelineId===timeline.id?ordinaryOverview.entries:[]):bundle.entries).filter((entry) => !entry.archived);
  const activeEras = bundle.eras.filter((era) => !era.archived);
  function guardCollaboration(label:string,run:()=>void){
    if(historyDirty||linkDirty||peoplesDirty||associationDirty){if(!window.confirm(`${label}? There is unfinished World record work. Its open draft stays here, but saving requires editing control and a current source revision.`))return;}
    if(atlasDirty&&!window.confirm(`${label}? The unfinished map operation stays on this device at its original revision. Changing control does not save or discard it. A save or exact retry must still pass the server's current permissions and revision checks.`))return;
    if(!atlasDirty&&/Reclaim|Hand off|Revoke/.test(label)&&!window.confirm(`${label}? Accepted revisions and device recovery records are kept.`))return;
    run();
  }
  async function loadLatestForEditing(){
    const sources=new CustomEvent<{worldId:string;reads:Promise<void>[]}>("atlas:read-editor-source",{detail:{worldId:world.id,reads:[]}});window.dispatchEvent(sources);await Promise.all(sources.detail.reads);
    // The final authenticated World read verifies this exact fence after the
    // potentially slow map reads, before editing is enabled.
    await reload();
    if(atlasDirty)setNotice("Latest saved World and map sources loaded. Your unfinished map work keeps its original revision. Saving or retrying still checks that source; newer accepted work cannot be overwritten.");
    else setEditingGeneration(value=>value+1);
  }
  return <WorldPermissionContext.Provider value={permission?{worldId:world.id,permission}:null}><WorldAtlasContextProvider value={worldContext}><LinkDirtyContext.Provider value={setLinkDirty}><main className={styles.page}><div className={styles.content}>
    <div><div className={styles.workspaceBar}><Link href={`/worlds${review ? "?scope=review" : ""}`}><ArrowLeft size={16}/>World registry</Link><label className={styles.switcher}><span>Switch world</span><select className="st-control" aria-label="Switch world" value={world.id} onChange={(event) => {if(atlasDirty&&!window.confirm("Switch Worlds with unsaved terrain or Town/Shop changes? Save your work first."))return;if(peoplesDirty&&!window.confirm("Switch Worlds and discard the unsaved record draft?"))return;if(associationDirty&&!window.confirm("Switch Worlds and discard the unsaved association draft?"))return;const query=new URLSearchParams();if(review)query.set("review","1");if(ordinaryHistory)query.set("knowledge","ordinary");router.push(`/worlds/${event.target.value}${query.size?`?${query}`:""}`);}}>{worlds.map((item) => <option value={item.id} key={item.id}>{item.continuity?`${item.continuity.campaignName} | Campaign World: ${item.name}`:item.id===world.id&&permission?.continuity?`Campaign World: ${item.name}`:item.shared?`Shared World: ${item.name}`:`Original World: ${item.name}`}{item.archived ? " (archived)" : ""}</option>)}</select></label></div>
    {(review || world.archived) && <p className={styles.reviewBanner}>{review ? `Administrator review · Read-only · Owner: ${world.ownerName}` : "This world is archived. Its history is preserved. Restore it from the registry to continue writing."}</p>}
    <header className={styles.worldHero}><WorldCover world={world} large/><div className={styles.worldIdentity}><p className={styles.eyebrow}>A private world of Serrian Tide</p><h1>{world.name}</h1><p className={styles.lead}>{world.description || "A world taking shape, one story at a time."}</p><div className={styles.chips}>{tags.filter((tag) => world.tagIds.includes(tag.id)).map((tag) => <span key={tag.id}>{tag.name}</span>)}</div>{bundleReady&&!ordinaryHistory&&<div className={styles.worldStats}><span><strong>{world.eraCount}</strong> historical eras</span><span><strong>{world.entryCount}</strong> entries</span></div>}{canWrite("overview") && <button className="st-button is-secondary" onClick={() => setEditor({kind:"world",record:world,section:"identity"})}>Edit identity</button>}</div></header>
    {permission?.continuity&&<WorldContinuityPanel key={world.id} worldId={world.id} review={review}/>}
    {permission&&!permission.continuity&&<p className={styles.reviewBanner}>Original World | Owner: {world.ownerName}. This workspace contains the original source definitions.</p>}
    {permission&&!permission.continuity&&<WorldCanonContext worldId={world.id} name={world.name} permission={permission}/>}
    <SourceRightsPanel key={`${world.id}:${review}`} worldId={world.id} review={review}/>
    {permission&&!review&&<WorldCollaborationBar worldId={world.id} permission={permission} readOnly={ordinaryHistory||world.archived||permission.canon} onManage={()=>setAccessOpen(true)} onLatest={loadLatestForEditing} onGuard={guardCollaboration}/>}
    {review&&<button className="st-button is-secondary" onClick={()=>setAccessOpen(true)}>Inspect World access and record review</button>}
    <nav className={styles.workspaceTabs} aria-label="World workspace">{workspaceSections.filter(item=>tabAllowed(item.tab)).map(item=><button key={item.tab} aria-current={tab===item.tab?"page":undefined} className={tab===item.tab?styles.activeTab:""} onClick={()=>changeTab(item.tab)}>{item.label}{item.tab==="history"&&bundleReady&&!ordinaryHistory&&<span>{world.entryCount}</span>}</button>)}</nav>
    {!tabAllowed(tab)&&<p role="alert" className={styles.feedback}>This section is outside your current World permission. New reads and saves are blocked. Any open draft is retained on this tab; choose a permitted section or ask the owner to restore access.</p>}
    {allowed("history")&&<section className={styles.timelineSelection} aria-label="Selected historical timeline"><Field label="Selected timeline" help="Choose the version of this World history you are reading. An alternate timeline can retain an earlier source account or develop a different one; switching does not merge its events into primary History."><select value={requestedTimeline} onChange={event=>selectTimeline(event.target.value,tab)}>{bundle.timelines.map(item=><option key={item.id} value={item.id}>{item.name}{item.primary?" (primary)":""}{item.archived?" (archived)":""}</option>)}</select></Field><p>{bundleReady&&(timeline.primary?"Primary History":`Alternate history · start of canonical Year ${timeline.divergenceYear} · parent: ${bundle.timelines.find(item=>item.id===timeline.parentId)?.name}`)}{bundleReady&&timeline.archived?" · Archived; history is read-only":""}</p></section>}
    <WorldAtlasReturn worldId={world.id} returnTo={searchParams.get("worldReturn")}/><WorldAtlasDateSelection context={worldContext} onChoose={year=>{const run=()=>{if(historyDirty||linkDirty||associationDirty||peoplesDirty){setNotice("Save or close the unfinished World record before changing its viewing context. You can browse related maps in a separate tab.");return;}const url=new URL(window.location.href);if(year===undefined)url.searchParams.delete("atlasYear");else url.searchParams.set("atlasYear",String(year));url.searchParams.set("timeline",timeline.id);url.searchParams.set("atlasTimeline",timeline.id);for(const key of ["atlasState","atlasVersion","atlasConnectionSource","atlasConnection","atlasGeographyVersion","atlasEditing"])url.searchParams.delete(key);window.history.pushState(null,"",url.pathname+url.search);window.dispatchEvent(new Event("atlas:navigate"));};if(tab==="atlas")requestNativeWorkspaceNavigation("Change World Viewing Year",run);else run();}}/>
    </div>
    {!bundleReady&&<p role="status" className={styles.feedback}>Loading the selected history view...</p>}
    {error&&!bundleReady&&<div className={styles.feedback} role="alert"><p>{error}</p><button className="st-button is-secondary" onClick={retryBundle}>Reload saved history</button></div>}
    <div hidden={!tabAllowed(tab)}>{bundleReady&&<>
    {tab==="updates"&&(permission?.role==="owner"&&!review&&!ordinaryHistory?<WorldSourceUpdates key={world.id} worldId={world.id} canEdit={canWrite("campaigns")} onDirty={setPeoplesDirty}/>:<p>Selective source importing requires the Campaign owner. Acquired content remains retained.</p>)}
    {tab==="gameplay"&&(permission?.role==="owner"&&!review&&!ordinaryHistory?<WorldGameplayWorkspace key={world.id} worldId={world.id} canEdit={canWrite("campaigns")} onDirty={setPeoplesDirty}/>:<p>Gameplay materialization requires the Campaign owner. Existing gameplay remains in its authorized Heavens and Convergence views.</p>)}
    {tab==="regions"&&<RegionDefinitionsWorkspace key={world.id} worldId={world.id} canEdit={canWrite("atlas")} review={review} ordinary={ordinaryHistory} onDirty={setPeoplesDirty}/>}
    {tab === "timelines" && requestedTimeline===timeline.id && <TimelineManager key={timeline.id} bundle={bundle} canManage={canWrite("history")} onSelect={selectTimeline} onReload={reload} onDirty={setHistoryDirty} onInterpret={item=>{const record=item.entity==="entry"?bundle.entries.find(entry=>entry.id===item.record.id):bundle.eras.find(era=>era.id===item.record.id);if(record)setEditor(item.entity==="entry"?{kind:"entry",record:record as EntryRecord}:{kind:"era",record:record as EraRecord});}}/>}
    {!review&&allowed("campaigns")&&tab!=="overview"&&<AuthoringContextSummary worldId={world.id} timelineName={timeline.name} displaySystem={displaySystem} version={associationVersion}/>}
    {(tab === "peoples"||tab === "individuals"||tab === "politics"||tab === "organizations"||tab === "cosmology"||tab === "stories") && <>{tab==="cosmology"&&<SkyWorkspace key={`${world.id}:${timeline.id}:${review}:${searchParams.get("knowledge")}`} worldId={world.id} timelineId={timeline.id} review={review}/>}<PeoplesWorkspace stories={tab === "stories"} cosmology={tab === "cosmology"} organizations={tab === "organizations"} politics={tab === "politics"} individuals={tab === "individuals"} key={`${timeline.id}:${tab}:${review}:${ordinaryHistory}`} worldId={world.id} timelineId={timeline.id} timelineName={timeline.name} review={review} canEdit={canEdit&&!timeline.archived} datingSystems={bundle.datingSystems} displaySystem={displaySystem} onDirty={setPeoplesDirty} onHistoryChanged={reload}/></>}
    {tab === "campaigns" && <label className={styles.displayConvention}>View association years using<select aria-label="View association years using" className="st-control" value={displaySystemId ?? ""} onChange={event=>setDisplaySystemId(event.target.value||null)}><option value="">Canonical world years</option>{bundle.datingSystems.map(system=><option value={system.id} key={system.id}>{system.name}</option>)}</select></label>}
    {tab === "history" && <div className={styles.displayConvention}><Field label="View years using" help="Choose how to name the same historical years. Year 300 After Founding and Year 750 of the Empire can refer to the same point in History. This changes displayed labels, leaving dates, source versions and event positions in place."><select value={displaySystemId ?? ""} onChange={(event)=>setDisplaySystemId(event.target.value || null)}><option value="">Canonical world years</option>{bundle.datingSystems.map((system)=><option value={system.id} key={system.id}>{system.name}{system.archived ? " (archived context)" : ""}</option>)}</select></Field><span className={styles.muted}>Changes labels only. Historical positions stay fixed.</span></div>}
    {tab === "campaigns" && <CampaignAssociationsWorkspace worldId={world.id} timelineId={timeline.id} worldArchived={world.archived} review={review} displaySystem={displaySystem} onDirty={setAssociationDirty} onSelectTimeline={id=>selectTimeline(id,"campaigns",true)} onSaved={()=>setAssociationVersion(value=>value+1)}/> }
    {(timekeepingAllowed||timekeepingMounted)&&requestedTimeline===timeline.id && <div hidden={tab !== "calendars"}><CalendarWorkspace initialBundle={initialBundle.world.id===world.id&&initialBundle.selectedTimeline.id===timeline.id&&initialReview===review&&initialOrdinary===ordinaryHistory?initialCalendars:undefined} active={tab === "calendars"&&timekeepingAllowed} key={`${world.id}:${timeline.id}:${review}:${ordinaryHistory}`} timelineId={timeline.id} refresh={world.updatedAt} primaryHistory={timeline.primary} worldId={world.id} review={review} onWorldChange={reload} entries={bundle.entries} onReadEntry={selectEntryId}/></div>}
    {(timekeepingAllowed||timekeepingMounted)&&<div hidden={tab !== "chronology"}><ChronologyWorkspace bundle={bundle} canEdit={canWrite("timekeeping")} reload={reload} onDefaultChanged={setDisplaySystemId}/></div>}
    {error && <div className={styles.feedback} role="alert"><p>{error}</p><button className="st-button is-secondary" onClick={retryBundle}>Reload saved history</button></div>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    <div hidden={tab !== "overview"}>
      <div className={`${styles.overviewGrid} ${styles.openingPages}`} data-overview-section="opening">
        <section className={styles.story} aria-labelledby="opening-title"><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>The opening pages</p><h2 id="opening-title">Introduction</h2></div>{canWrite("overview")&&<button className="st-button is-ghost" onClick={()=>setEditor({kind:"world",record:world,section:"introduction"})}><Feather size={16}/>Edit introduction</button>}</div><OpeningPages key={world.id} text={world.introduction}/><a className="st-button is-secondary" target="_blank" rel="noopener" href={worldContextUrl(worldContext,{tab:"atlas"})}>Open Atlas in this World context</a></section>
        <aside className={styles.recent} aria-labelledby="recent-title"><p className={styles.eyebrow}>Fresh from the archive</p><h2 id="recent-title">Recently written</h2>{[...activeEntries].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,3).map(entry=><button key={entry.id} className={styles.readingLink} onClick={()=>selectEntry(entry)}><span>{entry.title}</span><small>{formatTime(entry.time,displaySystem)}{entry.narrative==="planned"?" · Planned":""}</small></button>)}{!activeEntries.length&&<p className={styles.muted}>Your recent historical entries will appear here.</p>}{canWrite("history")&&<button className="st-button is-ghost" onClick={()=>setEditor({kind:"entry"})}><Plus size={16}/>Write an entry</button>}</aside>
      </div>
      <div className={styles.overviewHistory} data-overview-section="history">
        <div className={styles.overviewContextBar}><details className={styles.overviewDisclosure}><summary>Viewing {timeline.name}{timeline.primary?"":" · Alternate history"}{timeline.archived?" · Archived":""}</summary><Field label="Selected timeline" help="Choose the version of this World history to read. Switching keeps each timeline's original accounts separate."><select value={requestedTimeline} onChange={event=>selectTimeline(event.target.value,"overview")}>{bundle.timelines.map(item=><option key={item.id} value={item.id}>{item.name}{item.primary?" (primary)":""}{item.archived?" (archived)":""}</option>)}</select></Field>{!timeline.primary&&<p className={styles.caption}>Alternate history begins at canonical Year {timeline.divergenceYear}. Parent: {bundle.timelines.find(item=>item.id===timeline.parentId)?.name}.</p>}<Field label="View years using" help="Change how historical years are named. Original dates and positions stay fixed."><select value={displaySystemId??""} onChange={event=>setDisplaySystemId(event.target.value||null)}><option value="">Canonical world years</option>{bundle.datingSystems.map(system=><option key={system.id} value={system.id}>{system.name}{system.archived?" (archived context)":""}</option>)}</select></Field></details><button className="st-button is-ghost" onClick={()=>changeTab("history")}><BookOpen size={17}/>Explore History</button></div>
        <HistoricalTimeline key={`${timeline.id}:${ordinaryHistory}`} displaySystem={displaySystem} compact eras={activeEras} entries={activeEntries.filter(entry=>entry.prominence!=="index-only")} onEntry={selectEntry} onEra={selectEra}/>
      </div>
      <div className={styles.overviewBackground} data-overview-section="background">
        <details className={styles.overviewDisclosure}><summary>World details</summary><p className={styles.prose}>{world.description||"No description has been written yet."}</p><div className={styles.chips}>{tags.filter(tag=>world.tagIds.includes(tag.id)).map(tag=><span key={tag.id}>{tag.name}</span>)}</div>{!ordinaryHistory&&<p className={styles.muted}>{world.eraCount} historical eras · {world.entryCount} entries</p>}{canWrite("overview")&&<button className="st-button is-secondary" onClick={()=>setEditor({kind:"world",record:world,section:"identity"})}>Edit identity</button>}</details>
        <details className={styles.overviewDisclosure}><summary>Historical overview</summary>{!timeline.primary&&<p className={styles.caption}>Shared World narrative. This prose is not an account of the selected alternate history; its distinct records appear in History.</p>}<div className={styles.prose}>{world.historicalOverview||"Draw together the ages and events that shaped this World. The detailed record lives in History."}</div>{canWrite("overview")&&timeline.primary&&<button className="st-button is-secondary" onClick={()=>setEditor({kind:"world",record:world,section:"history"})}>Edit historical overview</button>}</details>
      </div>
    </div>
    <div hidden={tab !== "history"}>
      <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>The historical record</p><h2>Ages & turning points</h2><p className={styles.muted}>What happened in the World, when it happened, and how people remember or dispute it. Eras describe stretches of history; entries keep individual events and their accounts.</p></div>{canEdit && <div className={styles.actions}><button className="st-button is-secondary" onClick={() => setEditor({kind:"era"})}><Plus size={16}/>New era</button><button className="st-button" onClick={() => setEditor({kind:"entry"})}><Plus size={16}/>New entry</button></div>}</div>
      <HistoryBrowser worldId={world.id} timelineId={timeline.id} eras={bundle.eras} displaySystem={displaySystem} review={review} refresh={world.updatedAt} onEntry={selectEntry} onEra={selectEra}/>
      <details className={styles.eraCollection} open><summary>Historical eras <span>{eras.length}</span></summary><div className={styles.eraGrid}>{eras.map((era) => <button key={era.id} className={styles.eraCard} data-tone={era.tone} onClick={() => selectEra(era)}><span>{era.name}</span><small>{formatEra(era,displaySystem)}</small><p>{era.description || "An age waiting to be described."}</p></button>)}</div>{!eras.length && <p className={styles.muted}>{archived ? "No archived eras." : "Create the ages that give your world its historical shape. Their dates can overlap or remain unknown."}</p>}</details>
    </div>
    {selected && <HistoryDetails key={`${selected.kind}:${selected.record.id}:${selected.record.revision}`} ordinary={ordinaryHistory} timelineId={timeline.id} onLinked={async()=>{const fresh=await reload();const updated=fresh.entries.find(e=>e.id===selected.record.id);if(updated)setSelected({kind:"entry",record:updated});}} selected={selected} eras={bundle.eras} displaySystem={displaySystem} review={review} canEdit={canEdit&&!ordinaryHistory&&!requestedHistoryVersion} pending={pending} error={detailError} onClose={() => {setSelected(null);const url=new URL(window.location.href);url.searchParams.delete("entry");window.history.replaceState(null,"",url.pathname+url.search);}} onEdit={() => {setEditor(selected);setSelected(null);const url=new URL(window.location.href);url.searchParams.delete("entry");window.history.replaceState(null,"",url.pathname+url.search);}} onLifecycle={async () => {setPending(true);setDetailError("");try{await worldApi(`${apiUrl}/history`,"POST",{timelineId:timeline.id,entity:selected.kind,id:selected.record.id,revision:selected.record.revision,action:selected.record.archived ? "restore" : "archive"});setSelected(null);const url=new URL(window.location.href);url.searchParams.delete("entry");window.history.replaceState(null,"",url.pathname+url.search);setNotice("Historical record saved. Its account and associations are preserved.");try{await reload();}catch(failure){setError(failure instanceof Error ? `Saved successfully. ${failure.message}` : "Saved; reload history to see the change.");}}catch(failure){setDetailError(failure instanceof Error ? failure.message : "The change failed.");}finally{setPending(false);}}}/>}
    </>}
    {tab === "towns" && bundleReady && <WorldTownWorkspace context={worldContext} key={`${world.id}:${review}:${ordinaryHistory}:${editingGeneration}`} worldId={world.id} review={review} ordinary={ordinaryHistory} canEdit={canWrite("settlements")}  onDirty={setPeoplesDirty}/>}
    {tab === "atlas" && bundleReady && permission && <PixelMapWorkspace key={`${world.id}:${permission.actorId}:${review}:${ordinaryHistory||!permission.protectedContent}:${permission.grantRevision??0}:${timeline.id}`} worldId={world.id} worldName={world.name} timeline={timeline} historyOptions={[...activeEras.map(era=>({id:era.id,kind:"era" as const,label:`${era.name} ? ${formatEra(era,displaySystem)}`})),...activeEntries.map(entry=>({id:entry.id,kind:"entry" as const,label:`${entry.title} ? ${formatTime(entry.time,displaySystem)}`}))]} contextLabel={world.continuity ? `${world.continuity.campaignName} · Independent Campaign World · Current maps` : "Original World · Current maps"} actorId={permission.actorId!} canEdit={canWrite("atlas") && permission.protectedContent} review={review} ordinary={ordinaryHistory||!permission.protectedContent} onDirty={setAtlasDirty}/>}
    {editor && <WorldEditor active={canWrite(editor.kind==="world"?"overview":"history")} key={`${editorGeneration}:${editor.kind}:${editor.record?.id ?? "new"}:${editor.record?.revision ?? 0}:${editor.kind === "world" ? editor.section : ""}`} target={editor} worldId={world.id} tags={tags} eras={bundle.eras} datingSystems={bundle.datingSystems} displaySystem={displaySystem} onClose={() => setEditor(null)} timelineName={timeline.name} onDirty={setHistoryDirty} onReload={editor.record ? async () => {const fresh = await reload();if(editor.kind === "world") setEditor({...editor,record:fresh.world});else if(editor.kind === "era"){const record = fresh.eras.find((era) => era.id === editor.record!.id);if(!record)throw new SaveError("This era is unavailable. Your draft is retained.",404);setEditor({kind:"era",record});}else{const record = fresh.entries.find((entry) => entry.id === editor.record!.id);if(!record)throw new SaveError("This entry is unavailable. Your draft is retained.",404);setEditor({kind:"entry",record});}setEditorGeneration(value=>value+1);} : undefined} onSave={async (draft) => {if(editor.kind === "world") await worldApi(apiUrl,"PATCH",{action:"save",revision:editor.record!.revision,draft});else await worldApi(`${apiUrl}/history`,"POST",{timelineId:timeline.id,entity:editor.kind,id:editor.record?.id,revision:editor.record?.revision,action:"save",draft});setEditor(null);setNotice("Saved to your private world.");try{await reload();}catch(failure){setError(failure instanceof Error ? `Saved successfully. ${failure.message}` : "Saved; reload history to see the change.");}}}/>}
    </div>
    {!review&&tab==="overview"&&permission?.canon&&permission.canCreateWorld&&permission.role!=="owner"&&<WorldSourceReleasePanel worldId={world.id} systemCanon/>}
    {accessOpen&&<WorldAccessPanel worldId={world.id} review={review} onClose={()=>setAccessOpen(false)} onGuard={guardCollaboration}/>}
  </div></main></LinkDirtyContext.Provider></WorldAtlasContextProvider></WorldPermissionContext.Provider>;
}
