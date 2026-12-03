"use client";

import { useEffect, useRef } from "react";
import type { MapPointer, MapRenderReader, MapSurface } from "./model";

/** Owns exactly one surface. StrictMode's discarded async mount is cancelled. */
export function MapCanvas({ reader, onReady, onPointer, onError, label = "Atlas map" }: {
  reader: MapRenderReader; label?: string;
  onReady?: (surface: MapSurface | null) => void;
  onPointer?: (event: MapPointer) => void;
  onError?: (error: Error) => void;
}) {
  const element = useRef<HTMLDivElement>(null), surface = useRef<MapSurface | null>(null);
  const callbacks = useRef({ onReady, onPointer, onError });
  useEffect(() => { callbacks.current = { onReady, onPointer, onError }; }, [onReady, onPointer, onError]);
  const latest = useRef(reader);
  useEffect(() => {
    latest.current = reader;
    void surface.current?.replace(reader).catch(error => callbacks.current.onError?.(error));
  }, [reader]);
  useEffect(() => {
    const controller = new AbortController();
    const initial = latest.current;
    void import("./phaser-surface").then(({ createMapSurface }) => {
      if (controller.signal.aborted || !element.current) return;
      return createMapSurface(element.current, initial, { signal: controller.signal, onPointer: event => callbacks.current.onPointer?.(event), onError: error => callbacks.current.onError?.(error) });
    }).then(created => {
      if (!created || controller.signal.aborted) { void created?.dispose(); return; }
      surface.current = created;
      if (initial !== latest.current) void created.replace(latest.current).catch(error => callbacks.current.onError?.(error));
      callbacks.current.onReady?.(created);
    }).catch(error => { if (!controller.signal.aborted) callbacks.current.onError?.(error); });
    return () => { controller.abort(); surface.current = null; callbacks.current.onReady?.(null); };
  }, []);
  return <div ref={element} role="region" aria-label={label} className="h-full min-h-80 w-full overflow-hidden rounded-lg border border-white/15 [&_canvas:focus-visible]:outline-2 [&_canvas:focus-visible]:outline-amber-200" />;
}
