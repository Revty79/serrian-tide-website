/** Actual owned SQL/ledger/files/sequence atomicity. Synthetic image bindings
 * below are data-layer fixtures, never production image/startup acceptance. */
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {migrate} from "drizzle-orm/node-postgres/migrator";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {createPrivateDirectory,keygen,inventoryFiles} from "./environment/private-files";
import type {EnvironmentProfile} from "./environment/model";
import {withGuidedPostgres} from "../ops/guided-postgres";
import {migrationPlan,type JournalEntry,type ReviewedMigration} from "../ops/guided-migration-plan";
import type {GuidedWitness} from "../ops/guided-transaction";

async function main(){const groups:string[]=[],older=process.argv.includes("--older-prefix"),prefix=older?168:process.argv.includes("--adventures")?197:process.argv.includes("--pass-ten")?196:process.argv.includes("--pass-two")?192:process.argv.includes("--pass-three")?193:process.argv.includes("--pass-four")?194:process.argv.includes("--pass-six")?195:173;await withAtlasV2Database(async fixture=>{
 const {pool,root,databaseUrl,port}=fixture,{databaseState,noOtherClients}=await import("./environment/database"),{backupEnvironment}=await import("./environment/snapshot"),{restoreEnvironment}=await import("./environment/restore"),{applyReviewedTransaction,guidedWitnessHash,guidedApprovalHash}=await import("../ops/guided-transaction");
 await pool.query('insert into "user"(id,name,email,username)values(\'guided-owner\',\'Guided owner\',\'guided@example.invalid\',\'guidedowner\')');await pool.query("insert into user_role(user_id,role)values('guided-owner','admin')");await pool.query("insert into session(id,token,user_id,expires_at,updated_at)values('guided-session','guided-session','guided-owner',(clock_timestamp()at time zone 'UTC')+interval '2 hours',now())");
 if(prefix===196||prefix===197)await pool.query(`with a as (insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,created_by_user_id) values ('Existing',10,10,5,1,10,0,'Credits','Rolled','guided-owner') returning id) insert into campaign_session(campaign_id,sequence_number,title) select id,1,'Unchanged preparation' from a`);
 if(prefix===195){
  await pool.query(`insert into "user"(id,name,email,username) values('other-author','Other author','other@example.invalid','otherauthor');
    insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,
      starting_credit_amount,currency_system,fate_point_method,created_by_user_id)
      values ('Existing',10,10,5,1,10,0,'Credits','Rolled','guided-owner'),('Second',10,10,5,1,10,0,'Credits','Rolled','other-author');
    insert into creatures(canonical_id,canonical_name,size,created_by_user_id,is_system_canon,canon_marked_by_user_id,canon_marked_at,archived_at)
      values('MIG_COMMON','Official','Small','other-author',true,'guided-owner',now(),null),
        ('MIG_OWN','Mine','Small','guided-owner',false,null,null,null),
        ('MIG_OTHER','Theirs','Small','other-author',false,null,null,null),
        ('MIG_ARCH','Archived','Small','guided-owner',false,null,null,now())`);
 }
 const worldId=await(await import("../src/features/worlds/world-service")).createWorld("guided-owner",{name:"Preserved owned guided World"});
 const roots={terrain:path.join(root,"terrain"),artwork:path.join(root,"assets"),raster:path.join(root,"raster")};for(const directory of Object.values(roots))await createPrivateDirectory(directory);await writeFile(path.join(roots.artwork,"retained.txt"),"Owned paired fixture data\n",{flag:"wx",mode:0o600});
 const operation=path.join(root,"guided-operation");await createPrivateDirectory(operation);await writeFile(path.join(operation,"guided-operation.json"),JSON.stringify({kind:"serrian-guided-operation",version:1,id:randomUUID()}),{flag:"wx",mode:0o600});const keyFile=path.join(operation,"operator.key"),trustFile=path.join(operation,"trust.json");await keygen(keyFile,trustFile);
 process.env.SERRIAN_INFRA_GUIDED_TEST_SOURCE=databaseUrl;
 const source:EnvironmentProfile={version:1,environmentId:"owned-guided-source",purpose:"source",database:{urlEnv:"SERRIAN_INFRA_GUIDED_TEST_SOURCE",expectedName:"serrian_atlas_v2_dev",expectedHost:"127.0.0.1",expectedPort:port,expectedRole:"postgres"},roots,pgBin:process.env.SERRIAN_TEST_POSTGRES_BIN??(process.platform==="win32"?"C:/Program Files/PostgreSQL/18/bin":undefined),application:{directory:process.cwd(),origin:"http://127.0.0.1:1",trustFile,hosting:"local"},reserveBytes:0};
 const journal:JournalEntry[]=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")).entries,reviewed:ReviewedMigration[]=JSON.parse(await readFile("ops/guided-database-plan.json","utf8")).migrations,files=new Map<string,Buffer>();for(const e of journal)files.set(e.tag,await readFile(`drizzle/${e.tag}.sql`));
 await fixture.quiesce();const sourcePool=new pg.Pool({connectionString:databaseUrl,max:1}),client=await sourcePool.connect();
 async function observe(c:pg.PoolClient,p:EnvironmentProfile):Promise<GuidedWitness>{await c.query("begin isolation level repeatable read read only");try{await noOtherClients(c);const w={database:await databaseState(c,p),files:await inventoryFiles(p.roots)};await c.query("commit");return w;}catch(error){await c.query("rollback");throw error;}}
 try{
  await client.query("select pg_advisory_lock(19372026,175)");const before=await observe(client,source),ledger=before.database.migrations.map(m=>({hash:m.hash,created_at:m.createdAt})),plan=migrationPlan(journal,files,ledger,reviewed);assert.equal(plan.from,prefix);
  const snapshot=path.join(operation,"paired-source"),captured=await backupEnvironment(source,snapshot,keyFile,"Owned transactional migration regression","ALL_APPLICATION_JOB_IMPORT_AND_DIRECT_WRITERS_STOPPED",undefined,client);
  await withGuidedPostgres(operation,async cluster=>{
   process.env.SERRIAN_INFRA_GUIDED_TEST_ADMIN=cluster.url("postgres");process.env.SERRIAN_INFRA_GUIDED_TEST_TARGET=cluster.url("serrian_guided_rehearsal");const environmentDirectory=path.join(operation,"rehearsal");
   const target:EnvironmentProfile={...source,environmentId:"owned-guided-rehearsal",purpose:"production-candidate",environmentDirectory,database:{...source.database,urlEnv:"SERRIAN_INFRA_GUIDED_TEST_TARGET",adminUrlEnv:"SERRIAN_INFRA_GUIDED_TEST_ADMIN",expectedName:"serrian_guided_rehearsal",expectedPort:cluster.port},roots:{terrain:path.join(environmentDirectory,"terrain"),artwork:path.join(environmentDirectory,"artwork"),raster:path.join(environmentDirectory,"raster")}};
   assert.equal((await restoreEnvironment(target,snapshot,keyFile,`${target.environmentId}/${target.database.expectedName}`)).restored,true);
   const rehearsalPool=new pg.Pool({connectionString:cluster.url("serrian_guided_rehearsal"),max:1}),rehearsalClient=await rehearsalPool.connect();let after:GuidedWitness;
   try{assert.equal(guidedWitnessHash(await observe(rehearsalClient,target)),guidedWitnessHash(before));await migrate(drizzle(rehearsalClient),{migrationsFolder:"drizzle"});after=await observe(rehearsalClient,target);}finally{rehearsalClient.release();await rehearsalPool.end();}
   assert.equal(after.database.migrations.length,198);
   const binding={commit:"a".repeat(40),digest:"sha256:"+"b".repeat(64),snapshotId:captured.snapshotId,applicationProofHash:createHash("sha256").update("OWNED DATA-LAYER FIXTURE ONLY; NO APPLICATION STARTUP CLAIM").digest("hex")},approval=guidedApprovalHash(plan,before,after,binding),options={client,profile:source,plan,files,before,after,binding,approval};
   await assert.rejects(applyReviewedTransaction({...options,approval:"0".repeat(64)}),/LIVE_MIGRATION_APPROVAL_REQUIRED/);
   const outsider=new pg.Pool({connectionString:databaseUrl,max:1});try{await outsider.query("select 1");await assert.rejects(applyReviewedTransaction(options),error=>(error as {code?:string}).code==="WRITERS_ACTIVE");}finally{await outsider.end();}
   const finalSQL=files.get(plan.steps.at(-1)!.tag)!.toString("utf8"),failing=new Proxy(client,{get(target,key){if(key==="query")return(...args:unknown[])=>{if(args[0]===finalSQL)throw Error("OWNED_INJECTED_TRANSACTION_FAILURE");return Reflect.apply(target.query,target,args);};const value=Reflect.get(target,key);return typeof value==="function"?value.bind(target):value;}});
   await assert.rejects(applyReviewedTransaction({...options,client:failing}),/OWNED_INJECTED_TRANSACTION_FAILURE/);assert.equal(guidedWitnessHash(await observe(client,source)),guidedWitnessHash(before),"Failed DDL preserves all original data, ledger rows, exact sequence state and private files");
   const applied=await applyReviewedTransaction(options);assert.equal(applied.alreadyApplied,false);assert.equal(guidedWitnessHash(await observe(client,source)),guidedWitnessHash(after));
   if(prefix===196||prefix===197){assert.equal((await client.query("select title from campaign_session")).rows[0].title,"Unchanged preparation");assert.equal((await client.query("select * from tabletop_adventure")).rowCount,0);for(const name of ["campaign_fate_policy","character_fate_roll","item_armor_layer"])assert.equal((await client.query("select * from "+name)).rowCount,0);}
   if(prefix===195){
    const seeded=await client.query(`select a.name,c.canonical_id from campaign_creature x join campaign a on x.campaign_id=a.id
      join creatures c on c.id=x.creature_id order by a.name,c.canonical_id`);
    assert.deepEqual(seeded.rows.map(row=>[row.name,row.canonical_id]),[["Existing","MIG_COMMON"],["Existing","MIG_OWN"],["Second","MIG_COMMON"],["Second","MIG_OTHER"]]);
    assert.equal((await client.query("select count(*)::int n from campaign_creature_selection where revision=1")).rows[0].n,2);
    groups.push("Existing Campaigns retain only active official and own Creature definitions across migration");
   }
   const repeated=await applyReviewedTransaction(options);assert.equal(repeated.alreadyApplied,true);assert.equal((await client.query("select count(*)::int n from drizzle.__drizzle_migrations")).rows[0].n,198);assert.equal((await client.query("select count(*)::int n from session where id='guided-session'")).rows[0].n,1);assert.equal((await client.query("select name from world where id=$1",[worldId])).rows[0].name,"Preserved owned guided World");
   const changed=new Map(files);changed.set(plan.steps[0].tag,Buffer.from("select 1;\n"));assert.equal((await applyReviewedTransaction({...options,files:changed})).alreadyApplied,true,"A completed exact state does not reexecute any SQL, including changed input buffers");
  });
 }finally{await client.query("select pg_advisory_unlock(19372026,175)").catch(()=>{});client.release();await sourcePool.end();}
 groups.push(`actual populated ${prefix}-to-198 paired restore/rehearsal and exact transactional source comparison; no live owner environment accessed`,"bad approval and other-client refusals; failed final migration rolls back all DDL/ledger/sequence/data/files; exact retry after committed/lost response performs no SQL","synthetic image binding used only for data-layer testing; actual signed-image/application and installed-command qualification remain required");
 },prefix-1);await writeFile(`artifacts/atlas-v2/guided-transaction-${prefix}-results.json`,JSON.stringify({passed:true,groups},null,2));console.log(JSON.stringify({passed:true,groups},null,2));}
main().catch(error=>{console.error(error);process.exitCode=1;});
