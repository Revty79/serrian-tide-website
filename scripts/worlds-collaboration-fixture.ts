import {atlasMigrationFolder} from "./atlas-v2-disposable-fixture";
/** Fresh, owned loopback PostgreSQL only. This module never loads env files. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { cp, mkdir, readFile, writeFile, access } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { hashPassword } from "better-auth/crypto";

export const collaborationAccounts = [
  { id: "collab-owner-a", username: "owner_a", name: "Owner A", role: "god" },
  { id: "collab-owner-b", username: "owner_b", name: "Owner B", role: "god" },
  { id: "collab-viewer", username: "invited_viewer", name: "Invited Viewer", role: "player" },
  { id: "collab-editor", username: "invited_editor", name: "Invited Editor", role: "player" },
  { id: "collab-uninvited", username: "uninvited_god", name: "Uninvited G.O.D.", role: "god" },
  { id: "collab-player", username: "ordinary_player", name: "Ordinary Player", role: "player" },
  { id: "collab-admin", username: "site_administrator", name: "Administrator", role: "admin" },
] as const;
export const collaborationPassword = "Collaboration-Test-Only!2026";
export type CollaborationFixture = { accountIds?:Partial<Record<typeof collaborationAccounts[number]["id"],string>>; out: string; root: string; databaseUrl: string; freshUrl: string; restoredUrl: string; terrainRoot: string; assetRoot: string; pool: pg.Pool; sessions: Map<string,string>; worldA: string; worldB: string; timelineA: string; ordinaryEntry: string; protectedEntry: string; runPostgres: (name: string, args: string[]) => void };
export async function publicTableDigests(pool: pg.Pool) {
  const tables = (await pool.query<{ tablename: string }>("select tablename from pg_tables where schemaname='public' order by tablename")).rows.map(r=>r.tablename), result:Record<string,string>={};
  for(const table of tables){assert.match(table,/^[a-zA-Z0-9_]+$/);const rows=(await pool.query(`select to_jsonb(t)::text row from "${table}" t`)).rows.map(r=>r.row).sort();result[table]=createHash("sha256").update(JSON.stringify(rows)).digest("hex");}
  return result;
}
async function freePort(){const server=createServer();await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));const address=server.address();assert.ok(address&&typeof address==="object");const port=address.port;await new Promise<void>(resolve=>server.close(()=>resolve()));assert.notEqual(port,5432);return port;}
/** Pool shutdown may resolve before the server has observed every socket close.
 * Verify the owned cluster is drained before its synchronous fast shutdown. */
