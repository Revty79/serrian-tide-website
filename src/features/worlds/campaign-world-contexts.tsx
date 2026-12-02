"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { worldAccountApi } from "./client-api";
import { contextUnavailableReason, type AssociationBundle } from "./campaign-associations";
import {CardPanel} from "@/components/cards";
import { CampaignWorldInitializer } from "./campaign-world-initializer";
import { continuityClassifications } from "./world-continuity";
export function CampaignWorldContexts({ actorId,campaignId, owner }: { actorId:string; campaignId: number; owner: boolean }) {
  const api=useCallback(<T,>(url:string,method="GET",body?:unknown)=>worldAccountApi<T>(actorId,url,method,body),[actorId]);
  const [bundle, setBundle] = useState<AssociationBundle | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0), [contextBusy,setContextBusy]=useState(false), [independent, setIndependent] = useState<{ contextId: string; worldId: string; name: string; classification: keyof typeof continuityClassifications; contextRevision:number;homeRevision:number; removed: boolean; home: boolean; sourceName: string; sourceTimeline: string }[]>([]);
  useEffect(() => { if (!owner) return;let alive = true;api<AssociationBundle>(`/api/worlds/campaign-contexts?campaignId=${campaignId}`).then(data => { if (alive) setBundle(data); }).catch(failure => { if (alive) setError(failure.message); });return () => { alive = false; }; }, [campaignId, owner, api]);
  useEffect(() => { if (!owner) return; let live = true; void api<{ continuities: typeof independent }>(`/api/worlds/continuities?campaignId=${campaignId}`).then(data => { if (live) setIndependent(data.continuities); }).catch(e => { if (live) setError(e.message); }); return () => { live = false; }; }, [campaignId, owner, version, api]);
  async function change(command:unknown){setContextBusy(true);setError("");try{await api("/api/worlds/continuities","POST",{action:"association",command});setVersion(v=>v+1);}catch(e){setError(e instanceof Error?e.message:"The context change could not be confirmed. Reload its current state.");}finally{setContextBusy(false);}}
  return <CardPanel className="space-y-4" aria-label="World contexts"><h3>World contexts</h3><p>Each initialized World has independent Campaign definitions and a pinned source baseline. These contexts do not move Characters, change Campaign rules or advance session time.</p>
    {!owner ? <p>Only this Campaign’s creator can manage its private World associations. Administrator access to Campaign settings grants no World sharing or association permissions.</p> : <>
      {error && <p role="alert">{error}</p>}{!bundle && !error && <p>Loading associated contexts…</p>}
      {!independent.length && <p>No independent World is required for a mapless Campaign.</p>}
      {independent.map(item => <div key={item.contextId}><p><Link href={`/worlds/${item.worldId}`}>{item.name}</Link> · {continuityClassifications[item.classification]} · source {item.sourceName} / {item.sourceTimeline}{item.home ? " · Home context" : ""}{item.removed ? " · Detached; content and history retained" : ""}</p><div className="flex flex-wrap gap-3">{!item.removed&&!item.home&&<button type="button" className="st-button is-secondary" disabled={contextBusy} onClick={()=>void change({action:"home",campaignId,revision:item.homeRevision,contextId:item.contextId})}>Set as home context</button>}{!item.removed&&<button type="button" className="st-button is-secondary" disabled={contextBusy} onClick={()=>{if(window.confirm("Detach this association and explicitly clear its home designation if it is the home? Independent content, gameplay and history remain retained."))void change({action:"remove",campaignId,id:item.contextId,revision:item.contextRevision,homeRevision:item.homeRevision,homeOutcome:"clear"});}}>Detach context</button>}{item.removed&&<button type="button" className="st-button is-secondary" disabled={contextBusy} onClick={()=>void change({action:"restore",campaignId,id:item.contextId,revision:item.contextRevision})}>Restore association</button>}</div></div>)}
      {bundle?.contexts.filter(item => !independent.some(c => c.contextId === item.id)).map(item => <details key={item.id}><summary>{item.worldName} · {item.timelineName} · Retained legacy association{!item.available ? ` · ${contextUnavailableReason(item)}` : ""}</summary><p>This original association has no independently inherited content yet. Existing Campaign records and original history are preserved. Review an authorized source version before explicitly adopting this exact association.</p>{item.available && <CampaignWorldInitializer actorId={actorId} campaignId={campaignId} adoptContextId={item.id} initialWorldId={item.worldId} initialTimelineId={item.timelineId} onInitialized={() => setVersion(v => v + 1)}/>}</details>)}
      <CampaignWorldInitializer actorId={actorId} campaignId={campaignId} onInitialized={() => setVersion(v => v + 1)}/>
    </>}
  </CardPanel>;
}
