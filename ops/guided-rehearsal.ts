/** Offline peer for the guided updater. The frontend must run this exact signed
 * image with --network none, no host configuration or source roots, input RO
 * and one new private output directory RW. Never accepts a live database URL. */
import assert from "node:assert/strict";
import {spawn,type ChildProcess} from "node:child_process";
import {once} from "node:events";
import {randomBytes} from "node:crypto";
import {open,readFile,writeFile} from "node:fs/promises";
import {networkInterfaces} from "node:os";
import path from "node:path";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {migrate} from "drizzle-orm/node-postgres/migrator";
import {canonicalJson,digest,profileSchema,type EnvironmentProfile} from "../scripts/environment/model";
import {privatePermissions,privateKey,trustKey,verifiedJson,signJson,inventoryFiles,safeDirectory} from "../scripts/environment/private-files";
import {withGuidedPostgres,expectedPrefix} from "./guided-postgres";
import {migrationPlan,type JournalEntry,type ReviewedMigration} from "./guided-migration-plan";
import type {GuidedWitness} from "./guided-transaction";
import {verifyBuild} from "./stamp-build.mjs";
import {guidedFailureCode} from "./guided-errors";

export type GuidedRehearsalBinding={version:1;commit:string;digest:string;sourceHash:string;snapshotId:string;planHash:string;beforeHash:string};

async function stopOwnedChild(child:ChildProcess){
 if(child.exitCode!==null||child.signalCode!==null)return;
 assert.ok(child.pid&&child.pid>1);
 // This is only the process group just created below, never an owner PID.
 if(process.platform==="win32")throw Error("OFFLINE_REHEARSAL_REQUIRES_LINUX_PROCESS_GROUP");
 process.kill(-child.pid,"SIGTERM");
 const ended=once(child,"exit");const timer=setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null)process.kill(-child.pid!,"SIGKILL");},15000);
 try{await ended;}finally{clearTimeout(timer);}
}

