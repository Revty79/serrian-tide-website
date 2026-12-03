import {worldRequest} from "@/features/worlds/http";
import {regionDefinitions,changeRegionDefinition} from "@/features/worlds/region-definitions-service";
import {ordinaryKnowledge} from "@/features/worlds/knowledge-preview";
import {z} from "zod";
export const dynamic="force-dynamic";
type Context={params:Promise<{worldId:string}>};
export async function GET(request:Request,{params}:Context){return worldRequest(request,false,async userId=>{const q=new URL(request.url).searchParams;return regionDefinitions(userId,z.string().uuid().parse((await params).worldId),{kind:q.get("kind")??"geography",townId:q.get("townId")||null,placeId:q.get("placeId")||null,parentId:q.get("parentId")||null,search:q.get("search")??"",offset:Number(q.get("offset")??0),archived:q.get("archived")==="1"},{review:q.get("review")==="1",ordinary:ordinaryKnowledge(q)});});}
export async function POST(request:Request,{params}:Context){return worldRequest(request,true,async userId=>changeRegionDefinition(userId,z.string().uuid().parse((await params).worldId),await request.json()));}
