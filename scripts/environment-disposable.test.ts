/** Real PG18 disaster recovery. No dotenv, implicit connection or shared service. */
import assert from "node:assert/strict";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {execFileSync,spawn,type ChildProcess} from "node:child_process";
import {createWriteStream} from "node:fs";
import {access,cp,readFile,writeFile,copyFile,mkdir,chmod,link} from "node:fs/promises";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {migrate} from "drizzle-orm/node-postgres/migrator";
import {request} from "playwright-core";
import {withRegionalEditingFixture,ownedFreePort} from "./worlds-regional-editing-fixture";
import {canonicalJson,CATALOG_FILE_LIMIT,MAX_MANIFEST_BYTES,type EnvironmentProfile} from "./environment/model";

async function main(){
process.env.DATABASE_URL="postgresql://operator_inert:unused@127.0.0.1:1/no_implicit_database";
const out=path.resolve(process.env.SERRIAN_INFRA_TEST_OUT??`artifacts/infrastructure-dr-${randomUUID()}`);
assert.ok(out.startsWith(path.resolve("artifacts")+path.sep)&&path.basename(out).startsWith("infrastructure-"));
assert.equal(await access(out).then(()=>true,()=>false),false);
const files=await import("./environment/private-files");let snap:typeof import("./environment/snapshot"),restore:typeof import("./environment/restore"),ops:typeof import("./environment/operations"),db:typeof import("./environment/database");
await files.createPrivateDirectory(out);
const keyFile=path.join(out,"operator.key"),trustFile=path.join(out,"trust.json");await files.keygen(keyFile,trustFile);const trust=await files.trustKey(trustFile);
const freeze="ALL_APPLICATION_JOB_IMPORT_AND_DIRECT_WRITERS_STOPPED",checks:string[]=[];
async function check(name:string,fn:()=>Promise<unknown>){await fn();checks.push(name);console.log("PASS "+name);}
const bin=process.env.SERRIAN_TEST_POSTGRES_BIN??"C:/Program Files/PostgreSQL/18/bin";
async function exercise(sourceUrl:string,roots:EnvironmentProfile["roots"],rich:boolean){
 snap=await import("./environment/snapshot");restore=await import("./environment/restore");ops=await import("./environment/operations");db=await import("./environment/database");
 const u=new URL(sourceUrl);assert.equal(u.hostname,"127.0.0.1");assert.notEqual(u.port,"5432");
 process.env.SERRIAN_INFRA_SOURCE=sourceUrl;const admin=new URL(u);admin.pathname="/postgres";process.env.SERRIAN_INFRA_ADMIN=admin.toString();
 const p:EnvironmentProfile={version:1,environmentId:"owned-source",purpose:"source",database:{urlEnv:"SERRIAN_INFRA_SOURCE",expectedName:u.pathname.slice(1),expectedHost:u.hostname,expectedPort:Number(u.port),expectedRole:"postgres",adminUrlEnv:"SERRIAN_INFRA_ADMIN"},roots,pgBin:bin,application:{directory:path.resolve(process.env.SERRIAN_INFRA_TEST_RELEASE??process.cwd()),origin:"http://127.0.0.1:1",trustFile,hosting:"local"},reserveBytes:0};
 // Auth, large objects, sequence state and both referenced and unreferenced files.
 const seed=new pg.Pool({connectionString:sourceUrl});
 let families:{family:string;n:number}[]=[];try{
 const owner=(await seed.query('select owner_id from world order by id limit 1')).rows[0].owner_id;
 const world=(await seed.query('select id from world where owner_id=$1 order by id limit 1',[owner])).rows[0].id;
 const largeObject=(await seed.query("select lo_from_bytea(0,$1) oid",[Buffer.from("retained synthetic PostgreSQL large object")])).rows[0].oid;await seed.query("select lo_put($1,8192,$2)",[largeObject,Buffer.from("sparse original tail")]);
 await seed.query("insert into verification(id,identifier,value,expires_at,created_at,updated_at) values($1,'owned-dump-text',$2,now()+interval '1 day',now(),now())",[randomUUID(),"SELECT pg_catalog.set_config('search_path', '', false);\nRetained Unicode: caf?"]);
 await seed.query("insert into session(id,user_id,token,expires_at,updated_at) values($1,$2,$3,now()+interval '1 day',now())",[randomUUID(),owner,randomUUID()]);
 // Tiny, authored numerical fixture; no Earth dataset or downloaded private data.
 const {prepareElevation}=await import("./prepare-elevation"),{sha,provisionBundle}=await import("./raster-bundles");
 const original=Buffer.alloc(64);for(let i=0;i<16;i++)original.writeFloatLE(i-8,i*4);
 const originalPath=path.join(out,"original.f32"),bundleDir=path.join(out,"prepared-raster");await writeFile(originalPath,original,{mode:0o600});
 const manifest=await prepareElevation(originalPath,{name:"Owned recovery heights",externalId:"TEST:infra",grid:{width:4,height:4,bounds:[0,0,4,4],registration:"area",horizontalReference:"TEST:plane",units:"metres",verticalReference:"authored zero",noData:null,encoding:"float32-le",horizontalScale:{x:1,y:1,latitudeAdjusted:false}},source:{provider:"Author",dataset:"Synthetic",edition:"1",url:"https://example.invalid/source",license:"CC0",licenseUrl:"https://example.invalid/license",attribution:"Author",sha256:sha(original),interpretation:"Synthetic disaster recovery fixture"}},bundleDir);
 const staged=await provisionBundle(bundleDir,roots.raster,false),surface=randomUUID(),source=randomUUID(),version=randomUUID();
 await seed.query("insert into world_geo_surface(id,world_id,request_id,name,reference,protected,creator_id) values($1,$2,$3,'Recovery fixture',$4,false,$5)",[surface,world,randomUUID(),{version:1,kind:"plane",crs:"TEST:plane",units:"metres"},owner]);
 await seed.query("insert into world_raster_source(id,world_id,surface_id,external_id,name) values($1,$2,$3,'TEST:infra','Recovery fixture')",[source,world,surface]);
 const {assets,...metadata}=manifest;await seed.query("insert into world_raster_version(id,world_id,source_id,surface_id,author_id,request_id,revision,bundle,manifest,note,protected,archived) values($1,$2,$3,$4,$5,$6,1,$7,$8,'Authored recovery fixture',false,false)",[version,world,source,surface,owner,randomUUID(),staged.bundle,metadata]);
 for(const a of assets)await seed.query("insert into world_raster_asset(version_id,world_id,source_id,key,kind,sha256,bytes) values($1,$2,$3,$4,$5,$6,$7)",[version,world,source,a.key,a.kind,a.sha256,a.bytes]);
 await writeFile(path.join(roots.artwork,"unreferenced-retained-original.bin"),Buffer.from("Retain all files, including unfinished imports"),{mode:0o600});
 families=(await seed.query("select 'worlds' family,count(*)::int n from world union all select 'floors',count(*) from world_building_floor union all select 'underground',count(*) from world_underground_level union all select 'crafts',count(*) from world_craft union all select 'history',count(*) from world_map_state_version union all select 'canon-copies',count(*) from world_canon_copy")).rows;
 if(rich)for(const f of families)assert.ok(Number(f.n)>0,f.family);
 }finally{await seed.end();}
 const snapshot=path.join(out,"snapshot");
 await check("late other-role sessions block freeze despite cached and restricted statistics",async()=>{
  const administrator=new pg.Client({connectionString:sourceUrl}),suffix=randomUUID().replaceAll("-",""),role="infra_visibility_"+suffix,database="infra_visibility_"+suffix;
  let observerPool:pg.Pool|undefined,holder:pg.Client|undefined,adminEnded=false;await administrator.connect();
  try{
   await administrator.query(`create role "${role}" login`);await administrator.query(`create database "${database}"`);await administrator.end();adminEnded=true;
   const observerUrl=new URL(u);observerUrl.username=role;observerUrl.password="";observerUrl.pathname="/"+database;
   observerPool=new pg.Pool({connectionString:observerUrl.toString(),password:"unused-explicit-password-for-trust-auth",max:1});const observer=await observerPool.connect();
   try{
    await observer.query("begin read only");assert.equal((await observer.query("select pg_has_role(current_user,'pg_read_all_stats','member') allowed")).rows[0].allowed,false);
    await db.noOtherClients(observer); // Establish an empty transaction-local activity snapshot.
    const holderUrl=new URL(u);holderUrl.pathname="/"+database;holder=new pg.Client({connectionString:holderUrl.toString()});await holder.connect();const held=(await holder.query("select pg_backend_pid() pid")).rows[0].pid;
    await assert.rejects(db.noOtherClients(observer),/clients|restricted metadata/i);
    assert.equal((await observer.query("select backend_type from pg_stat_activity where pid=$1",[held])).rows[0].backend_type,null,"Fixture must reproduce restricted visibility of the newly connected role");
    await observer.query("rollback");
   }finally{observer.release();}
  }finally{await holder?.end();await observerPool?.end();if(!adminEnded)await administrator.end();}
 });
 await check("unwritable destination cannot publish a backup",async()=>{const parent=path.join(out,"read-only-parent");await files.createPrivateDirectory(parent);if(process.platform==="win32"){const sid=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Security.Principal.WindowsIdentity]::GetCurrent().User.Value"],{encoding:"utf8",windowsHide:true}).trim();execFileSync("icacls.exe",[parent,"/grant:r",`*${sid}:(OI)(CI)R`],{windowsHide:true,stdio:"pipe"});}else await chmod(parent,0o500);await assert.rejects(snap.backupEnvironment(p,path.join(parent,"refused"),keyFile,"test",freeze));assert.equal(await access(path.join(parent,"refused/complete.json")).then(()=>true,()=>false),false);});
 await check("active clients and absent writer-freeze are refused",async()=>{await assert.rejects(snap.backupEnvironment(p,snapshot,keyFile,"test",""),/freeze/i);const writer=new pg.Client({connectionString:sourceUrl});await writer.connect();try{await assert.rejects(snap.backupEnvironment(p,snapshot,keyFile,"test",freeze),/clients/i);}finally{await writer.end();}assert.equal(await access(snapshot).then(()=>true,()=>false),false);});
 await check("capacity failure leaves source and destination untouched",async()=>{await assert.rejects(snap.backupEnvironment({...p,reserveBytes:Number.MAX_SAFE_INTEGER},snapshot,keyFile,"test",freeze),/space/i);assert.equal(await access(snapshot).then(()=>true,()=>false),false);});
 await check("real custom archive and every private root produce a signed complete snapshot",async()=>{const inspected=await snap.inspectEnvironment(p);assert.equal(inspected.databaseHost,u.hostname);assert.equal(inspected.databasePort,Number(u.port));assert.equal(inspected.databaseRole,"postgres");assert.equal(canonicalJson(inspected.roots),canonicalJson(roots));await snap.backupEnvironment(p,snapshot,keyFile,"Owned disposable fixture",freeze);await snap.verifySnapshotArchive(p,snapshot,trust);});
 const m=await snap.verifySnapshot(snapshot,trust);assert.ok(m.database.references.terrain.length);assert.ok(m.database.references.rasters.length);assert.ok(m.database.largeObjects.length);
 await check("interrupted backup cannot publish a complete receipt",async()=>{const interrupted=path.join(out,"interrupted-backup"),abort=new AbortController();setTimeout(()=>abort.abort(),20);await assert.rejects(snap.backupEnvironment(p,interrupted,keyFile,"test",freeze,abort.signal));assert.equal(await access(path.join(interrupted,"complete.json")).then(()=>true,()=>false),false);});
 const makeTarget=(name:string,purpose:EnvironmentProfile["purpose"]="production-candidate")=>{const directory=path.join(out,name),url=new URL(u);url.pathname="/infra_"+name.replaceAll("-","_");const env="SERRIAN_INFRA_"+name.toUpperCase().replaceAll("-","_");process.env[env]=url.toString();return {...p,application:{...p.application},environmentId:name,purpose,environmentDirectory:directory,roots:{terrain:path.join(directory,"terrain"),artwork:path.join(directory,"artwork"),raster:path.join(directory,"raster")},database:{...p.database,urlEnv:env,expectedName:url.pathname.slice(1)}} satisfies EnvironmentProfile;};
 const target=makeTarget("restored-candidate"),confirmation=target.environmentId+"/"+target.database.expectedName;
 await check("incorrect destination identity and source overwrite are refused",async()=>{await assert.rejects(restore.restoreEnvironment(target,snapshot,keyFile,"wrong"),/Confirm/i);const nested=path.join(snapshot,"nested-target");await assert.rejects(restore.restoreEnvironment({...target,environmentDirectory:nested,roots:{terrain:path.join(nested,"terrain"),artwork:path.join(nested,"artwork"),raster:path.join(nested,"raster")}},snapshot,keyFile,confirmation),/separate/i);await assert.rejects(restore.restoreEnvironment({...target,database:{...target.database,expectedName:p.database.expectedName}},snapshot,keyFile,target.environmentId+"/"+p.database.expectedName),/different/i);});
 await check("interrupted restore retains a new empty target and resumes without overwrite",async()=>{const abort=new AbortController();abort.abort();await assert.rejects(restore.restoreEnvironment(target,snapshot,keyFile,confirmation,{signal:abort.signal}));assert.equal(await access(path.join(target.environmentDirectory!,"environment.json")).then(()=>true,()=>false),false);await restore.restoreEnvironment(target,snapshot,keyFile,confirmation,{resume:true});await restore.checkRestored(target);await restore.restoreEnvironment(target,snapshot,keyFile,confirmation,{resume:true});});
 await check("existing database and wrong storage pairing cannot be claimed",async()=>{await assert.rejects(restore.restoreEnvironment({...target,environmentDirectory:path.join(out,"overwrite"),roots:{terrain:path.join(out,"overwrite/terrain"),artwork:path.join(out,"overwrite/artwork"),raster:path.join(out,"overwrite/raster")}},snapshot,keyFile,confirmation),/already exists/i);await assert.rejects(restore.checkRestored({...target,roots:{...target.roots,terrain:roots.terrain}}),/profile|belong/i);});
 await check("exact rows, sequences, constraints, historical identities, all files and native readers survive",async()=>{await restore.checkRestored(target);const actual=await files.inventoryFiles(target.roots);assert.equal(canonicalJson(actual),canonicalJson(m.files));const prior=process.env.SERRIAN_RASTER_ROOT;process.env.SERRIAN_RASTER_ROOT=target.roots.raster;try{const {verifiedRasterOriginal}=await import("../src/features/worlds/raster-storage"),{loadBundle}=await import("./raster-bundles"),raster=m.database.references.rasters[0],bundle=await loadBundle(path.join(target.roots.raster,raster.bundle)),a=bundle.manifest.assets.find(a=>a.kind==="source")!,expected=Buffer.alloc(64);for(let i=0;i<16;i++)expected.writeFloatLE(i-8,i*4);assert.deepEqual(await readFile(await verifiedRasterOriginal(raster.bundle,a)),expected);}finally{process.env.SERRIAN_RASTER_ROOT=prior;} });
 const dev=makeTarget("isolated-dev","dev");
 await check("DEV clears only cloned tokens, preserves users and content, and leaves source exact",async()=>{await restore.restoreEnvironment(dev,snapshot,keyFile,dev.environmentId+"/"+dev.database.expectedName);await ops.isolateDevelopment(dev,keyFile,dev.environmentId+"/"+dev.database.expectedName);await restore.checkRestored(dev);const d=db.poolFor(dev);try{assert.equal((await d.query("select count(*)::int n from session")).rows[0].n,0);}finally{await d.end();}await snap.backupEnvironment(p,path.join(out,"source-unchanged"),keyFile,"test",freeze);const second=await snap.verifySnapshot(path.join(out,"source-unchanged"),trust);assert.equal(canonicalJson(db.comparableDatabase(second.database)),canonicalJson(db.comparableDatabase(m.database)));});
 await check("pre-migration snapshot and explicit additive migration retain the release ledger",async()=>{const before=path.join(out,"before-migration");await snap.backupEnvironment(dev,before,keyFile,"test",freeze);await ops.migrateCandidate(dev,keyFile,before,dev.environmentId+"/"+dev.database.expectedName,freeze);assert.equal((await restore.checkRestored(dev)).migrations,173);});
 await check("older immutable ledger restores and explicitly upgrades 160 through 173",async()=>{
  const legacy=makeTarget("legacy-source");const adminPool=new pg.Pool({connectionString:process.env.SERRIAN_INFRA_ADMIN});try{await adminPool.query(`create database "${legacy.database.expectedName}" template template0 encoding 'UTF8' lc_collate 'C' lc_ctype 'C'`);}finally{await adminPool.end();}
  const folder=path.join(out,"through-0159"),journal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")),entries=journal.entries.slice(0,160);await mkdir(path.join(folder,"meta"),{recursive:true});await writeFile(path.join(folder,"meta/_journal.json"),JSON.stringify({...journal,entries}));for(const e of entries)await copyFile(`drizzle/${e.tag}.sql`,path.join(folder,e.tag+".sql"));const pool=db.poolFor(legacy);try{await migrate(drizzle(pool),{migrationsFolder:folder});}finally{await pool.end();}
  await files.createPrivateDirectory(legacy.environmentDirectory!);for(const root of Object.values(legacy.roots))await files.createPrivateDirectory(root);const legacyProfile={...legacy,purpose:"source" as const,environmentDirectory:undefined},legacySnapshot=path.join(out,"legacy-snapshot");await snap.backupEnvironment(legacyProfile,legacySnapshot,keyFile,"test",freeze);
  const upgrade=makeTarget("upgraded-candidate"),confirm=upgrade.environmentId+"/"+upgrade.database.expectedName;await restore.restoreEnvironment(upgrade,legacySnapshot,keyFile,confirm);assert.equal((await restore.checkRestored(upgrade)).migrations,160);const recovery=path.join(out,"upgrade-recovery");await snap.backupEnvironment(upgrade,recovery,keyFile,"test",freeze);await ops.migrateCandidate(upgrade,keyFile,recovery,confirm,freeze);assert.equal((await restore.checkRestored(upgrade)).migrations,173);
 });
 const buildReceipt=await readFile(path.join(p.application.directory,".serrian-build.json"),"utf8").then(JSON.parse,()=>null);
 if(buildReceipt){target.application.commit=buildReceipt.commit;dev.application.commit=buildReceipt.commit;
 await check("exact build, new secrets, minimal runtime config and signed cutover approval",async()=>{for(const profile of [target,dev]){profile.application.authSecretFile=path.join(out,profile.environmentId+".auth.json");await ops.secretgen(profile.application.authSecretFile,profile.environmentId);}process.env.STRIPE_SECRET_KEY="synthetic-must-not-propagate";const runtime=await ops.runtimeEnvironment(dev);assert.equal(runtime.STRIPE_SECRET_KEY,undefined);assert.equal(runtime.BETTER_AUTH_URL,dev.application.origin);assert.equal(runtime.RENDER,"false");delete process.env.STRIPE_SECRET_KEY;
 // This restored historical candidate still has ledger 168. The real guard
 // must refuse it before its separately backed-up, explicit fixture migration.
 await assert.rejects(ops.prepareCutover(target,snapshot,path.join(out,"source-unchanged"),keyFile,path.join(out,"unmigrated-plan.json"),"owned test"),/explicit additive candidate migration/);
 const candidateRecovery=path.join(out,"candidate-pre-migration");await snap.backupEnvironment(target,candidateRecovery,keyFile,"owned test",freeze);await ops.migrateCandidate(target,keyFile,candidateRecovery,target.environmentId+"/"+target.database.expectedName,freeze);assert.equal((await restore.checkRestored(target)).migrations,173);
 const plan=await ops.prepareCutover(target,snapshot,path.join(out,"source-unchanged"),keyFile,path.join(out,"plan.json"),"owned test");assert.equal(plan.approved,false);assert.equal(plan.trafficSwitched,false);await assert.rejects(ops.startEnvironment(target,3000,"0.0.0.0"),/approval/i);await assert.rejects(ops.startEnvironment(target,3000,"0.0.0.0",path.join(out,"plan.json"),"0".repeat(64)),/approval/i);});
 }
 await restoredHttp(target,rich);
 let largeCatalog:{files:number;expandedBytes:number;catalogBytes:number;snapshotId:string;independentlyRestored:boolean;encryptedRoundTrip:boolean}|null=null;
 if(process.env.SERRIAN_INFRA_LARGE_CATALOG==="1")await check("a real database and more than250000 physical files capture, independently restore and transfer without metadata loss",async()=>{
  // Clone only the owned signed fixture. The original source and its small
  // recovery evidence stay unchanged, including every earlier failed receipt.
  const source=makeTarget("catalog-source"),confirm=source.environmentId+"/"+source.database.expectedName;
  await restore.restoreEnvironment(source,snapshot,keyFile,confirm);
  const prefix=path.join(source.roots.artwork,"retained-large-catalog","unfinished-private-authoring-and-recovery"),count=250001;
  await mkdir(prefix,{recursive:true,mode:0o700});let anchor="";
  for(let i=0;i<count;i++){
   const group=Math.floor(i/256),directory=path.join(prefix,"group-"+String(group).padStart(5,"0")),file=path.join(directory,"original-unfinished-"+String(i).padStart(6,"0")+".bin");
   if(i%256===0){await mkdir(directory,{mode:0o700});await writeFile(file,Buffer.from("owned-catalog-group-"+group),{flag:"wx",mode:0o600});anchor=file;}else await link(anchor,file);
  }
  console.log("LARGE_CATALOG_PHYSICAL_FILES_CREATED "+count);
  const capture=path.join(out,"large-original-signed-capture");await snap.backupEnvironment(source,capture,keyFile,"owned large catalog fixture",freeze);
  const catalog=await import("./environment/catalog"),header=await catalog.readSnapshotHeader(capture,trust);assert.equal(header.version,2);assert(header.version===2);assert(header.catalog.expandedBytes>MAX_MANIFEST_BYTES);assert(header.catalog.bytes<=MAX_MANIFEST_BYTES);
  const captured=await snap.verifySnapshotArchive(source,capture,trust);assert.equal(captured.files.length,m.files.length+count);assert(captured.files.length>250000&&captured.files.length<=CATALOG_FILE_LIMIT);assert.equal(canonicalJson(db.comparableDatabase(captured.database)),canonicalJson(db.comparableDatabase(m.database)));
  const independent=makeTarget("catalog-independent");await restore.restoreEnvironment(independent,capture,keyFile,independent.environmentId+"/"+independent.database.expectedName);await restore.checkRestored(independent);
  assert.equal(canonicalJson(await files.inventoryFiles(independent.roots,CATALOG_FILE_LIMIT)),canonicalJson(captured.files));
  const transfer=await import("./environment/transfer"),sealed=path.join(out,"large-catalog.stenv"),opened=path.join(out,"large-catalog-opened");await transfer.sealSnapshot(capture,keyFile,sealed);await transfer.openSnapshot(sealed,keyFile,opened);assert.equal(canonicalJson(await snap.verifySnapshot(opened,trust)),canonicalJson(captured));
  for(const name of await catalog.snapshotMetadataNames(capture,trust))assert((await readFile(path.join(capture,name))).equals(await readFile(path.join(opened,name))),name);
  largeCatalog={files:captured.files.length,expandedBytes:header.catalog.expandedBytes,catalogBytes:header.catalog.bytes,snapshotId:captured.snapshotId,independentlyRestored:true,encryptedRoundTrip:true};
 });
 await writeFile(path.join(out,"receipt.json"),JSON.stringify({passed:true,checks,families,richFixture:rich,snapshotId:m.snapshotId,tables:m.database.tables.length,migrations:m.database.migrations.length,files:m.files.length,terrainObjects:m.database.references.terrain.length,artworkObjects:m.database.references.artwork.length,rasterBundles:m.database.references.rasters.length,largeObjects:m.database.largeObjects.length,largeCatalog,sharedAccess:false,sourceUnchanged:true},null,2));
}

async function restoredHttp(p:EnvironmentProfile,rich:boolean){
 const release=path.resolve(process.env.SERRIAN_INFRA_TEST_RELEASE??process.cwd()),dist=process.env.SERRIAN_INFRA_TEST_DIST??".next";
 assert.equal(await access(path.join(release,dist,"BUILD_ID")).then(()=>true,()=>false),true,"Provide an isolated, complete production build");
 for(const n of [".env",".env.local",".env.production",".env.production.local"])assert.equal(await access(path.join(release,n)).then(()=>true,()=>false),false);
 // The test server receives only explicit owned credentials and the restored roots.
 const port=await ownedFreePort(),base=`http://127.0.0.1:${port}`,env:NodeJS.ProcessEnv={NODE_ENV:"production",DATABASE_URL:process.env[p.database.urlEnv],BETTER_AUTH_SECRET:"owned-recovery-smoke-new-secret-with-no-production-value",BETTER_AUTH_URL:base,BETTER_AUTH_TRUSTED_ORIGINS:base,SERRIAN_TERRAIN_ROOT:p.roots.terrain,SERRIAN_ASSET_ROOT:p.roots.artwork,SERRIAN_RASTER_ROOT:p.roots.raster,SERRIAN_TEST_NEXT_DIST_DIR:dist,NEXT_TELEMETRY_DISABLED:"1"};
 for(const key of ["PATH","Path","SystemRoot","WINDIR","TMP","TEMP"])if(process.env[key])env[key]=process.env[key];
 const log=createWriteStream(path.join(out,"application.log"));let server:ChildProcess|undefined;
 const admin=await request.newContext({baseURL:base}),anonymous=await request.newContext({baseURL:base});
 try{const guarded=!!(p.application.commit&&p.application.authSecretFile),profileFile=path.join(out,"http-profile.json");let args:string[];if(guarded){p.application.origin=base;await files.durableJson(profileFile,p);env[p.database.urlEnv]=process.env[p.database.urlEnv];args=["--conditions=react-server","--import","tsx",path.join(release,"scripts/environment.ts"),"start","--profile",profileFile,"--port",String(port)];}else args=[path.join(release,"node_modules/next/dist/bin/next"),"start","--hostname","127.0.0.1","--port",String(port)];server=spawn(process.execPath,args,{cwd:release,env,detached:process.platform!=="win32",windowsHide:true,stdio:["ignore","pipe","pipe"]});server.stdout?.pipe(log);server.stderr?.pipe(log);
  for(let i=0;i<150;i++){if(await fetch(base+"/login").then(r=>r.ok,()=>false))break;assert.equal(server.exitCode,null);await new Promise(r=>setTimeout(r,200));}
  await check("fresh production authentication and restored World/Region/native/image reads",async()=>{const login=await admin.post("/api/auth/sign-in/email",{headers:{Origin:base},data:{email:"world-admin@example.invalid",password:rich?"Collaboration-Test-Only!2026":"Regional-Editing-Only-Password!"}});assert.equal(login.status(),200,await login.text());
   const pool=db.poolFor(p);try{
    const rows=(await pool.query("select world_id,id from world_atlas_map order by id limit 8")).rows;assert.ok(rows.length>1);for(const row of rows){const r=await admin.get(`/api/worlds/${row.world_id}/terrain?terrainMap=${row.id}&review=1`);assert.equal(r.status(),200,await r.text());assert.ok((await r.json()).document);}
    for(const [table,query]of [["world_town_map","town-maps?map="],["world_underground_level","underground?level="],["world_craft","crafts?craft="]]){const row=(await pool.query(`select world_id,id from ${table} where native_origin_version_id is null order by id limit 1`)).rows[0];if(rich)assert.ok(row,table);if(row){const r=await admin.get(`/api/worlds/${row.world_id}/${query}${row.id}&review=1`);assert.equal(r.status(),200,await r.text());}}
    if(rich){const floor=(await pool.query("select f.world_id,f.id,s.town_map_id,s.feature_id from world_building_floor f join world_building_interior_source s on s.building_id=f.building_id and s.world_id=f.world_id join world_town_map m on m.id=s.town_map_id where f.native_origin_version_id is null and m.native_origin_version_id is null order by f.id limit 1")).rows[0];assert.ok(floor);const response=await admin.get(`/api/worlds/${floor.world_id}/building-floors?floor=${floor.id}&townMap=${floor.town_map_id}&building=${floor.feature_id}&review=1`);assert.equal(response.status(),200,await response.text());assert.ok((await response.json()).document);
    const deck=(await pool.query("select world_id,craft_id,id from world_craft_deck where native_origin_version_id is null order by id limit 1")).rows[0];assert.ok(deck);const r=await admin.get(`/api/worlds/${deck.world_id}/crafts?craft=${deck.craft_id}&surface=${deck.id}&review=1`);assert.equal(r.status(),200,await r.text());
    const historical=(await pool.query("select world_id,timeline_id,state_id,id,start_year,payload#>'{nativeAtlas,target}' target from world_map_state_version where payload?'nativeAtlas' and state_id is not null and start_year is not null order by id limit 8")).rows;assert.ok(historical.length);for(const row of historical){const queries:Record<string,string>={terrain:"terrain?terrainMap=",town:"town-maps?map=",floor:"building-floors?floor=",underground:"underground?level="};if(!queries[row.target.kind])continue;const scope={target:row.target,timelineId:row.timeline_id,stateId:row.state_id,versionId:row.id,year:Number(row.start_year),edit:false};const r=await admin.get(`/api/worlds/${row.world_id}/${queries[row.target.kind]}${row.target.id}&review=1&historicalAtlas=${encodeURIComponent(JSON.stringify(scope))}`);assert.equal(r.status(),200,await r.text());}
    const copy=(await pool.query('select c.source_world_id,c.target_world_id,c.actor_id,u.email from world_canon_copy c join "user" u on u.id=c.actor_id where c.status=\'accepted\' order by c.request_id limit 1')).rows[0];assert.ok(copy);const player=await request.newContext({baseURL:base});try{assert.equal((await player.post("/api/auth/sign-in/email",{headers:{Origin:base},data:{email:copy.email,password:"Collaboration-Test-Only!2026"}})).status(),200);const canon=await player.get(`/api/worlds/${copy.source_world_id}`);assert.equal(canon.status(),200);assert.equal((await canon.json()).canEdit,false);const own=await player.get(`/api/worlds/${copy.target_world_id}`);assert.equal(own.status(),200);assert.equal((await own.json()).world.ownerId,copy.actor_id);assert.notEqual((await anonymous.get(`/api/worlds/${copy.target_world_id}`)).status(),200);}finally{await player.dispose();}
    }
    const asset=(await pool.query(rich?"select u.asset_id id,u.world_id,u.asset_version version from world_map_state_asset_pin u order by u.asset_id,u.asset_version limit 1":"select a.id,w.id world_id,v.version from atlas_asset a join atlas_asset_version v on v.asset_id=a.id join world w on w.owner_id=a.owner_id order by a.id,v.version limit 1")).rows[0];assert.ok(asset);
    const imageContext=rich?admin:await request.newContext({baseURL:base});try{if(!rich){const r=await imageContext.post("/api/auth/sign-in/email",{headers:{Origin:base},data:{email:"world-god@example.invalid",password:"Regional-Editing-Only-Password!"}});assert.equal(r.status(),200);}
    const url=`/api/worlds/${asset.world_id}/assets/image?asset=${asset.id}&version=${asset.version}&size=128${rich?"&review=1":""}`,r=await imageContext.get(url);assert.equal(r.status(),200,await r.text());assert.ok((await r.body()).length);assert.notEqual((await anonymous.get(url)).status(),200);}finally{if(imageContext!==admin)await imageContext.dispose();}
   }finally{await pool.end();}
  });
 }finally{await admin.dispose();await anonymous.dispose();if(server?.pid&&server.exitCode===null){if(process.platform==="win32")execFileSync("taskkill",["/pid",String(server.pid),"/t","/f"],{windowsHide:true,stdio:"ignore"});else{process.kill(-server.pid,"SIGTERM");await new Promise<void>(r=>server!.once("exit",()=>r()));}}log.end();}
}

const richSource=process.env.SERRIAN_INFRA_RICH_SOURCE;
if(richSource){
 assert.equal(process.platform,"win32");const source=path.resolve(richSource);assert.equal(source,path.resolve("artifacts/collaboration-s7b-checkpoint-checkpoint-s8-4"));
 const old=JSON.parse(await readFile(path.join(source,"environment.json"),"utf8"));assert.ok(path.resolve(old.root).startsWith(path.join(source,"owned-temp")+path.sep));assert.equal(path.resolve(old.data),path.join(old.root,"data"));assert.equal(await access(path.join(old.data,"postmaster.pid")).then(()=>true,()=>false),false);
 const root=path.join(out,"owned-cluster");await files.createPrivateDirectory(root);const data=path.join(root,"data");await cp(old.data,data,{recursive:true});const roots={terrain:path.join(out,"source-terrain"),artwork:path.join(out,"source-artwork"),raster:path.join(out,"source-raster")};for(const r of Object.values(roots))await files.createPrivateDirectory(r);await cp(old.terrainRoot,roots.terrain,{recursive:true});await cp(old.assetRoot,roots.artwork,{recursive:true});
 const port=await ownedFreePort(),u=new URL(old.databaseUrl);u.port=String(port);const pgctl=(args:string[])=>execFileSync(path.join(bin,"pg_ctl.exe"),args,{windowsHide:true,stdio:"ignore"});let started=false;
 try{pgctl(["-D",data,"-l",path.join(root,"postgres.log"),"-o",`-h 127.0.0.1 -p ${port}`,"-w","start"]);started=true;await exercise(u.toString(),roots,true);}finally{if(started)pgctl(["-D",data,"-m","fast","-w","stop"]);await writeFile(path.join(out,"owned-services-stopped.json"),JSON.stringify({stopped:true,sourceUnchanged:true,sharedAccess:false}));}
}else{
 process.env.SERRIAN_REGIONAL_EDIT_EVIDENCE=path.resolve(`artifacts/collaboration-s7b-infrastructure-${randomUUID()}`);
 await withRegionalEditingFixture(async f=>{const roots={terrain:path.join(out,"source-terrain"),artwork:path.join(out,"source-artwork"),raster:path.join(out,"source-raster")};for(const r of Object.values(roots))await files.createPrivateDirectory(r);await cp(f.terrainRoot,roots.terrain,{recursive:true});
  // Produce genuine uploaded artwork through the existing implementation.
  process.env.SERRIAN_ASSET_ROOT=roots.artwork;const sharp=(await import("sharp")).default,{defaultAssetMetadata}=await import("../src/features/worlds/atlas-assets"),{changeAtlasAsset}=await import("../src/features/worlds/atlas-asset-service");await changeAtlasAsset("world-god",f.world,{action:"import",requestId:randomUUID(),assetId:randomUUID(),revision:0,metadata:defaultAssetMetadata("Recovery artwork"),filename:"fixture.png",mime:"image/png",origin:{kind:"original",attestation:true}},await sharp({create:{width:16,height:16,channels:4,background:"#985c32"}}).png().toBuffer());
  for(const pool of [(await import("../src/db")).pool,f.pool]){for(let i=0;i<32&&pool.totalCount;i++){const client=await pool.connect();client.release(true);}assert.equal(pool.totalCount,0);}await exercise(f.databaseUrl,roots,false);
 });
}

}
main().catch(error=>{console.error(error);process.exitCode=1;});
