import { bundledArtworkCatalog } from "./bundled-artwork-catalog";
import type { PackageAsset } from "./artwork-package";
import type { MapArtwork } from "./model";

type ImageReceipt = { sha256: string; bytes: number };
export type BundledArtworkPack = {
  slug: string;
  id: string;
  version: number;
  name: string;
  description: string;
  asset: PackageAsset;
  output: Record<MapArtwork["framePixels"], ImageReceipt>;
};

export const bundledArtwork: readonly BundledArtworkPack[] = bundledArtworkCatalog;
const terrain = bundledArtwork.find(pack=>pack.slug==="terrain")!;
const terrainOverviewColors = [
  "#65595b", "#bf985d", "#a2a862", "#637d64", "#778954", "#4d694e", "#567947", "#d2d9dc",
  "#284a68", "#5e99a3", "#b3ab87", "#a5c9d4", "#686c77", "#8c8272", "#737780", "#0b1120",
] as const;

export function bundledOverviewColor(id:string,version:number,frame:number) {
  return id===terrain.asset.id&&version===terrain.asset.version&&frame!==15?terrainOverviewColors[frame]:undefined;
}

export function bundledArtworkById(id: string) {
  return bundledArtwork.find(pack => pack.asset.id === id);
}

export function bundledArtworkImage(pack: BundledArtworkPack, pixels: MapArtwork["framePixels"]) {
  return `/atlas-v2/environments/${pack.slug}/v${pack.version}/tiles-${pixels}.png`;
}

export function bundledArtworkDownload(pack: BundledArtworkPack) {
  return `/atlas-v2/environments/${pack.slug}/v${pack.version}/package.zip`;
}

export function bundledArtworkPin(pack: BundledArtworkPack): Omit<MapArtwork,"url"> {
  const {framePixels,columns,rows}=pack.asset.slicing;
  return {id:pack.asset.id,version:pack.asset.version,framePixels,columns,rows};
}

export function matchesBundledArtwork(pin: Omit<MapArtwork,"url">) {
  const pack = bundledArtworkById(pin.id);
  return !!pack && pack.asset.version === pin.version && pack.asset.slicing.columns === pin.columns
    && pack.asset.slicing.rows === pin.rows && (pin.framePixels === 32 || pin.framePixels === 64 || pin.framePixels === 128);
}
