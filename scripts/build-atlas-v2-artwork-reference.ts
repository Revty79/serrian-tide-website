import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { bundledArtwork, bundledArtworkDownload, bundledArtworkImage } from "../src/features/map-rendering/bundled-artwork";
import { artworkPackage, type PackageAsset } from "../src/features/map-rendering/artwork-package";
import { exportXml } from "../src/features/worlds/atlas-export-image";
import { starterFrame, starterFrameIsObject } from "../src/features/map-rendering/starter-artwork";
import { MAP_FAMILIES } from "../src/features/map-rendering/map-family";

const root = "public/atlas-v2";
const packagePath = "/atlas-v2/packages/serrian-starter-v2.zip";
const buildingUses = {
  Terrain: "Terrain and backgrounds", Structures: "Building exteriors and placement anchors",
  "Rail vehicles": "Matching train consist", "Rail connections": "Couplings or door/entrance markers",
  "Railway track": "Cardinal painted rail networks",
  Access: "Entrance markers for separately connected maps",
  Utilities: "Utility passages and infrastructure",
  Furniture: "Room arrangements and portable construction kits",
} as Record<string,string>;

async function collect(input: {
  collectionId: string; collectionName: string; atlasAssetId: string; runtimeVersion: number; asset: PackageAsset;
  sheet: string; portable: string | null; sources: string[]; limitations?: string;
  availability?: "built-in" | "retained" | "import";
}) {
  const { asset } = input;
  const bytes = await readFile(`public${input.sheet}`);
  const image = await sharp(bytes).metadata();
  if (image.width !== asset.slicing.columns * 64 || image.height !== asset.slicing.rows * 64) throw Error(`Incorrect reference sheet for ${asset.name}`);
  return {
    collectionId: input.collectionId, collectionName: input.collectionName,
    assetId: input.atlasAssetId, assetName: asset.name, assetVersion: input.runtimeVersion, packageAssetId: asset.id,
    packageAssetVersion: asset.version, image: input.sheet, imageWidth: image.width, imageHeight: image.height,
    sha256: createHash("sha256").update(bytes).digest("hex"), portablePackage: input.portable,
    classification: asset.kind, availability: input.availability??"built-in", workingPixels: 64, columns: asset.slicing.columns, rows: asset.slicing.rows,
    families: asset.families, genres: asset.genres, license: asset.license, sources: input.sources,
    limitations: input.limitations ?? "Logical footprints and anchors are editable on placement. Connect map entrances explicitly.",
    transitionDefinitions: asset.autotiles, animations: asset.animations,
    frames: asset.frames.map((frame) => ({
      ...frame,
      classification: asset.kind === "object-sheet" || input.atlasAssetId === "starter" && starterFrameIsObject(input.runtimeVersion,frame.index) ? "object" : "terrain",
      imageCrop: { x: frame.index % asset.slicing.columns * 64, y: Math.floor(frame.index / asset.slicing.columns) * 64, width: 64, height: 64 },
      constructionUse: buildingUses[frame.category] ?? (asset.kind === "object-sheet" ? "Place as an editable object or landmark" : "Paint as a tile or repeat as a background"),
    })),
  };
}

