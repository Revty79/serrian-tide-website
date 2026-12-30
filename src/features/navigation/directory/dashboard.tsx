"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { authClient } from "@/lib/auth-client";
import type { AccessDestinationCard } from "@/features/navigation/access-directory";
import { GuidedTour, visibleSteps, type GuideStep } from "./guided-tour";
import { cardGuide, dashboardTour, displayOrder, sceneFor } from "./guidance";
import { useScenes } from "./use-scenes";
import styles from "./dashboard.module.css";

export type DirectoryCard = AccessDestinationCard & { scene?: string; tip?: string; wide?: boolean };

function DestinationCard({ card, open }: { card: DirectoryCard; open: (step: GuideStep) => void }) {
  const name = "card-" + card.key;
  const scene = card.scene ?? sceneFor(card);
  return <article className={styles.card} data-wide={card.wide} id={name} aria-labelledby={name + "-title"}>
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

type Section = {
  title: string;
  subtitle: string;
  guide: GuideStep[];
};

export function Dashboard({ username, cards }: { username: string; cards: AccessDestinationCard[] }) {
  return <Directory username={username} cards={[...cards].sort((a, b) => displayOrder(a) - displayOrder(b))} />;
}

export function Directory({ username, cards, section, children }: {
  username: string;
  cards: DirectoryCard[];
  section?: Section;
  children?: ReactNode;
}) {
  const [steps, setSteps] = useState<GuideStep[]>([]);
  const { grid, paused, setPaused, reduced, animationLabel } = useScenes(cards);
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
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

  const tour = section ? [
    ...section.guide,
    ...cards.map(cardGuide),
    { target: "start-tour", title: "Take another look", content: "Select Take a Tour to replay these tips. Use the motion button to pause the artwork." },
  ] : dashboardTour(cards);

  const tools = <div className={styles.tools}>
    <button type="button" id="start-tour" className={styles.tour} aria-haspopup="dialog"
      onClick={() => setSteps(visibleSteps(tour))}>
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
    {!section && <button type="button" className={styles.logout} disabled={signingOut} onClick={logOut}>
      {signingOut ? "Signing out…" : "Log Out"}
    </button>}
  </div>;
  return <main className={styles.dashboard} data-paused={paused || reduced}>
    {!section && <header className={styles.header}>
      <div className={styles.bar}>
        <div className={styles.identity}>
          <h1><Link className="font-evanescent st-brand" href="/">SERRIAN TIDE</Link></h1>
          <div className={styles.welcome}>
            <p id="welcome">Welcome, <strong>{username}</strong></p>
            <Link id="my-account" href="/profile" prefetch={false}>Profile</Link>
          </div>
        </div>
        {tools}
      </div>
      {failed && <p role="alert">Couldn’t sign out. Check your connection and try again.</p>}
    </header>}
    <div className={styles.content}>
      {section ? <>
        <header className={styles.sectionHead}>
          <div>
            <p>{section.subtitle} · {username}</p>
            <h1>{section.title}</h1>
          </div>
          {tools}
        </header>
        {children}
      </> : <div className={styles.heading}><h2>Choose Your Path</h2></div>}
      <div ref={grid} className={styles.grid} data-card-count={cards.length}>
        {cards.map(card => <DestinationCard key={card.key} card={card} open={step => setSteps([step])} />)}
        {!cards.length && <p>No destinations are open to your account yet.</p>}
      </div>
      <footer className={styles.footer}>
        {section ? <Link href="/access" prefetch={false}>← Return to Paths</Link>
          : <Link href="/login" prefetch={false}>← Return to login</Link>}
      </footer>
    </div>
    {steps.length > 0 && <GuidedTour steps={steps} onExit={() => setSteps([])}
      returnTarget={steps.length > 1 ? "start-tour" : undefined} />}
  </main>;
}
