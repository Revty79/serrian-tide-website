import "server-only";
import { MAP_BODY_CACHE_BYTES, refineTerrainOverview } from "@/features/map-rendering/map-body-cache";
import {workingMapImage} from "./map-image-storage";
import {imageEdges} from "@/features/map-rendering/map-images";
import {informationCells} from "@/features/map-rendering/map-information";
import { db } from "@/db";
import { bundledArtworkById } from "@/features/map-rendering/bundled-artwork";
import { mapReader, type MapDocument,type MapChunk } from "@/features/map-rendering/map-document";
import {
  pixelExportDetailFits, type PixelMapExportOptions,
} from "@/features/map-rendering/pixel-map-export";
import { readPixelArtworkObject } from "./artwork-library-service";
import { readBuiltInPixelArtwork } from "./atlas-asset-storage";
import { getPixelMap, getPixelMapWindow } from "./pixel-map-service";
import { assetRightsId, mandatorySourceCredits, rightsProblems, rightsSources } from "./source-rights-store";
import { worldReadAccess } from "./world-service";
import { WorldError } from "./world-errors";

export async function preparePixelMapExport(userId: string, worldId: string, options: PixelMapExportOptions) {
  const { permission } = await worldReadAccess(userId, worldId, false, "atlas");
  const ordinary = options.audience === "player";
  if (permission.role !== "owner" && permission.role !== "editor") {
    throw new WorldError("Map export requires an Atlas authoring grant from the World owner.", 403);
  }
  if (!ordinary && (!permission.canCreateWorld || !permission.protectedContent)) {
    throw new WorldError("A G.O.D. with protected World access is required for referee exports.", 403);
  }
  const read = () => getPixelMap(userId, worldId, options.mapId, ordinary ? undefined : options.revision, ordinary, true, true);
  const map = await read();
  if (ordinary && map.revision !== options.revision) throw new WorldError("The saved map has a newer revision. Reopen it before exporting.", 409);
  if (ordinary && map.archived) throw new WorldError("Archive history is available to authorized authors.", 404);
  const { area } = options;
  if (area.x + area.width > map.document.width || area.y + area.height > map.document.height) {
    throw new WorldError("Keep the export area inside the saved map.", 400);
  }
  if (options.rendering === "detail" && !pixelExportDetailFits(area)) {
    throw new WorldError("Choose a smaller detail area, or select the overview for large maps.", 413);
  }
  if (options.grid && Math.max(area.width, area.height) > 512) throw new WorldError("Choose a smaller area for a cell grid, or turn off the grid for this overview.", 413);
  if (options.format === "pdf" && options.print === "tiled" && (map.document.family !== "tactical" || options.rendering !== "detail")) {
    throw new WorldError("Exact tiled printing uses a detailed tactical map. Choose Fit to page for this export.", 400);
  }
  const layers = map.document.layers.filter(layer => options.layers.length ? options.layers.includes(layer.id) : layer.visible);
  if(options.information&&(ordinary||options.rendering!=="detail"))throw new WorldError("Gameplay overlays require a detailed referee export.",403);
  const images=(map.document.images??[]).filter(p=>options.layers.length?options.layers.includes(p.id):p.visible)
    .map(p=>({...p,visible:true,at:map.document.layers.slice(0,p.at).filter(l=>layers.some(k=>k.id===l.id)).length}));
  if ((!layers.length&&!images.length) || options.layers.some(id => ![...layers,...images].some(layer => layer.id === id))) {
    throw new WorldError("Choose available layers from this saved map.", 400);
  }
  const included = new Set(layers.map(layer => layer.id));
  const chunkEdge = 32;
  const references = Object.fromEntries(Object.entries(map.document.chunks).filter(([key]) => {
    const [layer, column, row] = key.split(":");
    const x = Number(column) * chunkEdge, y = Number(row) * chunkEdge;
    return included.has(layer) && x < area.x + area.width && x + chunkEdge > area.x
      && y < area.y + area.height && y + chunkEdge > area.y;
  }));
  const document:MapDocument = {
    ...map.document, images, layers: layers.map(layer => ({ ...layer, visible: true })), chunks: references,
    objects: map.document.objects.filter(object => included.has(object.layer)),
    geography: map.document.geography?.filter(feature => included.has(feature.layer) && feature.visible),
  };
  const bodies: Record<string, MapChunk> = {};
  // Render native brush islands over the illustration at the same precision
  // as the fitted editor. The export detail and gameplay gates stay separate.
  if (options.rendering === "detail" || refineTerrainOverview(document)) {
    if (!map.windowed) {
      for (const hash of new Set(Object.values(references))) {
        if (!map.bodies[hash]) throw new WorldError("A saved export chunk is unavailable. Reopen the map and retry.", 409);
        bodies[hash] = map.bodies[hash];
      }
    } else {
      let bytes=0;
      const painted=Object.keys(references).map(key=>key.split(":").slice(1).map(Number));
      const x0 = Math.floor(area.x / chunkEdge), y0 = Math.floor(area.y / chunkEdge);
      const x1 = Math.floor((area.x + area.width - 1) / chunkEdge), y1 = Math.floor((area.y + area.height - 1) / chunkEdge);
      const across = x1 - x0 + 1, down = Math.max(1, Math.floor(16 / Math.min(across, 16)));
      for (let y = y0; y <= y1; y += down) for (let x = x0; x <= x1; x += 16) {
        const window = { x, y, across: Math.min(16, x1 - x + 1), down: Math.min(down, y1 - y + 1) };
        if(!painted.some(([cx,cy])=>cx>=x&&cx<x+window.across&&cy>=y&&cy<y+window.down))continue;
        const saved = await getPixelMapWindow(userId, worldId, map.id, map.revision, window, ordinary);
        for (const [key, hash] of Object.entries(saved.chunks)) {
          if (!included.has(key.split(":")[0])) continue;
          if (references[key] !== hash) throw new WorldError("The visible map changed during export. Reopen its saved appearance.", 409);
          if(bodies[hash])continue;
          if(!saved.bodies[hash])throw new WorldError("A saved export chunk is unavailable. Reopen the map and retry.",409);
          bytes+=Buffer.byteLength(JSON.stringify(saved.bodies[hash]));
          if(options.rendering==="overview"&&bytes>MAP_BODY_CACHE_BYTES)throw new WorldError("This painted overview exceeds the export memory allowance. Choose a smaller area or fewer layers.",413);
          bodies[hash] = saved.bodies[hash];
        }
      }
    }
    if(Object.values(references).some(hash=>!bodies[hash]))throw new WorldError("The saved map changed during export. Reopen the map and retry.",409);
  }
  const pins = new Map(document.artwork.map(pin => [pin.id, pin]));
  const artIds = new Set<string>(images.map(p=>p.artwork));
  for (const layer of document.layers) if (layer.background) artIds.add(layer.background.artwork);
  for (const object of document.objects) artIds.add(object.tile.artwork);
  for (const feature of document.geography ?? []) if ("tile" in feature) artIds.add(feature.tile.artwork);
  for (const body of Object.values(bodies)) for (const [, , tile] of body.runs) artIds.add(tile.artwork);
  if (options.rendering === "overview") for (const hash of new Set(Object.values(references))) {
    for (const id of map.overviews?.[hash]?.artwork ?? []) artIds.add(id);
  }
  const assets = new Map<string, string>(), credits: string[] = [];
  const checkRights = async () => {
    const sourceIds = [];
    for (const art of artIds) if (art !== "starter" && !bundledArtworkById(art)) {
      const pin = pins.get(art);
      if (!pin) throw new WorldError("A painted tile has lost its exact artwork version.", 409);
      sourceIds.push(await assetRightsId(db, art, pin.version));
    }
    const sources = sourceIds.length ? await rightsSources(db, sourceIds) : [];
    const use = options.format === "pdf" ? "print" : "digital-images";
    const problems = rightsProblems(sources, ["display", use], true);
    if (problems.length || sources.some(source => source.ownerId !== userId && !source.reviews[0]?.outputVerified)) {
      throw new WorldError("The exact artwork version is unavailable for this image or print export. Check its output permissions.", 403);
    }
    return mandatorySourceCredits(sources);
  };
  credits.push(...await checkRights());
  let bytesRead = 0;
  for (const id of artIds) {
    const pin = pins.get(id);
    if (!pin) throw new WorldError("A required map artwork pin is unavailable.", 409);
    const bundled = bundledArtworkById(id);
    const builtIn = id === "starter" || !!bundled;
    if (builtIn) credits.push(bundled?.asset.license.credits ?? "Serrian Tide built-in starter artwork");
    const planes=images.filter(p=>p.artwork===id);
    const target=Math.min(4096,Math.max(...planes.map(p=>Math.min(p.detail,options.longEdge*Math.max(p.width,p.height)/Math.max(area.width,area.height)))));
    const edge=imageEdges.find(value=>value>=target)??4096;
    const bytes = builtIn ? await readBuiltInPixelArtwork(pin) : pin.image?await workingMapImage(id,pin.version,edge,planes.every(p=>p.sampling==="nearest")):await readPixelArtworkObject(id, pin.version);
    bytesRead += bytes.length;
    if (bytesRead > 16 * 1024 * 1024) throw new WorldError("The exact source artwork exceeds the export allowance. Export fewer layers or a smaller map area.", 413);
    assets.set(id, `data:image/png;base64,${bytes.toString("base64")}`);
  }
  return {
    title: map.name, document, assets,
    reader: {...mapReader(document, bodies, String(map.revision), () => "", map.overviews, options.rendering === "overview"),
      ...(options.information?{information:function* (box:{x0:number;y0:number;x1:number;y1:number}){
        for(const l of layers)yield* informationCells({document,bodies},l.id,box);
      }}:{})},
    credits: [...new Set(credits)],
    async recheck() {
      const current = await read();
      if (current.revision !== map.revision || current.protected !== map.protected || current.archived !== map.archived) {
        throw new WorldError("Access or the saved map changed during export. Reopen the saved appearance.", 409);
      }
      await checkRights();
    },
  };
}
