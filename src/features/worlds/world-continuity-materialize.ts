import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { worldContinuityRecord, worldSourceBlob } from "@/db/world-continuity-schema";
import type { WorldTransaction } from "./world-access-service";
import { WorldError } from "./world-errors";
import { continuityTables } from "./world-continuity-tables";
import { remapWorldJson, worldContentHash, type WorldSnapshotRow } from "./world-continuity-codec";
import {mapDocument} from "@/features/map-rendering/map-document";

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
    if (source.tableName === "world_pixel_map") {const document=mapDocument.parse(payload.document);const root=document.level&&ids.get(document.level.rootId);if(document.level&&!root)throw new WorldError("A map level has no selected structure dependency.",409);payload.document={...document,...(document.level&&root?{level:{...document.level,rootId:root}}:{}),...(document.parent?{parent:{...document.parent,mapId:(()=>{const id=ids.get(document.parent.mapId);if(!id)throw new WorldError("A connected map parent has no selected source dependency.",409);return id;})()}}:{}),objects:document.objects.map(object=>{if(!object.structure)return object;const structure={...object.structure};for(const field of ["geographyId","townId","placeId","shopId"]as const){const id=structure[field];if(id){const local=ids.get(id);if(!local)throw new WorldError("A structure association has no selected source dependency. No continuity was changed.",409);structure[field]=local;}}return{...object,structure};}),...(document.geography?{geography:document.geography.map(feature=>{if(!feature.geographyId)return feature;const geographyId=ids.get(feature.geographyId);if(!geographyId)throw new WorldError("A geographic map association has no selected source dependency. No continuity was changed.",409);return{...feature,geographyId};})}:{})};}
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
  const ordered=dependencyOrderedRows(rows);
  for(let offset=0;offset<ordered.length;){
    const first=ordered[offset],name=first.source.tableName;let end=offset+1;
    while(end<ordered.length&&end-offset<100&&ordered[end].source.tableName===name)end++;
    const group=ordered.slice(offset,end);offset=end;
    if(first.source.referenceOnly||name==="world")continue;
    const table=sql.identifier(name);
    if(name==="world_timeline")for(const row of group)await tx.execute(sql`update world_timeline set name=${row.payload.name},description=${row.payload.description},explanation=${row.payload.explanation} where id=${row.payload.id} and world_id=${row.payload.world_id} and is_primary`);
    else if(name==="world_chronology_preference")for(const row of group)await tx.execute(sql`insert into world_chronology_preference(world_id,default_dating_system_id) values(${row.payload.world_id},${row.payload.default_dating_system_id}) on conflict(world_id) do update set default_dating_system_id=excluded.default_dating_system_id`);
    else await tx.execute(sql`insert into ${table} select * from jsonb_populate_recordset(null::${table},${JSON.stringify(group.map(r=>r.payload))}::jsonb)`);
  }
  // Read back the actual accepted records, including established trigger/default
  // behavior. Batched PK joins retain the same per-record verification and hashes.
  const actual=new Map<string,Record<string,unknown>>();
  for(const name of new Set(rows.filter(r=>!r.source.referenceOnly).map(r=>r.source.tableName))){
    const candidates=rows.filter(r=>r.source.tableName===name),plan=continuityTables.get(name)!,table=sql.identifier(name);
    const condition=sql.join(plan.primary.map(k=>sql`s.${sql.identifier(k)}=(jsonb_populate_record(null::${table},k.value)).${sql.identifier(k)}`),sql` and `);
    for(let offset=0;offset<candidates.length;offset+=100){
      const group=candidates.slice(offset,offset+100),readback=(await tx.execute<{position:string;payload:Record<string,unknown>}>(sql`select k.position::text position,to_jsonb(s) payload from jsonb_array_elements(${JSON.stringify(group.map(r=>r.localKey))}::jsonb) with ordinality k(value,position) join ${table} s on ${condition}`)).rows;
      if(readback.length!==group.length)throw new WorldError("A materialized definition could not be verified. The entire initialization was rolled back.",409);
      for(const row of readback)actual.set(group[Number(row.position)-1].source.key,row.payload);
    }
  }
  const identities=[],blobs=new Map<string,typeof worldSourceBlob.$inferInsert>();
  for(const row of rows){
    const current=row.source.referenceOnly?row.payload:actual.get(row.source.key);
    if(!current)throw new WorldError("A materialized definition could not be verified. The entire initialization was rolled back.",409);
    const localHash=worldContentHash(current);blobs.set(localHash,{hash:localHash,payload:current,bytes:Buffer.byteLength(JSON.stringify(current))});
    identities.push({contextId,releaseId,sourceKey:row.source.key,tableName:row.source.tableName,unitKey:row.source.unitKey,localKey:row.localKey,sourceHash:row.source.hash,localHash});
  }
  const bodies=[...blobs.values()];for(let offset=0;offset<bodies.length;offset+=100)await tx.insert(worldSourceBlob).values(bodies.slice(offset,offset+100)).onConflictDoNothing();
  for(let offset=0;offset<identities.length;offset+=100)await tx.insert(worldContinuityRecord).values(identities.slice(offset,offset+100));
}