async function drainOwnedClients(databaseUrl:string,out:string){
 const target=new URL(databaseUrl);assert.equal(target.hostname,"127.0.0.1");assert.equal(target.username,"postgres");assert.equal(target.pathname,"/collaboration_upgrade");assert.ok(![3000,5432].includes(Number(target.port)));
 const client=new pg.Client({connectionString:databaseUrl,application_name:"owned-fixture-client-drain",connectionTimeoutMillis:5000,query_timeout:5000,options:"-c default_transaction_read_only=on"}),start=Date.now(),deadline=start+10000;
 let passed=false,checks=0,remaining=-1,maximumRemaining=0;
 try{await client.connect();for(;;){remaining=(await client.query<{n:number}>("select count(*)::int n from pg_stat_activity where backend_type='client backend' and pid<>pg_backend_pid()")).rows[0].n;checks++;maximumRemaining=Math.max(maximumRemaining,remaining);if(remaining===0){passed=true;break;}assert.ok(Date.now()<deadline,"Owned fixture still has client sessions after pool shutdown; PostgreSQL cannot be stopped as a successful cleanup.");await new Promise(resolve=>setTimeout(resolve,10));}}
 finally{await client.end();await writeFile(path.join(out,"owned-database-client-drain.json"),JSON.stringify({passed,checks,remainingClientBackends:remaining,maximumRemainingClientBackends:maximumRemaining,elapsedMs:Date.now()-start,readOnly:true,ownedPort:Number(target.port),noBackendTerminationOrErrorSuppression:true},null,2));}
}
export async function withCollaborationFixture(run:(fixture:CollaborationFixture)=>Promise<void>,options:{beforeCrossingUpgrade?:(fixture:CollaborationFixture)=>Promise<void>;beforeSharedReliefUpgrade?:(fixture:CollaborationFixture)=>Promise<void>;beforeSharedErosionUpgrade?:(fixture:CollaborationFixture)=>Promise<void>;beforeSourceCapacityUpgrade?:(fixture:CollaborationFixture)=>Promise<void>}={}){
  const out=path.resolve(process.env.SERRIAN_COLLAB_OUT??"artifacts/collaboration-s7b-foundation-1"),artifacts=path.resolve("artifacts");assert.ok(out.startsWith(artifacts+path.sep)&&/^collaboration-s7b-/.test(path.basename(out)));assert.equal(await access(out).then(()=>true,()=>false),false,"Use a new evidence target");
  const root=path.join(out,"owned"),data=path.join(root,"data"),terrainRoot=path.join(root,"terrain"),assetRoot=path.join(root,"private-artwork");await mkdir(root,{recursive:true});await mkdir(terrainRoot);await mkdir(assetRoot);const port=await freePort();
  const databaseUrl=`postgresql://postgres@127.0.0.1:${port}/collaboration_upgrade`,freshUrl=`postgresql://postgres@127.0.0.1:${port}/collaboration_fresh`,restoredUrl=`postgresql://postgres@127.0.0.1:${port}/collaboration_restored`,bin=process.env.SERRIAN_TEST_POSTGRES_BIN??"C:/Program Files/PostgreSQL/18/bin";
  const runPostgres=(name:string,args:string[])=>{execFileSync(path.join(bin,name+(process.platform==="win32"?".exe":"")),args,{windowsHide:true,stdio:name==="pg_ctl"?"ignore":"pipe",maxBuffer:32*1024*1024});};let started=false,pool:pg.Pool|undefined;
  try{
    runPostgres("initdb",["-D",data,"-U","postgres","-A","trust","--encoding=UTF8","--locale=C"]);runPostgres("pg_ctl",["-D",data,"-l",path.join(root,"postgres.log"),"-o",`-h 127.0.0.1 -p ${port}`,"-w","start"]);started=true;
    const admin=new pg.Pool({connectionString:`postgresql://postgres@127.0.0.1:${port}/postgres`});for(const name of ["collaboration_upgrade","collaboration_fresh","collaboration_restored"])await admin.query(`create database ${name}`);await admin.end();
    pool=new pg.Pool({connectionString:databaseUrl});const fullJournal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")),journal={...fullJournal,entries:fullJournal.entries.slice(0,168)},legacyFolder=await atlasMigrationFolder(root,167);assert.equal(journal.entries.length,168);assert.equal(journal.entries[167].tag,"0167_atlas_source_capacity");assert.equal(journal.entries[166].tag,"0166_atlas_shared_erosion");assert.equal(journal.entries[165].tag,"0165_atlas_shared_relief");assert.equal(journal.entries[164].tag,"0164_atlas_crossing_refinement");assert.equal(journal.entries[160].tag,"0160_world_canon_geography_copy");assert.equal(journal.entries[161].tag,"0161_atlas_expanded_numerical_terrain");assert.equal(journal.entries[162].tag,"0162_atlas_source_rights");assert.equal(journal.entries[163].tag,"0163_atlas_refinement_expansion");const oldFolder=path.join(root,"through-0158");await mkdir(path.join(oldFolder,"meta"),{recursive:true});await writeFile(path.join(oldFolder,"meta/_journal.json"),JSON.stringify({...journal,entries:journal.entries.slice(0,159)}));for(const entry of journal.entries.slice(0,159))await cp(`drizzle/${entry.tag}.sql`,path.join(oldFolder,entry.tag+".sql"));await migrate(drizzle(pool),{migrationsFolder:oldFolder});
    process.env.DATABASE_URL=databaseUrl;process.env.BETTER_AUTH_URL="http://127.0.0.1:1";process.env.BETTER_AUTH_SECRET="owned-collaboration-only-auth-secret-at-least-32-characters";process.env.SERRIAN_TERRAIN_ROOT=terrainRoot;process.env.SERRIAN_ASSET_ROOT=assetRoot;process.env.SERRIAN_RASTER_ROOT=path.join(root,"raster");
    const password=await hashPassword(collaborationPassword),sessions=new Map<string,string>();
    for(const account of collaborationAccounts){await pool.query('insert into "user"(id,name,email,username,display_username) values($1,$2,$3,$4,$4)',[account.id,account.name,account.username+"@example.invalid",account.username]);await pool.query('insert into user_role(user_id,role) values($1,$2)',[account.id,account.role]);await pool.query('insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,$2,$3,$4,$3,$5,now())',[randomUUID(),"local:credential",account.id,"credential",password]);const id=randomUUID();sessions.set(account.id,id);await pool.query('insert into session(id,user_id,token,expires_at,updated_at) values($1,$2,$3,$4,now())',[id,account.id,randomUUID(),new Date(Date.now()+86_400_000)]);}
    const service=await import("../src/features/worlds/world-service"),draft=(name:string)=>({name,description:"Owned collaboration fixture",introduction:"Shared introductory prose",historicalOverview:"",tone:"primary",tagIds:[],associatedCampaigns:[]});
    const worldA=await service.createWorld("collab-owner-a",draft("Owner A private World")),worldB=await service.createWorld("collab-owner-b",draft("Owner B private World"));const timelineA=(await pool.query('select id from world_timeline where world_id=$1 and is_primary',[worldA])).rows[0].id;
    const entry=(title:string,visibility:"ordinary"|"protected")=>({title,account:"Recorded account",notes:"Private creator note "+title,visibility,time:{version:1,scale:"world-year",kind:"known",year:100},accuracy:"established",narrative:"recorded",eraIds:[]});
    const ordinaryEntry=await service.changeHistory("collab-owner-a",worldA,{entity:"entry",timelineId:timelineA,action:"save",draft:entry("Ordinary milestone","ordinary")}),protectedEntry=await service.changeHistory("collab-owner-a",worldA,{entity:"entry",timelineId:timelineA,action:"save",draft:entry("Hidden protected milestone","protected")});
    assert([options.beforeCrossingUpgrade,options.beforeSharedReliefUpgrade,options.beforeSharedErosionUpgrade,options.beforeSourceCapacityUpgrade].filter(Boolean).length<=1,"Choose one owned upgrade rehearsal baseline");let upgradeFolder=legacyFolder;if(options.beforeCrossingUpgrade||options.beforeSharedReliefUpgrade||options.beforeSharedErosionUpgrade||options.beforeSourceCapacityUpgrade){const count=options.beforeCrossingUpgrade?164:options.beforeSharedReliefUpgrade?165:options.beforeSharedErosionUpgrade?166:167;upgradeFolder=path.join(root,count===164?"through-0163":count===165?"through-0164":count===166?"through-0165":"through-0166");await mkdir(path.join(upgradeFolder,"meta"),{recursive:true});const entries=journal.entries.slice(0,count);await writeFile(path.join(upgradeFolder,"meta/_journal.json"),JSON.stringify({...journal,entries}));for(const entry of entries)await cp(`drizzle/${entry.tag}.sql`,path.join(upgradeFolder,entry.tag+".sql"));}
    const before=await publicTableDigests(pool);await migrate(drizzle(pool),{migrationsFolder:upgradeFolder});const after=await publicTableDigests(pool);for(const[table,digest]of Object.entries(before))assert.equal(after[table],digest,"Upgrade changed "+table);
    const fresh=new pg.Pool({connectionString:freshUrl});await migrate(drizzle(fresh),{migrationsFolder:legacyFolder});assert.equal((await fresh.query('select count(*)::int n from drizzle.__drizzle_migrations')).rows[0].n,journal.entries.length);await fresh.end();
    await writeFile(path.join(out,"migration.json"),JSON.stringify({passed:true,priorPublicTablesExact:Object.keys(before).length,newPublicTables:Object.keys(after).filter(t=>!Object.hasOwn(before,t)),freshLedgerEntries:journal.entries.length,upgradeLedgerEntries:(await pool.query('select count(*)::int n from drizzle.__drizzle_migrations')).rows[0].n,migrationSha256:createHash("sha256").update(await readFile("drizzle/0160_world_canon_geography_copy.sql")).digest("hex"),sharedDatabaseAccess:false},null,2));
    await writeFile(path.join(out,"environment.json"),JSON.stringify({root,databaseUrl,freshUrl,restoredUrl,terrainRoot,assetRoot,worldA,worldB,timelineA},null,2));
    // This fixture authored these two tiny Worlds itself before the upgrade.
    // Prove the migration holds them, then use the real administrative review
    // service to certify only this known synthetic input. No owner data is used.
    const {assertWorldSourceUse}=await import("../src/features/worlds/source-rights-store");
    const {db}=await import("../src/db");
    const {withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context");
    const {changeSourceRights}=await import("../src/features/worlds/source-rights-service");
    for(const worldId of [worldA,worldB]){
      await assert.rejects(assertWorldSourceUse(db,worldId,["modify"]),/licensing hold/);
      const sourceId=(await pool.query("select id from atlas_source_rights where subject_kind='legacy-world' and subject_id=$1",[worldId])).rows[0].id;
      await withWorldRequestAuthority({userId:"collab-admin",sessionId:sessions.get("collab-admin")!,proof:null,review:true,operationId:randomUUID(),reads:new Map()},()=>changeSourceRights("collab-admin",worldId,{action:"review",requestId:randomUUID(),sourceId,revision:0,review:{decision:"approved",classification:"original",reason:"Owned synthetic fixture created entirely in this script",evidence:"The inline authored fixture above contains no external geographic or artwork input.",uses:["display","modify","customer-access","digital-images","print","editable-data"],credits:"",serviceVerified:true,upstreamVerified:true,noCostVerified:true,outputVerified:true,recipientRightsVerified:true}}));
    }
    const fixture={out,root,databaseUrl,freshUrl,restoredUrl,terrainRoot,assetRoot,pool,sessions,worldA,worldB,timelineA,ordinaryEntry,protectedEntry,runPostgres};
    if(options.beforeCrossingUpgrade){
      await options.beforeCrossingUpgrade(fixture);
      const old=await publicTableDigests(pool),columns=(await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position")).rows,ledger=(await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows;
      assert.equal(ledger.length,164);const crossingFolder=path.join(root,"only-crossing-upgrade");await mkdir(path.join(crossingFolder,"meta"),{recursive:true});const entries=journal.entries.slice(0,165);await writeFile(path.join(crossingFolder,"meta/_journal.json"),JSON.stringify({...journal,entries}));for(const entry of entries)await cp(`drizzle/${entry.tag}.sql`,path.join(crossingFolder,entry.tag+".sql"));await migrate(drizzle(pool),{migrationsFolder:crossingFolder});assert.deepEqual(await publicTableDigests(pool),old);assert.deepEqual((await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position")).rows,columns);assert.deepEqual((await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows.slice(0,164),ledger);
      await writeFile(path.join(out,"0164-populated-upgrade.json"),JSON.stringify({passed:true,old164LedgerExact:true,allOldPublicTablesRowsAndColumnsExact:Object.keys(old).length,ledger:165,ownerEnvironmentAccess:false},null,2));
    }
    if(options.beforeSharedReliefUpgrade)await options.beforeSharedReliefUpgrade(fixture);
    if(options.beforeCrossingUpgrade||options.beforeSharedReliefUpgrade){
      const old=await publicTableDigests(pool),columns=(await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position")).rows,ledger=(await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows;
      assert.equal(ledger.length,165);const reliefFolder=path.join(root,"only-shared-relief-upgrade"),entries=journal.entries.slice(0,166);await mkdir(path.join(reliefFolder,"meta"),{recursive:true});await writeFile(path.join(reliefFolder,"meta/_journal.json"),JSON.stringify({...journal,entries}));for(const entry of entries)await cp(`drizzle/${entry.tag}.sql`,path.join(reliefFolder,entry.tag+".sql"));await migrate(drizzle(pool),{migrationsFolder:reliefFolder});const current=await publicTableDigests(pool);for(const [name,value]of Object.entries(old))assert.equal(current[name],value,"Shared relief upgrade changed old table "+name);assert.deepEqual((await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' and table_name<>'world_terrain_relief_group' order by table_name,ordinal_position")).rows,columns);assert.deepEqual((await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows.slice(0,165),ledger);assert.equal((await pool.query('select count(*)::int n from world_terrain_relief_group')).rows[0].n,0);assert.equal(Object.keys(current).length,Object.keys(old).length+1);
      await writeFile(path.join(out,"0165-populated-upgrade.json"),JSON.stringify({passed:true,old165LedgerExact:true,allOldPublicTablesRowsAndColumnsExact:Object.keys(old).length,oneEmptyNativeGroupTableAdded:true,ledger:166,ownerEnvironmentAccess:false},null,2));
    }
    if(options.beforeSharedErosionUpgrade)await options.beforeSharedErosionUpgrade(fixture);
    if(options.beforeCrossingUpgrade||options.beforeSharedReliefUpgrade||options.beforeSharedErosionUpgrade){
      const old=await publicTableDigests(pool),columns=(await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position")).rows,ledger=(await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows;
      assert.equal(ledger.length,166);assert.equal((await pool.query("select to_regprocedure('public.world_native_shared_erosion_schema()') is not null present")).rows[0].present,false);
      const erosionFolder=path.join(root,"only-shared-erosion-upgrade"),entries=journal.entries.slice(0,167);await mkdir(path.join(erosionFolder,"meta"),{recursive:true});await writeFile(path.join(erosionFolder,"meta/_journal.json"),JSON.stringify({...journal,entries}));for(const entry of entries)await cp(`drizzle/${entry.tag}.sql`,path.join(erosionFolder,entry.tag+".sql"));await migrate(drizzle(pool),{migrationsFolder:erosionFolder});assert.deepEqual(await publicTableDigests(pool),old);assert.deepEqual((await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position")).rows,columns);const current=(await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows;assert.deepEqual(current.slice(0,166),ledger);assert.equal(current.length,167);assert.equal((await pool.query("select world_native_shared_erosion_schema() present")).rows[0].present,true);
      await writeFile(path.join(out,"0166-populated-upgrade.json"),JSON.stringify({passed:true,old166LedgerExact:true,allOldPublicTablesRowsAndColumnsExact:Object.keys(old).length,noTableOrColumnAdded:true,ledger:167,ownerEnvironmentAccess:false},null,2));
    }
    if(options.beforeSourceCapacityUpgrade)await options.beforeSourceCapacityUpgrade(fixture);
    if(options.beforeCrossingUpgrade||options.beforeSharedReliefUpgrade||options.beforeSharedErosionUpgrade||options.beforeSourceCapacityUpgrade){
      const old=await publicTableDigests(pool),columns=(await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position")).rows,ledger=(await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows;
      assert.equal(ledger.length,167);assert.equal((await pool.query("select to_regprocedure('public.world_refinement_capacity_schema()') is not null present")).rows[0].present,false);
      await migrate(drizzle(pool),{migrationsFolder:legacyFolder});assert.deepEqual(await publicTableDigests(pool),old);assert.deepEqual((await pool.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position")).rows,columns);
      const current=(await pool.query('select * from drizzle.__drizzle_migrations order by id')).rows;assert.deepEqual(current.slice(0,167),ledger);assert.equal(current.length,168);assert.equal((await pool.query("select public.world_refinement_capacity_schema() capacity")).rows[0].capacity,256);
      await writeFile(path.join(out,"0167-populated-upgrade.json"),JSON.stringify({passed:true,all167OldLedgerRowsExact:true,allOldPublicTablesRowsAndColumnsExact:Object.keys(old).length,noTableOrColumnAdded:true,ledger:168,capacity:256,ownerEnvironmentAccess:false},null,2));
    }
    await run(fixture);
  }finally{
    let clientsDrained=false;
    try{if(process.env.DATABASE_URL===databaseUrl){try{await(await import("../src/db")).pool.end();}catch{}}
      await pool?.end();if(started){await drainOwnedClients(databaseUrl,out);clientsDrained=true;}
    }finally{if(started)runPostgres("pg_ctl",["-D",data,"-m","fast","-w","stop"]);
      await writeFile(path.join(out,"owned-services-stopped.json"),JSON.stringify({stopped:true,clientsDrained,ownedDataPath:data,noSharedServiceTouched:true}));}
  }
}
