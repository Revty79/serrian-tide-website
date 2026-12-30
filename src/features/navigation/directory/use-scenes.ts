"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPlayback } from "./playback";

const motionQuery = "(prefers-reduced-motion: reduce)";
function watchMotion(update: () => void) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

export function useScenes(scenes: unknown) {
  const [paused, setPaused] = useState(false);
  const reduced = useSyncExternalStore(watchMotion, () => window.matchMedia(motionQuery).matches, () => true);
  const grid = useRef<HTMLDivElement>(null);
  const playback = useRef<ReturnType<typeof createPlayback> | null>(null);
  useLayoutEffect(() => {
    const player = createPlayback(grid.current!);
    playback.current = player;
    return () => player.dispose();
  }, [scenes]);
  useLayoutEffect(() => {
    playback.current?.update(paused, reduced);
  }, [scenes, paused, reduced]);

  const animationLabel = reduced ? "Reduced motion" : paused ? "Resume animations" : "Pause animations";
  return { grid, paused, setPaused, reduced, animationLabel };
}
