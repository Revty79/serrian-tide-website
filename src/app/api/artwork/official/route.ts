import {artworkIdentity,officialArtworkFilters} from "@/features/worlds/official-artwork-model";
import {inspectOfficialArtwork,listOfficialArtwork,officialArtworkCollections} from "@/features/worlds/official-artwork-service";
import {changeOfficialArtwork} from "@/features/worlds/official-artwork-changes";
import {boundedArtworkBody} from "@/features/worlds/artwork-http";
import {worldRequest} from "@/features/worlds/http";
import {WorldError} from "@/features/worlds/world-errors";

export const dynamic="force-dynamic";

export async function GET(request:Request) {
  return worldRequest(request,false,userId=>{
    const query=Object.fromEntries(new URL(request.url).searchParams);
    if (query.id) return inspectOfficialArtwork(userId,artworkIdentity.parse({id:query.id,collectionId:query.collectionId,kind:query.kind}));
    if (query.collections==="1") return officialArtworkCollections(userId,officialArtworkFilters.pick({search:true,collection:true}).parse(query));
    return listOfficialArtwork(userId,officialArtworkFilters.parse(query));
  });
}

export async function POST(request:Request) {
  return worldRequest(request,true,async userId=>{
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new WorldError("Submit a JSON artwork command.",415);
    const body=await boundedArtworkBody(request,32*1024);
    return changeOfficialArtwork(userId,JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(body)));
  });
}
