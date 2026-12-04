import "server-only";
import { getTableName, is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as core from "@/db/world-schema";
import * as history from "@/db/world-timeline-schema";
import * as calendar from "@/db/world-calendar-schema";
import * as chronology from "@/db/world-calendar-history-schema";
import * as lore from "@/db/world-peoples-schema";
import * as stories from "@/db/world-story-schema";
import * as links from "@/db/world-linking-schema";
import * as commerce from "@/db/world-town-commerce-schema";
import { worldSettlementProfile, worldSettlementHistory } from "@/db/world-town-schema";
import { worldGeography, worldSettlementEntity, worldSettlementMembership } from "@/db/world-atlas-schema";
import { worldPixelMap, worldPixelTransition, worldPixelAppearance } from "@/db/world-pixel-map-schema";

const excluded = new Set(["world_lore_change", "world_atlas_milestone_receipt", "world_creation_operation"]);
/** Explicit schema module allowlist: never Campaign state, arbitrary tables,
 * old map geometry, authoring leases, rights ledgers or private asset libraries. */
const candidates: unknown[] = Object.values({ ...core, ...history, ...calendar, ...chronology, ...lore, ...stories, ...links, ...commerce, worldSettlementProfile, worldSettlementHistory, worldGeography, worldSettlementEntity, worldSettlementMembership, worldPixelMap, worldPixelTransition, worldPixelAppearance });
const tables = candidates.filter((t): t is PgTable => is(t, PgTable) && !excluded.has(getTableName(t)));
export const continuityTables = new Map(tables.map(table => {
  const config = getTableConfig(table);
  const primary = [...config.columns.filter(c => c.primary).map(c => c.name), ...config.primaryKeys.flatMap(k => k.columns.map(c => c.name))];
  if (config.name === "world_settlement_membership") primary.push("geography_id", "district_id");
  if (!primary.length) throw Error(`No reviewed key for ${config.name}`);
  const foreignKeys = config.foreignKeys.map(f => { const r = f.reference(); return { columns: r.columns.map(c => c.name), table: getTableName(r.foreignTable), foreignColumns: r.foreignColumns.map(c => c.name) }; });
  return [config.name, { name: config.name, table, columns: config.columns.map(c => ({ name: c.name, type: c.getSQLType(), nullable: !c.notNull })), primary: [...new Set(primary)], foreignKeys }];
}));
export function snapshotRowKey(tableName: string, payload: Record<string, unknown>) {
  const plan = continuityTables.get(tableName); if (!plan) throw Error("Unreviewed World table");
  const sourceKey = Object.fromEntries(plan.primary.map(key => [key, payload[key]]));
  return { sourceKey, key: `${tableName}:${JSON.stringify(plan.primary.map(key => payload[key]))}` };
}
