"use client";

import { useState, type ReactNode } from "react";
import { Compass, Pause, Play } from "lucide-react";
import { GuidedTour, visibleSteps, type GuideStep } from "./guided-tour";
import { useScenes } from "./use-scenes";
import styles from "./entrance.module.css";

export function TourButton({ steps, id = "start-tour" }: { steps: GuideStep[]; id?: string }) {
  const [active, setActive] = useState<GuideStep[]>([]);
  return <div className={styles.tips}>
    <button className={styles.tour} type="button" id={id} aria-haspopup="dialog"
      onClick={() => setActive(visibleSteps(steps))}>
      <Compass size={18} aria-hidden="true" /> Take a Tour
    </button>
    {active.length > 0 && <GuidedTour steps={active} onExit={() => setActive([])} returnTarget={id} />}
  </div>;
}

export function Entrance({ title, eyebrow, scene, steps, children }: {
  title: string;
  eyebrow: string;
  scene: "worlds" | "realms" | "convergence" | "office-campaigns";
  steps: GuideStep[];
  children?: ReactNode;
}) {
  const { grid, paused, setPaused, reduced, animationLabel } = useScenes(scene);
  return <header className={styles.heading} data-paused={paused || reduced}>
    <div ref={grid} className={styles.art}>
      <article aria-label={title + " artwork"}>
        <canvas key={scene} width="176" height="96" data-scene={scene} aria-hidden="true" />
        {!reduced && <button type="button" title={animationLabel} aria-label={animationLabel}
          className={styles.pause} onClick={() => setPaused(!paused)}>
          {paused ? <Play size={16} aria-hidden="true"/> : <Pause size={16} aria-hidden="true"/>}
        </button>}
      </article>
    </div>
    <div className={styles.caption}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h1 id="section-heading">{title}</h1>
      {children}
    </div>
    <TourButton steps={steps} />
  </header>;
}
