import {worldRequest} from "@/features/worlds/http";
import {artworkPreviewImage,artworkCollectionImage} from "@/features/worlds/artwork-library-service";
import {pixelImageResponse} from "@/features/worlds/artwork-http";
import {z} from "zod";
export const dynamic="force-dynamic";
export async function GET(request:Request){return worldRequest(request,false,async userId=>{const q=new URL(request.url).searchParams,asset=z.uuid().parse(q.get("asset"));return pixelImageResponse(q.has("preview")?await artworkPreviewImage(userId,z.uuid().parse(q.get("preview")),asset):await artworkCollectionImage(userId,z.uuid().parse(q.get("collection")),q.has("collectionVersion")?Number(q.get("collectionVersion")):undefined,asset,z.number().int().positive().parse(Number(q.get("version")))));});}
