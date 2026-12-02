import { z } from "zod";
import { worldRequest } from "@/features/worlds/http";
import { campaignContinuities, changeContinuityAssociation, initializeWorldContinuity, previewWorldContinuity } from "@/features/worlds/world-continuity-service";
export const dynamic = "force-dynamic";
export async function GET(request: Request) { return worldRequest(request, false, userId => campaignContinuities(userId, z.coerce.number().int().positive().max(2147483647).parse(new URL(request.url).searchParams.get("campaignId")))); }
export async function POST(request: Request) {
  return worldRequest(request, true, async userId => {
    const body = await request.json();
    if (body?.action === "association") { const parsed=z.object({action:z.literal("association"),command:z.unknown()}).strict().parse(body);return changeContinuityAssociation(userId,parsed.command); }
    if (body?.action === "preview") { const { action: _, ...input } = z.object({ action: z.literal("preview"), campaignId: z.number().int().positive().max(2147483647).nullable(), config: z.unknown() }).strict().parse(body); void _; return previewWorldContinuity(userId, input); }
    if (body?.action === "initialize") { const command = z.object({ action: z.literal("initialize"), requestId: z.string().uuid(), previewId: z.string().uuid(), confirm: z.literal(true), campaignId: z.number().int().positive().max(2147483647) }).strict().parse(body); const { action: _, ...input } = command; void _; return initializeWorldContinuity(userId, input); }
    throw new z.ZodError([{ code: "custom", path: ["action"], message: "Choose a reviewed continuity operation." }]);
  });
}
