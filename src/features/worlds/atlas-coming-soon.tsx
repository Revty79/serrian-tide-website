import Link from "next/link";
import { worldContextUrl, type WorldAtlasContext } from "./world-atlas-context";
import styles from "./atlas-coming-soon.module.css";

export function AtlasComingSoon({ worldId, context, compact = false }: {
  worldId: string;
  context?: WorldAtlasContext;
  compact?: boolean;
}) {
  const worldHref = context ? worldContextUrl(context, { tab: "overview" }) : `/worlds/${encodeURIComponent(worldId)}?tab=overview`;
  return <section className={`${styles.placeholder}${compact ? ` ${styles.compact}` : ""}`} aria-label="Atlas Coming Soon">
    <p className={styles.eyebrow}>Atlas</p>
    <h2>Coming Soon</h2>
    <p>Atlas is being redesigned to support the next generation of Serrian Tide worldbuilding and playable environments.</p>
    <nav aria-label="Atlas return navigation">
      <Link className="st-button is-secondary" href={worldHref}>Back to World</Link>
      <Link className="st-button is-ghost" href="/worlds">Worlds workspace</Link>
    </nav>
  </section>;
}
