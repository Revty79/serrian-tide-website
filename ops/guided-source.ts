/** Source observer protocol for the guided updater. The signed-image frontend
 * owns host/container fencing and live approval. This worker owns exactly one
 * database session/advisory lock and never restores a source environment. */
import assert from "node:assert/strict";
import {readFile,lstat,readdir} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import path from "node:path";
import {createInterface} from "node:readline";
import {canonicalJson,digest,profileSchema,databaseStateSchema,safeKey,type EnvironmentProfile,type DatabaseState} from "../scripts/environment/model";
import {privatePermissions,safeDirectory,createPrivateDirectory,keygen,privateKey,trustKey,signJson,verifiedJson,inventoryFiles,checkRootLayout,capacity} from "../scripts/environment/private-files";
import {migrationPlan,type JournalEntry,type ReviewedMigration} from "./guided-migration-plan";
import {withGuidedPostgres,expectedPrefix,verifyGuidedLocale} from "./guided-postgres";
import {verifyBuild} from "./stamp-build.mjs";
import type {GuidedWitness} from "./guided-transaction";
import type {GuidedRehearsalBinding} from "./guided-rehearsal";
import {guidedFailureCode} from "./guided-errors";

type Config={version:1;commit:string;digest:string;sourceHash:string;profile:EnvironmentProfile;allowCurrentRecovery?:boolean;preflightWhileRunning?:boolean};
type Rehearsal={version:1;binding:GuidedRehearsalBinding;after:GuidedWitness;afterHash:string;applicationProof:unknown;applicationProofHash:string};

