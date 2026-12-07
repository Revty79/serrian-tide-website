import type { ArtworkLicense, ArtworkPackage, PackageAsset } from "@/features/map-rendering/artwork-package";
import type { MapFamily } from "@/features/map-rendering/map-family";
import { allSpriteDirections, spriteDirections, standardSpriteClips, standardSpriteColumns, type SpriteArtwork } from "@/features/appearances/sprite-artwork";
import type { ResolvedSpriteArtwork } from "@/features/appearances/sprite-appearance";

export type ArtworkFile = { file: PackageAsset["file"]; width: number; height: number; hasTransparency: boolean };
export type ArtworkGrid = Pick<PackageAsset["slicing"], "columns" | "rows" | "width" | "height" | "spacing" | "margin">;
type FramePixels = PackageAsset["slicing"]["framePixels"];
type BodyLayer = Extract<SpriteArtwork, { kind: "layer" }>;
export const atlasArtworkCategories = ["Terrain", "Mountains and relief", "Plants and trees", "Water", "Roads and paths", "Buildings", "Walls", "Floors", "Doors and windows", "Furniture", "Vehicles", "Underground", "Celestial", "Objects"] as const;
export const connectionPieces = ["Single piece", "End pointing up", "End pointing right", "Corner up and right", "End pointing down", "Vertical straight", "Corner right and down", "Three ways open right", "End pointing left", "Corner up and left", "Horizontal straight", "Three ways open up", "Corner down and left", "Three ways open left", "Three ways open down", "Four-way crossing"] as const;

export type ArtworkPurpose =
  | { kind: "portrait"; subject: "race" | "creature" | "character" | "item" }
  | { kind: "body"; family: string; presentation?: "Masculine" | "Feminine"; locomotion: SpriteArtwork["locomotion"] }
  | { kind: "creature" | "preset" | "form"; family: string; locomotion: SpriteArtwork["locomotion"] }
  | { kind: "part"; body: ResolvedSpriteArtwork; component: BodyLayer["component"]; hiddenFacings?: BodyLayer["hiddenFacings"]; placement?: BodyLayer["placement"] }
  | { kind: "equipment"; body: ResolvedSpriteArtwork; equipment: NonNullable<BodyLayer["equipment"]>; placement?: BodyLayer["placement"] }
  | { kind: "map"; family: MapFamily; category: string; use: "object" | "tiles" | "connected"; connectionFrames?: number[]; connectionTurns?: number[]; placementSize?: [number, number] };

const nearestFrameSize = (size: number): FramePixels => size < 48 ? 32 : size < 96 ? 64 : 128;
const wholeImage = (source: ArtworkFile): ArtworkGrid => ({ width: source.width, height: source.height, columns: 1, rows: 1, spacing: 0, margin: 0 });
const tightlyPacked = (width: number, height: number, columns: number, rows: number): ArtworkGrid => ({ width: width / columns, height: height / rows, columns, rows, spacing: 0, margin: 0 });

export function recognizedSpriteGrid(width: number, height: number) {
  for (const [standard, rows] of [["cardinal-v1", spriteDirections.length], ["eight-direction-v1", allSpriteDirections.length]] as const) {
    const grid = tightlyPacked(width, height, standardSpriteColumns, rows);
    if (Number.isInteger(grid.width) && grid.width === grid.height && grid.width >= 16) return { standard, grid };
  }
  return null;
}

export function suggestedMapGrids(width: number, height: number) {
  return [32, 64, 128, 16, 48, 256].flatMap(size => {
    const columns = width / size, rows = height / size;
    return Number.isInteger(columns) && Number.isInteger(rows) && columns <= 64 && rows <= 64 && columns * rows > 0
      && columns * rows * nearestFrameSize(size) ** 2 <= 15728640 ? [tightlyPacked(width, height, columns, rows)] : [];
  });
}

export function ownArtworkLicense(creator: string, project: boolean): ArtworkLicense {
  const name = project ? "Serrian Tide project artwork" : "Original creator artwork";
  return {
    creator, copyright: creator, name, url: "https://github.com/Revty79/serrian-tide-website", source: project ? "Original project artwork supplied by an authorized Serrian Tide administrator." : "Original artwork supplied by its creator.",
    cost: "no-cost", credits: creator,
    terms: project ? "The creator authorizes display, modification, use in Serrian Tide projects, and editable export with attribution." : "The creator retains ownership and chooses who can view, use or export this collection.",
    display: true, modify: true, recipients: project, export: true,
  };
}

