import Link from "next/link";
import styles from "./convergence.module.css";

export const metadata = { title: "Convergence | Serrian Tide", description: "Where worlds meet and legends unfold." };

export default function ConvergencePage() {
  return <main className={styles.page}>
    <header className={styles.header}><p className={styles.eyebrow}>Serrian Tide</p><h1>Convergence</h1><p>Where worlds meet and legends unfold.</p></header>
    <div className={styles.choices}>
      <Link className={styles.card} href="/convergence/play"><h2>I&apos;m Here to Play</h2><p>Choose one of your Campaigns and Characters. Your future gameplay workspace begins here.</p></Link>
      <Link className={styles.card} href="/convergence/god"><h2>I&apos;m Here as G.O.D.</h2><p>Find the preparation and live-session foundations for Campaigns you own.</p></Link>
    </div>
    <section className={styles.section}><h2>A place for the table</h2><p>Gameplay tools are being rebuilt. These entry choices do not change your account roles or Campaign permissions.</p></section>
    <nav className={styles.links} aria-label="Convergence return navigation"><Link href="/convergence/communication">Campaign Communication</Link><Link href="/access">Return to Pathways</Link></nav>
  </main>;
}
