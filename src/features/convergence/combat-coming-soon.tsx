import Link from "next/link";
import { combatComingSoonMessage } from "./retirement";

export function CombatComingSoon({ campaignId }: { campaignId?: number }) {
  return <section className="tabletop-readonly-notice" aria-label="Combat Coming Soon">
    <h2>Combat — Coming Soon</h2>
    <p>{combatComingSoonMessage}</p>
    <p>Existing combat definitions and history are retained. An unfinished legacy Combat Encounter may still block Scene or Session completion; no outcome is invented and no record is silently finalized.</p>
    <Link href={`/convergence/god/prepare${campaignId ? `?campaign=${campaignId}` : ""}`}>Back to preparation</Link>
    {campaignId ? <p><Link href={`/convergence/god/run-active?campaign=${campaignId}`}>Back to active noncombat play</Link></p> : null}
  </section>;
}