function spriteFor(purpose: Exclude<ArtworkPurpose, {kind:"map" | "portrait"}>, grid: ArtworkGrid, assetId: string): SpriteArtwork {
  if (purpose.kind === "part" || purpose.kind === "equipment") {
    const { bodyFamily, alignment, locomotion, visualWidth, visualHeight, movementStandard, clips } = purpose.body.sprite;
    return {
      kind: "layer", bodyFamily, alignment, locomotion, visualWidth, visualHeight, movementStandard, clips,
      component: purpose.kind === "part" ? purpose.component : "equipment",
      ...(purpose.kind === "part" ? { hiddenFacings: purpose.hiddenFacings } : { equipment: purpose.equipment }),
      placement: purpose.placement,
    };
  }
  const standard = recognizedSpriteGrid(grid.width * grid.columns, grid.height * grid.rows);
  const movementStandard = !grid.margin && !grid.spacing && standard?.grid.columns === grid.columns && standard.grid.rows === grid.rows ? standard.standard : undefined;
  const clips: SpriteArtwork["clips"] = movementStandard ? standardSpriteClips(movementStandard) : [{ direction: "south", motion: "idle", frames: [0], milliseconds: 480 }];
  const sprite = {
    bodyFamily: purpose.family, alignment: `body-${assetId}`, locomotion: movementStandard && purpose.locomotion !== "none" ? purpose.locomotion : movementStandard ? "walk" as const : "none" as const,
    movementStandard, clips, visualWidth: 1, visualHeight: purpose.kind === "body" || purpose.kind === "preset" ? 1.40625 : 1,
  };
  return purpose.kind === "body" ? { ...sprite, kind: "body" } : { ...sprite, kind: "complete" };
}

export function buildContextArtwork(input: {
  source: ArtworkFile; name: string; purpose: ArtworkPurpose; collectionId: string; assetId: string; license: ArtworkLicense;
  grid?: ArtworkGrid;
}): { manifest: ArtworkPackage; asset: PackageAsset } {
  const { source, purpose, name, collectionId, assetId, license } = input;
  const isSprite = purpose.kind !== "map" && purpose.kind !== "portrait";
  const body = purpose.kind === "part" || purpose.kind === "equipment" ? purpose.body : undefined;
  const suggested = isSprite ? recognizedSpriteGrid(source.width, source.height)?.grid
    : purpose.kind === "map" && purpose.use !== "object" ? suggestedMapGrids(source.width, source.height)[0] : undefined;
  const grid = body ? tightlyPacked(source.width, source.height, body.slicing.columns, body.slicing.rows) : input.grid ?? suggested ?? wholeImage(source);
  const { columns, rows, width, height } = grid;
  if (![columns,rows,width,height].every(n => Number.isSafeInteger(n) && n > 0) || columns * rows > (isSprite ? 64 : 4096)) throw Error("The selected arrangement does not divide this image evenly.");
  if (isSprite && !source.hasTransparency) throw Error("Use a PNG or WebP with a transparent background for a sprite.");
  if (body && (width !== height || purpose.kind === "equipment" && !body.sprite.movementStandard)) {
    throw Error("Use the selected body's template. This image does not have the same movement grid.");
  }
  const sprite = isSprite ? spriteFor(purpose, grid, assetId) : undefined;
  const framePixels = body ? nearestFrameSize(body.slicing.framePixels) : nearestFrameSize(Math.max(width,height));
  const category = purpose.kind === "map" ? purpose.category : purpose.kind === "portrait" ? "Illustrations" : "Sprites";
  const footprint: [number, number] = purpose.kind === "map" && purpose.use === "object" ? purpose.placementSize ?? [1,1] : [1,1];
  const family: MapFamily = purpose.kind === "map" ? purpose.family : "tactical";
  const asset: PackageAsset = {
    id: assetId, version: 1,
    kind: purpose.kind === "map" && purpose.use !== "object" ? "tile-sheet" : "object-sheet",
    name, genres: [], tags: [category, ...(purpose.kind === "body" && purpose.presentation ? [purpose.presentation] : []), ...(isSprite ? [purpose.kind] : [])],
    file: source.file, width: source.width, height: source.height, slicing: { ...grid, framePixels },
    frames: Array.from({ length: columns * rows }, (_, index) => ({
      index, name: columns * rows === 1 ? name : `${name} ${index + 1}`, category, subcategory: "", tags: [], footprint,
      anchor: body?.frames.find(part => part.index === index)?.anchor ?? (isSprite ? [.5,.875] : purpose.kind === "map" && purpose.use === "object" ? [.5, 1] : [.5,.5]),
    })),
    families: [family], animations: [],
    autotiles: purpose.kind === "map" && purpose.use === "connected" && purpose.connectionFrames
      ? [{ id:"connected",neighbors:"cardinal-4",frames:purpose.connectionFrames,turns:purpose.connectionTurns }] : [],
    license, ...(sprite ? { sprite } : {}), ...(purpose.kind === "portrait" ? { illustration: purpose.subject } : {}),
  };
  const manifest = {
    format: "serrian-artwork-package", version: sprite ? 3 : 1,
    collection: { id: collectionId, version: 1, name, description: "", genres: [], tags: asset.tags },
    assets: [asset], dependencies: [],
  };
  return { manifest: manifest as ArtworkPackage, asset };
}
