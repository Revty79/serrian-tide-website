"use client";

import Link from "next/link";
import { BookOpen, Calendar, ChevronRight, Clapperboard, House, LockKeyhole, Map, NotebookPen, Settings2, Store, Users, Contact, Library } from "lucide-react";
import type { ReactNode } from "react";
import type { CampaignSessionSummary, SessionPrepWorkspaceData } from "@/app/heavens/tabletop/actions";
import type { SceneWorkspaceData } from "@/app/heavens/tabletop/scene-actions";
import type { Director } from "@/features/tabletop-session/read";
import { CardPanel } from "@/components/cards";

const sections = [
  ["overview","Overview",House], ["adventures","Adventures",Library], ["record","Session Record",BookOpen], ["prep","Players",Users],
  ["maps","Maps",Map], ["scenes","Scenes",Clapperboard], ["encounters","Encounters",Library],
  ["npcs","NPCs & Creatures",Contact], ["shops","Shops & Loot",Store], ["events","Events",Calendar],
  ["handouts","Handouts",BookOpen], ["chronicle","Chronicle",Library], ["automation","Automation",Settings2], ["notes","Notes",NotebookPen],
] as const;

export function Party({ prep, scenes, focus, current, present }: {focus?:(id:number)=>void; current?:string; present?:{id:number;npc:boolean}[];prep: SessionPrepWorkspaceData | null; scenes: SceneWorkspaceData | null}) {
  return <ul className="ct-list">{prep?.roster.length ? prep.roster.map(entry =>
    <li key={entry.characterId}><b className="ct-avatar" aria-hidden="true">{entry.name.slice(0,1)}</b>
      <div><strong>{entry.name}</strong><small>{entry.playerName || entry.kindLabel}</small></div>
      {focus&&present?.some(m=>m.id===entry.characterId&&!m.npc)?
        <button className="st-button" aria-label={"Focus map on "+entry.name} aria-pressed={current==="g"+entry.characterId}
          onClick={()=>focus(entry.characterId)}>Focus</button>:
        scenes?.selectedScene?.members.some(member => member.characterId === entry.characterId) && <small>Here</small>}
    </li>) : <li>No one on the roster yet.</li>}</ul>;
}

