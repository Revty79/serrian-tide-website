import { z } from "zod";
import { visibleArtworkAssignments } from "@/features/appearances/appearance-service";
import { spriteReference } from "@/features/appearances/sprite-appearance";
import { worldRequest } from "@/features/worlds/http";

export const dynamic = "force-dynamic";
const version = z.coerce.number().int().positive().max(1000000);

export async function GET(request:Request){
  return worldRequest(request,false,async userId=>{
    const query=new URL(request.url).searchParams;
    const ref=spriteReference.parse({
      collectionId:query.get("collection"), collectionVersion:version.parse(query.get("collectionVersion")),
      assetId:query.get("asset"),assetVersion:version.parse(query.get("assetVersion")),
    });
    return visibleArtworkAssignments(userId,ref);
  });
}
