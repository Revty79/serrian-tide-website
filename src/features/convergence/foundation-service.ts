import "server-only";
import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { userRole } from "@/db/authorization-schema";
import { requireSession } from "@/lib/server-access";
import { listCharactersForCampaign, listGodCampaigns, listPlayerCampaigns } from "@/app/characters/actions";
import { convergenceSelectionId } from "./foundation";

export async function convergenceIdentity() {
  const session = await requireSession().catch(() => redirect("/login"));
  const assignments = await db.select({ role: userRole.role }).from(userRole).where(eq(userRole.userId, session.user.id));
  return { session, roles: assignments.map(({ role }) => role) };
}

export async function convergenceFoundation(mode: "player" | "god", query: { campaign?: string | string[]; character?: string | string[] }) {
  const identity = await convergenceIdentity();
  let campaignId: number | null, characterId: number | null;
  try { campaignId = convergenceSelectionId(query.campaign); characterId = convergenceSelectionId(query.character); } catch { notFound(); }
  const eligible = identity.roles.includes(mode);
  const campaigns = !eligible ? [] : mode === "god" ? await listGodCampaigns() : await listPlayerCampaigns();
  const selectedCampaign = campaigns.find(({ id }) => id === campaignId) ?? null;
  if (eligible && campaignId !== null && !selectedCampaign) notFound();
  const characters = eligible && mode === "player" && selectedCampaign ? await listCharactersForCampaign(selectedCampaign.id) : [];
  const selectedCharacter = characters.find(({ id }) => id === characterId) ?? null;
  if (eligible && characterId !== null && !selectedCharacter) notFound();
  return { ...identity, eligible, campaigns, selectedCampaign, characters, selectedCharacter };
}
