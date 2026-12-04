import "server-only";
import {matchesBundledArtwork} from "@/features/map-rendering/bundled-artwork";
import type {MapDocument} from "@/features/map-rendering/map-document";
import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { campaign } from "@/db/campaign-schema";
import { world, worldTimeline } from "@/db/world-schema";
import { worldAuthoringSelection, worldCampaignContext, worldCampaignContextChange, worldCampaignHome } from "@/db/world-campaign-schema";
import { worldCampaignContinuity, worldContinuityOperation, worldContinuityPreview } from "@/db/world-continuity-schema";
import type { WorldTransaction } from "./world-access-service";
import { currentWorldUsageActor, lockWorldUsage } from "./world-usage-service";
import { checkWorldUsageDependencies, type UsageDependency } from "./world-usage-dependencies";
import { authorizedSourceRelease, createSourceReleaseInTransaction, requireContinuitySchema, sourceReleaseRows } from "./world-source-release-service";
import { associationCommandSchema } from "./campaign-associations";
import { continuityConfigSchema, continuityInitializeSchema, type ContinuityPreview, type ContinuityResult } from "./world-continuity";
import { stableWorldJson, worldContentHash, type WorldSnapshotRow } from "./world-continuity-codec";
import { mapContinuityRows, materializeContinuityRows } from "./world-continuity-materialize";
import { WorldError, worldUnavailable } from "./world-errors";
import {recordSourceUse} from "./source-rights-store";

