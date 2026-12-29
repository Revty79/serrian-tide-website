"use server";

import { revalidatePath } from "next/cache";
import { Refusal } from "@/features/tabletop-session/authority";
import { db } from "@/db";
import { submitResponse } from "@/features/tabletop-multiplayer/rolls";
import type { LiveStamp } from "@/features/tabletop-multiplayer/model";
import type { RollMethod, RollVisibility } from "@/features/tabletop-operations/roll-runtime";
import { requirePlayer } from "@/lib/server-access";

export async function recordPlayerTabletopFreeRoll(
  characterId: number,
  input: {
    method: RollMethod;
    visibility: Exclude<RollVisibility, "god-only">;
    enteredTotal?: number | null;
    label?: string;
    idempotencyKey: string;
  },
  stamp: LiveStamp,
) {
  const access = await requirePlayer();
  const result = await db.transaction(tx=>submitResponse(tx,access.user.id,characterId,stamp,{...input,kind:"general"}))
    .catch((error:unknown)=>{
      if(error instanceof Refusal)return {status:"refused" as const,message:error.message};
      throw error;
    });
  revalidatePath("/realms/tabletop");
  revalidatePath(`/realms/characters/${characterId}`);
  return result;
}
