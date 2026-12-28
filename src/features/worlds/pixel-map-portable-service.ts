import {projectImages,setImages} from "@/features/map-rendering/map-images";
import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/db";
import { matchesBundledArtwork } from "@/features/map-rendering/bundled-artwork";
import { mapDocument, type MapDocument } from "@/features/map-rendering/map-document";
import { pixelMapPortable, PIXEL_PORTABLE_BYTES } from "@/features/map-rendering/pixel-map-portable";
import { readArtworkZip, writeArtworkZip } from "./artwork-zip";
import { pixelArtworkEntitled, pixelArtworkSourceExportEntitled } from "./artwork-library-service";
import { changePixelMap, getPixelMap } from "./pixel-map-service";
import { hiddenMapPlaces, ordinaryExportObject, ordinaryMapGeography } from "./pixel-map-geography";
import { assetRightsId, assertSourceUse } from "./source-rights-store";
import { worldReadAccess } from "./world-service";
import { worldContentHash } from "./world-continuity-codec";
import { WorldError } from "./world-errors";

async function author(userId: string, worldId: string) {
  const { permission } = await worldReadAccess(userId, worldId, false, "atlas");
  if (!permission.protectedContent || !["owner","editor"].includes(permission.role)) {
    throw new WorldError("Editable map packages require full Atlas authoring access.",403);
  }
}

async function checkArtwork(userId: string, document: MapDocument, exporting: boolean) {
  const missing = [];
  for (const pin of document.artwork.filter(a=>a.id!=="starter"&&!matchesBundledArtwork(a))) {
    const allowed = exporting
      ? await pixelArtworkSourceExportEntitled(db,userId,pin.id,pin.version)
      : await pixelArtworkEntitled(db,userId,pin.id,pin.version);
    if (!allowed) missing.push({ id:pin.id, version:pin.version });
    else await assertSourceUse(db,await assetRightsId(db,pin.id,pin.version),["display","editable-data"]);
  }
  return missing;
}

export async function exportPixelMapPackage(userId: string, worldId: string, mapId: string, revision: number) {
  await author(userId,worldId);
  const manifest = await getPixelMap(userId,worldId,mapId,revision,false,true);
  if (Object.keys(manifest.document.chunks).length>128) throw new WorldError("A portable map holds at most 128 painted chunks. Export a smaller map or download its image.",413);
  const map = await getPixelMap(userId,worldId,mapId,revision);
  const protectedPlaces = await hiddenMapPlaces(db,worldId);
  const visible = new Set(map.document.layers.filter(layer=>layer.visible).map(layer=>layer.id));
  if (!visible.size) throw new WorldError("Show a layer before exporting its editable map.",409);
  const document = ordinaryMapGeography(structuredClone(map.document),protectedPlaces,true);
  if(document.images)Object.assign(document,setImages(document,projectImages(document,new Set()).images??[]));
  delete document.parent;
  delete document.level;
  document.layers = document.layers.filter(layer=>visible.has(layer.id)).map(layer=>({...layer,locked:false}));
  document.objects = document.objects.filter(object=>visible.has(object.layer)&&ordinaryExportObject(object,protectedPlaces)).map(object=>({
    ...object,mechanics:{},
    ...(object.structure?{structure:{...object.structure,townId:null,placeId:null,shopId:null,geographyId:null}}:{}),
  }));
  if (document.geography) document.geography = document.geography.map(feature=>({...feature,geographyId:null}));
  const selected = Object.entries(document.chunks).filter(([key])=>visible.has(key.split(":")[0]));
  const bodies: typeof map.bodies = {};
  document.chunks = Object.fromEntries(selected.map(([key,hash])=>{
    const chunk = {...map.bodies[hash],mechanics:{}}, portableHash = worldContentHash(chunk);
    bodies[portableHash] = chunk;
    return [key,portableHash];
  }));
  const used = new Set([
    ...document.images?.map(p=>p.artwork)??[],
    ...document.layers.flatMap(layer=>layer.background?[layer.background.artwork]:[]),
    ...document.objects.map(object=>object.tile.artwork),
    ...document.geography?.flatMap(feature=>"tile"in feature?[feature.tile.artwork]:[])??[],
    ...Object.values(bodies).flatMap(chunk=>chunk.runs.map(([, , tile])=>tile.artwork)),
  ]);
  if (used.size) document.artwork = document.artwork.filter(pin=>used.has(pin.id));
  const denied = await checkArtwork(userId,document,true);
  if (denied.length) throw new WorldError("This map uses artwork without editable-package rights for this account.",403);
  const pack = pixelMapPortable.parse({
    format:"serrian-atlas-map",version:1,name:map.name,origin:map.locationId?"saved-appearance":"saved-location",document,bodies,
  });
  const manifestBytes = Buffer.from(JSON.stringify(pack));
  if (manifestBytes.length>PIXEL_PORTABLE_BYTES-512) throw new WorldError("This saved map exceeds the editable package allowance. Export a smaller map.",413);
  await author(userId,worldId);
  if ((await checkArtwork(userId,document,true)).length) throw new WorldError("Artwork package export access changed. Review your current grants.",403);
  return writeArtworkZip(new Map([["manifest.json",manifestBytes]]));
}

