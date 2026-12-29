import { LiveProvider } from "@/features/tabletop-multiplayer/connection";
import { director } from "@/features/tabletop-session/read";
import { Companion } from "@/features/convergence/workspace/companion";
import { notFound, redirect } from "next/navigation";
import { convergenceFoundation } from "@/features/convergence/foundation-service";
import { convergenceSelectionId } from "@/features/convergence/foundation";
import { ConvergenceTabletopProvider } from "@/features/convergence/tabletop-navigation";
import { CombatComingSoon } from "@/features/convergence/combat-coming-soon";
import { getSessionPrepWorkspace, getTabletopWorkspace } from "@/app/heavens/tabletop/actions";
import { getSessionSceneWorkspace } from "@/app/heavens/tabletop/scene-actions";
import { getLocationPlacementWorkspace } from "@/app/heavens/tabletop/location-actions";
import { getSceneEncounterWorkspace } from "@/app/heavens/tabletop/encounter-actions";
import { getGodRollWorkspace } from "@/app/heavens/tabletop/roll-actions";
import { getSessionCloseout } from "@/app/heavens/tabletop/session-closeout-actions";
import { getGodCalledCheckWorkspace } from "@/app/heavens/tabletop/called-check-actions";
import { getGodShopVisitWorkspace } from "@/app/heavens/tabletop/shop-visit-actions";
import { getGodTabletopSourceUses } from "@/app/tabletop/source-use-actions";
import { TabletopWorkspace } from "@/app/heavens/tabletop/tabletop-workspace";
import { EncounterLibrary } from "@/features/combat-screen/encounter-library";
import { FoundationPage, type FoundationQuery } from "../foundation-page";
import "@/app/heavens/tabletop/tabletop.css";

export type GodWorkspaceQuery = FoundationQuery & {
  session?: string | string[];
  scene?: string | string[];
  encounter?: string | string[];
  workspace?: string | string[];
  quick?: string;
  companion?: string;
  combat?: string | string[];
};
function selection(value?: string | string[]) {
  try { return convergenceSelectionId(value); } catch { notFound(); }
}

export async function GodWorkspacePage({ mode, query }: { mode: "prepare" | "run-active"; query: GodWorkspaceQuery }) {
  const foundation = await convergenceFoundation("god", query);
  if (!foundation.eligible || !foundation.selectedCampaign) return <FoundationPage mode="god" workspace={mode} query={query}/>;
  const campaignId = foundation.selectedCampaign.id;
  if (query.combat !== undefined) return <main className="tabletop-page"><CombatComingSoon campaignId={campaignId}/></main>;
  const loaded = await getTabletopWorkspace(campaignId);
  const workspace = { ...loaded, campaigns: loaded.campaigns.filter(c => foundation.campaigns.some(owned => owned.id === c.id)) };
  if (!workspace.canOperate || workspace.selectedCampaignId !== campaignId) notFound();
  const requestedSession = selection(query.session), requestedScene = selection(query.scene), requestedEncounter = selection(query.encounter);
  if (requestedSession !== null && !workspace.sessions.some(s => s.id === requestedSession)) notFound();
  const selectedSessionId = requestedSession ?? (mode === "run-active" ? workspace.sessions.find(s => s.status === "active")?.id : null) ?? workspace.sessions[0]?.id ?? null;
  if (selectedSessionId === null && (requestedScene !== null || requestedEncounter !== null)) notFound();
  const prep = selectedSessionId === null ? null : await getSessionPrepWorkspace(selectedSessionId);
  const scenes = selectedSessionId === null ? null : await getSessionSceneWorkspace(selectedSessionId, requestedScene);
  if (requestedScene !== null && !scenes?.scenes.some(s => s.id === requestedScene)) notFound();
  const locations = selectedSessionId === null ? null : await getLocationPlacementWorkspace(selectedSessionId, scenes?.selectedSceneId ?? null);
  const encounters = scenes?.selectedSceneId ? await getSceneEncounterWorkspace(scenes.selectedSceneId, requestedEncounter) : null;
  if (requestedEncounter !== null && !encounters?.encounters.some(e => e.id === requestedEncounter)) notFound();
  const requestedTab = Array.isArray(query.workspace) ? query.workspace[0] : query.workspace;
  // Legacy Scene bookmarks showed the selected Encounter inline.
  if (requestedEncounter !== null && (requestedTab === undefined || requestedTab === "scenes")) {
    redirect(`/convergence/god/${mode}?campaign=${campaignId}&session=${selectedSessionId}&scene=${scenes!.selectedSceneId}&encounter=${requestedEncounter}&workspace=encounters${query.companion === "ledger" ? "&companion=ledger" : ""}`);
  }
  const tabs = mode === "prepare" ? ["record", "prep", "scenes"] : ["record", "prep", "scenes", "rolls", "checks", "requests", "closeout"];
  const tab = tabs.includes(requestedTab ?? "") ? requestedTab as "record" | "prep" | "scenes" | "rolls" | "checks" | "requests" | "closeout" : requestedScene !== null || requestedEncounter !== null ? "scenes" : null;
  const live = mode === "run-active" && selectedSessionId !== null;
  const [rolls, closeout, checks, uses, visits] = await Promise.all([
    live ? getGodRollWorkspace(selectedSessionId!, scenes?.selectedSceneId ?? null, null) : null,
    live ? getSessionCloseout(selectedSessionId!) : null,
    live ? getGodCalledCheckWorkspace(selectedSessionId!) : null,
    live ? getGodTabletopSourceUses(selectedSessionId!) : [],
    live && scenes?.selectedSceneId ? getGodShopVisitWorkspace(scenes.selectedSceneId) : null,
  ]);
  if (query.companion !== undefined) {
    if (query.companion !== "ledger" || !rolls) notFound();
    return <Companion campaign={campaignId} title={rolls.session.title} rolls={rolls.initialHistory.rolls}/>;
  }
  const direction=await director({campaign:campaignId,session:selectedSessionId??undefined,
    scene:scenes?.selectedSceneId??undefined,user:foundation.session.user.id});
  return <LiveProvider campaign={campaignId} live={direction.live}><ConvergenceTabletopProvider mode={mode}><TabletopWorkspace
    key={`${campaignId}:${selectedSessionId ?? "new"}:${mode}`}
    direction={direction} quick={query.quick==="1"} account={foundation.session.user.id} encounterCount={encounters?.encounters.length ?? 0}
    initialData={workspace} initialPrepData={prep} initialSceneData={scenes} initialLocationData={locations}
    initialShopVisitData={visits} initialRollWorkspace={rolls} initialSessionCloseout={closeout}
    initialCalledChecks={checks} initialSourceUses={uses} requestedSessionId={selectedSessionId} requestedWorkspace={tab}
    encounterLibrary={encounters ? <EncounterLibrary key={`encounter:${encounters.selectedEncounterId ?? "new"}`} data={encounters}/> : null}
  /></ConvergenceTabletopProvider></LiveProvider>;
}
