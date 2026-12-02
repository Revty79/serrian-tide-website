import Link from "next/link";
import { CardPanel, NavigationCard } from "@/components/cards";
import styles from "./convergence.module.css";

export const metadata = { title: "Convergence | Serrian Tide", description: "Where worlds meet and legends unfold." };

export default function ConvergencePage() {
  return <main className={styles.page}>
    <header className={styles.header}><p className={styles.eyebrow}>Serrian Tide</p><h1>Convergence</h1><p>Where worlds meet and legends unfold.</p></header>
    <div className={styles.choices}>
      <NavigationCard href="/convergence/play" title="I'm Here to Play" subtitle="Player Access" description="Choose one of your Campaigns and Characters. Your future gameplay workspace begins here." />
      <NavigationCard href="/convergence/god" title="I'm Here as G.O.D." subtitle="G.O.D. Access" description="Find the preparation and live-session foundations for Campaigns you own." />
    </div>
    <CardPanel className={styles.section}><h2>A place for the table</h2><p>Gameplay tools are being rebuilt. These entry choices do not change your account roles or Campaign permissions.</p></CardPanel>
    <nav className={styles.links} aria-label="Convergence return navigation"><Link href="/convergence/communication">Campaign Communication</Link><Link href="/access">Return to Pathways</Link></nav>
  </main>;
}
