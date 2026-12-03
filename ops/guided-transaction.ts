/** Reviewed transactional primitive. The installed frontend must first bind
 * this exact plan to signed-image identity, paired backup, isolated rehearsal,
 * actual application startup and live operator approval. No CLI bypass exists. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import type {PoolClient} from "pg";
import {canonicalJson,type DatabaseState,type EnvironmentProfile,type StoredFile} from "../scripts/environment/model";
import {databaseState,comparableDatabase,lockWriters,noOtherClients} from "../scripts/environment/database";
import {inventoryFiles} from "../scripts/environment/private-files";
import type {migrationPlan} from "./guided-migration-plan";

type Plan=ReturnType<typeof migrationPlan>;
export type GuidedWitness={database:DatabaseState;files:StoredFile[]};
export const guidedWitnessHash=(w:GuidedWitness)=>createHash("sha256").update(canonicalJson({database:comparableDatabase(w.database),files:w.files})).digest("hex");
export function guidedApprovalHash(plan:Plan,before:GuidedWitness,after:GuidedWitness,binding:{commit:string;digest:string;snapshotId:string;applicationProofHash:string}){
 assert.match(binding.commit,/^[a-f0-9]{40}$/);assert.match(binding.digest,/^sha256:[a-f0-9]{64}$/);assert.match(binding.snapshotId,/^[a-f0-9-]{36}$/);assert.match(binding.applicationProofHash,/^[a-f0-9]{64}$/);
 return createHash("sha256").update(canonicalJson({version:1,plan:plan.planHash,before:guidedWitnessHash(before),after:guidedWitnessHash(after),binding})).digest("hex");
}
async function observation(client:PoolClient,profile:EnvironmentProfile):Promise<GuidedWitness>{return {database:await databaseState(client,profile),files:await inventoryFiles(profile.roots)};}
export async function applyReviewedTransaction(options:{client:PoolClient;profile:EnvironmentProfile;plan:Plan;files:ReadonlyMap<string,Buffer>;before:GuidedWitness;after:GuidedWitness;binding:Parameters<typeof guidedApprovalHash>[3];approval:string}){
 const {client,profile,plan,files,before,after,binding,approval}=options;
 assert.equal(plan.kind,"reviewed-prefix","Only a reviewed nonempty prefix plan can execute SQL");assert.ok(plan.steps.length>0);
 assert.equal(approval,guidedApprovalHash(plan,before,after,binding),"LIVE_MIGRATION_APPROVAL_REQUIRED");
 assert.equal(before.database.migrations.length,plan.from);assert.equal(after.database.migrations.length,plan.to);assert.deepEqual(before.files,after.files,"This reviewed sequence never transforms private files");
 await client.query("begin isolation level repeatable read");
 try{
  await noOtherClients(client);
  assert.equal((await client.query("select exists(select 1 from pg_locks where pid=pg_backend_pid() and locktype='advisory' and classid=19372026 and objid=175 and objsubid=2 and granted) held")).rows[0].held,true,"GUIDED_DATABASE_LOCK_REQUIRED");
  await lockWriters(client);const actual=await observation(client,profile),actualHash=guidedWitnessHash(actual);
  if(actual.database.migrations.length===plan.to){assert.equal(actualHash,guidedWitnessHash(after),"COMMITTED_STATE_DIFFERS_FROM_REHEARSAL");await client.query("commit");return {committed:true,alreadyApplied:true,stateHash:actualHash,planHash:plan.planHash};}
  assert.equal(actualHash,guidedWitnessHash(before),"SOURCE_CHANGED_SINCE_REHEARSAL");
  // nextval alone survives rollback. Transactionally retain the exact next
  // ledger value first, so failed DDL also preserves the ledger sequence.
  // This changes no historical row or intended next value; PostgreSQL RESTART
  // itself rolls back (https://www.postgresql.org/docs/18/sql-altersequence.html).
  const sequence=actual.database.sequences.find(s=>s.schema==="drizzle"&&s.name==="__drizzle_migrations_id_seq");assert.ok(sequence,"MIGRATION_LEDGER_SEQUENCE_REQUIRED");const next=BigInt(sequence.lastValue)+(sequence.isCalled?BigInt(1):BigInt(0));assert.ok(next>BigInt(0)&&next+BigInt(plan.steps.length)<=BigInt(2147483647),"MIGRATION_LEDGER_SEQUENCE_RANGE");
  await client.query(`alter sequence drizzle.__drizzle_migrations_id_seq restart with ${next}`);
  for(const step of plan.steps){const raw=files.get(step.tag);assert.ok(raw);assert.equal(createHash("sha256").update(raw).digest("hex"),step.sha256,"IMMUTABLE_MIGRATION_CHANGED");await client.query(raw.toString("utf8"));await client.query("insert into drizzle.__drizzle_migrations(hash,created_at)values($1,$2)",[step.sha256,step.created_at]);}
  const migrated=await observation(client,profile);assert.equal(guidedWitnessHash(migrated),guidedWitnessHash(after),"MIGRATION_DIFFERS_FROM_REHEARSAL");await noOtherClients(client);await client.query("commit");
  return {committed:true,alreadyApplied:false,stateHash:guidedWitnessHash(migrated),planHash:plan.planHash};
 }catch(error){await client.query("rollback").catch(()=>{});throw error;}
}
