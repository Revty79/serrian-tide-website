"use client";

import { TourButton } from "@/features/navigation/directory/entrance";
import Link from "next/link";
import { Maximize, Minimize, LogOut } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "./workspace.css";

const draftSelector = '[data-table-draft="true"]';
export function canLeaveTable() {
  return !document.querySelector(draftSelector) || window.confirm("Leave this workspace and discard unsaved edits?");
}

// Keep local tools out of the server page key. Changing the query can replace
// mounted editors when a live refresh arrives. Existing query links still work.
function subscribePanel(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
}

export function usePanel(parameter: string, fallback: string) {
  const query = useSearchParams();
  const fragment = useSyncExternalStore(subscribePanel, () => location.hash, () => "");
  function select(id: string) {
    const url = new URL(location.href);
    url.hash = new URLSearchParams({ [parameter]: id }).toString();
    if (url.href === location.href) return;
    // The router tracks pushState, so its next refresh keeps the fragment.
    history.pushState(null, "", url.href);
    window.dispatchEvent(new Event("hashchange"));
  }
  return [new URLSearchParams(fragment.slice(1)).get(parameter) ?? query.get(parameter) ?? fallback, select] as const;
}

export function ContextPicker({ label, id, options, href }: {
  label: string; id: number; options: {id: number; name: string}[]; href: (id: number) => string;
}) {
  const router = useRouter();
  return <label className="st-field ct-picker">{label}
    <select className="st-control" value={id} onChange={event => {
      if (canLeaveTable()) router.push(href(Number(event.target.value)), { scroll: false });
    }}>{options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>
    <span aria-hidden="true">{options.find(option => option.id === id)?.name}</span>
  </label>;
}

export function TableFrame({ title, live, context, actions, children, notice, className = "" }: {
  title: string; live: ReactNode; context: ReactNode; actions?: ReactNode;
  children: ReactNode; notice?: ReactNode; className?: string;
}) {
  const [full, setFull] = useState(false);
  const [failure, setFailure] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const change = () => setFull(Boolean(document.fullscreenElement));
    const unload = (event: BeforeUnloadEvent) => {
      if (document.querySelector(draftSelector)) { event.preventDefault(); event.returnValue = true; }
    };
    const click = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor || anchor.target || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
      if (anchor.href.split("#")[0] !== location.href.split("#")[0] && !canLeaveTable()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) router.refresh(); };
    // Back/Forward within one context retains mounted editors. Stop a traversal
    // to a different record before Next consumes popstate if the browser allows it.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const traverse = (event: Event) => {
      const e = event as Event & { navigationType: string; destination: {url: string; sameDocument: boolean} };
      if (e.navigationType !== "traverse" || !e.cancelable || !e.destination.sameDocument) return;
      const target = new URL(e.destination.url);
      const here = new URL(location.href);
      if ((target.pathname !== here.pathname || ["campaign","session","character","scene","encounter"].some(k =>
        target.searchParams.get(k) !== here.searchParams.get(k))) && !canLeaveTable()) e.preventDefault();
    };
    navigation?.addEventListener("navigate", traverse);
    window.addEventListener("pageshow", restore);
    document.addEventListener("fullscreenchange", change);
    document.addEventListener("click", click, true);
    window.addEventListener("beforeunload", unload);
    return () => {
      navigation?.removeEventListener("navigate", traverse);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("fullscreenchange", change);
      document.removeEventListener("click", click, true);
      window.removeEventListener("beforeunload", unload);
      if (document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {});
    };
  }, [router]);
  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setFailure(false);
    } catch { setFailure(true); }
  }
  return <main className={`ct-frame ${className}`}>
    <header className="ct-top">
      <div className="ct-line">
        <Link href="/convergence" className="font-evanescent st-brand ct-mark" aria-label="Convergence">SERRIAN TIDE</Link>
        <h1>{title}</h1>{live}
        <div className="ct-end">
          <button className="st-button" id="table-fullscreen" title={full ? "Exit fullscreen" : "Fullscreen"} onClick={toggle} aria-label={full ? "Exit fullscreen" : "Fullscreen"}>
            {full ? <Minimize size={17}/> : <Maximize size={17}/>}<span>{full ? "Exit fullscreen" : "Fullscreen"}</span>
          </button>
          <TourButton id="table-tour" steps={[
            { target: "table-context", title: "At your table", content: "Check the current Campaign and Session before you make changes." },
            { target: "prep-workspaces", title: "Prepare a Session", content: "Use Scenes to choose a starting point. Open NPCs & Creatures for help adding a Creature to an Encounter." },
            { target: "table-modes", title: "Change your view", content: "Use these controls to focus on the map, the shared table or the story. Switching views keeps the Session open." },
            { target: "table-fullscreen", title: "Make more room", content: "Fullscreen gives the table more space. Select it again to return to the normal window." },
            { target: "table-tour", title: "Return to the website", content: "Exit to website takes you back to the dashboard. Save any edits before leaving." },
          ]} />
          <Link className="st-button" href="/access"><LogOut size={16}/>Exit to website</Link>
        </div>
      </div>
      <div id="table-context" className="ct-line ct-context">{context}<div className="ct-actions">{actions}</div></div>
      {failure && <p role="status">Fullscreen is unavailable here. The table will stay in this browser window.</p>}
      {notice}
    </header>
    {children}
  </main>;
}
