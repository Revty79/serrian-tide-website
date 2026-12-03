/** Both truthful 0174 histories, only on independently owned PG18. */
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {migrate} from "drizzle-orm/node-postgres/migrator";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {withGuidedPostgres,expectedPrefix,guidedState} from "../ops/guided-postgres";
import {createPrivateDirectory} from "./environment/private-files";
import {migrationHashes} from "./environment/migration-hashes";
import type {JournalEntry,LedgerEntry} from "../ops/guided-migration-plan";

const original="8becf58319ed2d04cc4935ce77dbdab2185eb543824b420d4e48a65ba18cecc5",draft="06cc5fdde9e7dc842464376fa55b8fd9f9dfe794c2ee6331da0a7aefe39a6d7a";
const sha=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");
async function seed(pool:pg.Pool){
 await pool.query('insert into "user"(id,name,email,username)values(\'repair-owner\',\'Owned repair actor\',\'repair@example.invalid\',\'repairowner\')');
 await pool.query("insert into user_role(user_id,role)values('repair-owner','god')");
 await pool.query("insert into session(id,token,user_id,expires_at,updated_at)values('repair-session','repair-session','repair-owner',(clock_timestamp()at time zone 'UTC')+interval '2 hours',now())");
}
async function ledger(pool:pg.Pool){return(await pool.query("select id,hash,created_at::text from drizzle.__drizzle_migrations order by id")).rows;}
async function guards(pool:pg.Pool){
 const functions=(await pool.query("select proname from pg_proc where pronamespace='public'::regnamespace and proname=any($1::text[])",[["guard_artwork_library_immutable","guard_artwork_collection_head","check_artwork_collection_heads","check_artwork_collection_version","guard_artwork_operation"]])).rows;
 assert.equal(functions.length,5);assert.equal((await pool.query("select count(*)::int n from pg_trigger where not tgisinternal and tgname=any($1::text[])",[["artwork_collection_version_immutable","artwork_collection_asset_immutable","artwork_publication_immutable","artwork_license_review_immutable","artwork_collection_head_guard","artwork_collection_complete","artwork_version_complete","artwork_operation_guard"]])).rows[0].n,8);
}
async function main(){
 const groups:string[]=[];
 await withAtlasV2Database(async fixture=>{
  const {schemaHash}=await import("./environment/database");
  async function schemaOf(pool:pg.Pool){const client=await pool.connect();try{return await schemaHash(client);}finally{client.release();}}
  const journal:JournalEntry[]=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")).entries,files=new Map<string,Buffer>();for(const e of journal)files.set(e.tag,await readFile(`drizzle/${e.tag}.sql`));assert.equal(journal.length,177);assert.equal(sha(files.get("0174_artwork_library")!),original);
  assert.ok(migrationHashes(files.get("0174_artwork_library")!,"0174_artwork_library").includes(draft));assert.ok(!migrationHashes(Buffer.concat([files.get("0174_artwork_library")!,Buffer.from("-- changed SQL\n")]),"0174_artwork_library").includes(draft));assert.ok(!migrationHashes(files.get("0174_artwork_library")!,"0173_world_pixel_maps").includes(draft));
  const operation=path.join(fixture.root,"draft-repair-proof");await createPrivateDirectory(operation);await writeFile(path.join(operation,"guided-operation.json"),JSON.stringify({kind:"serrian-guided-operation",version:1,id:randomUUID()}),{flag:"wx",mode:0o600});
  await seed(fixture.pool);await(await import("../src/features/worlds/world-service")).createWorld("repair-owner",{name:"Owned preserved repair World"});
  const pending=randomUUID(),completed=randomUUID();await fixture.pool.query("insert into artwork_operation(id,actor_id,input_hash,reserved_bytes,result)values($1,'repair-owner',$3,1234,null),($2,'repair-owner',$3,0,'{\"retained\":true}')",[pending,completed,"a".repeat(64)]);
  const operationsBefore=(await fixture.pool.query("select * from artwork_operation order by id")).rows,originalLedger=await ledger(fixture.pool),usersBefore=(await fixture.pool.query('select to_jsonb(u) data from "user" u order by id')).rows,worldsBefore=(await fixture.pool.query("select to_jsonb(w) data from world w order by id")).rows;
  await fixture.migrateCurrent();assert.equal((await ledger(fixture.pool)).length,177);assert.deepEqual((await ledger(fixture.pool)).slice(0,175),originalLedger);assert.deepEqual((await fixture.pool.query("select * from artwork_operation order by id")).rows,operationsBefore);assert.deepEqual((await fixture.pool.query('select to_jsonb(u) data from "user" u order by id')).rows,usersBefore);assert.deepEqual((await fixture.pool.query("select to_jsonb(w) data from world w order by id")).rows,worldsBefore);await guards(fixture.pool);
  await assert.rejects(fixture.pool.query("update artwork_operation set input_hash=$1 where id=$2",["b".repeat(64),completed]),/retain their exact/);await assert.rejects(fixture.pool.query("delete from artwork_operation where id=$1",[completed]),/receipts are retained/);
  await fixture.migrateCurrent();assert.equal((await ledger(fixture.pool)).length,177);groups.push("canonical populated 175-to-177 preserves reservations, completed receipts, users, sessions and World; immutable guards and Drizzle no-op remain intact");
  const prefix:LedgerEntry[]=journal.slice(0,175).map((e,n)=>({created_at:String(e.when),hash:n===174?draft:sha(files.get(e.tag)!)}));
  await withGuidedPostgres(operation,async cluster=>{
   await expectedPrefix(cluster,"initial_dev_draft",journal,files,prefix);const pool=new pg.Pool({connectionString:cluster.url("initial_dev_draft"),max:1});try{
    assert.equal((await pool.query("select count(*)::int n from pg_attribute where attrelid='artwork_operation'::regclass and attname='reserved_bytes' and not attisdropped")).rows[0].n,0);await seed(pool);const before=await guidedState(pool,cluster,"initial_dev_draft"),old=await ledger(pool);await migrate(drizzle(pool),{migrationsFolder:"drizzle"});const after=await guidedState(pool,cluster,"initial_dev_draft");assert.equal(after.migrations.length,177);assert.deepEqual((await ledger(pool)).slice(0,175),old);assert.equal((await ledger(pool))[174].hash,draft);
    for(const table of before.tables)if(table.schema!=="drizzle"||table.name!=="__drizzle_migrations")assert.deepEqual(after.tables.find(row=>row.schema===table.schema&&row.name===table.name),table);assert.deepEqual(after.largeObjects,before.largeObjects);assert.deepEqual(after.references,before.references);await guards(pool);assert.equal((await pool.query("select attnotnull from pg_attribute where attrelid='artwork_operation'::regclass and attname='reserved_bytes' and not attisdropped")).rows[0].attnotnull,true);
    await assert.rejects(pool.query("insert into artwork_operation(id,actor_id,input_hash,reserved_bytes)values($1,'repair-owner',$2,-1)",[randomUUID(),"c".repeat(64)]),/artwork_operation_bounds/);const full=after.migrations.map(m=>({hash:m.hash,created_at:m.createdAt})),independent=await expectedPrefix(cluster,"independent_repaired_draft",journal,files,full);assert.equal(independent.schemaSha256,after.schemaSha256);await migrate(drizzle(pool),{migrationsFolder:"drizzle"});assert.equal((await ledger(pool)).length,177);
   }finally{await pool.end();}
   await expectedPrefix(cluster,"nonempty_initial_draft",journal,files,prefix);const nonempty=new pg.Pool({connectionString:cluster.url("nonempty_initial_draft"),max:1});try{await seed(nonempty);await nonempty.query("insert into artwork_operation(id,actor_id,input_hash)values($1,'repair-owner',$2)",[randomUUID(),"d".repeat(64)]);const before=await ledger(nonempty),schema=await schemaOf(nonempty);await assert.rejects(migrate(drizzle(nonempty),{migrationsFolder:"drizzle"}),/requires empty artwork tables/);assert.deepEqual(await ledger(nonempty),before);assert.equal(await schemaOf(nonempty),schema);assert.equal((await nonempty.query("select count(*)::int n from artwork_operation")).rows[0].n,1);}finally{await nonempty.end();}
  });
  groups.push("exact recovered 0174 draft replays independently, then only 0175 adds its missing column/five functions/eight triggers while retaining every earlier ledger row and all existing data","complete repaired draft catalog independently replays from its truthful history; reservations are constrained and repeated migration is a no-op","a populated unguarded draft refuses atomically, preserving its schema, ledger and data; unknown SQL/hash/tag variants remain refused");
 },174);
 await writeFile("artifacts/atlas-v2/artwork-draft-repair-results.json",JSON.stringify({passed:true,productionAccess:false,sharedDevChanges:false,groups},null,2));console.log(JSON.stringify({passed:true,groups},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