export async function lockContinuityCampaign(tx: WorldTransaction, userId: string, campaignId: number, write = false, allowArchived=false) {
  const actor = await currentWorldUsageActor(tx, userId, true); if (!actor.canCreate) throw worldUnavailable();
  const query = tx.select().from(campaign).where(and(eq(campaign.id, campaignId), eq(campaign.createdByUserId, userId), allowArchived&&!write?undefined:isNull(campaign.archivedAt)));
  const [owned] = await (write ? query.for("update") : query.for("share")); if (!owned) throw worldUnavailable(); return owned;
}
export function snapshotUsageDependencies(rows: readonly WorldSnapshotRow[]): UsageDependency[] {
  const dependencies:UsageDependency[]=rows.filter(r=>r.tableName==="world_shop_offering").map(r=>{const pin=rows.find(p=>p.tableName==="@catalog_item"&&p.payload.id===r.payload.item_id);return{kind:"item",id:Number(r.payload.item_id),...(pin?{expectedVersion:String(pin.payload.sourceVersion)}:{})};});
  dependencies.push(...rows.filter(r=>r.tableName==="@atlas_asset_usage").map(r=>({kind:"asset" as const,id:String(r.payload.asset_id),version:Number(r.payload.asset_version),sourceWorldId:String(r.payload.sourceWorldId)})));
  for (const row of rows.filter(r=>r.tableName==="world_pixel_map")) {
    const document = row.payload.document as Pick<MapDocument,"artwork">;
    dependencies.push(...document.artwork.filter(a=>a.id!=="starter"&&!matchesBundledArtwork(a)).map(a=>({kind:"asset" as const,id:a.id,version:a.version,sourceWorldId:String(row.payload.world_id)})));
  }
  return [...new Map(dependencies.map(dep=>[`${dep.kind}:${dep.id}:${"version"in dep?dep.version:""}`,dep])).values()];
}
async function campaignContentCounts(tx: WorldTransaction, campaignId: number | null) {
  if (campaignId === null) return { towns: 0, shops: 0, npcs: 0, contexts: 0,homeRevision:0 };
  return (await tx.execute<{ towns: number; shops: number; npcs: number; contexts: number;homeRevision:number }>(sql`select (select count(*)::integer from town where campaign_id=${campaignId}) towns,(select count(*)::integer from shop where campaign_id=${campaignId}) shops,(select count(*)::integer from campaign_character where campaign_id=${campaignId} and is_npc) npcs,(select count(*)::integer from world_campaign_context where campaign_id=${campaignId}) contexts,coalesce((select revision from world_campaign_home where campaign_id=${campaignId}),0) "homeRevision"`)).rows[0];
}
export async function previewWorldContinuity(userId: string, input: unknown): Promise<ContinuityPreview> {
  const parsed = z.object({ campaignId: z.number().int().positive().max(2147483647).nullable(), config: continuityConfigSchema }).strict().parse(input);
  return db.transaction(async tx => {
    await requireContinuitySchema(tx);
    const actor = await currentWorldUsageActor(tx, userId, true); if (!actor.canCreate) throw worldUnavailable();
    if (parsed.campaignId !== null) await lockContinuityCampaign(tx, userId, parsed.campaignId);
    const { release, authority } = await authorizedSourceRelease(tx, userId, parsed.config.releaseId);
    if (parsed.config.worldId !== release.worldId || parsed.config.timelineId !== release.timelineId) throw worldUnavailable();
    if (parsed.config.adoptContextId) {
      const [old] = await tx.select().from(worldCampaignContext).where(and(eq(worldCampaignContext.id, parsed.config.adoptContextId), eq(worldCampaignContext.campaignId, parsed.campaignId ?? -1), eq(worldCampaignContext.creatorId, userId), eq(worldCampaignContext.worldId, release.worldId), eq(worldCampaignContext.timelineId, release.timelineId)));
      if (!old || old.removedAt) throw worldUnavailable();
      const [initialized] = await tx.select().from(worldCampaignContinuity).where(eq(worldCampaignContinuity.contextId, old.id)); if (initialized) throw new WorldError("This retained association already has an independent continuity.", 409);
    }
    const count = (await tx.execute<{ count: number }>(sql`select count(*)::integer count from world_continuity_preview where actor_id=${userId} and created_at>clock_timestamp()-interval '1 hour'`)).rows[0].count;
    if (count >= 100) throw new WorldError("Continuity previews are limited to 100 per hour. Existing reviewed choices remain retained.", 429);
    const rows = await sourceReleaseRows(tx, release.id), dependencies = await checkWorldUsageDependencies(tx, userId, parsed.campaignId, snapshotUsageDependencies(rows));
    const [owner] = (await tx.execute<{ name: string }>(sql`select name from "user" where id=${release.ownerId}`)).rows;
    const result: ContinuityPreview = { id: randomUUID(), config: parsed.config, source: { id: release.id, worldId: release.worldId, timelineId: release.timelineId, name: release.name, timelineName: release.timelineName, ownerName: owner.name, scope: release.scope as "ordinary" | "protected", hash: release.contentHash, counts: release.counts, createdAt: release.createdAt.toISOString() }, counts: release.counts, records: rows.length, bytes: release.bytes, dependencies, blocked: dependencies.some(d => !!d.problem), existing: await campaignContentCounts(tx, parsed.campaignId), createsGameplay: false };
    await tx.insert(worldContinuityPreview).values({ id: result.id, actorId: userId, campaignId: parsed.campaignId, releaseId: release.id, config: parsed.config, entitlement: authority, summary: result, inputHash: worldContentHash(parsed) });
    await currentWorldUsageActor(tx, userId, true);
    const fresh = await authorizedSourceRelease(tx, userId, release.id);
    if (stableWorldJson(fresh.authority) !== stableWorldJson(authority)) throw new WorldError("Source usage authority changed during preview. Review again; existing work is retained.", 409);
    return result;
  });
}
export async function initializeWorldContinuityInTransaction(tx: WorldTransaction, userId: string, input: unknown, campaignCreationHash?: string): Promise<ContinuityResult> {
  await requireContinuitySchema(tx); const command = continuityInitializeSchema.parse(input), hash = worldContentHash(command);
  const owned = await lockContinuityCampaign(tx, userId, command.campaignId, true);
  const [old] = await tx.select().from(worldContinuityOperation).where(and(eq(worldContinuityOperation.actorId, userId), eq(worldContinuityOperation.requestId, command.requestId)));
  if (old) { if (old.inputHash !== hash || old.campaignId !== command.campaignId) throw new WorldError("This retained continuity request has different original details.", 409); return old.result as ContinuityResult; }
  const [preview] = await tx.select().from(worldContinuityPreview).where(and(eq(worldContinuityPreview.id, command.previewId), eq(worldContinuityPreview.actorId, userId)));
  if (!preview || preview.campaignId !== command.campaignId && !(campaignCreationHash && preview.campaignId === null)) throw worldUnavailable();
  const config = continuityConfigSchema.parse(preview.config);
  if(config.home&&preview.campaignId!==null){const existing=(preview.summary.existing??{})as{homeRevision?:number};const current=await campaignContentCounts(tx,owned.id);if(existing.homeRevision!==current.homeRevision)throw new WorldError("The Campaign home changed after this preview. Review its current state before establishing a new home.",409);}
  const { release, authority } = await authorizedSourceRelease(tx, userId, preview.releaseId);
  await lockWorldUsage(tx, userId, release.worldId, { releaseId: release.id, protectedContent: release.scope === "protected" });
  if (stableWorldJson(authority) !== stableWorldJson(preview.entitlement)) throw new WorldError("Source usage permissions changed. Review a fresh preview; existing Campaign work is retained.", 409);
  if (config.worldId !== release.worldId || config.timelineId !== release.timelineId || config.releaseId !== release.id) throw worldUnavailable();
  const [existing] = await tx.select().from(worldCampaignContext).where(and(eq(worldCampaignContext.campaignId, owned.id), eq(worldCampaignContext.worldId, release.worldId), eq(worldCampaignContext.timelineId, release.timelineId)));
  if (existing && config.adoptContextId !== existing.id || !existing && config.adoptContextId) throw new WorldError("This Campaign already has a retained association, or its adoption target changed. Review that exact association before initializing it.", 409);
  if (existing?.removedAt || existing && existing.creatorId !== userId) throw worldUnavailable();
  if (existing && (await tx.select().from(worldCampaignContinuity).where(eq(worldCampaignContinuity.contextId, existing.id))).length) throw new WorldError("This association is already initialized. Open its independent World instead.", 409);
  if (!existing && (await tx.execute<{ count: number }>(sql`select count(*)::integer count from world_campaign_context where campaign_id=${owned.id}`)).rows[0].count >= 2000) throw new WorldError("This Campaign supports 2,000 retained World associations.", 409);
  const rows = await sourceReleaseRows(tx, release.id), dependencies = await checkWorldUsageDependencies(tx, userId, owned.id, snapshotUsageDependencies(rows));
  if (dependencies.some(d => d.problem)) throw new WorldError("Restricted or unavailable dependencies block initialization. Nothing was copied; review the dependency preview.", 409);
  const contextId = existing?.id ?? randomUUID(), worldId = randomUUID();
  const sourceWorld = rows.find(r => r.tableName === "world")?.payload;
  if (!sourceWorld) throw new WorldError("This baseline has no original World identity.", 409);
  await tx.insert(world).values({ id: worldId, ownerId: userId, name: config.name, description: config.description || String(sourceWorld.description ?? ""), introduction: String(sourceWorld.introduction ?? ""), historicalOverview: String(sourceWorld.historical_overview ?? ""), tone: sourceWorld.tone as "primary" | "secondary" | "info" | "muted" });
  const [primary] = await tx.select().from(worldTimeline).where(and(eq(worldTimeline.worldId, worldId), eq(worldTimeline.primary, true)));
  if (!primary) throw new WorldError("The independent World primary timeline was not initialized. The entire operation was rolled back.", 409);
  const context = existing ?? (await tx.insert(worldCampaignContext).values({ id: contextId, campaignId: owned.id, worldId: release.worldId, timelineId: release.timelineId, creatorId: userId, startingYear: config.startingYear }).returning())[0];
  if (existing) await tx.update(worldCampaignContext).set({ startingYear: config.startingYear, revision: existing.revision + 1, updatedAt: new Date() }).where(eq(worldCampaignContext.id, existing.id));
  await tx.insert(worldCampaignContinuity).values({ contextId, worldId, releaseId: release.id, classification: config.classification, name: config.name, description: config.description, divergenceYear: config.divergenceYear === null ? null : String(config.divergenceYear), divergenceEvent: config.divergenceEvent });
  await materializeContinuityRows(tx, contextId, release.id, mapContinuityRows(rows, release.worldId, worldId, primary.id, userId));
  for(const row of rows.filter(r=>r.tableName==="@source_rights"))await recordSourceUse(tx,worldId,String(row.payload.id),"campaign-continuity",contextId,release.id,"Inherited reviewed source attribution; original evidence and all earlier uses remain immutable.");
  await tx.insert(worldCampaignContextChange).values({ contextId, actorId: userId, action: existing ? "edit" : "link", snapshot: { ...context, startingYear: config.startingYear, independentWorldId: worldId, releaseId: release.id, classification: config.classification, explicitLegacyAdoption: !!existing } });
  await tx.insert(worldCampaignHome).values({ campaignId: owned.id }).onConflictDoNothing();
  if (config.home) {
    const [home] = await tx.update(worldCampaignHome).set({ contextId, revision: sql`${worldCampaignHome.revision}+1`, updatedAt: new Date() }).where(eq(worldCampaignHome.campaignId, owned.id)).returning();
    await tx.insert(worldCampaignContextChange).values({ contextId, actorId: userId, action: "home", snapshot: { ...home, independentWorldId: worldId } });
  }
  const result: ContinuityResult = { contextId, worldId, campaignId: owned.id, releaseId: release.id, revision: 1 };
  await tx.insert(worldContinuityOperation).values({ id: randomUUID(), actorId: userId, campaignId: owned.id, contextId, requestId: command.requestId, inputHash: hash, action: "initialize", result: { ...result, ...(campaignCreationHash ? { campaignCreationHash } : {}) } });
  const current = await lockWorldUsage(tx, userId, release.worldId, { releaseId: release.id, protectedContent: release.scope === "protected" });
  if (stableWorldJson(current) !== stableWorldJson(authority)) throw new WorldError("Source authority changed before initialization completed. No partial continuity was retained.", 409);
  await lockContinuityCampaign(tx, userId, owned.id, true);
  return result;
}
export async function initializeWorldContinuity(userId: string, input: unknown) { return db.transaction(tx => initializeWorldContinuityInTransaction(tx, userId, input)); }
/** Existing World creation choices acquire independent definitions through the
 * same transaction, without changing an already designated Campaign home. */