export async function inspectPixelMapPackage(userId: string, worldId: string, bytes: Buffer) {
  await author(userId,worldId);
  let manifest;
  try {
    const files = readArtworkZip(bytes,{manifestOnly:true});
    manifest = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(files.get("manifest.json")));
  } catch {
    throw new WorldError("Choose a complete Atlas editable map ZIP with a valid manifest. Import artwork collections separately.",400);
  }
  const pack = pixelMapPortable.parse(manifest);
  for (const [hash,body] of Object.entries(pack.bodies)) if (worldContentHash(body)!==hash) throw new WorldError("A painted chunk failed its checksum. Supply the verified original package.",400);
  const missingArtwork = await checkArtwork(userId,pack.document,false);
  return {pack,missingArtwork,sha256:createHash("sha256").update(bytes).digest("hex")};
}

function remapPortableMap(document: MapDocument, identity: (id: string) => string) {
  return mapDocument.parse({
    ...document,
    layers: document.layers.map(layer=>({...layer,id:identity(layer.id)})),
    objects: document.objects.map(object=>({...object,id:identity(object.id),layer:identity(object.layer),
      ...(object.structure?.interior?{structure:{...object.structure,interior:{...object.structure.interior,id:identity(object.structure.interior.id)}}}:{}),
    })),
    ...(document.geography?{geography:document.geography.map(feature=>({...feature,id:identity(feature.id),layer:identity(feature.layer)}))}:{}),
    chunks: Object.fromEntries(Object.entries(document.chunks).map(([key,hash])=>{
      const [layer,x,y]=key.split(":");return [`${identity(layer)}:${x}:${y}`,hash];
    })),
  });
}

const importOptions = z.object({ mapId:z.uuid(),requestId:z.uuid(),name:z.string().trim().min(1).max(160),sha256:z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export async function importPixelMapPackage(userId: string, worldId: string, bytes: Buffer, options: unknown) {
  const input = importOptions.parse(options);
  const {pack,missingArtwork,sha256} = await inspectPixelMapPackage(userId,worldId,bytes);
  if (sha256!==input.sha256) throw new WorldError("The selected ZIP changed. Preview it again before importing.",409);
  if (missingArtwork.length) throw new WorldError("Import or receive permission for every exact artwork version before importing this map.",409);
  const identity = (id: string) => {
    const hash = createHash("sha256").update(`${input.mapId}/${id}`).digest("hex");
    return `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`;
  };
  return changePixelMap(userId,worldId,{
    action:"create",requestId:input.requestId,mapId:input.mapId,name:input.name,description:"",
    protected:true,geographyId:null,document:remapPortableMap(pack.document,identity),bodies:pack.bodies,
  });
}
