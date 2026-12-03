import "server-only";
import {worldContentHash} from "./world-continuity-codec";
import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import { campaign } from "@/db/campaign-schema";
import { race } from "@/db/race-schema";
import { creature } from "@/db/creature-schema";
import { skill } from "@/db/skill-schema";
import { derivedAbility } from "@/db/derived-ability-schema";
import { item } from "@/db/item-schema";
import { atlasAsset, atlasAssetVersion, atlasAssetUsage } from "@/db/world-asset-schema";
import { campaignCatalogWhere, campaignDerivedAbilityWhere, campaignSkillWhere } from "@/features/catalog-visibility/campaign-catalog-access";
import { assertNewCatalogReferences, type CatalogRootKind } from "@/features/catalog-visibility/catalog-access";
import { currentWorldUsageActor } from "./world-usage-service";
import { assetRightsId, assertSourceUse, rightsSources } from "./source-rights-store";
import { WorldError, worldUnavailable } from "./world-errors";
import {pixelArtworkEntitled} from "./artwork-library-service";
import type { WorldTransaction } from "./world-access-service";

export type UsageDependency = { kind: CatalogRootKind; id: number; expectedVersion?:string } | { kind: "asset"; id: string; version: number; sourceWorldId: string };
export type UsageDependencyResult = {
  kind: UsageDependency["kind"]; id: string | number; version: string | null;
  rights: "owned" | "system-canon" | "explicit" | "restricted" | "unavailable";
  sourceOwnerId: string | null; problem: string | null;
};
const roots = { race, creature, skill, derivedAbility, item };
/** Only current, server-read retained assignments authorize a retained dependency. */
function campaignReference(kind: CatalogRootKind, campaignId: number): SQL {
  if (kind === "skill") return campaignSkillWhere(campaignId);
  if (kind === "derivedAbility") return campaignDerivedAbilityWhere(campaignId);
  if (kind === "race") return sql`(${campaignCatalogWhere(race, campaignId)}) or ${race.id} in (select race_id from campaign_race where campaign_id=${campaignId} union select race_id from campaign_allowed_race where campaign_id=${campaignId})`;
  if (kind === "item") return sql`(${campaignCatalogWhere(item, campaignId)}) or ${item.id} in (select item_id from campaign_inventory_item where campaign_id=${campaignId})`;
  return sql`(${campaignCatalogWhere(creature, campaignId)}) or ${creature.id} in (select p.creature_id from campaign_creature_npc_profile p join campaign_character c on c.id=p.character_id where c.campaign_id=${campaignId})`;
}
/** No catalog bodies, names or private asset filenames are returned. This must
 * be run again under the capture/application transaction, never trusted from UI. */
