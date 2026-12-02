"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CardPanel } from "@/components/cards";
import { worldAccountApi } from "./client-api";
import { continuityClassifications, continuityConfigSchema, continuityInitializeSchema, type ContinuityPreview, type ContinuityResult, type SourceReleaseChoice } from "./world-continuity";
import { useCanonPacket } from "./world-canon-packet";

type Source = { id: string; name: string; ownerName: string; owned: boolean; primaryTimelineId: string; primaryTimelineName: string };
type Choices = { ready:boolean; releases: SourceReleaseChoice[]; hasMore: boolean; sources: Source[]; sourcesHaveMore: boolean };
export function CampaignWorldInitializer({ actorId, campaignId, onReady, onInitialized, adoptContextId, initialWorldId, initialTimelineId }: { actorId:string; campaignId: number | null; onReady?: (value: boolean) => void; onInitialized?: () => void; adoptContextId?: string; initialWorldId?: string; initialTimelineId?: string }) {
  const api=useCallback(<T,>(url:string,method="GET",body?:unknown)=>worldAccountApi<T>(actorId,url,method,body),[actorId]);
  const [choices, setChoices] = useState<Choices>(), [error, setError] = useState(""), [busy, setBusy] = useState(false), [search, setSearch] = useState(""), [offset, setOffset] = useState(0);
  const [worldId, setWorldId] = useState(initialWorldId ?? ""), [timelineId, setTimelineId] = useState(initialTimelineId ?? ""), [releaseId, setReleaseId] = useState("");
  const [timelines, setTimelines] = useState<{ id: string; name: string }[]>([]), [name, setName] = useState(""), [description, setDescription] = useState("");
  const [classification, setClassification] = useState<keyof typeof continuityClassifications>("primary"), [year, setYear] = useState(""), [divergenceYear, setDivergenceYear] = useState(""), [divergenceEvent, setDivergenceEvent] = useState("");
  const [protectedContent, setProtected] = useState(false), [home, setHome] = useState(true), [confirmed, setConfirmed] = useState(false), [preview, setPreview] = useState<ContinuityPreview>(), [created, setCreated] = useState<ContinuityResult>();
  const packet = useCanonPacket(`st:world-continuity-init:v1:${campaignId ?? "new"}:${adoptContextId ?? "new"}`, continuityInitializeSchema, "continuity initialization",actorId);
  const load = useCallback(async (query: string, page: number) => { const data = await api<Choices>(`/api/worlds/source-releases?search=${encodeURIComponent(query)}&offset=${page}`); setChoices(data); setOffset(page); }, [api]);
  useEffect(() => { let live = true; void api<Choices>("/api/worlds/source-releases").then(value => { if (live) setChoices(value); }).catch(e => { if (live) setError(e.message); }); return () => { live = false; }; }, [api]);
  const selectedSource = choices?.sources.find(s => s.id === worldId), selectedRelease = choices?.releases.find(r => r.id === releaseId);
  const options = [...new Map([...(choices?.sources ?? []).map(s => [s.id, { id: s.id, name: s.name, owner: s.ownerName }] as const), ...(choices?.releases ?? []).map(r => [r.worldId, { id: r.worldId, name: r.name, owner: r.ownerName }] as const)].map(v => v)).values()];
  const ready = !worldId || !!preview && !preview.blocked && confirmed;
  useEffect(() => { onReady?.(ready); }, [onReady, ready]);
  useEffect(() => {
    if (!selectedSource) return;
    let live = true;
    void api<{ timelines: { id: string; name: string }[] }>(`/api/worlds/source-releases?worldId=${selectedSource.id}&timelines=1`).then(data => { if (live) setTimelines(data.timelines); }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [selectedSource,api]);
  function invalidate() { setPreview(undefined); setConfirmed(false); setError(""); }
  function chooseWorld(id: string) {
    invalidate(); setWorldId(id); setReleaseId(""); setProtected(false); setCreated(undefined); setTimelines([]);
    const source = choices?.sources.find(s => s.id === id), release = choices?.releases.find(r => r.worldId === id&&r.primary)??choices?.releases.find(r => r.worldId === id);
    setTimelineId(source?.primaryTimelineId ?? release?.timelineId ?? ""); setName(source?.name ?? release?.name ?? "");
    if (!source && release) { setReleaseId(release.id); setTimelines([...new Map(choices!.releases.filter(r => r.worldId === id).map(r => [r.timelineId, { id: r.timelineId, name: r.timelineName }])).values()]); }
  }
  async function capture() {
    if (!selectedSource) return; setBusy(true); setError("");
    try {
      const result = await api<{ id: string }>("/api/worlds/source-releases", "POST", { requestId: crypto.randomUUID(), worldId, timelineId, scope: protectedContent && selectedSource.owned ? "protected" : "ordinary", published: !selectedSource.owned, confirm: true });
      await load(search, offset); setReleaseId(result.id); invalidate();
    } catch (e) { setError(e instanceof Error ? e.message : "The baseline was not prepared. Existing work is retained."); } finally { setBusy(false); }
  }
  async function review() {
    setBusy(true); setError(""); setConfirmed(false);
    try { const config = continuityConfigSchema.parse({ worldId, timelineId, releaseId, name, description, classification, startingYear: year.trim() ? Number(year) : null, divergenceYear: divergenceYear.trim() ? Number(divergenceYear) : null, divergenceEvent, home, ...(adoptContextId ? { adoptContextId } : {}) }); setPreview(await api<ContinuityPreview>("/api/worlds/continuities", "POST", { action: "preview", campaignId, config })); }
    catch (e) { setError(e instanceof Error ? e.message : "The inheritance preview could not be prepared."); } finally { setBusy(false); }
  }
  async function initialize() {
    if (campaignId === null || !preview && !packet.original.current) return; setBusy(true); setError("");
    try {
      const command = packet.retain(packet.original.current ?? { requestId: preview!.id, previewId: preview!.id, campaignId, confirm: true as const });
      const result = await api<ContinuityResult>("/api/worlds/continuities", "POST", { action: "initialize", ...command }); setCreated(result); packet.accepted(); onInitialized?.();
    } catch (e) { setError(e instanceof Error ? e.message : "Initialization could not be confirmed. Its exact request remains retained."); } finally { setBusy(false); }
  }
  const locked = busy || !!packet.recovered || packet.unreadable;
  return <CardPanel aria-label="Independent Campaign World" className="space-y-4">
    <h3 className="text-xl">{adoptContextId ? "Initialize retained World association" : "Independent Campaign World"}</h3>
    <p>A World is optional. Every linked World becomes an independent Campaign continuity, including Primary Timeline. Author it in Worlds; gameplay remains in Convergence. Original and other Campaign content stay separate.</p>
    <p>Viewing or editing someone else&apos;s World does not grant Campaign usage. Private source drafts and independently restricted dependencies remain withheld.</p>
    {choices&&!choices.ready&&<p>Independent Campaign Worlds are awaiting a required server update. Existing mapless Campaign creation remains available.</p>}{error && <p role="alert">{error}</p>}{created && <p role="status">Independent continuity ready. <Link href={`/worlds/${created.worldId}`}>Open Campaign World</Link>{!adoptContextId&&<button type="button" className="st-button is-secondary" onClick={()=>chooseWorld("")}>Add another World context</button>}</p>}
    {campaignId === null && <input type="hidden" name="worldContinuity" value={preview && confirmed && !preview.blocked ? JSON.stringify({ previewId: preview.id, requestId: preview.id, confirm: true }) : ""} />}
    <fieldset disabled={locked || !!created} className="space-y-3">
      <legend>Authorized source and starting context</legend>
      <div className="flex flex-wrap gap-3"><label>Find an eligible World<input className="st-control" maxLength={160} value={search} onChange={e => setSearch(e.target.value)} /></label><button type="button" className="st-button is-secondary" onClick={() => void load(search, 0).catch(e => setError(e.message))}>Search sources</button></div>
      <label className="block">Source World<select aria-label="Source World" className="st-control" value={worldId} disabled={!!adoptContextId} onChange={e => chooseWorld(e.target.value)}><option value="">No World · mapless Campaign</option>{options.map(s => <option key={s.id} value={s.id}>{s.name} · {s.owner}</option>)}</select></label>
      {(choices?.hasMore || choices?.sourcesHaveMore || offset > 0) && <div className="flex gap-3"><button type="button" className="st-button is-secondary" disabled={!offset} onClick={() => void load(search, Math.max(0, offset - 50)).catch(e => setError(e.message))}>Previous sources</button><button type="button" className="st-button is-secondary" disabled={!choices?.hasMore && !choices?.sourcesHaveMore} onClick={() => void load(search, offset + 50).catch(e => setError(e.message))}>Next sources</button></div>}
      {worldId && <>
        <label className="block">Source timeline<select aria-label="Source timeline" className="st-control" value={timelineId} disabled={!!adoptContextId} onChange={e => { invalidate(); setTimelineId(e.target.value); setReleaseId(""); }}>{timelines.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}{!timelines.length && timelineId && <option value={timelineId}>{selectedSource?.primaryTimelineName ?? selectedRelease?.timelineName ?? "Selected source timeline"}</option>}</select></label>
        {selectedSource && <div>{selectedSource.owned && <label className="block"><input type="checkbox" checked={protectedContent} onChange={e => { invalidate(); setProtected(e.target.checked); }} /> Include my protected creator content in this private baseline</label>}<button type="button" className="st-button is-secondary" onClick={() => void capture()}>Prepare current {selectedSource.owned ? "private" : "System Canon ordinary"} baseline</button></div>}
        <label className="block">Pinned source baseline<select aria-label="Pinned source baseline" className="st-control" value={releaseId} onChange={e => { invalidate(); setReleaseId(e.target.value); const release = choices?.releases.find(r => r.id === e.target.value); if (release) setTimelineId(release.timelineId); }}><option value="">Choose a prepared source version</option>{choices?.releases.filter(r => r.worldId === worldId && r.timelineId === timelineId).map(r => <option key={r.id} value={r.id}>{new Date(r.createdAt).toLocaleString()} · {r.scope} · {r.hash.slice(0, 12)}</option>)}</select></label>
        <label className="block">Continuity name<input className="st-control" maxLength={160} value={name} onChange={e => { invalidate(); setName(e.target.value); }} /></label>
        <label className="block">Continuity description<textarea className="st-control" maxLength={4000} value={description} onChange={e => { invalidate(); setDescription(e.target.value); }} /></label>
        <label className="block">Continuity classification<select aria-label="Continuity classification" className="st-control" value={classification} onChange={e => { invalidate(); setClassification(e.target.value as keyof typeof continuityClassifications); }}>{Object.entries(continuityClassifications).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="block">Historical starting canonical World year (optional)<input className="st-control" inputMode="numeric" value={year} onChange={e => { invalidate(); setYear(e.target.value); }} /></label>
        <label className="block">Divergence canonical World year (optional)<input className="st-control" inputMode="numeric" value={divergenceYear} onChange={e => { invalidate(); setDivergenceYear(e.target.value); }} /></label>
        <label className="block">Divergence event or explanation (optional)<textarea className="st-control" maxLength={4000} value={divergenceEvent} onChange={e => { invalidate(); setDivergenceEvent(e.target.value); }} /></label>
        <label className="block"><input type="checkbox" checked={home} onChange={e => { invalidate(); setHome(e.target.checked); }} /> Establish this as the Campaign&apos;s home context</label>
        <button type="button" className="st-button" disabled={!releaseId || !name.trim()} onClick={() => void review()}>Review inheritance</button>
      </>}
    </fieldset>
    {preview && <div className="space-y-3" aria-label="Inheritance preview"><h4>Review {preview.source.name} · {preview.source.timelineName}</h4><p>{preview.source.scope} source version {preview.source.hash.slice(0, 16)} · {preview.records} definition records · {(preview.bytes / 1024).toFixed(1)} KiB. Original creator: {preview.source.ownerName}.</p><ul>{Object.entries(preview.counts).map(([family, count]) => <li key={family}>{family}: {count} content units</li>)}</ul><p>Existing Campaign records retained: {preview.existing.towns} Towns, {preview.existing.shops} Shops, {preview.existing.npcs} NPCs and {preview.existing.contexts} contexts. Initialization creates independent definitions; it does not create or reset live gameplay records. Private or unavailable source material is withheld.</p>{preview.dependencies.length ? <ul>{preview.dependencies.map((d, i) => <li key={`${d.kind}:${d.id}:${i}`}>{d.kind} {d.id} · {d.rights}{d.problem ? ` · ${d.problem}` : ""}</li>)}</ul> : <p>No external catalog or artwork dependencies require transfer in this baseline.</p>}{preview.blocked ? <p role="alert">Restricted or missing dependencies block initialization. Resolve the source/recipient authorization and review again.</p> : <label className="block"><input type="checkbox" checked={confirmed} disabled={locked || !!created} onChange={e => setConfirmed(e.target.checked)} /> I reviewed this independent continuity and its pinned source baseline.</label>}{campaignId !== null && <button type="button" className="st-button" disabled={locked || !confirmed || preview.blocked || !!created} onClick={() => void initialize()}>Initialize independent Campaign World</button>}</div>}
    {(packet.recovered || packet.unreadable) && <div className="flex flex-wrap gap-3"><p>An original initialization request is retained. Check Campaign contexts and retry its exact details.</p>{packet.recovered && <button type="button" className="st-button" disabled={busy} onClick={() => void initialize()}>Retry original initialization</button>}<button type="button" className="st-button is-secondary" onClick={packet.exportOriginal}>Export original request</button><button type="button" className="st-button is-secondary" onClick={() => { try { packet.discard(); } catch (e) { setError(e instanceof Error ? e.message : "Request retained."); } }}>Discard local request</button></div>}
  </CardPanel>;
}
