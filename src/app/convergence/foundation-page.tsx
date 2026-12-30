import { Entrance } from "@/features/navigation/directory/entrance";
import { Inbox } from "@/features/tabletop-session/welcome";
import { invitations } from "@/features/tabletop-session/membership";
import { db } from "@/db";
import Link from "next/link";
import { CardPanel, NavigationCard } from "@/components/cards";
import { ContextSelectForm } from "@/components/context-select-form";
import { convergenceFoundation } from "@/features/convergence/foundation-service";
import { convergenceGodHref } from "@/features/convergence/foundation";
import styles from "./convergence.module.css";

export type FoundationQuery = { campaign?: string | string[]; character?: string | string[] };
export async function FoundationPage({ mode, workspace, query }: { mode: "player" | "god"; workspace?: "prepare" | "run-active"; query: FoundationQuery }) {
  const data = await convergenceFoundation(mode, query);
  const title = mode === "player" ? "I'm Here to Play" : workspace === "prepare" ? "Prepare" : workspace === "run-active" ? "Run Active" : "I'm Here as G.O.D.";
  const action = mode === "player" ? "/convergence/play" : workspace ? `/convergence/god/${workspace}` : "/convergence/god";
  const inbox=data.roles.includes("player")?await db.transaction(tx=>invitations(tx,data.session.user.id)):[];
  return <main className={styles.page}>
    <Entrance scene={mode === "god" ? "office-campaigns" : "realms"} title={title}
      eyebrow={mode === "god" ? "Convergence · G.O.D." : "Convergence · Player"} steps={[
        { target: "section-heading", title, content: !data.eligible ? "Check the access message below. Use Back to Convergence to choose another path." : mode === "god" ? "Choose a Campaign you own. Prepare keeps your drafts, and Run Active takes you to the live table." : "Choose your Campaign first, then your assigned Character." },
        { target: "convergence-campaign", title: "Your Campaign", content: "Only active Campaigns available to this account appear here." },
        { target: "choose-hero", title: "Choose a Character", content: "Open your Character sheet or continue to play with this Character." },
        { target: "god-paths", title: "Session tools", content: "Use Prepare to plan a Session or Quick Start to improvise. Return to the Campaign Chronicle for earlier events." },
      ]}/>
    {!data.eligible ? <CardPanel className={styles.section}><h2>{mode === "god" ? "G.O.D. access is not assigned" : "Player access is not assigned"}</h2><p>This account does not currently have the {mode === "god" ? "G.O.D." : "Player"} role. Choosing this entry does not grant it. Your existing account and Campaign permissions remain in effect.</p>{mode === "god" && data.roles.includes("admin") ? <p>Administrator tools remain available in Heavens. Administrator access alone does not make this account a Campaign-owning G.O.D.</p> : null}</CardPanel> : <>
      <CardPanel className={styles.section} aria-labelledby="convergence-campaign"><h2 id="convergence-campaign">Choose a Campaign</h2>
        <p>{mode === "god" ? "Only active Campaigns you own appear here." : "Only active Campaigns whose membership includes this account appear here."}</p>
        {data.campaigns.length ? <ContextSelectForm className={styles.form} action={action} fallbackLabel="Choose Campaign">
          <label className="st-field">Campaign<select className="st-control" key={data.selectedCampaign?.id ?? "none"} name="campaign" defaultValue={data.selectedCampaign?.id ?? ""}><option value="">Choose a Campaign</option>{data.campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}</select></label>
        </ContextSelectForm> : <p>No eligible Campaigns are currently available.</p>}
        {data.selectedCampaign && <p>Selected Campaign · <strong>{data.selectedCampaign.name}</strong></p>}
      </CardPanel>
      {mode === "player" && data.selectedCampaign ? <CardPanel className={styles.section}><h2 id="choose-hero">Choose your Character</h2>
        {data.characters.length ? <ContextSelectForm className={styles.form} action={action} fallbackLabel="Choose Character">
          <input type="hidden" name="campaign" value={data.selectedCampaign.id} />
          <label className="st-field">Character<select className="st-control" key={`${data.selectedCampaign.id}:${data.selectedCharacter?.id ?? "none"}`} name="character" defaultValue={data.selectedCharacter?.id ?? ""}><option value="">Choose a Character</option>{data.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}</select></label>
        </ContextSelectForm> : <p>No active Player Character is assigned to this account in the selected Campaign. Existing Character management remains in Realms.</p>}
        {data.selectedCharacter ? <p>Selected Character: <strong>{data.selectedCharacter.name}</strong>. <Link href={`/realms/characters/${data.selectedCharacter.id}`}>Open existing Character sheet</Link></p> : null}
      </CardPanel> : null}
      {mode === "god" ? <div id="god-paths" className={styles.choices}>
        <NavigationCard href={convergenceGodHref("prepare", data.selectedCampaign?.id ?? null)} title="Prepare" subtitle="Campaign Preparation" description="Prepare existing Campaign Sessions, Scenes, Encounters and participants." />
        {data.selectedCampaign && <>
          <NavigationCard href={convergenceGodHref("prepare",data.selectedCampaign.id)+"&quick=1"} title="Quick Start" subtitle="Improvise" description="Review a new mapless Session with a few friends or start alone."/>
          <NavigationCard href={convergenceGodHref("prepare",data.selectedCampaign.id)+"&workspace=chronicle"} title="Campaign Chronicle" subtitle="History" description="Review Sessions, annotate events and check awards."/>
        </>}
        <NavigationCard href={convergenceGodHref("run-active", data.selectedCampaign?.id ?? null)} title="Run Active" subtitle="Live Noncombat Play" description="Run existing noncombat Sessions, Scenes, checks, shops and closeouts." />
      </div> : null}
      {data.selectedCampaign ? <CardPanel className={styles.section}><h2>Campaign Communication</h2><p>Use the existing Campaign channels without starting gameplay.</p><Link href={`/convergence/communication?campaign=${data.selectedCampaign.id}`}>Open Campaign Communication</Link></CardPanel> : null}
      <CardPanel className={styles.section}><h2>{mode === "player" ? "Choose your Player context" : "Choose your Campaign context"}</h2><p className={styles.notice}>{mode === "player" ? "Choose an authorized Campaign and your assigned Character to enter existing noncombat gameplay. Persistent Character tools remain available while no Session is active." : "Choose an authorized Campaign, then open Prepare or Run Active. Campaign creation and general management remain in Heavens."}</p></CardPanel>
    </>}
    <Inbox invitations={inbox}/>
    <nav className={styles.links} aria-label="Convergence return navigation"><Link href="/convergence">Back to Convergence</Link><Link href="/access">Return to Pathways</Link></nav>
  </main>;
}
