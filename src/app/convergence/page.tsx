import { Entrance } from "@/features/navigation/directory/entrance";
import { convergenceIdentity } from "@/features/convergence/foundation-service";
import { Inbox } from "@/features/tabletop-session/welcome";
import { invitations } from "@/features/tabletop-session/membership";
import { db } from "@/db";
import Link from "next/link";
import { NavigationCard } from "@/components/cards";
import styles from "./convergence.module.css";

export const metadata = { title: "Convergence | Serrian Tide", description: "Where worlds meet and legends unfold." };

export default async function ConvergencePage() {
  const identity=await convergenceIdentity();
  const inbox=identity.roles.includes("player")?await db.transaction(tx=>invitations(tx,identity.session.user.id)):[];
  return <main className={styles.page}>
    <Entrance scene="convergence" title="Convergence" eyebrow="Serrian Tide" steps={[
      { target: "join-play", title: "Play", content: "Choose a Campaign you belong to and a Character assigned to you." },
      { target: "join-god", title: "Prepare or run a game", content: "G.O.D.s can prepare a Session, start an improvised adventure or return to a live table." },
      { target: "join-chat", title: "Talk to the group", content: "Campaign conversations stay available between Sessions." },
    ]}><p>Where worlds meet and legends unfold.</p></Entrance>
    <div className={styles.entries}>
      <div id="join-play"><NavigationCard href="/convergence/play" title="I'm Here to Play" subtitle="Player Access" description="Choose one of your Campaigns and Characters. Join your table, review your sheet and respond to checks." /></div>
      <div id="join-god"><NavigationCard href="/convergence/god" title="I'm Here as G.O.D." subtitle="G.O.D. Access" description="Prepare a Session or run a live table for a Campaign you own." /></div>
      <div id="join-chat"><NavigationCard href="/convergence/communication" title="Campaign Communication" subtitle="Conversation" description="Open your Campaign channels and direct messages, even between Sessions." /></div>
    </div>
    <Inbox invitations={inbox}/>
    <nav className={styles.links} aria-label="Convergence return navigation"><Link href="/access">Return to Pathways</Link></nav>
  </main>;
}
