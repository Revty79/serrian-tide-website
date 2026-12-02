import {z} from "zod";
import {worldRequest} from "@/features/worlds/http";
import {applyWorldGameplay,gameplayCandidates,gameplayNpcChoices,previewWorldGameplay} from "@/features/worlds/world-gameplay-service";
export const dynamic="force-dynamic";
type Context={params:Promise<{worldId:string}>};
export async function GET(request:Request,{params}:Context){return worldRequest(request,false,async userId=>{const q=new URL(request.url).searchParams,worldId=z.string().uuid().parse((await params).worldId),page={search:q.get("search")??"",offset:Number(q.get("offset")??0)};return q.get("options")==="1"?gameplayNpcChoices(userId,worldId,{...page,kind:q.get("kind")}):gameplayCandidates(userId,worldId,{family:q.get("family")??"town",...page});});}
export async function POST(request:Request,{params}:Context){return worldRequest(request,true,async userId=>{const body=z.discriminatedUnion("action",[z.object({action:z.literal("preview"),config:z.unknown()}).strict(),z.object({action:z.literal("apply"),command:z.unknown()}).strict()]).parse(await request.json()),worldId=z.string().uuid().parse((await params).worldId);return body.action==="preview"?previewWorldGameplay(userId,worldId,body.config):applyWorldGameplay(userId,worldId,body.command);});}
