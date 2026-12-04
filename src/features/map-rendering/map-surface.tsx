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
  const [loading,setLoading]=useState<"loading"|"ready"|"failed">("loading");
  const callbacks = useRef({ onReady, onPointer, onCamera, onError });
  useEffect(() => { callbacks.current = { onReady, onPointer, onCamera, onError }; }, [onReady, onPointer, onCamera, onError]);
  const latest = useRef(reader);
  useEffect(() => {
    latest.current = reader;
    let active=true;
    if(!initializing.current){queueMicrotask(()=>{if(active)setLoading("loading");});void surface.current?.replace(reader).then(()=>{if(active)setLoading("ready");}).catch(error => {if(active){setLoading("failed");callbacks.current.onError?.(error);}});}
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
        onPointer: event => callbacks.current.onPointer?.(event),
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
      let applied=initial;
      while(applied!==latest.current){applied=latest.current;await created.replace(applied);}
      if(controller.signal.aborted){await created.dispose();return;}
      initializing.current=false;
      callbacks.current.onReady?.(created);
      setLoading("ready");
    }).catch(error => { if (!controller.signal.aborted) {initializing.current=false;setLoading("failed");callbacks.current.onError?.(error);} });
    return () => { controller.abort(); surface.current = null; callbacks.current.onReady?.(null); };
  }, []);
  return <div ref={element} role="region" aria-label={label} aria-busy={loading==="loading"} className="relative h-full min-h-80 w-full overflow-hidden rounded-lg border border-white/15 [&_canvas:focus-visible]:outline-2 [&_canvas:focus-visible]:outline-amber-200">
    {loading!=="ready"&&<div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--st-surface)] p-6 text-center" role={loading==="failed"?"alert":"status"}>{loading==="failed"?"The map could not finish loading. Reload this page to retry; your saved work is retained.":"Loading map…"}</div>}
  </div>;
}
