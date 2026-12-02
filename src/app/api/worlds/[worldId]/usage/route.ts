import { z } from "zod";
import { worldRequest } from "@/features/worlds/http";
import { changeWorldUsageGrant, worldUsageGrants, worldUsageHistory } from "@/features/worlds/world-usage-service";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ worldId: string }> };
export async function GET(request: Request, context: Context) {
  return worldRequest(request, false, async userId => {
    const { worldId } = await context.params, q = new URL(request.url).searchParams;
    const offset = z.coerce.number().int().min(0).max(10000).parse(q.get("offset") ?? 0);
    return q.has("history") ? worldUsageHistory(userId, worldId, offset) : worldUsageGrants(userId, worldId, offset);
  });
}
export async function POST(request: Request, context: Context) {
  return worldRequest(request, true, async userId => changeWorldUsageGrant(userId, (await context.params).worldId, await request.json()));
}
