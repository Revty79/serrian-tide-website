import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {withGuidedPostgres,expectedPrefix,guidedState,verifyGuidedLocale} from "../ops/guided-postgres";
import {createPrivateDirectory} from "./environment/private-files";
import type {EnvironmentProfile} from "./environment/model";
import type {JournalEntry,LedgerEntry} from "../ops/guided-migration-plan";
async function main(){const groups:string[]=[];await withAtlasV2Database(async fixture=>{
 const {databaseState}=await import("./environment/database");
 const journal:JournalEntry[]=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")).entries,files=new Map<string,Buffer>();for(const e of journal)files.set(e.tag,await readFile(`drizzle/${e.tag}.sql`));
 const ledger:LedgerEntry[]=(await fixture.pool.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id")).rows;assert.equal(ledger.length,173);
 const profile:EnvironmentProfile={version:1,environmentId:"owned-prefix-source",purpose:"source",database:{urlEnv:"SERRIAN_INFRA_UNUSED",expectedName:"serrian_atlas_v2_dev",expectedHost:"127.0.0.1",expectedPort:fixture.port,expectedRole:"postgres"},roots:{terrain:path.join(fixture.root,"terrain"),artwork:path.join(fixture.root,"assets"),raster:path.join(fixture.root,"raster")},application:{directory:process.cwd(),origin:"http://127.0.0.1:1",trustFile:"not-used",hosting:"local"},reserveBytes:0};
 const client=await fixture.pool.connect();let before;try{await client.query("begin isolation level repeatable read read only");before=await databaseState(client,profile);await client.query("commit");}finally{client.release();}
 const operation=path.join(fixture.root,"schema-operation");await createPrivateDirectory(operation);await writeFile(path.join(operation,"guided-operation.json"),JSON.stringify({kind:"serrian-guided-operation",version:1,id:randomUUID()}),{flag:"wx",mode:0o600});
 await withGuidedPostgres(operation,async cluster=>{
  const expected=await expectedPrefix(cluster,"expected_prefix",journal,files,ledger);assert.equal(expected.schemaSha256,before.schemaSha256);
  assert.equal((await verifyGuidedLocale(cluster,expected.locale)).verified,true);
  await assert.rejects(verifyGuidedLocale(cluster,{...expected.locale,version:"unreviewed-locale-version"}),/SOURCE_LOCALE_REQUIRES_MATCHING_RUNTIME/);
  const observer=new pg.Pool({connectionString:cluster.url("expected_prefix"),max:1});try{const row=(await observer.query("select daticurules rules,pg_catalog.pg_database_collation_actual_version(oid) actual_version from pg_database where datname=current_database()")).rows[0];assert.ok(row.rules===null||row.rules==="");assert.equal(row.actual_version,expected.locale.version);const count=(await observer.query("select count(*)::int n from pg_database")).rows[0].n;await assert.rejects(verifyGuidedLocale({...cluster,root:path.join(cluster.root,"unowned")},expected.locale),/OWNED_LOCALE_PROBE_REQUIRED/);assert.equal((await observer.query("select count(*)::int n from pg_database")).rows[0].n,count);}finally{await observer.end();}
  const mixed=structuredClone(ledger);mixed[172].hash="704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0";const historical=await expectedPrefix(cluster,"mixed_prefix",journal,files,mixed);assert.equal(historical.schemaSha256,before.schemaSha256);assert.equal(historical.migrations[172].hash,mixed[172].hash);
  const altered=new pg.Pool({connectionString:cluster.url("expected_prefix"),max:1});try{await altered.query("alter table world add column unexpected_guided_diagnostic integer");assert.notEqual((await guidedState(altered,cluster,"expected_prefix")).schemaSha256,before.schemaSha256);assert.deepEqual((await altered.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id")).rows,ledger);}finally{await altered.end();}
  const full=journal.map(e=>({created_at:String(e.when),hash:createHash("sha256").update(files.get(e.tag)!).digest("hex")}));const current=await expectedPrefix(cluster,"expected_current",journal,files,full);assert.equal(current.migrations.length,192);assert.notEqual(current.schemaSha256,before.schemaSha256);
 });
 assert.deepEqual((await fixture.pool.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id")).rows,ledger);
 groups.push("independent password-protected owned PG18 constructs exact accepted prefix schema and real mixed-ending 0172 ledger without changing source","matching rehearsal locale is proven before maintenance; mismatched collation version and unowned server identity refuse without weakening the existing restore comparison","unchanged ledger cannot hide an added schema column; full reviewed 192-entry schema is distinct; all isolated processes stopped by verified own data/port identity");
 },172);await writeFile("artifacts/atlas-v2/guided-independent-schema-results.json",JSON.stringify({passed:true,groups},null,2));console.log(JSON.stringify({passed:true,groups},null,2));}
main().catch(error=>{console.error(error);process.exitCode=1;});