export async function guidedSource(operation:string){
 await safeDirectory(operation);await privatePermissions(operation);
 const marker=JSON.parse(await readFile(path.join(operation,"guided-operation.json"),"utf8"));assert.equal(marker.kind,"serrian-guided-operation");assert.equal(marker.version,1);assert.match(marker.id,/^[a-f0-9-]{36}$/);
 const configFile=path.join(operation,"source-config.json");await privatePermissions(configFile);const config:Config=JSON.parse(await readFile(configFile,"utf8"));assert.equal(config.version,1);assert.match(config.commit,/^[a-f0-9]{40}$/);assert.match(config.digest,/^sha256:[a-f0-9]{64}$/);assert.match(config.sourceHash,/^[a-f0-9]{64}$/);
 const profile=profileSchema.parse(config.profile);assert.equal(profile.purpose,"source");assert.equal(profile.database.urlEnv,"SERRIAN_INFRA_GUIDED_SOURCE");assert.equal(profile.environmentDirectory,undefined);assert.ok(process.env.DATABASE_URL);process.env.SERRIAN_INFRA_GUIDED_SOURCE=process.env.DATABASE_URL;
 const build=await verifyBuild(process.cwd(),config.commit);assert.equal(build.sourceHash,config.sourceHash);
 const {identity,databaseState,migrationHistory,schemaHash,noOtherClients,verifyReferences,poolFor}=await import("../scripts/environment/database"),{backupEnvironment,verifySnapshot}=await import("../scripts/environment/snapshot"),{guidedWitnessHash,guidedApprovalHash,applyReviewedTransaction}=await import("./guided-transaction");
 const journal:JournalEntry[]=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")).entries,reviewed:ReviewedMigration[]=JSON.parse(await readFile("ops/guided-database-plan.json","utf8")).migrations,files=new Map<string,Buffer>();for(const e of journal)files.set(e.tag,await readFile(`drizzle/${e.tag}.sql`));
 const input=path.join(operation,"input"),snapshot=path.join(input,"paired-source"),keyFile=path.join(input,"operator.key"),trustFile=path.join(input,"trust.json");assert.equal(profile.application.trustFile,trustFile);
 const exists=async(file:string)=>lstat(file).then(()=>true,(error:NodeJS.ErrnoException)=>{if(error.code==="ENOENT")return false;throw error;});
 if(!await exists(input)){await createPrivateDirectory(input);await keygen(keyFile,trustFile);}
 const key=await privateKey(keyFile),trust=await trustKey(trustFile);assert.equal(key.keyId,trust.keyId);
 const pool=poolFor(profile),client=await pool.connect();let closed=false;
 async function close(){if(closed)return;closed=true;await client.query("rollback").catch(()=>{});await client.query("select pg_advisory_unlock(19372026,175)").catch(()=>{});client.release();await pool.end();}
 async function event(stage:string,details:unknown){await signJson(path.join(operation,`event-${Date.now()}-${randomUUID()}.json`),{version:1,operation:marker.id,commit:config.commit,digest:config.digest,stage,details},key);}
 async function observe():Promise<GuidedWitness>{await client.query("begin isolation level repeatable read read only");try{await noOtherClients(client);const database=await databaseState(client,profile);await verifyReferences(database,profile.roots);const files=await inventoryFiles(profile.roots);await noOtherClients(client);await client.query("commit");return {database,files};}finally{await client.query("rollback").catch(()=>{});}}
 let captured:{plan:ReturnType<typeof migrationPlan>;before:GuidedWitness;binding:GuidedRehearsalBinding}|undefined;
 async function peerResult(){
  assert.ok(captured);const peer=await verifiedJson(path.join(operation,"peer","rehearsal-complete.json"),trust) as Rehearsal;
  assert.equal(peer.version,1);assert.deepEqual(peer.binding,captured.binding);assert.equal(peer.afterHash,guidedWitnessHash(peer.after));assert.equal(peer.applicationProofHash,digest(canonicalJson(peer.applicationProof)));
  const proof=peer.applicationProof as Record<string,unknown>;assert.equal(proof.commit,config.commit);assert.equal(proof.sourceHash,config.sourceHash);assert.equal(proof.digest,config.digest);assert.equal(proof.buildId,build.buildId);
  for(const field of ["ordinaryWebsiteStartup","actualHttp","networkIsolationRequired","unchangedAfterStartup"])assert.equal(proof[field],true,"ACTUAL_OFFLINE_APPLICATION_PROOF_REQUIRED");
  return peer;
 }
 try{
  assert.equal((await client.query("select pg_try_advisory_lock(19372026,175) acquired")).rows[0].acquired,true,"GUIDED_DATABASE_BUSY");await identity(client,profile);if(config.preflightWhileRunning!==true)await noOtherClients(client);
  const prefixFile=path.join(input,"prefix-schema.json");
  const localeOf=(who:Record<string,unknown>)=>databaseStateSchema.shape.locale.parse({provider:who.provider,collate:who.collate,ctype:who.ctype,locale:who.locale,version:who.collation_version});
  async function prefixProof(ledger:{hash:string;created_at:string}[],schemaSha256:string,locale:DatabaseState["locale"]){
   const proof={version:1,sourceHash:config.sourceHash,ledger,schemaSha256,locale};
   if(await exists(prefixFile)){assert.deepEqual(await verifiedJson(prefixFile,trust),proof,"SOURCE_SCHEMA_CHANGED_SINCE_PREFLIGHT");return;}
   await withGuidedPostgres(operation,async cluster=>{await verifyGuidedLocale(cluster,locale);assert.equal((await expectedPrefix(cluster,"serrian_guided_prefix",journal,files,ledger)).schemaSha256,schemaSha256,"PARTIAL_OR_UNEXPECTED_SOURCE_SCHEMA");},{locale});await signJson(prefixFile,proof,key);
  }
  async function preflight(){
   assert.equal(captured,undefined);await client.query("begin isolation level repeatable read read only");let ledger,actualSchema,who,pid;
   try{who=await identity(client,profile);const locale=(await client.query("select daticurules rules,pg_catalog.pg_database_collation_actual_version(oid) actual_version from pg_database where datname=current_database()")).rows[0];assert.ok((locale.rules===null||locale.rules==="")&&locale.actual_version===who.collation_version,"SOURCE_LOCALE_REQUIRES_MATCHING_RUNTIME");ledger=(await migrationHistory(client)).map(m=>({hash:m.hash,created_at:m.createdAt}));actualSchema=await schemaHash(client);pid=(await client.query("select pg_backend_pid() pid")).rows[0].pid;await client.query("commit");}finally{await client.query("rollback").catch(()=>{});}
   const plan=migrationPlan(journal,files,ledger,reviewed);assert.ok(plan.kind==="reviewed-prefix"||config.allowCurrentRecovery===true,"CURRENT_SCHEMA_REQUIRES_FORWARD_RECOVERY_MODE");await prefixProof(ledger,actualSchema,localeOf(who));
   let ddlAuthority:unknown=null;
   if(plan.kind==="reviewed-prefix"){
    // These privileges are actually required by the reviewed transaction:
    // create new public objects, append the legitimate ledger and retain its
    // allocator transactionally. Never grant privileges or discover this only
    // after stopping a healthy website. Current-schema recovery executes no SQL.
    ddlAuthority=(await client.query("select has_schema_privilege(current_user,'public','CREATE') public_create,has_schema_privilege(current_user,'drizzle','USAGE') ledger_schema,(has_table_privilege(current_user,'drizzle.__drizzle_migrations','SELECT') and has_table_privilege(current_user,'drizzle.__drizzle_migrations','INSERT')) ledger_rows,has_sequence_privilege(current_user,'drizzle.__drizzle_migrations_id_seq','USAGE') ledger_sequence_usage,pg_has_role(current_user,(select relowner from pg_class where oid='drizzle.__drizzle_migrations_id_seq'::regclass),'USAGE') ledger_sequence_owner")).rows[0];
    assert.ok(ddlAuthority&&Object.values(ddlAuthority).every(value=>value===true),"SOURCE_DDL_AUTHORITY_REQUIRED");
   }
   // Stat-only conservative capacity proof before maintenance. Full hashes are
   // captured once by the final frozen paired backup, not while writers run.
   await checkRootLayout(profile.roots);let fileCount=0,physicalBytes=0;
   async function estimate(root:string,relative=""){for(const entry of await readdir(path.join(root,relative),{withFileTypes:true})){const key=relative?relative+"/"+entry.name:entry.name;safeKey(key);const info=await lstat(path.join(root,key));assert.ok(!info.isSymbolicLink(),"LINKED_PRIVATE_STORAGE");if(info.isDirectory())await estimate(root,key);else{assert.ok(info.isFile()&&++fileCount<=250000,"GUIDED_PRIVATE_FILE_LIMIT");physicalBytes+=Math.ceil(info.size/4096)*4096+1024;assert.ok(Number.isSafeInteger(physicalBytes),"GUIDED_STORAGE_SIZE_LIMIT");}}}
   for(const root of Object.values(profile.roots))await estimate(root);
   const requiredBytes=Number(who.bytes)*10+physicalBytes*2+128*1024*1024+profile.reserveBytes;assert.ok(Number.isSafeInteger(requiredBytes));const availableBytes=await capacity(operation,requiredBytes);
   return {passed:true,readOnly:true,observerPid:pid,plan,schemaSha256:actualSchema,ddlAuthority,rehearsalLocaleVerified:true,capacity:{files:fileCount,conservativeFileBytes:physicalBytes,requiredBytes,availableBytes},database:{host:profile.database.expectedHost,name:who.name,role:who.role,port:who.port,major:Math.floor(who.version/10000),databaseBytes:Number(who.bytes),locale:localeOf(who)}};
  }
  async function freeze(){
   assert.equal(captured,undefined,"This worker already captured its exact source point");
   // Catalog comparison to independently replayed history catches partial SQL
   // even if the ledger still appears to be an accepted older prefix.
   await client.query("begin isolation level repeatable read read only");let ledger,actualSchema,locale;
   try{await noOtherClients(client);locale=localeOf(await identity(client,profile));ledger=(await migrationHistory(client)).map(m=>({hash:m.hash,created_at:m.createdAt}));actualSchema=await schemaHash(client);await client.query("commit");}finally{await client.query("rollback").catch(()=>{});}
   migrationPlan(journal,files,ledger,reviewed);
   if(!await exists(snapshot)){
    assert.ok(ledger.length<journal.length||config.allowCurrentRecovery===true,"A current-schema operation requires explicit forward-recovery mode");
    await prefixProof(ledger,actualSchema,locale);
   }
   if(!await exists(snapshot))await backupEnvironment(profile,snapshot,keyFile,"Guided updater: "+marker.id,"ALL_APPLICATION_JOB_IMPORT_AND_DIRECT_WRITERS_STOPPED",undefined,client);
   const manifest=await verifySnapshot(snapshot,trust);assert.equal(manifest.sourceDatabaseName,profile.database.expectedName,"PAIRED_SOURCE_DATABASE_IDENTITY");assert.equal(manifest.sourceEnvironment,profile.environmentId,"PAIRED_SOURCE_ENVIRONMENT_IDENTITY");const before={database:manifest.database,files:manifest.files},fresh=await observe();
   const originalLedger=before.database.migrations.map(m=>({hash:m.hash,created_at:m.createdAt})),plan=migrationPlan(journal,files,originalLedger,reviewed);assert.ok(plan.kind==="reviewed-prefix"||config.allowCurrentRecovery===true,"CURRENT_SCHEMA_REQUIRES_FORWARD_RECOVERY_MODE");
   const savedPrefix=await verifiedJson(prefixFile,trust);assert.deepEqual(savedPrefix,{version:1,sourceHash:config.sourceHash,ledger:originalLedger,schemaSha256:before.database.schemaSha256,locale:before.database.locale},"INDEPENDENT_PREFIX_PROOF_DIFFERS_FROM_SNAPSHOT");
   const binding:GuidedRehearsalBinding={version:1,commit:config.commit,digest:config.digest,sourceHash:config.sourceHash,snapshotId:manifest.snapshotId,planHash:plan.planHash,beforeHash:guidedWitnessHash(before)};
   const target=path.join(input,"rehearsal-input.json");if(await exists(target))assert.deepEqual(await verifiedJson(target,trust),binding);else await signJson(target,binding,key);
   captured={plan,before,binding};const freshHash=guidedWitnessHash(fresh);let alreadyCommitted=false;
   if(freshHash!==binding.beforeHash){const peer=await peerResult();assert.equal(freshHash,peer.afterHash,"INTERRUPTED_SOURCE_DIFFERS_FROM_BOTH_REVIEWED_STATES");alreadyCommitted=true;}
   else assert.equal(before.database.schemaSha256,actualSchema);
   await event("paired-source-frozen",{binding,pending:plan.steps,alreadyCommitted});return {passed:true,binding,from:plan.from,to:plan.to,pending:plan.steps,alreadyCommitted};
  }
  async function approval(){
   assert.ok(captured,"Freeze and verify the exact source first");const peer=await peerResult();
   const binding={commit:config.commit,digest:config.digest,snapshotId:captured.binding.snapshotId,applicationProofHash:peer.applicationProofHash},approval=guidedApprovalHash(captured.plan,captured.before,peer.after,binding);
   // Approval expires on any intervening source or private-file change.
   const actualHash=guidedWitnessHash(await observe()),alreadyCommitted=actualHash===peer.afterHash;assert.ok(alreadyCommitted||actualHash===captured.binding.beforeHash,"SOURCE_CHANGED_SINCE_REHEARSAL");
   await event("awaiting-live-owner-approval",{approval,binding,beforeHash:captured.binding.beforeHash,afterHash:peer.afterHash,alreadyCommitted});return {passed:true,approval,binding,beforeHash:captured.binding.beforeHash,afterHash:peer.afterHash,alreadyCommitted};
  }
  async function apply(approved:string){
   assert.ok(captured);assert.match(approved,/^[a-f0-9]{64}$/);const peer=await peerResult();
   const binding={commit:config.commit,digest:config.digest,snapshotId:captured.binding.snapshotId,applicationProofHash:peer.applicationProofHash};assert.equal(approved,guidedApprovalHash(captured.plan,captured.before,peer.after,binding),"LIVE_MIGRATION_APPROVAL_REQUIRED");
   await event(captured.plan.kind==="current"?"current-schema-confirmation":"sql-starting",{approval:approved,binding});
   let result;
   if(captured.plan.kind==="current"){const actual=await observe();assert.equal(guidedWitnessHash(actual),guidedWitnessHash(peer.after),"CURRENT_RECOVERY_SOURCE_CHANGED");assert.equal(guidedWitnessHash(actual),captured.binding.beforeHash);result={committed:true,alreadyApplied:true,stateHash:guidedWitnessHash(actual),planHash:captured.plan.planHash,sqlExecuted:false};}
   else result=await applyReviewedTransaction({client,profile,plan:captured.plan,files,before:captured.before,after:peer.after,binding,approval:approved});
   await event(captured.plan.kind==="current"?"current-schema-verified":"sql-committed",result);return result;
  }
  async function check(frozen:boolean){const {checkWebsiteOnConnection}=await import("./website-check");return checkWebsiteOnConnection(client,frozen);}
  async function diagnostic(){const {probe}=await import("./host-probe.mjs");await client.query("begin isolation level repeatable read read only");try{const result=await probe(process.env,client);await client.query("commit");return result;}finally{await client.query("rollback").catch(()=>{});}}
  return {preflight,freeze,approval,apply,check,diagnostic,observe:async()=>({stateHash:guidedWitnessHash(await observe())}),close};
 }catch(error){await close();throw error;}
}