export async function initializeNewWorldCampaigns(tx: WorldTransaction, userId: string, worldId: string, campaignIds: number[]) {
  const [parent] = await tx.select().from(world).where(and(eq(world.id, worldId), eq(world.ownerId, userId)));
  const [primary] = await tx.select().from(worldTimeline).where(and(eq(worldTimeline.worldId, worldId), eq(worldTimeline.primary, true)));
  if (!parent || !primary) throw worldUnavailable();
  const release = await createSourceReleaseInTransaction(tx, userId, { requestId: randomUUID(), worldId, timelineId: primary.id, scope: "ordinary", published: false, confirm: true });
  const { authority } = await authorizedSourceRelease(tx, userId, release.id);
  for (const campaignId of campaignIds) {
    await lockContinuityCampaign(tx, userId, campaignId, true);
    const [home] = await tx.select().from(worldCampaignHome).where(eq(worldCampaignHome.campaignId, campaignId));
    const config = continuityConfigSchema.parse({ worldId, timelineId: primary.id, releaseId: release.id, name: parent.name, description: "", classification: "primary", home: !home?.contextId });
    const id = randomUUID();
    await tx.insert(worldContinuityPreview).values({ id, actorId: userId, campaignId, releaseId: release.id, config, entitlement: authority, inputHash: worldContentHash({ campaignId, config }), summary: { worldCreationAssociation: true, counts: release.counts, records: release.recordCount, existing: await campaignContentCounts(tx, campaignId), createsGameplay: false } });
    await initializeWorldContinuityInTransaction(tx, userId, { requestId: id, previewId: id, campaignId, confirm: true });
  }
}
/** Association history and home/selection remain in the established tables.
 * Changing those Campaign designations never edits the original World. */
