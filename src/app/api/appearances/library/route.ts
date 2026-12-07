import { z } from "zod";
import { spriteBodyFamily, spriteLayerOrder } from "@/features/appearances/sprite-artwork";
import { spriteReference } from "@/features/appearances/sprite-appearance";
import { listSpriteArtwork, readAssignableSprite } from "@/features/appearances/sprite-library-service";
import { worldRequest } from "@/features/worlds/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return worldRequest(request, false, async userId => {
    const query = new URL(request.url).searchParams;
    if (query.has("asset")) {
      const ref = spriteReference.parse({
        collectionId: query.get("collection"), collectionVersion: Number(query.get("collectionVersion")),
        assetId: query.get("asset"), assetVersion: Number(query.get("assetVersion")),
      });
      return readAssignableSprite(userId, ref);
    }
    return listSpriteArtwork(userId, {
      family: spriteBodyFamily.optional().parse(query.get("family") ?? undefined),
      kind: z.enum(["body", "layer", "figure", "complete"]).optional().parse(query.get("kind") ?? undefined),
      alignment: spriteBodyFamily.optional().parse(query.get("alignment") ?? undefined),
      component: z.enum(spriteLayerOrder).optional().parse(query.get("component") ?? undefined),
      gear: z.enum(["yes", "no"]).transform(value => value === "yes").optional().parse(query.get("gear") ?? undefined),
      uploaded: query.get("source") === "uploaded",
      search: z.string().max(120).parse(query.get("search") ?? ""),
      offset: z.coerce.number().int().min(0).max(10000).parse(query.get("offset") ?? 0),
    });
  });
}