export async function rehearseOffline(input:string,operation:string){
 assert.equal(process.platform,"linux","The offline image rehearsal is a Linux operation");
 assert.ok(Object.values(networkInterfaces()).flatMap(value=>value??[]).every(address=>address.internal),"OFFLINE_PEER_REQUIRES_LOOPBACK_ONLY_NETWORK_NAMESPACE");
 for(const name of ["DATABASE_URL","BETTER_AUTH_SECRET","BETTER_AUTH_TRUSTED_ORIGINS","BETTER_AUTH_URL","SERRIAN_TERRAIN_ROOT","SERRIAN_ASSET_ROOT","SERRIAN_RASTER_ROOT"])
  assert.equal(process.env[name],undefined,"OFFLINE_PEER_MUST_NOT_INHERIT_HOST_CONFIGURATION");
 // Source-sensitive modules initialize only after an explicit inert target.
 process.env.DATABASE_URL="postgresql://inert:unused@127.0.0.1:1/no_host_access";
 const {guidedWitnessHash}=await import("./guided-transaction"),{verifySnapshot}=await import("../scripts/environment/snapshot");
 await safeDirectory(input);await privatePermissions(input);await safeDirectory(operation);await privatePermissions(operation);
 assert.notEqual(path.resolve(input),path.resolve(operation));
 const trust=await trustKey(path.join(input,"trust.json")),key=await privateKey(path.join(input,"operator.key"));assert.equal(key.keyId,trust.keyId);
 const binding=await verifiedJson(path.join(input,"rehearsal-input.json"),trust) as GuidedRehearsalBinding;
 assert.equal(binding.version,1);assert.match(binding.commit,/^[a-f0-9]{40}$/);assert.match(binding.digest,/^sha256:[a-f0-9]{64}$/);for(const value of [binding.sourceHash,binding.planHash,binding.beforeHash])assert.match(value,/^[a-f0-9]{64}$/);
 const build=await verifyBuild(process.cwd(),binding.commit);assert.equal(build.sourceHash,binding.sourceHash);
 const snapshot=path.join(input,"paired-source"),manifest=await verifySnapshot(snapshot,trust);assert.equal(manifest.snapshotId,binding.snapshotId);
 const before:GuidedWitness={database:manifest.database,files:manifest.files};assert.equal(guidedWitnessHash(before),binding.beforeHash);
 const journal:JournalEntry[]=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")).entries,reviewed:ReviewedMigration[]=JSON.parse(await readFile("ops/guided-database-plan.json","utf8")).migrations,files=new Map<string,Buffer>();for(const e of journal)files.set(e.tag,await readFile(`drizzle/${e.tag}.sql`));
 const ledger=manifest.database.migrations.map(m=>({hash:m.hash,created_at:m.createdAt})),plan=migrationPlan(journal,files,ledger,reviewed);assert.ok(["reviewed-prefix","current"].includes(plan.kind));assert.equal(plan.planHash,binding.planHash);
 await writeFile(path.join(operation,"guided-operation.json"),JSON.stringify({kind:"serrian-guided-operation",version:1,id:manifest.snapshotId}),{flag:"wx",mode:0o600});
 // Dynamic source-sensitive imports occur only after installing an inert URL.
 // This peer receives no production configuration, paths, socket or network.
 const {databaseState,comparableDatabase,noOtherClients,verifyReferences}=await import("../scripts/environment/database"),{restoreEnvironment}=await import("../scripts/environment/restore");
 return withGuidedPostgres(operation,async cluster=>{
  const expected=await expectedPrefix(cluster,"serrian_guided_prefix",journal,files,ledger);assert.equal(expected.schemaSha256,manifest.database.schemaSha256,"ACTUAL_PREFIX_SCHEMA_DIFFERS_FROM_INDEPENDENT_HISTORY");
  process.env.SERRIAN_INFRA_GUIDED_PEER=cluster.url("serrian_guided_rehearsal");process.env.SERRIAN_INFRA_GUIDED_PEER_ADMIN=cluster.url("postgres");
  const directory=path.join(operation,"rehearsal"),profile:EnvironmentProfile=profileSchema.parse({version:1,environmentId:"guided-offline-rehearsal",purpose:"production-candidate",environmentDirectory:directory,database:{urlEnv:"SERRIAN_INFRA_GUIDED_PEER",adminUrlEnv:"SERRIAN_INFRA_GUIDED_PEER_ADMIN",expectedName:"serrian_guided_rehearsal",expectedHost:"127.0.0.1",expectedPort:cluster.port,expectedRole:"postgres"},roots:{terrain:path.join(directory,"terrain"),artwork:path.join(directory,"artwork"),raster:path.join(directory,"raster")},pgBin:cluster.pgBin,application:{directory:process.cwd(),commit:build.commit,origin:"http://127.0.0.1:1",trustFile:path.join(input,"trust.json"),hosting:"ubuntu"},reserveBytes:1073741824});
  await restoreEnvironment(profile,snapshot,path.join(input,"operator.key"),`${profile.environmentId}/${profile.database.expectedName}`);
  const pool=new pg.Pool({connectionString:process.env.SERRIAN_INFRA_GUIDED_PEER,max:1});
  async function observe(){const c=await pool.connect();try{await c.query("begin isolation level repeatable read read only");await noOtherClients(c);const database=await databaseState(c,profile);await verifyReferences(database,profile.roots);const result={database,files:await inventoryFiles(profile.roots)};await c.query("commit");return result;}finally{await c.query("rollback").catch(()=>{});c.release(true);}}
  let after:GuidedWitness;
  try{
   assert.equal(guidedWitnessHash(await observe()),guidedWitnessHash(before));
   await migrate(drizzle(pool),{migrationsFolder:"drizzle"});
   // Release the migrator's idle client before the strict startup/frozen proof.
   await pool.end();
  }catch(error){await pool.end().catch(()=>{});throw error;}
  const afterPool=new pg.Pool({connectionString:process.env.SERRIAN_INFRA_GUIDED_PEER,max:1});
  async function afterObservation(){const c=await afterPool.connect();try{await c.query("begin isolation level repeatable read read only");await noOtherClients(c);const result={database:await databaseState(c,profile),files:await inventoryFiles(profile.roots)};await verifyReferences(result.database,profile.roots);await c.query("commit");return result;}finally{await c.query("rollback").catch(()=>{});c.release(true);}}
  try{after=await afterObservation();}finally{await afterPool.end();}
  assert.equal(after.database.migrations.length,plan.to);assert.deepEqual(after.files,before.files);
  // Port 3003 is private to the peer's positively checked network namespace.
  const port=3003,origin="http://127.0.0.1:3003",logs=path.join(operation,"application.log"),log=await open(logs,"wx",0o600);
  const env:NodeJS.ProcessEnv={PATH:process.env.PATH,NODE_ENV:"production",HOME:operation,TMPDIR:"/tmp",DATABASE_URL:cluster.url("serrian_guided_rehearsal"),BETTER_AUTH_URL:origin,BETTER_AUTH_SECRET:randomBytes(48).toString("hex"),PORT:String(port),SERRIAN_WEBSITE_LISTEN:"127.0.0.1",SERRIAN_RELEASE_COMMIT:build.commit,SERRIAN_EXPECTED_SOURCE_HASH:build.sourceHash,SERRIAN_TERRAIN_ROOT:profile.roots.terrain,SERRIAN_ASSET_ROOT:profile.roots.artwork,SERRIAN_RASTER_ROOT:profile.roots.raster};
  const child=spawn(process.execPath,["ops/website-start.mjs"],{env,detached:true,stdio:["ignore",log.fd,log.fd]});let startup=false;
  const exit=once(child,"exit");void exit.catch(()=>{});
  try{
   for(let n=0;n<120;n++){
    if(child.exitCode!==null||child.signalCode!==null)break;
    try{const response=await fetch(origin+"/login",{redirect:"manual",signal:AbortSignal.timeout(1000)});const body=await response.text();if(response.status===200&&response.headers.get("x-powered-by")==="Next.js"&&body.includes("<html")&&!body.includes("applicationRunning")){startup=true;break;}}catch{/* The bounded child may still be starting. */}
    await new Promise(resolve=>setTimeout(resolve,500));
   }
   assert.ok(startup,"REHEARSED_ACTUAL_APPLICATION_STARTUP_FAILED");
  }finally{await stopOwnedChild(child);await log.close();}
  // New application startup must not mutate any restored row, session or file.
  const finalPool=new pg.Pool({connectionString:cluster.url("serrian_guided_rehearsal"),max:1}),c=await finalPool.connect();
  try{await c.query("begin isolation level repeatable read read only");await noOtherClients(c);assert.equal(canonicalJson(comparableDatabase(await databaseState(c,profile))),canonicalJson(comparableDatabase(after.database)));assert.deepEqual(await inventoryFiles(profile.roots),after.files);await c.query("commit");}finally{await c.query("rollback").catch(()=>{});c.release();await finalPool.end();}
  const applicationProof={version:1,commit:build.commit,sourceHash:build.sourceHash,buildId:build.buildId,digest:binding.digest,ordinaryWebsiteStartup:true,actualHttp:true,networkIsolationRequired:true,unchangedAfterStartup:true};
  const result={version:1,binding,plan,after,afterHash:guidedWitnessHash(after),applicationProof,applicationProofHash:digest(canonicalJson(applicationProof))};
  await signJson(path.join(operation,"rehearsal-complete.json"),result,key);
  return {passed:true,snapshotId:manifest.snapshotId,planHash:plan.planHash,beforeHash:binding.beforeHash,afterHash:result.afterHash,applicationProofHash:result.applicationProofHash,commit:build.commit};
 },{locale:manifest.database.locale});
}

if(process.argv[2]==="--offline-rehearsal")rehearseOffline(process.argv[3],process.argv[4]).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(guidedFailureCode(error,"GUIDED_OFFLINE_REHEARSAL_FAILED"));process.exitCode=1;});
