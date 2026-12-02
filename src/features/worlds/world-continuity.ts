import { z } from "zod";
import { yearSchema } from "./world-year";
export const continuityClassifications = { primary: "Primary Timeline", "alternate-timeline": "Alternate Timeline", "alternate-reality": "Alternate Reality", independent: "Independent Continuity" } as const;
export const sourceReleaseCommandSchema = z.object({ requestId: z.string().uuid(), worldId: z.string().uuid(), timelineId: z.string().uuid(), scope: z.enum(["ordinary", "protected"]), published: z.boolean(), confirm: z.literal(true) }).strict();
export const continuityConfigSchema = z.object({
  worldId: z.string().uuid(), timelineId: z.string().uuid(), releaseId: z.string().uuid(),
  name: z.string().trim().min(1).max(160), description: z.string().max(4000).default(""),
  classification: z.enum(["primary", "alternate-timeline", "alternate-reality", "independent"]),
  startingYear: yearSchema.nullable().default(null), divergenceYear: yearSchema.nullable().default(null),
  divergenceEvent: z.string().max(4000).default(""), home: z.boolean().default(true),
  adoptContextId: z.string().uuid().optional(),
}).strict();
export type ContinuityConfig = z.infer<typeof continuityConfigSchema>;
export const continuityInitializeSchema = z.object({ requestId: z.string().uuid(), previewId: z.string().uuid(), confirm: z.literal(true), campaignId: z.number().int().positive().max(2147483647) }).strict();
export type ContinuityResult = { contextId: string; worldId: string; campaignId: number; releaseId: string; revision: number };
export type SourceReleaseChoice = { id: string; worldId: string; timelineId: string; primary?:boolean; name: string; timelineName: string; ownerName: string; scope: "ordinary" | "protected"; hash: string; counts: Record<string, number>; createdAt: string };
export type ContinuityPreview = { id: string; config: ContinuityConfig; source: SourceReleaseChoice; counts: Record<string, number>; records: number; bytes: number; dependencies: { kind: string; id: string | number; rights: string; problem: string | null }[]; blocked: boolean; existing: { towns: number; shops: number; npcs: number; contexts: number;homeRevision:number }; createsGameplay: false };
export type ContinuitySummary = { contextId: string; worldId: string; campaignId: number; campaignName: string; sourceWorldId: string; sourceName: string; sourceTimeline: string; releaseId: string; releaseHash: string; name: string; description: string; classification: keyof typeof continuityClassifications; revision: number; removed: boolean; sourceOwnerName: string };
