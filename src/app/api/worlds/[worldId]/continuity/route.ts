import { worldRequest } from "@/features/worlds/http";
import { continuityWorkspace } from "@/features/worlds/world-continuity-workspace-service";
import { z } from "zod";
export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{worldId:string}>}){return worldRequest(request,false,async userId=>continuityWorkspace(userId,z.string().uuid().parse((await params).worldId),z.coerce.number().int().min(0).max(20000).parse(new URL(request.url).searchParams.get("offset")??0),new URL(request.url).searchParams.get("review")==="1"));}
