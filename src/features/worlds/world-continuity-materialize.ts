import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { worldContinuityRecord, worldSourceBlob } from "@/db/world-continuity-schema";
import type { WorldTransaction } from "./world-access-service";
import { WorldError } from "./world-errors";
import { continuityTables } from "./world-continuity-tables";
import { remapWorldJson, worldContentHash, type WorldSnapshotRow } from "./world-continuity-codec";

export type MaterializedWorldRow = { source: WorldSnapshotRow; payload: Record<string, unknown>; localKey: Record<string, unknown> };
/** Allocate identities once, then resolve only reviewed FK columns and typed
 * JSON references. Unrelated author, catalog and narrative values stay exact. */
export function mapContinuityRows(rows: readonly WorldSnapshotRow[], sourceWorldId: string, worldId: string, primaryTimelineId: string, actorId: string, existingIds = new Map<string, string>()): MaterializedWorldRow[] {
  const ids = new Map(existingIds); ids.set(sourceWorldId, worldId);
  for(const row of rows)if(row.tableName==="world_timeline"&&typeof row.payload.id==="string")ids.set(row.payload.id,primaryTimelineId);
  for (const row of rows) {
    if (row.referenceOnly) continue;
    const plan = continuityTables.get(row.tableName); if (!plan) throw new WorldError("This baseline contains an unreviewed content adapter.", 409);
    if(plan.columns.some(c=>!(c.name in row.payload))||Object.keys(row.payload).some(key=>!plan.columns.some(c=>c.name===key)))throw new WorldError("This source baseline uses a different definition schema. Preserve it and prepare a compatible source version before initialization; no fields were discarded.",409);
    for (const fk of plan.foreignKeys) if (fk.table === "world_timeline") for (const col of fk.columns.filter(c => c !== "world_id")) if (typeof row.payload[col] === "string") ids.set(row.payload[col] as string, primaryTimelineId);
    for (const col of plan.primary) {
      const value = row.payload[col], foreign = plan.foreignKeys.some(f => f.columns.includes(col) && (continuityTables.has(f.table) || f.table === "world_timeline"));
      if (col !== "world_id" && typeof value === "string" && !foreign && !ids.has(value)) ids.set(value, randomUUID());
    }
  }
  return rows.map(source => {
    if (source.referenceOnly) return { source, payload: source.payload, localKey: { referenceOnly: true } };
    const plan = continuityTables.get(source.tableName)!, payload = { ...source.payload };
    for (const col of plan.primary) if (typeof payload[col] === "string" && ids.has(payload[col] as string)) payload[col] = ids.get(payload[col] as string)!;
    for (const fk of plan.foreignKeys) if (continuityTables.has(fk.table) || fk.table === "world_timeline") for (const col of fk.columns) if (typeof payload[col] === "string" && ids.has(payload[col] as string)) payload[col] = ids.get(payload[col] as string)!;
    // These identities are enforced by the established SQL domain guards
    // rather than declarative foreign keys. Keep their exact same-entity rule.
    for (const col of source.tableName === "world_history_version" ? ["entity_id"] : source.tableName === "world_history_version_entity" ? ["target_id"] : []) if (typeof payload[col] === "string") payload[col] = ids.get(payload[col] as string) ?? payload[col];
    for (const col of plan.columns.filter(c => c.type === "jsonb")) payload[col.name] = remapWorldJson(col.name, payload[col.name], ids);
    // The authorized Campaign actor creates these local records. Original
    // creator/author identities remain exact in the immutable source payload
    // and lineage, rather than being impersonated as local editing authority.
    for (const col of ["creator_id", "author_id"]) if (col in payload) payload[col] = actorId;
    if(source.tableName==="world_timeline"){payload.is_primary=true;payload.parent_id=null;payload.divergence_year=null;payload.archived_at=null;}
    if (source.tableName.endsWith("_head")) {
      payload.mode = "authored";
      if(source.tableName==="world_lore_head"||source.tableName==="world_link_head")payload.revision=1;
      for (const col of ["source_timeline_id", "source_version_id", "source_revision", "covered_until"]) if (col in payload) payload[col] = null;
    }
    return { source, payload, localKey: Object.fromEntries(plan.primary.map(c => [c, payload[c]])) };
  });
}
export function dependencyOrderedRows(rows: readonly MaterializedWorldRow[]): MaterializedWorldRow[] {
  const byKey = new Map(rows.map(r => [r.source.key, r])), pending = new Map(byKey), done = new Set<string>(), ordered: MaterializedWorldRow[] = [];
  while (pending.size) {
    let progress = false;
    for (const [key, row] of pending) if (row.source.dependencies.every(dep => !byKey.has(dep) || done.has(dep))) { ordered.push(row); done.add(key); pending.delete(key); progress = true; }
    if (!progress) throw new WorldError("This source contains an unresolved dependency cycle. No partial continuity was created; retain the reviewed source and resolve its relationships.", 409);
  }
  return ordered;
}
export async function readMaterializedRow(tx: WorldTransaction, tableName: string, key: Record<string, unknown>) {
  const plan = continuityTables.get(tableName); if (!plan || plan.primary.some(k => !(k in key))) throw new WorldError("This continuity identity is unavailable.", 409);
  const condition = sql.join(plan.primary.map(k => sql`${sql.identifier(k)}=${key[k]}`), sql` and `);
  return (await tx.execute<{ payload: Record<string, unknown> }>(sql`select to_jsonb(s) payload from ${sql.identifier(tableName)} s where ${condition}`)).rows[0]?.payload ?? null;
}
export async function materializeContinuityRows(tx: WorldTransaction, contextId: string, releaseId: string, rows: readonly MaterializedWorldRow[]) {
  for (const row of dependencyOrderedRows(rows)) {
    if (row.source.referenceOnly) continue;
    const name = row.source.tableName;
    // World and its default chronology preference are created by established
    // World creation triggers; source ownership is never written over them.
    if (name === "world") continue;
    const table = sql.identifier(name), payload = JSON.stringify(row.payload);
    if(name==="world_timeline")await tx.execute(sql`update world_timeline set name=${row.payload.name},description=${row.payload.description},explanation=${row.payload.explanation} where id=${row.payload.id} and world_id=${row.payload.world_id} and is_primary`);
    else if (name === "world_chronology_preference") await tx.execute(sql`insert into world_chronology_preference(world_id,default_dating_system_id) values(${row.payload.world_id},${row.payload.default_dating_system_id}) on conflict(world_id) do update set default_dating_system_id=excluded.default_dating_system_id`);
    else await tx.execute(sql`insert into ${table} select * from jsonb_populate_record(null::${table},${payload}::jsonb)`);
  }
  const identities = [];
  for (const row of rows) {
    const current = row.source.referenceOnly ? row.payload : await readMaterializedRow(tx, row.source.tableName, row.localKey);
    if (!current) throw new WorldError("A materialized definition could not be verified. The entire initialization was rolled back.", 409);
    const localHash=worldContentHash(current);
    await tx.insert(worldSourceBlob).values({hash:localHash,payload:current,bytes:Buffer.byteLength(JSON.stringify(current))}).onConflictDoNothing();
    identities.push({ contextId, releaseId, sourceKey: row.source.key, tableName: row.source.tableName, unitKey: row.source.unitKey, localKey: row.localKey, sourceHash: row.source.hash, localHash });
  }
  for (let offset = 0; offset < identities.length; offset += 100) await tx.insert(worldContinuityRecord).values(identities.slice(offset, offset + 100));
}