export async function changeContinuityAssociation(userId: string, input: unknown) {
  const command = associationCommandSchema.parse(input);
  if (command.action === "link") throw new WorldError("Review and initialize an independent World before creating a new association.", 409);
  return db.transaction(async tx => {
    await requireContinuitySchema(tx); await lockContinuityCampaign(tx, userId, command.campaignId, true);
    const contextId = "id" in command ? command.id : command.contextId;
    const [context] = contextId ? await tx.select().from(worldCampaignContext).where(and(eq(worldCampaignContext.id, contextId), eq(worldCampaignContext.campaignId, command.campaignId), eq(worldCampaignContext.creatorId, userId))).for("update") : [];
    if (contextId && !context) throw worldUnavailable();
    const available = async (id: string) => {
      const [row] = (await tx.execute<{ allowed: boolean }>(sql`select world_campaign_context_available(${id}) allowed`)).rows;
      if (!row?.allowed) throw new WorldError("Restore this owned Campaign context before selecting it.", 409);
    };
    if (command.action === "select") {
      if (context) await available(context.id);
      const [old] = await tx.select().from(worldAuthoringSelection).where(eq(worldAuthoringSelection.userId, userId)).for("update");
      if ((old?.revision ?? 0) !== command.revision) throw new WorldError("Your authoring selection changed. Reload its current revision.", 409);
      await tx.insert(worldAuthoringSelection).values({ userId, contextId: context?.id ?? null, viewingYear: context ? command.viewingYear : null, revision: command.revision + 1 }).onConflictDoUpdate({ target: worldAuthoringSelection.userId, set: { contextId: context?.id ?? null, viewingYear: context ? command.viewingYear : null, revision: command.revision + 1, updatedAt: new Date() } });
    } else if (command.action === "home") {
      if (context) await available(context.id);
      const [home] = await tx.select().from(worldCampaignHome).where(eq(worldCampaignHome.campaignId, command.campaignId)).for("update");
      if (!home || home.revision !== command.revision) throw new WorldError("The home designation changed. Reload its current revision.", 409);
      await tx.update(worldCampaignHome).set({ contextId: context?.id ?? null, revision: home.revision + 1, updatedAt: new Date() }).where(eq(worldCampaignHome.campaignId, command.campaignId));
      const auditContextId=context?.id??home.contextId;
      if (auditContextId) await tx.insert(worldCampaignContextChange).values({ contextId: auditContextId, actorId: userId, action: "home", snapshot: { campaignId: command.campaignId, previousContextId: home.contextId, contextId: context?.id??null, revision: home.revision + 1 } });
    } else {
      if (!context || context.revision !== command.revision) throw new WorldError("This association changed. Reload its current revision.", 409);
      if (command.action === "remove") {
        const [home] = await tx.select().from(worldCampaignHome).where(eq(worldCampaignHome.campaignId, command.campaignId)).for("update");
        if (!home || home.revision !== command.homeRevision) throw new WorldError("The home designation changed. Reload before detaching.", 409);
        if (home.contextId === context.id) {
          if (!command.homeOutcome) throw new WorldError("Explicitly clear or replace this Campaign's home before detaching it.", 409);
          let replacementId: string | null = null;
          if (command.homeOutcome === "replace") {
            const [replacement] = command.replacementId ? await tx.select().from(worldCampaignContext).where(and(eq(worldCampaignContext.id, command.replacementId), eq(worldCampaignContext.campaignId, command.campaignId), eq(worldCampaignContext.creatorId, userId))) : [];
            if (!replacement || replacement.id === context.id) throw worldUnavailable();
            await available(replacement.id); replacementId = replacement.id;
          }
          await tx.update(worldCampaignHome).set({ contextId: replacementId, revision: home.revision + 1, updatedAt: new Date() }).where(eq(worldCampaignHome.campaignId, command.campaignId));
          await tx.insert(worldCampaignContextChange).values({ contextId: context.id, actorId: userId, action: "home", snapshot: { previousContextId: context.id, contextId: replacementId, revision: home.revision + 1 } });
        }
      }
      const [next] = await tx.update(worldCampaignContext).set({ revision: context.revision + 1, updatedAt: new Date(), ...(command.action === "edit" ? { startingYear: command.startingYear } : { removedAt: command.action === "remove" ? new Date() : null }) }).where(eq(worldCampaignContext.id, context.id)).returning();
      if(command.action==="remove")await tx.update(worldAuthoringSelection).set({contextId:null,viewingYear:null,revision:sql`${worldAuthoringSelection.revision}+1`,updatedAt:new Date()}).where(and(eq(worldAuthoringSelection.contextId,context.id),eq(worldAuthoringSelection.userId,userId)));
      await tx.insert(worldCampaignContextChange).values({ contextId: context.id, actorId: userId, action: command.action, snapshot: next });
    }
    await lockContinuityCampaign(tx, userId, command.campaignId, true);
    return { saved: true, campaignId: command.campaignId };
  });
}
export async function campaignContinuities(userId: string, campaignId: number) {
  return db.transaction(async tx => {
    await lockContinuityCampaign(tx, userId, campaignId,false,true);
    await requireContinuitySchema(tx);
    const rows = await tx.execute<{ context_id: string; world_id: string; name: string; classification: string; release_id: string; revision: number; context_revision: number; home_revision: number; removed: boolean; home: boolean; source_name: string; source_timeline: string }>(sql`select x.context_id,x.world_id,x.name,x.classification,x.release_id,x.revision,c.revision context_revision,h.revision home_revision,(c.removed_at is not null) removed,(h.context_id=c.id) home,r.name source_name,r.timeline_name source_timeline from world_campaign_context c join world_campaign_continuity x on x.context_id=c.id join world_source_release r on r.id=x.release_id left join world_campaign_home h on h.campaign_id=c.campaign_id where c.campaign_id=${campaignId} order by x.created_at,x.context_id limit 2001`);
    if (rows.rows.length > 2000) throw new WorldError("This Campaign exceeds the retained context allowance.", 409);
    return { continuities: rows.rows.map(r => ({ contextId: r.context_id, worldId: r.world_id, name: r.name, classification: r.classification, releaseId: r.release_id, revision: r.revision, contextRevision:r.context_revision,homeRevision:r.home_revision, removed: r.removed, home: r.home, sourceName: r.source_name, sourceTimeline: r.source_timeline })) };
  });
}