export async function checkWorldUsageDependencies(tx: WorldTransaction, actorId: string, campaignId: number | null, dependencies: readonly UsageDependency[]): Promise<UsageDependencyResult[]> {
  if (dependencies.length > 2000) throw new WorldError("This inheritance dependency batch exceeds 2,000 records. No content was copied.", 413);
  const actor = await currentWorldUsageActor(tx, actorId);
  if (!actor.canCreate) throw worldUnavailable();
  if (campaignId !== null) {
    const [owned] = await tx.select({ id: campaign.id }).from(campaign).where(and(eq(campaign.id, campaignId), eq(campaign.createdByUserId, actorId), isNull(campaign.archivedAt))).for("share");
    if (!owned) throw worldUnavailable();
  }
  const results: UsageDependencyResult[] = [];
  for (const dep of dependencies) {
    const result: UsageDependencyResult = { kind: dep.kind, id: dep.id, version: null, rights: "unavailable", sourceOwnerId: null, problem: "A required dependency is unavailable." };
    if (dep.kind === "asset") {
      if (!Number.isSafeInteger(dep.version) || dep.version < 1) throw worldUnavailable();
      const [row] = await tx.select({ ownerId: atlasAsset.ownerId, archived: atlasAsset.archived, version: atlasAssetVersion.version }).from(atlasAsset).innerJoin(atlasAssetVersion, and(eq(atlasAssetVersion.assetId, atlasAsset.id), eq(atlasAssetVersion.version, dep.version))).where(eq(atlasAsset.id, dep.id)).for("share");
      const [used] = await tx.select({ assetId: atlasAssetUsage.assetId }).from(atlasAssetUsage).where(and(eq(atlasAssetUsage.worldId, dep.sourceWorldId), eq(atlasAssetUsage.assetId, dep.id), eq(atlasAssetUsage.assetVersion, dep.version))).limit(1);
      const pixelUsed = !used && (await tx.execute(sql`select 1 from world_pixel_asset_use u join world_pixel_map m on m.id=u.map_id where m.world_id=${dep.sourceWorldId} and u.asset_id=${dep.id} and u.asset_version=${dep.version} limit 1`)).rows.length > 0;
      if (row && (used || pixelUsed) && !row.archived) {
        try {
          const rightsId = await assetRightsId(tx, dep.id, dep.version), sources = await rightsSources(tx, [rightsId]);
          // An original-asset claim from another creator is not a distribution license.
          if (row.ownerId !== actorId && (sources[0]?.original || !sources[0]?.reviews.length)&&!await pixelArtworkEntitled(tx,actorId,dep.id,dep.version,dep.sourceWorldId)) throw new WorldError("This artwork needs independent recipient rights.", 403);
          await assertSourceUse(tx, rightsId, ["display", "customer-access", "editable-data"]);
          Object.assign(result, { sourceOwnerId: row.ownerId, version: String(row.version), rights: row.ownerId === actorId ? "owned" : "explicit", problem: null });
        } catch (e) { if (!(e instanceof WorldError)) throw e; result.rights = "restricted"; result.problem = "This artwork version lacks the required independently reviewed recipient rights."; }
      }
    } else {
      if (!Number.isSafeInteger(dep.id) || dep.id < 1) throw worldUnavailable();
      const table = roots[dep.kind], [root] = await tx.select({ ownerId: table.createdByUserId, canon: table.isSystemCanon, archived: table.archivedAt, content: sql<Record<string, unknown>>`to_jsonb(${table})` }).from(table).where(eq(table.id, dep.id)).for("share");
      // A raw OR predicate must remain one operand of the identity AND. Without
      // these parentheses a different retained root could authorize this ID.
      const [retainedRow] = !root||campaignId === null ? [] : await tx.select({ id: table.id }).from(table).where(and(eq(table.id, dep.id), sql`(${campaignReference(dep.kind, campaignId)})`));
      const retained=retainedRow?.id===dep.id;
      if (root && (!root.archived||retained)) {
        try {
          // Reuse master-catalog access; retained Campaign permission is narrower.
          await assertNewCatalogReferences(tx, actor, dep.kind, [dep.id], retained ? [dep.id] : []);
          Object.assign(result, { sourceOwnerId: root.ownerId, rights: root.ownerId === actorId ? "owned" : root.canon ? "system-canon" : "explicit", version: worldContentHash(root.content), problem: null });
          if(dep.expectedVersion&&result.version!==dep.expectedVersion)result.problem="This catalog dependency changed after the source baseline. Preserve the pinned descriptor and prepare/review a compatible source version; no mechanics were substituted.";
        } catch (e) { if (!(e instanceof Error) || !e.message.startsWith("New catalog selections")) throw e; result.rights = "restricted"; result.problem = "A World usage grant does not license this catalog dependency. Independent catalog authorization is required."; }
      }
    }
    results.push(result);
  }
  return results;
}
export async function assertWorldUsageDependencies(tx: WorldTransaction, actorId: string, campaignId: number | null, dependencies: readonly UsageDependency[]) {
  const results = await checkWorldUsageDependencies(tx, actorId, campaignId, dependencies);
  if (results.some(r => r.problem)) throw new WorldError("Inheritance is blocked by restricted or unavailable dependencies. Review the authorized preview; no content was copied.", 409);
  return results;
}
