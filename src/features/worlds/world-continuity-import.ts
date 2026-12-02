import "server-only";
import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {worldContinuityRecord,worldSourceBlob} from "@/db/world-continuity-schema";
import type {WorldTransaction} from "./world-access-service";
import {continuityTables} from "./world-continuity-tables";
import {dependencyOrderedRows,mapContinuityRows,readMaterializedRow} from "./world-continuity-materialize";
import {worldContentHash,type WorldSnapshotRow} from "./world-continuity-codec";
import {comparableWorldRecord,removableRelationships,type Lineage} from "./world-continuity-update-state";
import type {UpdateConfig} from "./world-continuity-updates";
import {WorldError} from "./world-errors";

async function bodyPin(tx:WorldTransaction,payload:Record<string,unknown>){const hash=worldContentHash(payload);await tx.insert(worldSourceBlob).values({hash,payload,bytes:Buffer.byteLength(JSON.stringify(payload))}).onConflictDoNothing();return hash;}
export async function importContinuityRows(tx:WorldTransaction,actorId:string,contextId:string,worldId:string,sourceWorldId:string,timelineId:string,releaseId:string,rows:WorldSnapshotRow[],lineage:Lineage[],identityMap:Map<string,string>,decisions:UpdateConfig["decisions"]){
 const before=[];
 for(const row of lineage.filter(r=>decisions.some(d=>d.decision==="import"&&d.unitKey===r.unitKey))){before.push({sourceKey:row.sourceKey,localKey:row.localKey,releaseId:row.releaseId,sourceHash:row.sourceHash,localHash:row.localHash,beforeHash:row.current?await bodyPin(tx,row.current):null});}
 const ids=new Map(identityMap),byKey=new Map(lineage.map(r=>[r.sourceKey,r]));
 // A projection of an already acquired immutable edition may change after a
 // scope change. Allocate another local edition; old dates/pins stay exact.
 const forkVersions=new Set<string>();
 for(const row of rows){const old=byKey.get(row.key);if(old&&old.sourceHash!==row.hash){if(row.tableName.endsWith("_version")&&typeof row.payload.id==="string")forkVersions.add(row.payload.id);if(typeof row.payload.version_id==="string"&&!row.tableName.endsWith("_head"))forkVersions.add(row.payload.version_id);}}
 for(const id of forkVersions)ids.set(id,randomUUID());
 const mapped=mapContinuityRows(rows,sourceWorldId,worldId,timelineId,actorId,ids);
 const after=[];
 for(const row of dependencyOrderedRows(mapped)){
  const name=row.source.tableName,old=byKey.get(row.source.key);
  if(!row.source.referenceOnly){
   const plan=continuityTables.get(name)!,table=sql.identifier(name),current=await readMaterializedRow(tx,name,row.localKey);
   if(current){
    if(name==="world_lore_identity"||name==="world_link_identity"){
     if(current.world_id!==worldId)throw new WorldError("An immutable definition identity is outside this Campaign.",409);
    }else if(worldContentHash(comparableWorldRecord(current))!==worldContentHash(comparableWorldRecord(row.payload))){
     if(name==="world_lore_version"||name==="world_history_version"||name==="world_link_version"||"version_id"in row.payload&&!name.endsWith("_head")&&!["world_calendar_preference","world_calendar_adoption"].includes(name))throw new WorldError("A retained immutable edition requires a separate local version. No accepted historical payload was overwritten.",409);
     const protectedColumns=new Set([...plan.primary,"owner_id","creator_id","author_id","created_at"]);
     if(name==="world_dating_system"&&current.referenced_at)protectedColumns.add("referenced_at");
     if(name==="world_timeline")["parent_id","is_primary","divergence_year"].forEach(k=>protectedColumns.add(k));
     if("revision"in row.payload)row.payload.revision=Number(current.revision)+1;
     if("updated_at"in row.payload)row.payload.updated_at=new Date().toISOString();
     for(const key of protectedColumns)if(key in current)row.payload[key]=current[key];
     const assignments=plan.columns.filter(c=>!protectedColumns.has(c.name)).map(c=>sql`${sql.identifier(c.name)}=p.${sql.identifier(c.name)}`);
     const condition=sql.join(plan.primary.map(k=>sql`s.${sql.identifier(k)}=p.${sql.identifier(k)}`),sql` and `);
     if(assignments.length)await tx.execute(sql`update ${table} s set ${sql.join(assignments,sql`, `)} from jsonb_populate_record(null::${table},${JSON.stringify(row.payload)}::jsonb) p where ${condition}`);
    }
   }else await tx.execute(sql`insert into ${table} select * from jsonb_populate_record(null::${table},${JSON.stringify(row.payload)}::jsonb)`);
   if(name==="world_lore_head"){
    const head=await readMaterializedRow(tx,name,row.localKey);
    await tx.execute(sql`insert into world_lore_change(world_id,timeline_id,entity_id,version_id,revision,actor_id,action) values(${worldId},${head!.timeline_id},${head!.entity_id},${head!.version_id},${head!.revision},${actorId},'source-import') on conflict(timeline_id,entity_id,revision) do nothing`);
   }
  }
  const actual=row.source.referenceOnly?row.payload:await readMaterializedRow(tx,name,row.localKey);if(!actual)throw new WorldError("An imported definition could not be read back. The complete import was rolled back.",409);
  const localHash=await bodyPin(tx,actual);
  const value={contextId,sourceKey:row.source.key,tableName:name,unitKey:row.source.unitKey,localKey:row.localKey,releaseId,sourceHash:row.source.hash,localHash};
  await tx.insert(worldContinuityRecord).values(value).onConflictDoUpdate({target:[worldContinuityRecord.contextId,worldContinuityRecord.sourceKey],set:{localKey:row.localKey,releaseId,sourceHash:row.source.hash,localHash}});
  after.push({...value,previousLocalKey:old?.localKey??null});
 }
 const incoming=new Set(rows.map(r=>r.key)),unlinked=[];
 for(const decision of decisions.filter(d=>d.decision==="import"&&d.unlinkRelationships))for(const row of lineage.filter(r=>r.unitKey===decision.unitKey&&!incoming.has(r.sourceKey)&&removableRelationships.has(r.tableName)&&r.current)){
  const plan=continuityTables.get(row.tableName)!;await tx.execute(sql`delete from ${sql.identifier(row.tableName)} where ${sql.join(plan.primary.map(k=>sql`${sql.identifier(k)}=${row.localKey[k]}`),sql` and `)}`);unlinked.push({sourceKey:row.sourceKey,localKey:row.localKey,beforeHash:await bodyPin(tx,row.current!)});
 }
 return{before,after,unlinked};
}
