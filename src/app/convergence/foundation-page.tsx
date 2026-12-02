import Link from "next/link";
import { convergenceFoundation } from "@/features/convergence/foundation-service";
import { convergenceGodHref } from "@/features/convergence/foundation";
import styles from "./convergence.module.css";

export type FoundationQuery = { campaign?: string | string[]; character?: string | string[] };
export async function FoundationPage({ mode, workspace, query }: { mode: "player" | "god"; workspace?: "prepare" | "run-active"; query: FoundationQuery }) {
  const data = await convergenceFoundation(mode, query);
  const title = mode === "player" ? "I'm Here to Play" : workspace === "prepare" ? "Prepare" : workspace === "run-active" ? "Run Active" : "I'm Here as G.O.D.";
  const action = mode === "player" ? "/convergence/play" : workspace ? `/convergence/god/${workspace}` : "/convergence/god";
  return <main className={styles.page}>
    <header className={styles.header}><p className={styles.eyebrow}>Convergence · {mode === "god" ? "G.O.D." : "Player"}</p><h1>{title}</h1></header>
    {!data.eligible ? <section className={styles.section}><h2>{mode === "god" ? "G.O.D. access is not assigned" : "Player access is not assigned"}</h2><p>This account does not currently have the {mode === "god" ? "G.O.D." : "Player"} role. Choosing this entry does not grant it. Your existing account and Campaign permissions remain in effect.</p>{mode === "god" && data.roles.includes("admin") ? <p>Administrator tools remain available in Heavens. Administrator access alone does not make this account a Campaign-owning G.O.D.</p> : null}</section> : <>
      <section className={styles.section} aria-labelledby="convergence-campaign"><h2 id="convergence-campaign">Choose a Campaign</h2>
        <p>{mode === "god" ? "Only active Campaigns you own appear here." : "Only active Campaigns whose membership includes this account appear here."}</p>
        {data.campaigns.length ? <form className={styles.form} method="get" action={action}>
          <label>Campaign<select name="campaign" defaultValue={data.selectedCampaign?.id ?? ""}><option value="">Choose a Campaign</option>{data.campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}</select></label>
          <button type="submit">Choose Campaign</button>
        </form> : <p>No eligible Campaigns are currently available.</p>}
      </section>
      {mode === "player" && data.selectedCampaign ? <section className={styles.section}><h2>Choose your Character</h2>
        {data.characters.length ? <form className={styles.form} method="get" action={action}>
          <input type="hidden" name="campaign" value={data.selectedCampaign.id} />
          <label>Character<select name="character" defaultValue={data.selectedCharacter?.id ?? ""}><option value="">Choose a Character</option>{data.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}</select></label>
          <button type="submit">Choose Character</button>
        </form> : <p>No active Player Character is assigned to this account in the selected Campaign. Existing Character management remains in Realms.</p>}
        {data.selectedCharacter ? <p>Selected Character: <strong>{data.selectedCharacter.name}</strong>. <Link href={`/realms/characters/${data.selectedCharacter.id}`}>Open existing Character sheet</Link></p> : null}
      </section> : null}
      {mode === "god" ? <div className={styles.choices}>
        <Link className={styles.card} href={convergenceGodHref("prepare", data.selectedCampaign?.id ?? null)}><h2>Prepare</h2><p>Prepare existing Campaign Sessions, Scenes, Encounters and participants.</p></Link>
        <Link className={styles.card} href={convergenceGodHref("run-active", data.selectedCampaign?.id ?? null)}><h2>Run Active</h2><p>Run existing noncombat Sessions, Scenes, checks, shops and closeouts.</p></Link>
      </div> : null}
      {data.selectedCampaign ? <section className={styles.section}><h2>Campaign Communication</h2><p>Use the existing Campaign channels without starting gameplay.</p><Link href={`/convergence/communication?campaign=${data.selectedCampaign.id}`}>Open Campaign Communication</Link></section> : null}
      <section className={styles.section}><h2>{mode === "player" ? "Choose your Player context" : "Choose your Campaign context"}</h2><p className={styles.notice}>{mode === "player" ? "Choose an authorized Campaign and your assigned Character to enter existing noncombat gameplay. Persistent Character tools remain available while no Session is active." : "Choose an authorized Campaign, then open Prepare or Run Active. Campaign creation and general management remain in Heavens."}</p></section>
    </>}
    <nav className={styles.links} aria-label="Convergence return navigation"><Link href="/convergence">Back to Convergence</Link><Link href="/access">Return to Pathways</Link></nav>
  </main>;
}
