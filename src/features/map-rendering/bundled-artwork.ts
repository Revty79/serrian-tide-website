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
