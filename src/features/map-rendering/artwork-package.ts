import { z } from "zod";

export const ARTWORK_LIMITS = Object.freeze({ packageBytes: 64 * 1024 * 1024, manifestBytes: 2 * 1024 * 1024, files: 129, assets: 64, imageBytes: 8 * 1024 * 1024, pixels: 16777216, frameCount: 4096, ownerBytes: 256 * 1024 * 1024,ownerMetadataBytes:64*1024*1024,ownerOperations:4096 });
const label = z.string().trim().min(1).max(160).regex(/^[^\u0000-\u001f]*$/), note = z.string().max(12000).regex(/^[^\u0000]*$/), tags = z.array(label).max(64), version = z.number().int().min(1).max(1000000), hash = z.string().regex(/^[a-f0-9]{64}$/);
const file = z.object({ path: z.string().regex(/^images\/[a-zA-Z0-9_-]+\.(png|webp|jpg|jpeg)$/).max(180), sha256: hash, bytes: z.number().int().min(12).max(ARTWORK_LIMITS.imageBytes) }).strict();
export const artworkLicense = z.object({ creator: label, copyright: note, name: label, url: z.url().max(2000).refine(s => { const u = new URL(s); return u.protocol === "https:" && !u.username && !u.password; }), source: note, cost: z.enum(["no-cost", "purchased", "unknown"]), credits: note, terms: note, display: z.boolean(), modify: z.boolean(), recipients: z.boolean(), export: z.boolean() }).strict();
const frame = z.object({ index: z.number().int().min(0).max(4095), name: label, category: label, subcategory: z.string().max(160), tags, footprint: z.tuple([z.number().int().min(1).max(128), z.number().int().min(1).max(128)]), anchor: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]) }).strict();
export const packageAsset = z.object({ id: z.uuid(), version, kind: z.enum(["tile-sheet", "object-sheet"]), name: label, genres: tags, tags, file, render: file.optional(), width: z.number().int().min(1).max(8192), height: z.number().int().min(1).max(8192), slicing: z.object({ width: z.number().int().min(1).max(8192), height: z.number().int().min(1).max(8192), margin: z.number().int().min(0).max(256), spacing: z.number().int().min(0).max(256), columns: z.number().int().min(1).max(64), rows: z.number().int().min(1).max(64), framePixels: z.union([z.literal(32), z.literal(64), z.literal(128)]) }).strict(), frames: z.array(frame).min(1).max(4096), families: z.array(z.enum(["world", "regional", "settlement", "building", "interior", "underground", "mobile", "local", "tactical"])).min(1).max(9),
  // Version 1 preserves these capabilities explicitly; unsupported extensions
  // fail validation rather than disappearing during an import/export cycle.
  animations: z.array(z.object({ id: label, frames: z.array(z.number().int().min(0).max(4095)).min(2).max(64), milliseconds: z.number().int().min(80).max(10000) }).strict()).max(64),
  autotiles: z.array(z.object({ id: label, neighbors: z.literal("cardinal-4"), frames: z.array(z.number().int().min(0).max(4095)).length(16),turns:z.array(z.number().int().min(0).max(3)).length(16).optional() }).strict()).max(64), license: artworkLicense,
}).strict().superRefine((a, c) => {
  const s = a.slicing, count = s.columns * s.rows;
  if (a.width * a.height > ARTWORK_LIMITS.pixels || count > 4096 || s.columns * s.width + (s.columns - 1) * s.spacing + s.margin * 2 > a.width || s.rows * s.height + (s.rows - 1) * s.spacing + s.margin * 2 > a.height) c.addIssue({ code: "custom", message: "Image dimensions and sheet slicing must agree within the pixel budget." });
  if (a.frames.length !== count || new Set(a.frames.map(f => f.index)).size !== count || a.frames.some(f => f.index >= count)) c.addIssue({ code: "custom", message: "Describe every sliced frame exactly once." });
  if (a.animations.some(v => v.frames.some(n => n >= count)) || a.autotiles.some(v => v.frames.some(n => n >= count))) c.addIssue({ code: "custom", message: "Animation and autotile frames must belong to this sheet." });
  if (s.columns * s.rows * s.framePixels ** 2 * 4 > 60 * 1024 * 1024) c.addIssue({ code: "custom", message: "This sheet exceeds the renderer texture allowance." });
});
export const artworkPackage = z.object({ format: z.literal("serrian-artwork-package"), version: z.literal(1), collection: z.object({ id: z.uuid(), version, name: label, description: note, genres: tags, tags }).strict(), assets: z.array(packageAsset).min(1).max(64), dependencies: z.array(z.object({ assetId: z.uuid(), version }).strict()).max(64) }).strict().superRefine((p, c) => {
  if (new Set(p.assets.map(a => a.id)).size !== p.assets.length) c.addIssue({ code: "custom", message: "Use distinct stable asset IDs in a collection version." });
  const paths = p.assets.flatMap(a => [a.file.path, ...(a.render ? [a.render.path] : [])]);
  if (new Set(paths).size !== paths.length) c.addIssue({ code: "custom", message: "Every package image must have its own filename." });
  if (p.dependencies.some(d => !p.assets.some(a => a.id === d.assetId && a.version === d.version))) c.addIssue({ code: "custom", message: "Version 1 packages must contain their complete dependency closure." });
});
export type ArtworkPackage = z.infer<typeof artworkPackage>;
export type PackageAsset = z.infer<typeof packageAsset>;
export type ArtworkLicense = z.infer<typeof artworkLicense>;
export const ARTWORK_PACKAGE_SPEC = { format: "serrian-artwork-package", version: 1, manifest: "manifest.json", images: "images/<name>.png, .webp or .jpg", limits: ARTWORK_LIMITS, capabilities: { kinds: ["tile-sheet", "object-sheet"], animation: "explicit sheet frame sequences", autotiles: "16 cardinal-neighbor masks in N=1,E=2,S=4,W=8 order", extensions: "A new supported format/capability version is required for prefabs and templates; unknown fields fail closed." }, authority: "Packages never grant administrator status, official publication, asset ownership or recipient entitlements. Existing IDs require the same owner and exact immutable version bytes. Import preview and publication are separate authorized actions." };
