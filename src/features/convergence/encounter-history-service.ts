import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { campaign, campaignPlayer } from "@/db/campaign-schema";
import { campaignCharacter } from "@/db/realm-schema";
import { campaignSessionEncounter as encounter, campaignSessionEncounterParticipant as member } from "@/db/tabletop-operations-schema";

/** Projection only: no combat runtime, Initiative reconstruction or execution. */
export async function readPlayerEncounterHistory(characterId: number, userId: string) {
  return db.select({ id: encounter.id, title: encounter.title, status: encounter.status }).from(encounter)
    .innerJoin(member, and(eq(member.encounterId, encounter.id), eq(member.characterId, characterId)))
    .innerJoin(campaignCharacter, and(eq(campaignCharacter.id, characterId), eq(campaignCharacter.campaignId, encounter.campaignId), eq(campaignCharacter.playerUserId, userId), eq(campaignCharacter.isNpc, false), isNull(campaignCharacter.archivedAt)))
    .innerJoin(campaign, and(eq(campaign.id, encounter.campaignId), isNull(campaign.archivedAt)))
    .innerJoin(campaignPlayer, and(eq(campaignPlayer.campaignId, encounter.campaignId), eq(campaignPlayer.userId, userId)))
    .orderBy(desc(encounter.id));
}
