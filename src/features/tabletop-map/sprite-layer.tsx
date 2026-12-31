"use client";
import { useLayoutEffect, useRef } from "react";
import type { SpriteScene, SpriteView } from "./sprite-stage";

// One stage per authorized board. Camera changes never restart image requests.
export function SpriteLayer(view: SpriteView) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<SpriteScene | null>(null);
  const latest = useRef(view);
  useLayoutEffect(() => {
    latest.current = view;
    stage.current?.sync(view);
  });
  useLayoutEffect(() => {
    const element = canvas.current!;
    let closed = false;
    void import("./sprite-stage").then(async ({ createScene }) => {
      if (closed) return;
      const scene = await createScene(element);
      if (closed) return scene.destroy();
      stage.current = scene;
      scene.sync(latest.current);
    }).catch(() => {
      // The accessible token and label remain usable if the renderer fails.
      if (!closed) {
        element.hidden = true;
        latest.current.failed?.();
      }
    });
    return () => {
      closed = true;
      stage.current?.destroy();
      stage.current = null;
    };
  }, []);
  return <canvas className="tt-actors" ref={canvas} aria-hidden="true"/>;
}
