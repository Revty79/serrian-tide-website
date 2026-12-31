"use server";

import { revalidatePath } from "next/cache";

import { submitResponse, boundPlayer } from "@/features/tabletop-multiplayer/rolls";
import { guardPlay } from "@/features/tabletop-multiplayer/state";
import type { LiveStamp } from "@/features/tabletop-multiplayer/model";
import { db } from "@/db";
import {
  callHighLowInTransaction,
  readPlayerCalledCheckWorkspaceInTransaction,
  type CalledRollAnswerInput,
} from "@/features/tabletop-operations/called-check-service";
import type { HighLowSide } from "@/features/tabletop-operations/called-check";
import { publishTabletopInvalidationInTransaction } from "@/features/tabletop-operations/tabletop-live-events";
import { requirePlayer } from "@/lib/server-access";

function refreshCharacter(characterId: number): void {
  revalidatePath("/realms/tabletop");
  revalidatePath(`/realms/characters/${characterId}`);
  revalidatePath(`/realms/characters/${characterId}/encounter`);
}

async function mutatePlayerCalledCheck<T>(
  characterId: number,
  work: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0], userId: string) => Promise<T>,
): Promise<T> {
  const access = await requirePlayer();
  const result = await db.transaction(async (tx) => {
    const changed = await work(tx, access.user.id);
    const view = await readPlayerCalledCheckWorkspaceInTransaction(tx, characterId, access.user.id);
    if (view) await publishTabletopInvalidationInTransaction(tx, {
      campaignId: view.session.campaignId,
      sessionId: view.session.id,
      sceneId: null,
      encounterId: null,
      characterIds: [characterId],
      category: "called-check",
    });
    return changed;
  });
  refreshCharacter(characterId);
  return result;
}

export async function getPlayerCalledCheckWorkspace(characterId: number) {
  const access = await requirePlayer();
  return db.transaction((tx) => readPlayerCalledCheckWorkspaceInTransaction(tx, characterId, access.user.id));
}

async function respond(kind:"called"|"high",characterId:number,input:CalledRollAnswerInput,stamp:LiveStamp){
  const access=await requirePlayer();
  const result=await db.transaction(tx=>submitResponse(tx,access.user.id,characterId,stamp,
    {...input,kind,method:input.method??"random"}));
  refreshCharacter(characterId);
  return result;
}

export async function answerPlayerCalledCheck(characterId: number, input: CalledRollAnswerInput, stamp:LiveStamp) {
  return respond("called",characterId,input,stamp);
}

export async function lockPlayerHighLowCall(characterId: number, input: { requestId: number; side: HighLowSide; idempotencyKey: string }, stamp:LiveStamp): Promise<void> {
  await mutatePlayerCalledCheck(characterId, async (tx, userId) => {
    await boundPlayer(tx,userId,characterId,stamp);
    await guardPlay(tx,stamp.session,stamp,characterId,true);
    const view=await readPlayerCalledCheckWorkspaceInTransaction(tx,characterId,userId);
    if(!view?.highLow.some(r=>r.id===input.requestId && r.participantCharacterId===characterId))throw new Error("Unavailable request.");
    await callHighLowInTransaction(tx, userId, characterId, input);
  });
}

export async function answerPlayerHighLow(characterId: number, input: CalledRollAnswerInput,stamp:LiveStamp) {
  return respond("high",characterId,input,stamp);
}
