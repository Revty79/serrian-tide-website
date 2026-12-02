"use client";
import { useCallback, useEffect, useState } from "react";
import { CardPanel } from "@/components/cards";
import { worldApi } from "./client-api";
import { useCanonPacket } from "./world-canon-packet";
import { usageGrantCommandSchema, type UsageGrantCommand, type UsageGrantPage, type UsageGrantView } from "./world-usage";

export function WorldUsagePanel({ worldId }: { worldId: string }) {
  const [page, setPage] = useState<UsageGrantPage>(), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [username, setUsername] = useState(""), [note, setNote] = useState(""), [protectedContent, setProtected] = useState(false);
  const [selected, setSelected] = useState<UsageGrantView>(), [busy, setBusy] = useState(false), [confirmed, setConfirmed] = useState(false);
  const [history, setHistory] = useState<{ events: { id: string; actorId: string; note: string; createdAt: string; after: unknown }[]; hasMore: boolean; offset: number }>();
  const packet = useCanonPacket(`st:world-usage:v1:${worldId}`, usageGrantCommandSchema, "usage grant"), api = `/api/worlds/${worldId}/usage`;
  const load = useCallback(async (offset = 0) => setPage(await worldApi<UsageGrantPage>(`${api}?offset=${offset}`)), [api]);
  useEffect(() => { let live = true; void worldApi<UsageGrantPage>(api).then(value => { if (live) setPage(value); }).catch(e => { if (live) setError(e.message); }); return () => { live = false; }; }, [api]);
  async function send(state: "active" | "revoked") {
    setBusy(true); setError("");
    try {
      const command: UsageGrantCommand = packet.original.current ?? { requestId: crypto.randomUUID(), username: selected?.username ?? username, revision: selected?.revision ?? 0, state, protectedContent, releaseIds: selected?.releaseIds ?? [], note };
      await worldApi(api, "POST", packet.retain(command)); packet.accepted();
      setNotice(command.state === "revoked" ? "Usage revoked for new Campaign associations and imports. Acquired Campaign content and history are retained." : "Usage grant saved. Original World access and ownership are unchanged.");
      setSelected(undefined); setUsername(""); setNote(""); setProtected(false); setConfirmed(false); await load(page?.offset ?? 0);
    } catch (e) { setError(e instanceof Error ? e.message : "The usage request could not be confirmed. Its original details are retained."); } finally { setBusy(false); }
  }
  async function loadHistory(offset: number) { try { setHistory(await worldApi(`${api}?history=1&offset=${offset}`)); } catch (e) { setError(e instanceof Error ? e.message : "Usage history could not be loaded."); } }
  const retained = !!packet.recovered || packet.unreadable;
  return <CardPanel aria-label="Campaign usage grants" className="space-y-4">
    <h3 className="text-xl">Campaign usage grants</h3>
    <p>A Viewer or Editor invitation permits access to this original World. A usage grant separately permits an account to establish its own Campaign continuity from deliberately published source versions. It does not transfer ownership or license third-party catalogs and artwork. System Canon is free to use through its ordinary published scope.</p>
    <p>Revocation blocks new associations and imports. Existing independently acquired Campaign content, modifications and history remain retained.</p>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <fieldset disabled={busy || retained} className="space-y-3">
      <legend>{selected ? `Manage usage for ${selected.name}` : "Grant usage to a registered account"}</legend>
      <label className="block">Exact registered username<input className="st-control" maxLength={64} autoComplete="off" disabled={!!selected} value={selected?.username ?? username} onChange={e => setUsername(e.target.value)} /></label>
      <label className="block"><input type="checkbox" checked={protectedContent} onChange={e => setProtected(e.target.checked)} /> Permit explicitly published protected releases</label>
      <p>Ordinary releases are the default. Private drafts are never included. {selected?.releaseIds.length ? `This grant is limited to ${selected.releaseIds.length} specific published releases.` : "This grant covers current and future deliberately published releases within its protection scope."}</p>
      <label className="block">Reason for this usage decision<textarea className="st-control" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></label>
      <label className="block"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> I reviewed the recipient and usage scope.</label>
      <div className="flex flex-wrap gap-3"><button className="st-button" disabled={!confirmed || !note.trim() || !(selected?.username ?? username).trim()} onClick={() => void send("active")}>{selected ? "Save usage grant" : "Issue usage grant"}</button>
        {selected?.state === "active" && <button className="st-button is-secondary" disabled={!confirmed || !note.trim()} onClick={() => void send("revoked")}>Revoke usage</button>}
        {selected && <button className="st-button is-secondary" onClick={() => { setSelected(undefined); setProtected(false); setConfirmed(false); setNote(""); }}>Cancel selection</button>}</div>
    </fieldset>
    {retained && <div className="flex flex-wrap gap-3"><p>An original usage request is retained. Retry its exact details or inspect the current grants before discarding its local packet.</p>{packet.recovered && <button className="st-button" disabled={busy} onClick={() => void send(packet.recovered!.state)}>Retry original usage request</button>}<button className="st-button is-secondary" onClick={packet.exportOriginal}>Export original request</button><button className="st-button is-secondary" onClick={() => { try { packet.discard(); } catch (e) { setError(e instanceof Error ? e.message : "Packet retained."); } }}>Discard local request</button></div>}
    {page && <><ul>{page.grants.map(g => <li key={g.id} className="py-2"><span>{g.name} · {g.username} · {g.state} · revision {g.revision} · {g.protectedContent ? "protected published releases permitted" : "ordinary published releases"}</span> <button className="st-button is-secondary" disabled={busy || retained} onClick={() => { setSelected(g); setProtected(g.protectedContent); setNote(""); setConfirmed(false); }}>Manage usage</button></li>)}</ul>{!page.grants.length && <p>No manual usage grants have been issued.</p>}<div className="flex gap-3"><button className="st-button is-secondary" disabled={!page.offset || busy} onClick={() => void load(Math.max(0, page.offset - 50)).catch(e => setError(e.message))}>Previous grants</button><button className="st-button is-secondary" disabled={!page.hasMore || busy} onClick={() => void load(page.offset + 50).catch(e => setError(e.message))}>Next grants</button></div></>}
    <button className="st-button is-secondary" onClick={() => void loadHistory(0)}>Inspect usage history</button>
    {history && <><ul>{history.events.map(event => <li key={event.id}>{new Date(event.createdAt).toLocaleString()} · {event.note}<details><summary>Recorded decision</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify(event.after, null, 2)}</pre></details></li>)}</ul><button className="st-button is-secondary" disabled={!history.offset} onClick={() => void loadHistory(Math.max(0, history.offset - 50))}>Previous usage history</button><button className="st-button is-secondary" disabled={!history.hasMore} onClick={() => void loadHistory(history.offset + 50)}>Next usage history</button></>}
  </CardPanel>;
}
