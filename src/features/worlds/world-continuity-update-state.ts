import "server-only";
import {eq,sql} from "drizzle-orm";
import {worldContinuityRecord,worldSourceBlob} from "@/db/world-continuity-schema";
import {worldContinuityUnit} from "@/db/world-continuity-update-schema";
import type {WorldTransaction} from "./world-access-service";
import {captureWorldDefinitionRows} from "./world-continuity-capture";
import {worldContentHash,type WorldSnapshotRow} from "./world-continuity-codec";
import {continuityTables,snapshotRowKey} from "./world-continuity-tables";
import {WorldError} from "./world-errors";

export type Lineage=typeof worldContinuityRecord.$inferSelect&{baseline:Record<string,unknown>;source:Record<string,unknown>;current:Record<string,unknown>|null};
export const removableRelationships=new Set(["world_entry_era","world_settlement_history","world_settlement_membership","world_tag"]);
/** Wall clocks and author attribution are provenance, not narrative conflicts.
 * Revisions, structured references, archived state and every content field count. */
export function comparableWorldRecord(payload:Record<string,unknown>|null):unknown{
 if(!payload)return null;
 return Object.fromEntries(Object.entries(payload).filter(([k])=>!["created_at","updated_at","creator_id","author_id"].includes(k)));
}
export function sourceUnitHash(rows:readonly WorldSnapshotRow[]){return worldContentHash(rows.map(r=>({key:r.key,hash:worldContentHash(comparableWorldRecord(r.payload)),dependencies:r.dependencies})).sort((a,b)=>a.key.localeCompare(b.key)));}
export function sourceIdentityMap(lineage:readonly Lineage[]){
 const ids=new Map<string,string>();
 for(const m of lineage){if(m.localKey.referenceOnly)continue;const plan=continuityTables.get(m.tableName);if(!plan)throw new WorldError("A retained source adapter is unavailable. No definitions were changed.",409);for(const key of plan.primary){const source=m.source[key],local=m.localKey[key];if(typeof source==="string"&&typeof local==="string")ids.set(source,local);}}
 return ids;
}
export function remapUnitKey(key:string,ids:ReadonlyMap<string,string>){const i=key.indexOf(":");return i<0?key:`${key.slice(0,i+1)}${ids.get(key.slice(i+1))??key.slice(i+1)}`;}
export async function continuityUpdateState(tx:WorldTransaction,contextId:string,worldId:string,timelineId:string){
 const size=(await tx.execute<{n:number;bytes:string}>(sql`select count(*)::int n,coalesce(sum(pg_column_size(b.payload)+pg_column_size(s.payload)),0)::text bytes from world_continuity_record r join world_source_blob b on b.hash=r.local_hash join world_source_blob s on s.hash=r.source_hash where r.context_id=${contextId}`)).rows[0];
 if(size.n>40000||Number(size.bytes)>67108864)throw new WorldError("This continuity exceeds the reviewed update comparison allowance (40,000 retained identities / 64 MiB of baseline bodies). Existing work is retained; no partial comparison or import was performed.",413);
 const records=await tx.select({record:worldContinuityRecord,baseline:worldSourceBlob.payload}).from(worldContinuityRecord).innerJoin(worldSourceBlob,eq(worldSourceBlob.hash,worldContinuityRecord.localHash)).where(eq(worldContinuityRecord.contextId,contextId));
 const sourceBodies=(await tx.execute<{hash:string;payload:Record<string,unknown>}>(sql`select distinct b.hash,b.payload from world_source_blob b join world_continuity_record r on r.source_hash=b.hash where r.context_id=${contextId}`)).rows;
 const sources=new Map(sourceBodies.map(r=>[r.hash,r.payload]));
 const lineage:Lineage[]=records.map(r=>({...r.record,baseline:r.baseline,source:sources.get(r.record.sourceHash)!,current:r.record.localKey.referenceOnly?r.baseline:null}));
 for(const name of new Set(lineage.filter(r=>!r.localKey.referenceOnly).map(r=>r.tableName))){
  const plan=continuityTables.get(name);if(!plan)throw new WorldError("An inherited definition has no reviewed adapter.",409);
  const table=sql.identifier(name),conditions=sql.join(plan.primary.map(k=>sql`s.${sql.identifier(k)}=(jsonb_populate_record(null::${table},r.local_key)).${sql.identifier(k)}`),sql` and `);
  const current=(await tx.execute<{source_key:string;payload:Record<string,unknown>|null}>(sql`select r.source_key,to_jsonb(s) payload from world_continuity_record r left join ${table} s on ${conditions} where r.context_id=${contextId} and r.table_name=${name}`)).rows;
  const bodies=new Map(current.map(r=>[r.source_key,r.payload]));for(const m of lineage.filter(r=>r.tableName===name))m.current=bodies.get(m.sourceKey)??null;
 }
 const snapshot=await captureWorldDefinitionRows(tx,worldId,timelineId,true),ids=sourceIdentityMap(lineage);
 const mappedKeys=new Set(lineage.filter(r=>!r.localKey.referenceOnly).map(r=>snapshotRowKey(r.tableName,r.localKey).key));
 const extras=new Map<string,WorldSnapshotRow[]>();for(const row of snapshot)if(!row.referenceOnly&&!mappedKeys.has(row.key)){const list=extras.get(row.unitKey)??[];list.push(row);extras.set(row.unitKey,list);}
 const markers=await tx.select({unit:worldContinuityUnit,payload:worldSourceBlob.payload}).from(worldContinuityUnit).innerJoin(worldSourceBlob,eq(worldSourceBlob.hash,worldContinuityUnit.localHash)).where(eq(worldContinuityUnit.contextId,contextId));
 const byUnit=new Map<string,Lineage[]>();for(const m of lineage){const list=byUnit.get(m.unitKey)??[];list.push(m);byUnit.set(m.unitKey,list);}
 const currentState=(unitKey:string)=>{
  const entries=(byUnit.get(unitKey)??[]).map(r=>[r.sourceKey,worldContentHash(comparableWorldRecord(r.current))]);
  for(const r of extras.get(remapUnitKey(unitKey,ids))??[])entries.push([`local:${r.key}`,worldContentHash(comparableWorldRecord(r.payload))]);
  return {rows:Object.fromEntries(entries.sort(([a],[b])=>a.localeCompare(b)))};
 };
 const baselineState=(unitKey:string)=>markers.find(m=>m.unit.unitKey===unitKey)?.payload??{rows:Object.fromEntries((byUnit.get(unitKey)??[]).map(r=>[r.sourceKey,worldContentHash(comparableWorldRecord(r.baseline))]).sort(([a],[b])=>a.localeCompare(b)))};
 return{lineage,byUnit,ids,snapshot,markers,currentState,baselineState};
}
export async function storeContinuityUnitState(tx:WorldTransaction,contextId:string,unitKey:string,releaseId:string,sourceHash:string,payload:Record<string,unknown>){
 const localHash=worldContentHash(payload);await tx.insert(worldSourceBlob).values({hash:localHash,payload,bytes:Buffer.byteLength(JSON.stringify(payload))}).onConflictDoNothing();
 await tx.insert(worldContinuityUnit).values({contextId,unitKey,releaseId,sourceHash,localHash}).onConflictDoUpdate({target:[worldContinuityUnit.contextId,worldContinuityUnit.unitKey],set:{releaseId,sourceHash,localHash,updatedAt:new Date()}});
}
