"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import styles from "./guided-tour.module.css";

export type GuideStep = {
  target?: string;
  title: string;
  content: ReactNode;
};

function findTarget(id: string) {
  // Point to the existing PageGuidance control without adding a second help bar.
  return id === "page-guidance" ? document.querySelector<HTMLElement>('aside[aria-label="Page guidance"] > button') : document.getElementById(id);
}

export function visibleSteps(steps: GuideStep[]) {
  return steps.filter(step => !step.target || findTarget(step.target)?.getClientRects().length);
}

const clamp = (x: number, lower: number, upper: number) => Math.max(lower, Math.min(x, upper));

// Use a native modal for focus containment. Its transparent surface leaves a
// window over the real target. The instructions sit beside, above or below it.
function position(panel: HTMLElement, outline: HTMLElement, target: HTMLElement | null, scroll: boolean) {
  const w = window.innerWidth, h = window.innerHeight;
  const pad = 12, gap = 16;
  // At high zoom a full card can leave very little room above or below.
  // Let the guide fit in the adjacent column before resorting to scrolling.
  panel.style.width = "";
  if (target) {
    const rect = target.getBoundingClientRect();
    const room = Math.floor(Math.max(rect.left, w - rect.right) - gap - pad);
    if (room >= 260 && room < panel.offsetWidth) panel.style.width = room + "px";
  }
  panel.style.maxHeight = h - pad * 2 + "px";
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  outline.hidden = !target;
  if (!target) {
    panel.style.left = (w - width) / 2 + "px";
    panel.style.top = (h - height) / 2 + "px";
    return;
  }

  const box = target.getBoundingClientRect();
  const after = w - box.right >= width + gap + pad;
  const before = box.left >= width + gap + pad;
  if (scroll) {
    const inView = box.top >= pad && box.bottom <= h - pad;
    const fits = Math.max(box.top, h - box.bottom) >= height + gap + pad;
    if (!inView || (!after && !before && !fits)) {
      const anchor = after || before ? (h - box.height) / 2 : pad;
      window.scrollBy({ top: box.top - Math.max(pad, anchor), behavior: "instant" });
    }
  }
  const r = target.getBoundingClientRect();
  Object.assign(outline.style, {
    left: r.left - 4 + "px", top: r.top - 4 + "px",
    width: r.width + 8 + "px", height: r.height + 8 + "px",
  });
  let x = r.left + (r.width - width) / 2;
  let y = r.top + (r.height - height) / 2;
  if (after || before) {
    x = after ? r.right + gap : r.left - gap - width;
  } else {
    const above = r.top > h - r.bottom;
    const space = (above ? r.top : h - r.bottom) - gap - pad;
    const minimum = Math.min(height, h - 2 * pad, Math.max(145, h * 0.55));
    panel.style.maxHeight = Math.max(minimum, space) + "px";
    y = above ? r.top - gap - panel.offsetHeight : r.bottom + gap;
  }
  panel.style.left = clamp(x, pad, w - width - pad) + "px";
  panel.style.top = clamp(y, pad, h - panel.offsetHeight - pad) + "px";
}

export function GuidedTour({ steps, onExit, returnTarget }: {
  steps: GuideStep[]; onExit: () => void; returnTarget?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const outline = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const tour = steps.length > 1;
  const last = index === steps.length - 1;

  useLayoutEffect(() => {
    const modal = dialog.current!;
    const previous = returnTarget ? document.getElementById(returnTarget) : document.activeElement;
    const initial = window.scrollY;
    modal.showModal();
    return () => {
      modal.close();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
      window.scrollTo({ top: initial, behavior: "instant" });
    };
  }, [returnTarget]);

  useLayoutEffect(() => {
    const target = step.target ? findTarget(step.target) : null;
    const content = panel.current!;
    const ring = outline.current!;
    const resize = () => position(content, ring, target, true);
    const scroll = () => position(content, ring, target, false);
    resize();
    content.scrollTop = 0;
    content.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", scroll);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", scroll);
    };
  }, [step]);

  function next() { if (last) onExit(); else setIndex(index + 1); }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="guide-heading"
    aria-describedby="guide-content" onCancel={event => { event.preventDefault(); onExit(); }}
    onClick={event => { if (event.target === event.currentTarget) onExit(); }}
    onKeyDown={event => {
      if (!tour) return;
      if (event.key === "ArrowLeft" && index) setIndex(index - 1);
      if (event.key === "ArrowRight" && !last) setIndex(index + 1);
    }}>
    <div ref={outline} className={styles.outline} aria-hidden="true" />
    <div ref={panel} className={styles.panel} data-guide-panel="">
      <button type="button" aria-label="Close" className={styles.close} onClick={onExit}>×</button>
      {tour && <p className={styles.count}>Step {index + 1} of {steps.length}</p>}
      <h2 tabIndex={-1} id="guide-heading">{step.title}</h2>
      <div id="guide-content">{step.content}</div>
      {tour && <div className={styles.actions}>
        <button type="button" onClick={onExit}>Skip</button>
        <button type="button" disabled={!index} onClick={() => setIndex(index - 1)}>Previous</button>
        <button type="button" onClick={next}>{last ? "Finish" : "Next"}</button>
      </div>}
    </div>
  </dialog>;
}
