import { Directory } from "@/features/navigation/directory/dashboard";
import styles from "@/features/navigation/directory/entrance.module.css";
import { redirect } from "next/navigation";

import { listCampaignsForGod } from "@/app/heavens/campaigns/actions";
import { requireGodOrAdminAccessContext } from "@/lib/server-access";

import { HeavensCampaignControl } from "./heavens-campaign-control";

const coreTools = [
  {
    title: "RACES",
    subtitle: "Peoples",
    description: "Create and manage playable Races, attribute caps, movement, quirks, and racial Skills.",
    href: "/heavens/races",
  },
  {
    title: "SKILLS",
    subtitle: "Abilities",
    description: "Manage every Serrian Tide Skill, including magical and specialized abilities.",
    href: "/heavens/skills",
  },
  {
    title: "DERIVED ABILITIES",
    subtitle: "Milestones",
    description: "Create abilities automatically gained when Characters meet campaign-approved mechanical requirements.",
    href: "/heavens/derived-abilities",
  },
  {
    title: "EQUIPMENT",
    subtitle: "Arsenal",
    description: "Create weapons, armor, and general Equipment with full combat profiles.",
    href: "/heavens/equipment",
  },
  {
    title: "INVENTORY",
    subtitle: "Items",
    description: "Create and manage all non-equipment Inventory content and relationships.",
    href: "/heavens/inventory",
  },
  {
    title: "CREATURES",
    subtitle: "Bestiary",
    description: "Create and manage Creatures, attacks, hit locations, defenses, variants, and CR.",
    href: "/heavens/creatures",
  },
  {
    title: "NPCS",
    subtitle: "Characters",
    description: "Create Race NPCs and independent Creature NPC individuals inside Campaigns.",
    href: "/heavens/npcs",
    wide: true,
  },
];

export default async function HeavensPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; player?: string }>;
}) {
  const { session, roles } = await requireGodOrAdminAccessContext().catch(() => redirect("/access"));
  const campaigns = await listCampaignsForGod();
  const query = await searchParams;
  const requestedCampaignId = Number(query.campaign);
  const initialCampaignId = Number.isInteger(requestedCampaignId) && requestedCampaignId > 0
    ? requestedCampaignId
    : null;

  const cards = coreTools.map(tool => {
    const key = tool.href.split("/").at(-1)!;
    return {
      ...tool, key,
      scene: key === "npcs" ? undefined : "office-" + key,
      tip: key === "creatures"
        ? "Build a Creature here. To use one in a game, open Convergence as G.O.D. and choose the Campaign for your session."
        : undefined,
    };
  });

  return (
    <Directory username={session.user.username ?? session.user.name} cards={cards}
      section={{
        title: "The Heavens", subtitle: "G.O.D. Creation Portal",
        guide: [
          { target: "campaign-choice", title: "Campaign Control", content: "Choose a Campaign to see its players, or select Create Campaign to start one." },
          { target: "player-choice", title: "Players", content: "Choose a player to see their Characters. Add Player lets you invite someone to this Campaign." },
          { target: "character-choice", title: "Characters", content: "Open an active Character, start a new one or switch to Archived to find a previous Character." },
        ],
      }}>
      <section className={styles.control} aria-labelledby="campaign-title">
        <h2 id="campaign-title">Campaign Control</h2>
        <HeavensCampaignControl canRunTable={roles.includes("god")}
          actorId={session.user.id}
          campaigns={campaigns}
          initialCampaignId={initialCampaignId}
          initialPlayerUserId={query.player ?? null}
        />
      </section>
      <h2 className={styles.group}>Creation Libraries</h2>
    </Directory>
  );
}
