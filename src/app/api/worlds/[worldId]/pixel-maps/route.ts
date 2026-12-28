import {pixelMapConnections} from "@/features/worlds/pixel-map-connections";
import {changeMapTransition,getMapTransitions} from "@/features/worlds/pixel-map-transitions";
import { worldRequest } from "@/features/worlds/http";
import { listPixelMaps, getPixelMap, getPixelMapWindow, changePixelMap, pixelMapHistory, changePixelMapAppearance } from "@/features/worlds/pixel-map-service";
import { listPixelMapAppearances, pixelMapAppearancesAvailable } from "@/features/worlds/pixel-map-appearances";
import { WorldError } from "@/features/worlds/world-errors";
import { ordinaryKnowledge } from "@/features/worlds/knowledge-preview";
import { MAP_LIMITS } from "@/features/map-rendering/map-document";
import { z } from "zod";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ worldId: string }> };
export async function GET(request: Request, { params }: Context) {
  return worldRequest(request, false, async userId => {
    const worldId = z.string().uuid().parse((await params).worldId);
    const q = new URL(request.url).searchParams, mapId = q.get("id"), ordinary = ordinaryKnowledge(q);
    if (q.has("appearances")) {
      return listPixelMapAppearances(userId, worldId, z.uuid().parse(mapId), z.uuid().parse(q.get("timeline")), ordinary);
    }
    if(q.has("entrances")){if(!mapId)throw new WorldError("Choose a map.",400);return getMapTransitions(userId,worldId,z.uuid().parse(mapId),q.get("archived")==="1",ordinary,Number(q.get("offset")??0));}
    if(q.has("connections")){if(!mapId)throw new WorldError("Choose a map.",400);return pixelMapConnections(userId,worldId,z.uuid().parse(mapId),Number(q.get("offset")??0),ordinary,q.get("reviewShift")==="1");}
    if (q.has("history")) {
      if (!mapId || ordinary) throw new WorldError("Map history requires the full authoring view.", 403);
      return pixelMapHistory(userId, worldId, mapId, Number(q.get("offset") ?? 0), Number(q.get("checkpointOffset") ?? 0));
    }
    if (q.has("window")) {
      if (!mapId || !["revision", "x", "y", "across", "down"].every(key => q.get(key)?.trim())) {
        throw new WorldError("Choose a saved map, revision and chunk area.", 400);
      }
      const window = { x: Number(q.get("x")), y: Number(q.get("y")), across: Number(q.get("across")), down: Number(q.get("down")) };
      return getPixelMapWindow(userId, worldId, mapId, Number(q.get("revision")), window, ordinary);
    }
    if (mapId && q.has("activeAppearance") && await pixelMapAppearancesAvailable()) {
      const appearances = await listPixelMapAppearances(userId, worldId, mapId, z.uuid().parse(q.get("timeline")), ordinary);
      return getPixelMap(userId, worldId, appearances.activeId, undefined, ordinary, q.get("manifest")==="1");
    }
    return mapId
      ? getPixelMap(userId, worldId, mapId, q.has("revision") ? Number(q.get("revision")) : undefined, ordinary, q.get("manifest")==="1")
      : listPixelMaps(userId, worldId, q.get("archived") === "1", Number(q.get("offset") ?? 0), ordinary, q.get("q")??"");
  });
}
export async function POST(request: Request, { params }: Context) { return worldRequest(request, true, async userId => { if (!request.headers.get("content-type")?.startsWith("application/json")) throw new WorldError("Submit a JSON map request.", 415); const reader = request.body?.getReader(); if (!reader) throw new WorldError("A map request is required.", 400); const decoder = new TextDecoder("utf-8", { fatal: true }); let size = 0, text = ""; try { for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > MAP_LIMITS.requestBytes) { await reader.cancel(); throw new WorldError("Map request exceeds 8 MiB. Your draft is retained.", 413); } text += decoder.decode(part.value, { stream: true }); } text += decoder.decode(); } finally { reader.releaseLock(); } const worldId=z.uuid().parse((await params).worldId),payload=JSON.parse(text);const q=new URL(request.url).searchParams; if(q.has("appearances"))return changePixelMapAppearance(userId,worldId,payload); return q.has("entrances")?changeMapTransition(userId,worldId,payload):changePixelMap(userId,worldId,payload); }); }
