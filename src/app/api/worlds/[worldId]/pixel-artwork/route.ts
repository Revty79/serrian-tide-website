import {workingMapImage} from "@/features/worlds/map-image-storage";
import {z} from "zod";
import {db} from "@/db";
import {and,eq} from "drizzle-orm";
import {atlasPixelArtwork} from "@/db/world-pixel-map-schema";
import {worldRequest} from "@/features/worlds/http";
import {worldReadAccess} from "@/features/worlds/world-service";
import {worldOrdinaryContent} from "@/features/worlds/world-access-service";
import {pixelMapArtworkPinned} from "@/features/worlds/pixel-map-service";
import {pixelArtworkEntitled,readPixelArtworkObject} from "@/features/worlds/artwork-library-service";
import {assertSourceUse,assetRightsId} from "@/features/worlds/source-rights-store";
import {pixelImageResponse} from "@/features/worlds/artwork-http";
import {WorldError} from "@/features/worlds/world-errors";
export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{worldId:string}>}){return worldRequest(request,false,async userId=>{const worldId=z.uuid().parse((await params).worldId),q=new URL(request.url).searchParams,id=z.uuid().parse(q.get("id")),version=z.number().int().positive().parse(Number(q.get("version"))),mapId=z.uuid().parse(q.get("mapId")),ordinary=q.get("ordinary")==="1";await worldReadAccess(userId,worldId,false,"atlas");const retained=await pixelMapArtworkPinned(userId,worldId,mapId,id,version,q.has("revision")?Number(q.get("revision")):undefined,ordinary);if(!retained&&(worldOrdinaryContent(worldId,ordinary)||!await pixelArtworkEntitled(db,userId,id,version)))throw new WorldError("This artwork is unavailable in this map.",404);await assertSourceUse(db,await assetRightsId(db,id,version),["display"]);if(q.get("metadata")==="1"){const[row]=await db.select({manifest:atlasPixelArtwork.manifest}).from(atlasPixelArtwork).where(and(eq(atlasPixelArtwork.assetId,id),eq(atlasPixelArtwork.version,version)));if(!row)throw new WorldError("The pinned artwork manifest is unavailable.",404);await worldReadAccess(userId,worldId,false,"atlas");return row.manifest;}const bytes=q.has("edge")?await workingMapImage(id,version,Number(q.get("edge")),q.get("sampling")==="nearest"):await readPixelArtworkObject(id,version);await worldReadAccess(userId,worldId,false,"atlas");return pixelImageResponse(bytes);});}
