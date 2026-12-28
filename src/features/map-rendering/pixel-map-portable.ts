import { z } from "zod";
import { chunkHash, mapChunk, mapDocument } from "./map-document";
import { ARTWORK_LIMITS } from "./artwork-package";

export const PIXEL_PORTABLE_BYTES = ARTWORK_LIMITS.manifestBytes + 512;
export const pixelMapPortable = z.object({
  format: z.literal("serrian-atlas-map"), version: z.literal(1),
  name: z.string().trim().min(1).max(160),
  origin: z.enum(["saved-location","saved-appearance"]),
  document: mapDocument, bodies: z.record(chunkHash,mapChunk),
}).strict().superRefine((pack,ctx) => {
  const d = pack.document;
  const issue = (message: string) => ctx.addIssue({ code:"custom",message });
  const hashes = new Set(Object.values(d.chunks));
  if (Object.keys(d.chunks).length > 128 || hashes.size !== Object.keys(pack.bodies).length || [...hashes].some(hash=>!pack.bodies[hash])) {
    issue("A portable map has up to 128 painted chunks and includes their exact bodies.");
  }
  if (d.parent || d.level || d.constructionSources?.length || d.protectedAreas?.length
    || d.images?.some(p=>p.protected||!p.visible)
    || d.layers.some(layer=>!layer.visible)
    || d.geography?.some(feature=>feature.geographyId||feature.protected||!feature.visible||feature.floorPlan?.refereeNotes!==undefined||feature.mechanics)
    || d.objects.some(object=>Object.keys(object.mechanics).length||object.structure&&(object.structure.protected||object.structure.geographyId||object.structure.placeId||object.structure.shopId||object.structure.townId))
    || Object.values(pack.bodies).some(body=>Object.keys(body.mechanics).length)) {
    issue("A portable map can include visible map artwork and editable geometry. World connections, private information and encounter metadata are excluded.");
  }
});
export type PixelMapPortable = z.infer<typeof pixelMapPortable>;
