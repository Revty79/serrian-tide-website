"use client";

import { useSharedPlayer } from "@/features/tabletop-multiplayer/connection";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";

type TabletopLiveRefreshProps =
  | { mode: "god"; campaignId: number }
  | { mode: "player"; characterId: number; scope?: "console" };

export function TabletopLiveRefresh(props: TabletopLiveRefreshProps & { onRefresh?: () => void; onStatus?: (status: "connecting" | "live" | "reconnecting") => void }) {
  const router = useRouter();
  const sharedPlayer = useSharedPlayer();
  const mode = props.mode;
  const subscriptionId = props.mode === "god" ? props.campaignId : props.characterId;
  const playerScope = props.mode === "player" ? props.scope : undefined;
  const [status, setStatus] = useState<"connecting" | "live" | "reconnecting">("connecting");
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacks = useRef({ onRefresh: props.onRefresh, onStatus: props.onStatus });
  useEffect(() => { callbacks.current = { onRefresh: props.onRefresh, onStatus: props.onStatus }; }, [props.onRefresh, props.onStatus]);

  useEffect(() => {
    // A nested form in the same Player workspace shares its console's
    // subscription. Its callback still reads its own authorized projection.
    const same = mode==="player" && subscriptionId===sharedPlayer;
    const channel = "tabletop-console-"+subscriptionId;
    if (same && playerScope!=="console" && callbacks.current.onRefresh) {
      const receive = (event: Event) => {
        const value = (event as CustomEvent<"live"|"reconnecting"|"refresh">).detail;
        if (value==="refresh") callbacks.current.onRefresh?.();
        else setStatus(value);
      };
      window.addEventListener(channel,receive);
      window.dispatchEvent(new Event(channel+"-status"));
      return ()=>window.removeEventListener(channel,receive);
    }
    const broadcast=(detail:"live"|"reconnecting"|"refresh")=>{
      if(same && playerScope==="console")window.dispatchEvent(new CustomEvent(channel,{detail}));
    };
    const query = mode === "god"
      ? `mode=god&campaignId=${subscriptionId}`
      : `mode=player&characterId=${subscriptionId}${playerScope ? `&scope=${playerScope}` : ""}`;
    let source: EventSource;
    let last = Date.now();
    const presence = (online: number[] | null) => {
      if (mode === "god") window.dispatchEvent(new CustomEvent("tabletop-presence", {
        detail: { campaign: subscriptionId, online },
      }));
    };
    const refresh = () => {
      if (!navigator.onLine || refreshTimer.current) return;
      refreshTimer.current = setTimeout(() => {
        refreshTimer.current = null;
        if (!navigator.onLine) return;
        broadcast("refresh");
        if (callbacks.current.onRefresh) callbacks.current.onRefresh();
        else router.refresh();
      }, 80);
    };
    const connect = () => {
      source?.close();
      last = Date.now();
      source = new EventSource(`/api/tabletop/live?${query}`);
      source.addEventListener("ready", () => {
        if (!navigator.onLine) return;
        broadcast("live");
        callbacks.current.onStatus?.("live");
        if (callbacks.current.onRefresh) {
          setStatus("live");
          refresh();
        } else {
          // Commit Live with the initial server reconciliation. Announcing
          // Live before a delayed route refresh could replace a newly edited
          // chat form with a browser error when the connection dropped.
          if (refreshTimer.current) { clearTimeout(refreshTimer.current); refreshTimer.current = null; }
          broadcast("refresh");
          startTransition(() => {
            router.refresh();
            setStatus("live");
          });
        }
      });
      source.addEventListener("invalidation", () => {
        window.dispatchEvent(new Event("tabletop-outfit"));
        refresh();
      });
      source.addEventListener("heartbeat", () => { last = Date.now(); });
      source.addEventListener("presence", (event) => presence(JSON.parse(event.data)));
      source.addEventListener("revoked", () => {
        window.dispatchEvent(new Event("tabletop-access"));
        source.close();
        presence(null);
        // Discard the old React tree including secondary windows and client caches.
        window.location.reload();
      });
      source.onerror = () => {
        presence(null);
        broadcast("reconnecting");
        setStatus("reconnecting"); callbacks.current.onStatus?.("reconnecting");
        // A refused reconnect may reflect revoked authority. Re-read the page guard.
        if (source.readyState === EventSource.CLOSED && navigator.onLine) refresh();
      };
    };
    const offline = () => {
      presence(null);
      broadcast("reconnecting");
      source?.close();
      if (refreshTimer.current) { clearTimeout(refreshTimer.current); refreshTimer.current = null; }
      setStatus("reconnecting"); callbacks.current.onStatus?.("reconnecting");
    };
    const report=()=>broadcast(source?.readyState===EventSource.OPEN?"live":"reconnecting");
    window.addEventListener(channel+"-status",report);
    if (navigator.onLine) connect(); else offline();
    const catchUp = () => {
      if (!navigator.onLine) return;
      if (source?.readyState === EventSource.CLOSED || Date.now() - last > 25000) {
        offline();
        connect();
      } else refresh();
    };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) catchUp(); };
    const watchdog = setInterval(() => {
      if (Date.now() - last > 25000) catchUp();
    }, 8000);
    const reconcile = setInterval(catchUp, 60000);
    window.addEventListener("pageshow", restored);
    window.addEventListener("focus", catchUp);
    window.addEventListener("offline", offline);
    window.addEventListener("online", connect);
    return () => {
      source?.close();
      window.removeEventListener(channel+"-status",report);
      clearInterval(watchdog);
      clearInterval(reconcile);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("focus", catchUp);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", connect);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [mode, playerScope, router, subscriptionId, sharedPlayer]);

  // The enclosing console already announces the shared connection.
  if (mode==="player" && subscriptionId===sharedPlayer && playerScope!=="console" && props.onRefresh) return null;
  return (
    <span className={`tabletop-live-status tabletop-live-status--${status}`} role="status">
      <span aria-hidden="true" />
      {status === "live" ? "Live" : status === "connecting" ? "Connecting" : "Reconnecting"}
    </span>
  );
}
