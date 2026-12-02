import { z } from "zod";
import { worldRequest } from "@/features/worlds/http";
import { createSourceRelease, sourceReleaseChoices, sourceTimelineChoices, sourceWorldChoices } from "@/features/worlds/world-source-release-service";
import { db } from "@/db";
import { continuitySchemaAvailable } from "@/features/worlds/world-continuity-state";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return worldRequest(request, false, async userId => {
    const q = new URL(request.url).searchParams, options = { search: q.get("search") ?? "", offset: z.coerce.number().int().min(0).max(10000).parse(q.get("offset") ?? 0), ...(q.get("worldId") ? { worldId: z.string().uuid().parse(q.get("worldId")) } : {}) };
    if(q.has("timelines")&&options.worldId)return sourceTimelineChoices(userId,options.worldId);
    return { ready:await continuitySchemaAvailable(db), ...await sourceReleaseChoices(userId, options), ...await sourceWorldChoices(userId, options) };
  });
}
export async function POST(request: Request) { return worldRequest(request, true, async userId => createSourceRelease(userId, await request.json())); }
