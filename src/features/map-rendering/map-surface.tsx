"use client";

import { useEffect, useRef, useState } from "react";
import type { MapCamera, MapPointer, MapRenderReader, MapSurface } from "./model";

/** Owns exactly one surface. StrictMode's discarded async mount is cancelled. */
export function MapCanvas({ reader, onReady, onPointer, onCamera, onError, label = "Atlas map" }: {
  reader: MapRenderReader; label?: string;
  onReady?: (surface: MapSurface | null) => void;
  onPointer?: (event: MapPointer) => void;
  onCamera?: (camera:MapCamera)=>void;
  onError?: (error: Error) => void;
}) {
  const element = useRef<HTMLDivElement>(null), surface = useRef<MapSurface | null>(null);
  const initializing=useRef(true);
  const [attempt,setAttempt]=useState(0);
  const [loading,setLoading]=useState<"loading"|"updating"|"ready"|"failed">("loading");
  const applied = useRef<MapRenderReader | null>(null);
  const callbacks = useRef({ onReady, onPointer, onCamera, onError });
  useEffect(() => { callbacks.current = { onReady, onPointer, onCamera, onError }; }, [onReady, onPointer, onCamera, onError]);
  const latest = useRef(reader);
  useEffect(() => {
    latest.current = reader;
    let active=true;
    // A failed initial mount has no surface to replace. Keep its retry
    // controls available when the draft or the authorized reader changes.
    if (!initializing.current && surface.current) {
      queueMicrotask(() => { if (active) setLoading(applied.current ? "updating" : "loading"); });
      void surface.current.replace(reader).then(() => {
        if (active) { applied.current = reader; setLoading("ready"); }
      }).catch(error => {
        if (active) { applied.current = null; setLoading("failed"); callbacks.current.onError?.(error); }
      });
    }
    return ()=>{active=false;};
  }, [reader]);
  useEffect(() => {
    const controller = new AbortController();
    initializing.current=true;
    const initial = latest.current;
    void import("./phaser-surface").then(({ createMapSurface }) => {
      if (controller.signal.aborted || !element.current) return;
      return createMapSurface(element.current, initial, {
        signal: controller.signal,
        onPointer: event => {
          const displayed = applied.current, current = latest.current;
          const aligned = displayed && displayed.width === current.width && displayed.height === current.height
            && displayed.wrapEastWest === current.wrapEastWest;
          if (aligned || event.phase === "cancel") callbacks.current.onPointer?.(event);
        },
        onCamera: camera => {
          // The logical camera is independent of rounded screen pointer events.
          if (element.current) element.current.dataset.mapCamera = JSON.stringify(camera);
          callbacks.current.onCamera?.(camera);
        },
        onError: error => callbacks.current.onError?.(error),
      });
    }).then(async created => {
      if (!created || controller.signal.aborted) { void created?.dispose(); return; }
      surface.current = created;
      let appliedReader=initial;
      while(appliedReader!==latest.current){appliedReader=latest.current;await created.replace(appliedReader);}
      if(controller.signal.aborted){await created.dispose();return;}
      initializing.current=false;
      applied.current = appliedReader;
      callbacks.current.onReady?.(created);
      setLoading("ready");
    }).catch(error => { if (!controller.signal.aborted) {initializing.current=false;setLoading("failed");callbacks.current.onError?.(error);} });
    return () => { controller.abort(); surface.current = null; applied.current = null; callbacks.current.onReady?.(null); };
  }, [attempt]);
  return <div ref={element} role="region" aria-label={label} aria-busy={loading==="loading"||loading==="updating"} className="relative h-full min-h-80 w-full overflow-hidden rounded-lg border border-white/15 has-[canvas:focus-visible]:outline-2 has-[canvas:focus-visible]:outline-amber-200">
    {(loading==="loading"||loading==="failed")&&<div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--st-surface)] p-6 text-center" role={loading==="failed"?"alert":"status"}>{loading==="failed"?<div className="space-y-3">
        <p>The map could not finish loading. Retry without leaving your draft.</p>
        <button className="st-button" type="button" onClick={()=>{setLoading("loading");setAttempt(n=>n+1);}}>Retry map images</button>
        <p>If the map still won’t load, check your artwork access. Reload this page only after saving your changes.</p>
      </div>:"Loading map…"}</div>}
    {loading==="updating"&&<span className="sr-only" role="status">Updating the map view…</span>}
  </div>;
}
