import {worldRequest} from "@/features/worlds/http";
import {listArtwork,readArtworkCollection,changeArtwork,exportArtwork,artworkRecipient} from "@/features/worlds/artwork-library-service";
import {boundedArtworkBody} from "@/features/worlds/artwork-http";
import {WorldError} from "@/features/worlds/world-errors";
import {libraryArtworkKinds} from "@/features/map-rendering/artwork-package";
import {z} from "zod";
export const dynamic="force-dynamic";
export async function GET(request:Request){return worldRequest(request,false,async userId=>{const q=new URL(request.url).searchParams,id=q.get("id"),version=q.has("version")?Number(q.get("version")):undefined;if(q.has("recipient")&&id)return artworkRecipient(userId,id,version??1,q.get("recipient")!);if(q.has("export")&&id)return new Response(new Uint8Array(await exportArtwork(userId,id,version)),{headers:{"Content-Type":"application/zip","Cache-Control":"private, no-store, max-age=0","Vary":"Cookie","Content-Disposition":"attachment; filename=serrian-artwork.zip"}});return id?readArtworkCollection(userId,id,version,Number(q.get("historyOffset")??0)):listArtwork(userId,Number(q.get("offset")??0),q.get("managed")==="1",q.get("q")??"",z.enum(libraryArtworkKinds).optional().parse(q.get("purpose")||undefined));});}
export async function POST(request:Request){return worldRequest(request,true,async userId=>{if(!request.headers.get("content-type")?.startsWith("application/json"))throw new WorldError("Submit a JSON artwork command.",415);return changeArtwork(userId,JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await boundedArtworkBody(request,2*1024*1024))));});}
