import { z } from "zod";

export const usageGrantCommandSchema = z.object({
  requestId: z.string().uuid(),
  username: z.string().trim().min(1).max(64),
  revision: z.number().int().min(0).max(2147483646),
  state: z.enum(["active", "revoked"]),
  releaseIds: z.array(z.string().uuid()).max(200).default([]),
  protectedContent: z.boolean().default(false),
  note: z.string().trim().min(1).max(2000),
}).strict().refine(v => new Set(v.releaseIds).size === v.releaseIds.length, "Select each release once.");
export type UsageGrantCommand = z.infer<typeof usageGrantCommandSchema>;
export type WorldUsageDecision = {
  source: "owner" | "system-canon" | "manual-owner";
  sourceWorldId: string; sourceOwnerId: string;
  grantId: string | null; revision: number;
  protectedContent: boolean; publishedOnly: boolean; releaseIds: string[];
};
export type UsageGrantView = {
  id: string; recipientId: string; username: string; name: string;
  state: "active" | "revoked"; revision: number; releaseIds: string[];
  protectedContent: boolean; createdAt: string; updatedAt: string;
};
export type UsageGrantPage = { grants: UsageGrantView[]; hasMore: boolean; offset: number };

/** Pure policy. Viewing, editor grants and administrator review are not inputs. */
export function decideWorldUsage(input: {
  worldId: string; ownerId: string; actorId: string; archived: boolean;
  canManageCampaign: boolean; canon: { isCanon: boolean; revision: number };
  grant?: { id: string; recipientId: string; source: string; state: string; revision: number; protectedContent: boolean; releaseIds: string[] };
  releaseId?: string; protectedContent?: boolean;
}): WorldUsageDecision | null {
  if (input.archived || !input.canManageCampaign) return null;
  const base = { sourceWorldId: input.worldId, sourceOwnerId: input.ownerId };
  if (input.actorId === input.ownerId) return { ...base, source: "owner", grantId: null, revision: input.canon.revision, protectedContent: true, publishedOnly: false, releaseIds: [] };
  if (input.canon.isCanon && !input.protectedContent) return { ...base, source: "system-canon", grantId: null, revision: input.canon.revision, protectedContent: false, publishedOnly: true, releaseIds: [] };
  const g = input.grant;
  if (!g || g.recipientId !== input.actorId || g.state !== "active" || g.source !== "manual-owner" || input.protectedContent && !g.protectedContent) return null;
  if (input.releaseId && g.releaseIds.length && !g.releaseIds.includes(input.releaseId)) return null;
  return { ...base, source: "manual-owner", grantId: g.id, revision: g.revision, protectedContent: g.protectedContent, publishedOnly: true, releaseIds: [...g.releaseIds] };
}

/** Stable descriptor contract, not a marketplace, license purchase or runtime. */
export type WorldContentDescriptor = {
  family: string; sourceWorldId: string; sourceId: string; sourceOwnerId: string;
  version: string; payloadHash: string;
  dependencies: { family: string; id: string; version: string | null }[];
  rights: "owned" | "system-canon" | "explicit" | "restricted" | "unavailable";
};
