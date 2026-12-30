"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { authClient } from "@/lib/auth-client";
import type { AccessDestinationCard } from "@/features/navigation/access-directory";
import { GuidedTour, visibleSteps, type GuideStep } from "./guided-tour";
import { cardGuide, dashboardTour, displayOrder, sceneFor } from "./guidance";
import { createPlayback } from "./playback";
import styles from "./dashboard.module.css";

const motionQuery = "(prefers-reduced-motion: reduce)";
function watchMotion(update: () => void) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

function DestinationCard({ card, open }: { card: AccessDestinationCard; open: (step: GuideStep) => void }) {
  const name = "card-" + card.key;
  const scene = sceneFor(card);
  return <article className={styles.card} id={name} aria-labelledby={name + "-title"}>
    {scene && <div className={styles.scene}>
      <canvas width="176" height="96" data-scene={scene} aria-hidden="true" />
    </div>}
    <div className={styles.copy}>
      <h2 id={name + "-title"}>{card.title}</h2>
      <div id={name + "-copy"}>
        <p className={styles.subtitle}>{card.subtitle}</p>
        <p>{card.description}</p>
      </div>
    </div>
    <Link className={styles.select} href={card.href} prefetch={false}
      aria-labelledby={name + "-title"} aria-describedby={name + "-copy"} />
    <button type="button" className={styles.info} aria-label={"Help with " + card.title}
      title={"Learn about " + card.title} aria-haspopup="dialog" onClick={() => open(cardGuide(card))}>
      <span aria-hidden="true">?</span>
    </button>
  </article>;
}

export function DashboardPreview({ username, cards }: { username: string; cards: AccessDestinationCard[] }) {
  const ordered = [...cards].sort((a, b) => displayOrder(a) - displayOrder(b));
  const [steps, setSteps] = useState<GuideStep[]>([]);
  const [paused, setPaused] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const reduced = useSyncExternalStore(watchMotion, () => window.matchMedia(motionQuery).matches, () => true);
  const grid = useRef<HTMLDivElement>(null);
  const playback = useRef<ReturnType<typeof createPlayback> | null>(null);
  useLayoutEffect(() => {
    const player = createPlayback(grid.current!);
    playback.current = player;
    return () => player.dispose();
  }, [cards]);
  useLayoutEffect(() => {
    playback.current?.update(paused, reduced);
  }, [cards, paused, reduced]);

  async function logOut() {
    setSigningOut(true);
    setFailed(false);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error();
      window.location.replace("/login");
    } catch {
      setFailed(true);
      setSigningOut(false);
    }
  }

  const animationLabel = reduced ? "Reduced motion" : paused ? "Resume animations" : "Pause animations";
  return <main className={styles.dashboard} data-paused={paused || reduced}>
    <header className={styles.header}>
      <div className={styles.bar}>
        <div className={styles.identity}>
          <h1><Link className="font-evanescent st-brand" href="/">SERRIAN TIDE</Link></h1>
          <div className={styles.welcome}>
            <p id="welcome">Welcome, <strong>{username}</strong></p>
            <Link id="my-account" href="/profile" prefetch={false}>Profile</Link>
          </div>
        </div>
        <div className={styles.tools}>
          <button type="button" id="start-tour" className={styles.tour} aria-haspopup="dialog"
            onClick={() => setSteps(visibleSteps(dashboardTour(ordered)))}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="m14.8 5.2-3 6.6-6.6 3 3-6.6z" stroke="currentColor" strokeLinejoin="round" />
              <path d="m14.8 5.2-3 6.6-3.6-3.6z" fill="currentColor" />
            </svg>
            Take a Tour
          </button>
          <button type="button" className={styles.motion} aria-label={animationLabel}
            title={reduced ? "Your device requests still artwork" : animationLabel}
            onClick={() => reduced ? setSteps([{ title: "Reduced motion", content: "Your device requests less motion, so the artwork stays still." }]) : setPaused(!paused)}>
            <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d={reduced || paused ? "M4 2v12l10-6z" : "M3 2h3v12H3zM10 2h3v12h-3z"} />
            </svg>
          </button>
          <button type="button" className={styles.logout} disabled={signingOut} onClick={logOut}>
            {signingOut ? "Signing out…" : "Log Out"}
          </button>
        </div>
      </div>
      {failed && <p role="alert">Couldn’t sign out. Check your connection and try again.</p>}
    </header>
    <div className={styles.content}>
      <div className={styles.heading}><h2>Choose Your Path</h2></div>
      <div ref={grid} className={styles.grid}>
        {ordered.map(card => <DestinationCard key={card.key} card={card} open={step => setSteps([step])} />)}
        {!ordered.length && <p>No destinations are open to your account yet.</p>}
      </div>
      <footer className={styles.footer}>
        <Link href="/login" prefetch={false}>← Return to login</Link>
        <Link href="/access" prefetch={false}>Exit preview</Link>
      </footer>
    </div>
    {steps.length > 0 && <GuidedTour steps={steps} onExit={() => setSteps([])}
      returnTarget={steps.length > 1 ? "start-tour" : undefined} />}
  </main>;
}
