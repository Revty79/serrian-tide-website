import type { SerrianAppRole } from "./authenticated-navigation";

export type AccessDestinationCard = {
  key: string;
  role?: SerrianAppRole;
  title: string;
  subtitle: string;
  href: string;
  description: string;
};

const ROLE_ACCESS_CARDS: readonly AccessDestinationCard[] = [
  {
    key: "admin",
    role: "admin",
    title: "ADMIN",
    subtitle: "System Administration",
    href: "/admin",
    description: "Manage Serrian Tide users, permissions, and system-level administration.",
  },
  {
    key: "heavens",
    role: "god",
    title: "THE HEAVENS",
    subtitle: "G.O.D. Access",
    href: "/heavens",
    description: "Create and manage Campaigns, catalogs, NPCs and the records behind your game.",
  },
  {
    key: "realms",
    role: "player",
    title: "THE REALMS",
    subtitle: "Player Access",
    href: "/realms",
    description: "Create and manage your Characters, advancement, Spellbooks and magic tools.",
  },
];

export const WORLDS_ACCESS_CARD: AccessDestinationCard = {
  key: "worlds",
  title: "WORLDS",
  subtitle: "World Building",
  href: "/worlds",
  description: "Discover the narrative home for your worlds: their people, places, histories, and stories.",
};

export const CROSSROADS_ACCESS_CARD: AccessDestinationCard = {
  key: "crossroads",
  title: "THE COMMONS",
  subtitle: "Communication Center",
  href: "/commons",
  description: "Connect with the Serrian Tide community.",
};

export const CONVERGENCE_ACCESS_CARD: AccessDestinationCard = {
  key: "convergence",
  title: "CONVERGENCE",
  subtitle: "Campaign Gameplay",
  href: "/convergence",
  description: "Where worlds meet and legends unfold.",
};

export function getAccessDestinationCards(
  roles: readonly SerrianAppRole[],
  worldsInvitation=false,
): AccessDestinationCard[] {
  const roleSet = new Set(roles);
  return [
    ...ROLE_ACCESS_CARDS.filter((card) => card.role && roleSet.has(card.role)),
    ...(roleSet.size && (roleSet.has("god") || roleSet.has("admin") || worldsInvitation) ? [WORLDS_ACCESS_CARD] : []),
    ...(roleSet.size ? [CROSSROADS_ACCESS_CARD] : []),
    CONVERGENCE_ACCESS_CARD,
  ];
}
