import { z } from "zod";
import { PIXEL_PORTABLE_BYTES } from "@/features/map-rendering/pixel-map-portable";
import { boundedArtworkBody, withArtworkUploadSlot } from "@/features/worlds/artwork-http";
import { worldRequest } from "@/features/worlds/http";
import { exportPixelMapPackage, importPixelMapPackage, inspectPixelMapPackage } from "@/features/worlds/pixel-map-portable-service";
import { WorldError } from "@/features/worlds/world-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ worldId: string }> };

export async function GET(request: Request, { params }: Context) {
  return worldRequest(request,false,async userId=>{
    const q=new URL(request.url).searchParams,worldId=z.uuid().parse((await params).worldId);
    if(request.headers.get("X-World-Actor")!==userId) throw new WorldError("Open the export controls from this signed-in World.",403);
    const id=z.uuid().parse(q.get("id")),revision=z.number().int().positive().parse(Number(q.get("revision")));
    const bytes=await exportPixelMapPackage(userId,worldId,id,revision);
    return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"application/zip","Content-Disposition":`attachment; filename="atlas-map-r${revision}.zip"`}});
  });
}

export async function POST(request: Request, { params }: Context) {
  return worldRequest(request,true,async userId=>{
    const q=new URL(request.url).searchParams,worldId=z.uuid().parse((await params).worldId);
    if(request.headers.get("content-type")!=="application/zip") throw new WorldError("Choose an Atlas editable map ZIP.",415);
    return withArtworkUploadSlot(async()=>{
      const bytes=await boundedArtworkBody(request,PIXEL_PORTABLE_BYTES);
      if(q.has("import")) return importPixelMapPackage(userId,worldId,bytes,JSON.parse(q.get("import")!));
      const {pack,missingArtwork,sha256}=await inspectPixelMapPackage(userId,worldId,bytes);
      return {name:pack.name,width:pack.document.width,height:pack.document.height,family:pack.document.family,origin:pack.origin,missingArtwork,sha256};
    });
  });
}
