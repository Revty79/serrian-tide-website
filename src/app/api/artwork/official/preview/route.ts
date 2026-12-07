import {z} from "zod";
import {artworkIdentity} from "@/features/worlds/official-artwork-model";
import {officialArtworkPreview} from "@/features/worlds/official-artwork-preview-service";
import {pixelImageResponse} from "@/features/worlds/artwork-http";
import {worldRequest} from "@/features/worlds/http";

export const dynamic="force-dynamic";

export async function GET(request:Request) {
  return worldRequest(request,false,async userId=>{
    const q=new URL(request.url).searchParams;
    const identity=artworkIdentity.parse({collectionId:q.get("collectionId"),id:q.get("id"),kind:q.get("kind")});
    const edition=z.coerce.number().int().positive().max(1000000);
    return pixelImageResponse(await officialArtworkPreview(userId,identity,edition.parse(q.get("collectionVersion")),edition.parse(q.get("version")),q.get("small")==="1"));
  });
}
