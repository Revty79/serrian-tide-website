import { z } from "zod";
import { db } from "@/db";
import { appearanceTargetKind } from "@/features/appearances/appearance-target";
import { readAppearance, readAppearanceImage, saveAppearance } from "@/features/appearances/appearance-service";
import { spriteReference } from "@/features/appearances/sprite-appearance";
import { boundedArtworkBody, pixelImageResponse } from "@/features/worlds/artwork-http";
import { worldRequest } from "@/features/worlds/http";
import { currentWorldUsageActor } from "@/features/worlds/world-usage-service";

export const dynamic = "force-dynamic";
const identity = z.coerce.number().int().min(1).max(2147483647);

function target(query: URLSearchParams) {
  return { kind: appearanceTargetKind.parse(query.get("kind")), id: identity.parse(query.get("id")) };
}

export async function GET(request: Request) {
  return worldRequest(request, false, async userId => {
    const query = new URL(request.url).searchParams;
    const subject = target(query);
    if (!query.has("asset")) return readAppearance(userId, subject);
    const ref = spriteReference.parse({
      collectionId: query.get("collection"), collectionVersion: identity.parse(query.get("collectionVersion")),
      assetId: query.get("asset"), assetVersion: identity.parse(query.get("assetVersion")),
    });
    return pixelImageResponse(await readAppearanceImage(userId, subject, identity.parse(query.get("revision")), ref));
  });
}

export async function POST(request: Request) {
  return worldRequest(request, true, async userId => {
    const subject = target(new URL(request.url).searchParams);
    const raw = await boundedArtworkBody(request, 65536);
    const command = z.strictObject({ revision: z.number().int().min(0).max(2147483646), document: z.json() }).parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)));
    return db.transaction(async tx => {
      await currentWorldUsageActor(tx, userId, true);
      const revision = await saveAppearance(tx, userId, subject, command.revision, command.document);
      await currentWorldUsageActor(tx, userId, true);
      return { revision };
    });
  });
}
