import { z } from "zod";
import { spriteBodyFamily, spriteClip, spriteDisplayName, spriteLayerOrder, spriteLayersForDirection, spriteRegistration, type SpriteArtwork, type SpriteDirection, type SpriteMotion, type SpriteSheetLayout } from "./sprite-artwork";

const version = z.number().int().min(1).max(1000000);
export const spriteReference = z.strictObject({
  collectionId: z.uuid(),
  collectionVersion: version,
  assetId: z.uuid(),
  assetVersion: version,
});
export type SpriteReference = z.infer<typeof spriteReference>;
const illustration = spriteReference.nullable().optional();
export const illustrationOnly = z.strictObject({ version: z.literal(1), illustration: spriteReference.nullable() });
export type IllustrationOnly = z.infer<typeof illustrationOnly>;

export const spriteAppearance = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("complete"), artwork: spriteReference }),
  z.strictObject({ kind: z.literal("modular"), body: spriteReference, components: z.array(spriteReference).max(spriteLayerOrder.length) }),
]);
export type SpriteAppearance = z.infer<typeof spriteAppearance>;

export const spriteAppearanceSet = z.strictObject({
  version: z.literal(1),
  illustration,
  primary: spriteAppearance.nullable(),
  forms: z.array(z.strictObject({ id: z.uuid(), name: spriteDisplayName, formKey: z.string().min(1).max(120).optional(), artwork: spriteAppearance })).max(12),
}).superRefine(({ forms }, context) => {
  const ids = new Set<string>(), names = new Set<string>(), links = new Set<string>();
  for (const [index, form] of forms.entries()) {
    const name = form.name.toLowerCase();
    if (ids.has(form.id) || names.has(name) || (form.formKey && links.has(form.formKey))) {
      context.addIssue({ code: "custom", message: "Give each appearance a different name and link any existing form only once.", path: ["forms", index] });
    }
    ids.add(form.id);
    names.add(name);
    if (form.formKey) links.add(form.formKey);
  }
});
export type SpriteAppearanceSet = z.infer<typeof spriteAppearanceSet>;
export const appearanceDraftCommand = z.strictObject({ revision: z.number().int().min(0).max(2147483646), document: spriteAppearanceSet.nullable() });
export type AppearanceDraftCommand = z.infer<typeof appearanceDraftCommand>;

export const equipmentSpriteAppearance = z.strictObject({
  version: z.literal(1),
  illustration,
  variants: z.array(spriteReference).max(32),
}).superRefine(({ variants }, context) => {
  if (new Set(variants.map(spriteReferenceKey)).size !== variants.length) {
    context.addIssue({ code: "custom", path: ["variants"], message: "Choose each equipment sprite once." });
  }
});
export type EquipmentSpriteAppearance = z.infer<typeof equipmentSpriteAppearance>;

export const raceSpriteFoundation = z.strictObject({
  version: z.literal(1),
  illustration,
  bodyFamily: spriteBodyFamily,
  defaultBody: spriteReference.nullable(),
  defaultComponents: z.array(spriteReference).max(spriteLayerOrder.length).optional(),
  library: z.array(spriteReference).max(128).optional(),
  optionalComponents: z.array(z.enum(spriteLayerOrder)).max(spriteLayerOrder.length),
  forms: z.array(z.strictObject({
    formKey: z.string().min(1).max(120), bodyFamily: spriteBodyFamily, defaultArtwork: spriteReference.nullable().optional(),
  })).max(24),
}).superRefine((foundation, context) => {
  if (new Set(foundation.optionalComponents).size !== foundation.optionalComponents.length || new Set(foundation.forms.map(form => form.formKey)).size !== foundation.forms.length) {
    context.addIssue({ code: "custom", message: "List each appearance category and form only once." });
  }
  if (!foundation.defaultBody && foundation.defaultComponents?.length) {
    context.addIssue({ code: "custom", message: "Choose a body before choosing default appearance parts." });
  }
  if (foundation.library && new Set(foundation.library.map(spriteReferenceKey)).size !== foundation.library.length) {
    context.addIssue({ code: "custom", message: "Keep each artwork version once in the race library.", path: ["library"] });
  }
});
export type RaceSpriteFoundation = z.infer<typeof raceSpriteFoundation>;

export function raceStartingSprite(foundation: RaceSpriteFoundation | null | undefined): SpriteAppearance | null {
  if (!foundation?.defaultBody) return null;
  return { kind: "modular", body: foundation.defaultBody, components: foundation.defaultComponents ?? [] };
}

export function spriteReferenceKey(reference: SpriteReference) {
  return `${reference.collectionId}:${reference.collectionVersion}:${reference.assetId}:${reference.assetVersion}`;
}

export function spriteAppearanceReferences(appearance: SpriteAppearance) {
  return appearance.kind === "complete" ? [appearance.artwork] : [appearance.body, ...appearance.components];
}

export type ResolvedSpriteArtwork = SpriteSheetLayout & {
  ref: SpriteReference;
  name: string;
  sprite: SpriteArtwork;
};

type AppearanceRules = Pick<RaceSpriteFoundation, "bodyFamily" | "optionalComponents">;

/** Callers must resolve exact artwork under the viewer's current authorization. */
export function resolveSpriteComposition(appearance: SpriteAppearance, artworks: ReadonlyMap<string, ResolvedSpriteArtwork>, rules?: AppearanceRules) {
  const layers = spriteAppearanceReferences(appearance).map(ref => {
    const asset = artworks.get(spriteReferenceKey(ref));
    if (!asset) throw new Error("This exact artwork version is unavailable.");
    return asset;
  });
  const [base, ...components] = layers;
  if (base.sprite.kind !== (appearance.kind === "complete" ? "complete" : "body")) throw new Error("Choose a complete sprite or a compatible body base.");
  if (rules && base.sprite.bodyFamily !== rules.bodyFamily) throw new Error("That appearance does not fit the selected body family.");
  const registration = spriteRegistration(base.sprite, base);
  const selected = new Set<string>();
  const ordered = components.map(asset => {
    const { sprite } = asset;
    if (sprite.kind !== "layer" || spriteRegistration(sprite, asset) !== registration) throw new Error("That component does not match the body's frames and alignment.");
    if (sprite.equipment) throw new Error("Equip this item in Inventory to show it on your sprite.");
    if (selected.has(sprite.component) || (rules && !rules.optionalComponents.includes(sprite.component))) throw new Error("Choose one permitted option for each appearance category.");
    selected.add(sprite.component);
    return { asset, index: spriteLayerOrder.indexOf(sprite.component) };
  }).sort((a, b) => a.index - b.index);
  const firstForeground = ordered.findIndex(layer => layer.index > 0);
  if (firstForeground < 0) return [...ordered.map(layer => layer.asset), base];
  return [...ordered.slice(0, firstForeground).map(layer => layer.asset), base, ...ordered.slice(firstForeground).map(layer => layer.asset)];
}

export function spriteFrame(layers: readonly ResolvedSpriteArtwork[], direction: SpriteDirection, motion: SpriteMotion, elapsedMs: number) {
  return spriteLayersForDirection(layers, direction).map(({ ref, sprite, slicing, frames }) => {
    const clip = spriteClip(sprite, direction, motion);
    const frame = clip.frames[Math.floor(Math.max(0, elapsedMs) / clip.milliseconds) % clip.frames.length];
    const pixels = slicing.framePixels;
    return { ref, frame, x: (frame % slicing.columns) * pixels, y: Math.floor(frame / slicing.columns) * pixels, pixels, anchor: frames.find(candidate => candidate.index === frame)!.anchor };
  });
}