async function main() {
  const starter = artworkPackage.parse(JSON.parse(await readFile(`${root}/starter/v2/manifest.json`, "utf8")));
  const [original, genre] = starter.assets;
  const legacyAsset = {
    ...original, name: "Village and wilderness (original)",
    families: [...MAP_FAMILIES], slicing: { ...original.slicing, columns: 4, rows: 4 },
    frames: Array.from({ length: 16 }, (_, index) => {
      const frame = starterFrame(1,index);
      return { ...frame, category: starterFrameIsObject(1,index) ? "Structures" : "Terrain", footprint: [...frame.footprint], anchor: [...frame.anchor] };
    }) as PackageAsset["frames"],
    autotiles: [],
  };
  const environmentAssets = bundledArtwork.map(pack => ({
    collectionId: pack.id, collectionName: pack.name, atlasAssetId: pack.asset.id, runtimeVersion: pack.asset.version,
    asset: pack.asset, sheet: bundledArtworkImage(pack,64), portable: bundledArtworkDownload(pack),
    sources: [pack.slug==="fences" ? "scripts/atlas-v2-fence-art.ts" : ["rail-track","utility-pipes"].includes(pack.slug) ? "scripts/atlas-v2-rail-track-art.ts" : `/atlas-v2/environments/sources/${pack.slug}.png`,
      "/atlas-v2/environments/sources/generation.json", ...(pack.slug==="celestial"?["/atlas-v2/environments/sources/fictional-planet.png"]:[])],
  }));
  const entries = await Promise.all([
    collect({
      collectionId: "serrian-village-starter",collectionName: "Original retained Atlas starter",
      atlasAssetId: "starter",runtimeVersion: 1,asset: legacyAsset,sheet: "/atlas-v2/starter/v1/tiles-64.png",portable: null,
      sources: ["/atlas-v2/starter/v1/provenance.json","/atlas-v2/starter/v1/source-alpha-v2.png"],
      availability: "retained", limitations: "Available on saved maps that use the original starter edition.",
    }),
    collect({ collectionId:starter.collection.id,collectionName:starter.collection.name,atlasAssetId:"starter",runtimeVersion:2, asset:original,
      sheet:"/atlas-v2/starter/v2/tiles-64.png",portable:packagePath,sources:["/atlas-v2/starter/v2/provenance/generation.json","/atlas-v2/starter/v2/manifest.json"] }),
    collect({ collectionId:starter.collection.id,collectionName:starter.collection.name,atlasAssetId:genre.id,runtimeVersion:genre.version,asset:genre,
      sheet:"/atlas-v2/starter/v2/genres-64.png",portable:packagePath,sources:["/atlas-v2/starter/v2/provenance/generation.json","/atlas-v2/starter/v2/sources/genre-examples.png"],
      availability: "import", limitations:"Available after importing the portable starter ZIP." }),
    ...environmentAssets.map(collect),
  ]);
  const frameCountsByAvailability = Object.fromEntries((["built-in","retained","import"] as const).map(availability=>[
    availability,entries.filter(entry=>entry.availability===availability).reduce((sum,entry)=>sum+entry.frames.length,0),
  ]));
  await writeFile(`${root}/inventory.json`,JSON.stringify({
    version:1, name:"Serrian Tide Atlas permanent artwork", scope:"Delivered built-in and retained Atlas V2 map artwork. Disposable fixtures are excluded.",
    workingPixels:64, frameCount:entries.reduce((sum,entry)=>sum+entry.frames.length,0), frameCountsByAvailability, assets:entries,
  },null,2)+"\n");
  const sections=entries.map(entry=>`<section><h2>${exportXml(entry.assetName)}</h2><p>${exportXml(entry.families.join(" · "))}</p><p>${exportXml(entry.limitations)}</p>${entry.portablePackage?`<a href="${entry.portablePackage}" download>Download this collection</a>`:""}<ul>${entry.frames.map(frame=>{
    const left = entry.columns > 1 ? frame.index % entry.columns * 100 / (entry.columns - 1) : 0;
    const top = entry.rows > 1 ? Math.floor(frame.index / entry.columns) * 100 / (entry.rows - 1) : 0;
    return `<li><span role="img" aria-label="${exportXml(frame.name)} preview" style="background-image:url('${entry.image}');background-size:${entry.columns*100}% ${entry.rows*100}%;background-position:${left}% ${top}%"></span><strong>${exportXml(frame.name)}</strong><small>${exportXml(frame.category)} · ${frame.footprint.join("×")} cells</small></li>`;
  }).join("")}</ul></section>`).join("");
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Atlas starter artwork reference</title>
<style>
:root{color-scheme:dark;background:#10151d;color:#f8f1e3;font:16px system-ui,sans-serif}main{max-width:75rem;margin:auto;padding:clamp(1rem,4vw,3rem)}
h1,h2{font-family:Georgia,serif;color:#ffe2a2}h1{font-size:clamp(2rem,5vw,3rem)}section{margin-top:2rem;border-top:1px solid #3b424f;padding-top:1rem}a{color:#f9d486}
ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr));gap:.7rem;padding:0;list-style:none}li{display:grid;gap:.3rem;align-content:start;padding:.7rem;border:1px solid #3b424f;border-radius:.55rem;background:#171f2b}
li span{display:block;width:64px;height:64px;margin-bottom:.3rem;image-rendering:pixelated;background-repeat:no-repeat;outline:1px solid #4a515c}small{color:#c7cbd2}p{max-width:85ch}
</style></head><body><main><h1>Atlas starter artwork</h1><p>${frameCountsByAvailability["built-in"]} built-in frames come with this release. The artwork search in Atlas shows how many your server can use on a map. The full inventory also includes ${frameCountsByAvailability.retained} frames from the original edition for retained maps and ${frameCountsByAvailability.import} modern and science-fiction frames in the optional starter ZIP.</p><a href="/atlas-v2/inventory.json">Download the complete inventory</a>${sections}</main></body></html>
`;
  await writeFile(`${root}/reference.html`,html);
}

main().catch(error=>{console.error(error);process.exitCode=1;});
