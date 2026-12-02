"use client";
import { useEffect, useState } from "react";
import { CardPanel } from "@/components/cards";
import { worldApi } from "./client-api";
import { sourceReleaseCommandSchema } from "./world-continuity";
import { useCanonPacket } from "./world-canon-packet";

export function WorldSourceReleasePanel({ worldId, systemCanon = false }: { worldId: string; systemCanon?: boolean }) {
  const [timelines, setTimelines] = useState<{ id: string; name: string }[]>([]), [timelineId, setTimelineId] = useState(""), [protectedContent, setProtected] = useState(false), [published, setPublished] = useState(false), [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [result, setResult] = useState<{ id: string; contentHash: string; recordCount: number }>();
  const packet = useCanonPacket(`st:world-source-release:v1:${worldId}`, sourceReleaseCommandSchema, "source release");
  useEffect(() => { let live = true; void worldApi<{ timelines: { id: string; name: string }[] }>(`/api/worlds/source-releases?worldId=${worldId}&timelines=1`).then(data => { if (!live) return; setTimelines(data.timelines); setTimelineId(data.timelines[0]?.id??""); }).catch(e => { if (live) setError(e.message); }); return () => { live = false; }; }, [worldId]);
  async function prepare() {
    setBusy(true); setError("");
    try { const command = packet.retain(packet.original.current ?? { requestId: crypto.randomUUID(), worldId, timelineId, scope: protectedContent && !systemCanon ? "protected" : "ordinary", published: published || systemCanon, confirm: true }); setResult(await worldApi("/api/worlds/source-releases", "POST", command)); packet.accepted(); setConfirmed(false); }
    catch (e) { setError(e instanceof Error ? e.message : "The source version could not be confirmed. Its original request is retained."); } finally { setBusy(false); }
  }
  const retained = !!packet.recovered || packet.unreadable;
  return <CardPanel aria-label="World source versions" className="space-y-3"><h3 className="text-xl">World source versions</h3><p>Prepare a reproducible source baseline for independent Campaigns. This does not change the original World or existing continuities. Later source developments require a new version and deliberate import.</p>{!systemCanon && <p>Private versions are available for your own Campaigns. Publishing a version makes only its reviewed scope available to valid usage-grant recipients; it does not make this original World public or grant usage by itself.</p>}
    {error && <p role="alert">{error}</p>}{result && <p role="status">Source version prepared: {result.id} · {result.recordCount} definition records · {result.contentHash.slice(0, 16)}. It is available in the authorized Campaign Builder baseline selector.</p>}
    <fieldset disabled={busy || retained} className="space-y-3"><legend>Source scope</legend><label className="block">Timeline<select className="st-control" value={timelineId} onChange={e => { setTimelineId(e.target.value); setConfirmed(false); }}>{timelines.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>{!systemCanon && <><label className="block"><input type="checkbox" checked={published} onChange={e => { setPublished(e.target.checked); setConfirmed(false); }} /> Publish this source version for authorized usage-grant recipients</label><label className="block"><input type="checkbox" checked={protectedContent} onChange={e => { setProtected(e.target.checked); setConfirmed(false); }} /> Include protected creator content; recipients additionally need an explicit protected-content usage grant</label></>}<label className="block"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> I reviewed this {systemCanon ? "ordinary System Canon" : protectedContent ? "protected" : "ordinary"} {published || systemCanon ? "published" : "private"} source scope.</label><button type="button" className="st-button" disabled={!timelineId || !confirmed} onClick={() => void prepare()}>Prepare source version</button></fieldset>
    {retained && <div className="flex flex-wrap gap-3">{packet.recovered && <button type="button" className="st-button" disabled={busy} onClick={() => void prepare()}>Retry original source request</button>}<button type="button" className="st-button is-secondary" onClick={packet.exportOriginal}>Export original request</button><button type="button" className="st-button is-secondary" onClick={() => { try { packet.discard(); } catch (e) { setError(e instanceof Error ? e.message : "Request retained."); } }}>Discard local request</button></div>}
  </CardPanel>;
}