export function Preparation({ direction,active, select, session, other, scenes, prep, panels, introduction, runHref, sceneHref, notes, encounters }: {
  direction: Director;active: string; select: (key: string) => void; session: CampaignSessionSummary | null; other?: CampaignSessionSummary;
  scenes: SceneWorkspaceData | null; prep: SessionPrepWorkspaceData | null; panels: Record<string,ReactNode>;
  introduction: ReactNode; runHref: string; sceneHref: (id: number) => string; notes: string; encounters: number;
}) {
  const scene = scenes?.selectedScene;
  const opening = session?.status==="planned" ? direction.opening : undefined;
  const selection = sections.find(([id]) => id === active) ?? sections[0];
  const current = session || selection[0]==="adventures" || selection[0]==="prep" || selection[0]==="maps" ? selection[0] : "record";
  const state = session?.status === "active" ? "In progress" : session?.status === "completed" ? "Completed · read only"
    : other ? "Another Session is active" : "Ready for start review";
  const action = (id: string, label: string) => <button className="st-button is-secondary" onClick={() => select(id)}>{label}</button>;
  return <div className="ct-preparation">
    <nav id="prep-workspaces" className="ct-glass ct-nav" aria-label="Session workspace">
      <strong className="ct-kicker">Preparation</strong>
      {sections.map(([id,label,Icon]) => <button key={id} className="st-button" aria-current={current === id ? "page" : undefined}
        disabled={!session && id !== "adventures" && id !== "record" && id !== "prep" && id !== "maps"} onClick={() => select(id)}>
        <Icon size={16}/>{label}{id === "scenes" && <small>{scenes?.scenes.length ?? 0}</small>}
      </button>)}
    </nav>
    <div className="ct-main">
      {(session||current==="adventures") && <header className="ct-heading"><h2>{current === "overview" ? "Session overview" : selection[1]}</h2>{current!=="adventures"&&<strong>{state}</strong>}</header>}
      {current === "overview" && session ? <>
        <div className="ct-summary">
          <CardPanel className="ct-card">
            <header><h3>{opening?"Opening Scene":scene ? "Scene in focus" : "Opening Scene"}</h3>{action("scenes",scene ? "Inspect" : "Plan a Scene")}</header>
            <div className="ct-story">
              <span className="ct-kicker">{(opening?opening.location:scene?.locationLabel) || "Narrative"}</span>
              <h2>{opening?.title || scene?.title || session.title}</h2>
              <p>{(opening?opening.description:scene?.description) || "Start with spoken narration. A map and prepared Encounters are optional."}</p>
            </div>
            {scene && (!opening || opening.id===scene.id) && <footer>{scene.status} · {scene.members.length} present · {encounters} {encounters === 1 ? "Encounter" : "Encounters"}</footer>}
          </CardPanel>
          <CardPanel className="ct-card"><header><h3>Players &amp; roster</h3>{action("prep","Manage")}</header><Party prep={prep} scenes={scenes}/><p>{direction.invites.filter(i=>i.status==="pending").length} pending invitations · {direction.available.filter(m=>!m.npc).length} eligible Characters</p></CardPanel>
          <CardPanel className="ct-card"><header><h3>Prepared Scenes</h3>{action("encounters","Encounters")}</header>
            <small>{direction.encounters.length} prepared Encounters across all Scenes · {direction.packs.filter(p=>p.kind==="handout").length} handouts</small>
            {scenes?.scenes.length ? scenes.scenes.map(item => <Link className="ct-row" key={item.id} href={sceneHref(item.id)}>
              <small>{String(item.sequenceNumber).padStart(2,"0")}</small>{item.title}<small>{item.status}</small><ChevronRight size={16}/>
            </Link>) : <p>There are no Scenes yet.</p>}
          </CardPanel>
          <CardPanel className="ct-card"><header><h3><LockKeyhole size={15}/> Private notes</h3>{action("notes","G.O.D. only")}</header>
            <p className="ct-preview">{notes || "Add reminders for the next gathering."}</p>
          </CardPanel>
        </div>
        <div className="ct-glass ct-next">
          <b>{session.title}</b>
          {other && session.status !== "completed" ? <p>Complete “{other.title}” before starting another Session.</p>
            : <p>{session.status === "planned" ? "Use Start Session above. Only confirmation starts play." : state}</p>}
          <Link className="st-button is-primary" href={runHref}>{session.status === "active" ? "Resume" : "Run Active"}</Link>
          {introduction}
        </div>
      </> : null}
      <div className={current === "overview" || current === "adventures" ? "" : "ct-details"}>
        <div className="ct-content">
          {Object.entries(panels).map(([key,body]) => <div key={key} hidden={current !== key}>{body}</div>)}
          {current === "events" && <CardPanel className="ct-card"><h3>Session schedule</h3><p>{session?.plannedFor || "No date chosen"}</p>
            <p>Use Scenes and Encounters to plan events. Automatic triggers are unavailable.</p>{action("record","Set planned date")} {action("scenes","View Scenes")}</CardPanel>}
          {current === "automation" && <CardPanel className="ct-card"><h3>Run manually</h3>
            <p>Choose Website or physical entry and the audience when rolling. Set permitted methods for each Called Check. Review proposed shop terms in the visit. The Session has no global automation or pause switch.</p>{action("notes","Open Notes")}</CardPanel>}
        </div>
        {current !== "overview" && current !== "adventures" && session && <aside className="ct-glass ct-inspect">
          <span className="ct-kicker">Session {session.sequenceNumber} · {session.status}</span><h3>{session.title}</h3>
          <p>{session.plannedFor || "No date chosen"}</p>
          {scene && <><hr/><span className="ct-kicker">Scene in focus</span><h3>{scene.title}</h3>
            <p>{scene.locationLabel} · {scene.status}</p><p>{scene.members.length} present · {encounters} {encounters === 1 ? "Encounter" : "Encounters"}</p></>}
          {action(current === "scenes" ? "encounters" : "scenes",current === "scenes" ? "View Encounters" : "Choose Scene")}
          {action("notes","Private notes")}
          {introduction}
        </aside>}
      </div>
    </div>
  </div>;
}