async function serve(operation:string){
 const source=await guidedSource(operation),lines=createInterface({input:process.stdin,crlfDelay:Infinity});
 console.log(JSON.stringify({ready:true,version:1}));
 try{for await(const line of lines){let id:unknown;try{assert.ok(Buffer.byteLength(line)<=4096);const message=JSON.parse(line);id=message.id;assert.ok(Number.isSafeInteger(id));assert.ok(message&&typeof message.command==="string");let result:unknown;
  switch(message.command){case "preflight":result=await source.preflight();break;case "freeze":result=await source.freeze();break;case "approval":result=await source.approval();break;case "apply":result=await source.apply(message.approval);break;case "frozen-check":result=await source.check(true);break;case "check":result=await source.check(false);break;case "diagnostic":result=await source.diagnostic();break;case "observe":result=await source.observe();break;case "close":await source.close();console.log(JSON.stringify({id,result:{closed:true}}));return;default:throw Error("UNKNOWN_GUIDED_COMMAND");}
  console.log(JSON.stringify({id,result}));
 }catch(error){const e=error as {writerClients?:unknown;truncated?:boolean},code=guidedFailureCode(error);console.log(JSON.stringify({id,error:code,...code==="WRITERS_ACTIVE"?{clients:e.writerClients,truncated:e.truncated}:{}}));}}
 }finally{await source.close();lines.close();}
}
if(process.argv[2]==="--source-observer")serve(process.argv[3]).catch(error=>{console.error(guidedFailureCode(error));process.exitCode=1;});
