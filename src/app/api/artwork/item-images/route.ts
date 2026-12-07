import { z } from "zod";
import { itemIllustrations } from "@/features/appearances/appearance-service";
import { worldRequest } from "@/features/worlds/http";

const id = z.coerce.number().int().positive().max(2147483647);
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return worldRequest(request,false,async userId=>{
    const query = new URL(request.url).searchParams;
    const ids = z.array(id).min(1).max(48).parse(query.getAll("item"));
    const campaign = query.has("campaign") ? id.parse(query.get("campaign")) : undefined;
    return itemIllustrations(userId,[...new Set(ids)],campaign);
  });
}
