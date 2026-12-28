import { MAP_FAMILIES } from "./map-family";
import { z } from "zod";
import {constructionDefinition} from "./map-construction-library";
import {matchesBundledArtwork} from "./bundled-artwork";
import { spriteArtwork, standardSpriteClips, standardSpriteColumns } from "../appearances/sprite-artwork";

export const ARTWORK_LIMITS = Object.freeze({ packageBytes: 64 * 1024 * 1024, manifestBytes: 2 * 1024 * 1024, files: 129, assets: 64, imageBytes: 8 * 1024 * 1024, pixels: 16777216, frameCount: 4096, ownerBytes: 256 * 1024 * 1024,ownerMetadataBytes:64*1024*1024,ownerOperations:4096 });
export const artworkIllustration = z.enum(["race", "creature", "character", "item"]);
export const libraryArtworkKinds = ["race","creature-image","character-image","item-image","body","hair","facial-hair","physical","clothing","equipment","creature","npc","form","terrain","structures","objects","tiles","kits","maps"] as const;
export type LibraryArtworkKind = typeof libraryArtworkKinds[number];
export function illustrationDimensions(width: number, height: number) {
  const scale = Math.min(1, 768 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
const label = z.string().trim().min(1).max(160).regex(/^[^\u0000-\u001f]*$/), note = z.string().max(12000).regex(/^[^\u0000]*$/), tags = z.array(label).max(64), version = z.number().int().min(1).max(1000000), hash = z.string().regex(/^[a-f0-9]{64}$/);
const file = z.object({ path: z.string().regex(/^images\/[a-zA-Z0-9_-]+\.(png|webp|jpg|jpeg)$/).max(180), sha256: hash, bytes: z.number().int().min(12).max(ARTWORK_LIMITS.imageBytes) }).strict();
export const artworkLicense = z.object({ creator: label, copyright: note, name: label, url: z.url().max(2000).refine(s => { const u = new URL(s); return u.protocol === "https:" && !u.username && !u.password; }), source: note, cost: z.enum(["no-cost", "purchased", "unknown"]), credits: note, terms: note, display: z.boolean(), modify: z.boolean(), recipients: z.boolean(), export: z.boolean() }).strict();
const frame = z.object({ index: z.number().int().min(0).max(4095), name: label, category: label, subcategory: z.string().max(160), tags, footprint: z.tuple([z.number().int().min(1).max(128), z.number().int().min(1).max(128)]), anchor: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]) }).strict();
const packageAssetBase = z.object({ id: z.uuid(), version, kind: z.enum(["tile-sheet", "object-sheet"]), name: label, genres: tags, tags, file, render: file.optional(), width: z.number().int().min(1).max(8192), height: z.number().int().min(1).max(8192), slicing: z.object({ width: z.number().int().min(1).max(8192), height: z.number().int().min(1).max(8192), margin: z.number().int().min(0).max(256), spacing: z.number().int().min(0).max(256), columns: z.number().int().min(1).max(64), rows: z.number().int().min(1).max(64), framePixels: z.union([z.literal(32), z.literal(64), z.literal(128)]) }).strict(), frames: z.array(frame).min(1).max(4096), families: z.array(z.enum(["world", "regional", "settlement", "building", "interior", "underground", "mobile", "local", "tactical"])).min(1).max(9),
  // Version 1 preserves these capabilities explicitly; unsupported extensions
  // fail validation rather than disappearing during an import/export cycle.
  mapImage:z.literal(1).optional(), illustration: artworkIllustration.optional(),
  animations: z.array(z.object({ id: label, frames: z.array(z.number().int().min(0).max(4095)).min(2).max(64), milliseconds: z.number().int().min(80).max(10000) }).strict()).max(64),
  autotiles: z.array(z.object({ id: label, neighbors: z.literal("cardinal-4"), frames: z.array(z.number().int().min(0).max(4095)).length(16),turns:z.array(z.number().int().min(0).max(3)).length(16).optional() }).strict()).max(64), license: artworkLicense,
}).strict();
function validateAsset(a:Omit<z.infer<typeof packageAssetBase>,"families">,c:z.RefinementCtx){
  const s = a.slicing, count = s.columns * s.rows;
  if (a.width * a.height > ARTWORK_LIMITS.pixels || count > 4096 || s.columns * s.width + (s.columns - 1) * s.spacing + s.margin * 2 > a.width || s.rows * s.height + (s.rows - 1) * s.spacing + s.margin * 2 > a.height) c.addIssue({ code: "custom", message: "Image dimensions and sheet slicing must agree within the pixel budget." });
  if (a.frames.length !== count || new Set(a.frames.map(f => f.index)).size !== count || a.frames.some(f => f.index >= count)) c.addIssue({ code: "custom", message: "Describe every sliced frame exactly once." });
  if (a.animations.some(v => v.frames.some(n => n >= count)) || a.autotiles.some(v => v.frames.some(n => n >= count))) c.addIssue({ code: "custom", message: "Animation and autotile frames must belong to this sheet." });
  if (s.columns * s.rows * s.framePixels ** 2 * 4 > 60 * 1024 * 1024) c.addIssue({ code: "custom", message: "This sheet exceeds the renderer texture allowance." });
  if ((a.mapImage || a.illustration) && (a.mapImage && a.illustration || a.kind !== "object-sheet" || count !== 1 || s.margin || s.spacing || s.width !== a.width || s.height !== a.height || a.animations.length || a.autotiles.length)) {
    c.addIssue({ code: "custom", message: "Use one unsliced image for an illustration or inventory image.", path: ["illustration"] });
  }
}
export const packageAsset=packageAssetBase.superRefine(validateAsset);
export const artworkPackageV1 = z.object({ format: z.literal("serrian-artwork-package"), version: z.literal(1), collection: z.object({ id: z.uuid(), version, name: label, description: note, genres: tags, tags }).strict(), assets: z.array(packageAsset).min(1).max(64), dependencies: z.array(z.object({ assetId: z.uuid(), version }).strict()).max(64) }).strict().superRefine((p, c) => {
  if (new Set(p.assets.map(a => a.id)).size !== p.assets.length) c.addIssue({ code: "custom", message: "Use distinct stable asset IDs in a collection version." });
  const paths = p.assets.flatMap(a => [a.file.path, ...(a.render ? [a.render.path] : [])]);
  if (new Set(paths).size !== paths.length) c.addIssue({ code: "custom", message: "Every package image must have its own filename." });
  if (p.dependencies.some(d => !p.assets.some(a => a.id === d.assetId && a.version === d.version))) c.addIssue({ code: "custom", message: "Version 1 packages must contain their complete dependency closure." });
});
const packageAssetV2=packageAssetBase.extend({families:z.array(z.enum(MAP_FAMILIES)).min(1).max(MAP_FAMILIES.length),autotiles:z.array(z.object({id:label,neighbors:z.literal("cardinal-4"),frames:z.array(z.number().int().min(0).max(4095)).length(16),turns:z.array(z.number().int().min(0).max(3)).length(16).optional(),interiorFrame:z.number().int().min(0).max(4095).optional()}).strict()).max(64)}).superRefine(validateAsset);
export const artworkPackageV2=z.object({format:z.literal("serrian-artwork-package"),version:z.literal(2),collection:artworkPackageV1.shape.collection,assets:z.array(packageAssetV2).max(64),dependencies:artworkPackageV1.shape.dependencies,constructions:z.array(constructionDefinition).min(1).max(32)}).strict().superRefine((p,c)=>{
 const issue=(message:string)=>c.addIssue({code:"custom",message});
 if(new Set(p.assets.map(a=>a.id)).size!==p.assets.length||new Set(p.constructions.map(d=>d.id)).size!==p.constructions.length)issue("Use distinct stable artwork and construction IDs within each version.");
 const paths=p.assets.flatMap(a=>[a.file.path,...a.render?[a.render.path]:[]]);if(new Set(paths).size!==paths.length)issue("Every image has its own exact filename.");
 if(p.dependencies.some(d=>!p.assets.some(a=>a.id===d.assetId&&a.version===d.version)))issue("Portable packages contain their complete artwork dependency closure.");
 for(const d of p.constructions)for(const art of d.document.artwork)if(art.id!=="starter"&&!matchesBundledArtwork(art)&&!p.assets.some(a=>a.id===art.id&&a.version===art.version&&!!a.mapImage===!!art.image&&(!art.image||art.image.width===a.width&&art.image.height===a.height)&&a.slicing.framePixels===art.framePixels&&a.slicing.columns===art.columns&&a.slicing.rows===art.rows))issue("Every construction pins built-in artwork or exact artwork included in this package.");
 for(const a of p.assets)if(a.autotiles.some(t=>t.interiorFrame!==undefined&&t.interiorFrame>=a.frames.length))issue("A transition interior must belong to its sheet.");
});
export const packageSprite = packageAssetBase.extend({
  kind: z.literal("object-sheet"),
  families: z.array(z.enum(MAP_FAMILIES)).min(1).max(MAP_FAMILIES.length),
  autotiles: z.tuple([]),
  animations: z.tuple([]),
  mapImage:z.never().optional(), illustration: z.never().optional(),
  sprite: spriteArtwork,
}).superRefine((asset, context) => {
  validateAsset(asset, context);
  const count = asset.slicing.columns * asset.slicing.rows;
  if (count > 64 || asset.sprite.clips.some(clip => clip.frames.some(frame => frame >= count))) {
    context.addIssue({ code: "custom", message: "Use up to 64 frames and select animation frames inside the sheet.", path: ["sprite", "clips"] });
  }
  if (!/\.(png|webp)$/.test(asset.file.path)) {
    context.addIssue({ code: "custom", message: "Use a transparent PNG or WebP for a sprite.", path: ["file"] });
  }
  if (asset.sprite.movementStandard) {
    const { columns, rows, width, height, margin, spacing } = asset.slicing;
    if (columns !== standardSpriteColumns || rows !== standardSpriteClips(asset.sprite.movementStandard).length / 2
      || width !== height || margin || spacing || width * columns !== asset.width || height * rows !== asset.height) {
      context.addIssue({ code: "custom", message: "Use a tightly packed sheet of square poses with six columns and one row per direction.", path: ["slicing"] });
    }
    const [first] = asset.frames;
    if (asset.frames.length !== count || asset.frames.some(({ anchor }) => anchor[0] !== first.anchor[0] || anchor[1] !== first.anchor[1])) {
      context.addIssue({ code: "custom", message: "Use the same ground anchor for every pose in the movement sheet.", path: ["frames"] });
    }
  }
});
export const artworkPackageV3 = z.strictObject({
  format: z.literal("serrian-artwork-package"), version: z.literal(3), collection: artworkPackageV1.shape.collection,
  assets: z.array(packageSprite).min(1).max(64), dependencies: artworkPackageV1.shape.dependencies,
  retiredSpriteIds: z.array(z.uuid()).max(512).optional(),
}).superRefine((p, context) => {
  const paths = p.assets.flatMap(a => [a.file.path, ...(a.render ? [a.render.path] : [])]);
  if (new Set(p.assets.map(a => a.id)).size !== p.assets.length || new Set(paths).size !== paths.length) {
    context.addIssue({ code: "custom", message: "Use a distinct stable asset ID and filenames for every sprite." });
  }
  if (p.dependencies.some(d => !p.assets.some(a => a.id === d.assetId && a.version === d.version))) {
    context.addIssue({ code: "custom", message: "Include each exact dependency with the portable sprite collection." });
  }
  if (p.retiredSpriteIds && new Set(p.retiredSpriteIds).size !== p.retiredSpriteIds.length) {
    context.addIssue({ code: "custom", message: "List each retired sprite once.", path: ["retiredSpriteIds"] });
  }
});
export const artworkPackage=z.union([artworkPackageV1,artworkPackageV2,artworkPackageV3]);
export type PackageAsset = z.infer<typeof packageAssetV2> & { sprite?: z.infer<typeof spriteArtwork> };
export type ArtworkPackage = (
  Omit<z.infer<typeof artworkPackageV1>,"assets"> | Omit<z.infer<typeof artworkPackageV2>,"assets"> | Omit<z.infer<typeof artworkPackageV3>,"assets">
) & { assets: PackageAsset[] };
export type ArtworkLicense = z.infer<typeof artworkLicense>;
export const ARTWORK_PACKAGE_SPEC = { format: "serrian-artwork-package", version: 3, previousVersions: [1, 2], constructionExample: "/atlas-v2/packages/construction-example-v2.zip", manifest: "manifest.json", images: "images/<name>.png, .webp or .jpg", limits: ARTWORK_LIMITS, capabilities: { kinds: ["tile-sheet", "object-sheet"], animation: "explicit sheet frame sequences", autotiles: "16 cardinal-neighbor masks in N=1,E=2,S=4,W=8 order", extensions: "Version 2 supports pinned Atlas construction. Version 3 supports transparent sprites, independent directions and movement sequences, and compatible appearance layers. Historical packages retain their exact format." }, authority: "Packages never grant administrator status, official publication, asset ownership or recipient entitlements. Existing IDs require the same owner and exact immutable version bytes. Import preview and publication are separate authorized actions." };
