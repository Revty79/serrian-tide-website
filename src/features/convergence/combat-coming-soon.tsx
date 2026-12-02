import Link from "next/link";
import { combatComingSoonMessage } from "./retirement";

export function CombatComingSoon({ campaignId, sessionId, sceneId, characterId, role = "god" }: { campaignId?: number; sessionId?: number; sceneId?: number; characterId?: number; role?: "god" | "player" }) {
  const context = new URLSearchParams();
  if (campaignId) context.set("campaign", String(campaignId));
  if (sessionId) context.set("session", String(sessionId));
  if (sceneId) context.set("scene", String(sceneId));
  if (characterId) context.set("character", String(characterId));
  const suffix = context.size ? `?${context}` : "";
  return <section className="tabletop-readonly-notice" aria-label="Combat Coming Soon">
    <h2>Combat — Coming Soon</h2>
    <p>{combatComingSoonMessage}</p>
    <p>Existing combat definitions and history are retained. An unfinished legacy Combat Encounter may still block Scene or Session completion; no outcome is invented and no record is silently finalized.</p>
    {role === "player" ? <Link href={`/convergence/play${suffix}`}>Back to Player gameplay</Link> : <>
      <Link href={`/convergence/god/prepare${suffix}`}>Back to preparation</Link>
      {campaignId ? <p><Link href={`/convergence/god/run-active${suffix}`}>Back to active noncombat play</Link></p> : null}
    </>}
  </section>;
}
