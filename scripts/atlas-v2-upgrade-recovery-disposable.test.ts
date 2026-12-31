import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {cp,mkdir,readdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {migrate} from "drizzle-orm/node-postgres/migrator";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {seedLegacyReferences} from "./atlas-v2-legacy-reference-journey";
import {townDraftSchema} from "../src/features/worlds/world-towns";
import {restoreTerrainBackup} from "./terrain-backup-restore";
import {emptyShop} from "../src/features/worlds/world-business";

async function tableDigests(pool:pg.Pool){const tables=(await pool.query("select schemaname,tablename from pg_tables where schemaname in ('public','drizzle') order by schemaname,tablename")).rows,result:Record<string,unknown>={};for(const{schemaname,tablename}of tables){assert.match(schemaname,/^[a-z_]+$/);assert.match(tablename,/^[a-zA-Z0-9_]+$/);const expression=tablename==="town_shop_membership"?"to_jsonb(s)-'continuity_entrance'-'place_id'":"to_jsonb(s)";result[`${schemaname}.${tablename}`]=(await pool.query(`select count(*)::int rows,md5(coalesce(string_agg((${expression})::text,E'\\n' order by (${expression})::text),'')) hash from "${schemaname}"."${tablename}" s`)).rows[0];}return result;}
async function files(directory:string):Promise<Record<string,string>>{const result:Record<string,string>={};async function walk(at:string){for(const entry of await readdir(at,{withFileTypes:true})){const file=path.join(at,entry.name);if(entry.isDirectory())await walk(file);else{assert.ok(entry.isFile(),"Owned storage must contain ordinary files only");result[path.relative(directory,file)]=createHash("sha256").update(await readFile(file)).digest("hex");}}}await walk(directory);return result;}
async function main(){const report:Record<string,unknown>={};await withAtlasV2Database(async({pool,root,databaseUrl,port,migrateCurrent})=>{
 for(const[id,role]of [["creator","god"],["admin","admin"]]){await pool.query('insert into "user"(id,name,email,username)values($1,$1,$2,$1)',[id,`${id}@example.invalid`]);await pool.query("insert into user_role(user_id,role)values($1,$2)",[id,role]);await pool.query("insert into session(id,token,user_id,expires_at,updated_at)values($1,$1,$2,(clock_timestamp()at time zone 'UTC')+interval '2 hours',now())",[`session-${id}`,id]);}
 const{db}=await import("../src/db"),worlds=await import("../src/features/worlds/world-service"),towns=await import("../src/features/worlds/world-town-service"),business=await import("../src/features/worlds/world-business-service"),constructors=await import("../src/features/campaigns/definition-constructor-service"),{withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context");
 const worldId=await worlds.createWorld("creator",{name:"Owned populated pre-Atlas-V2 migration source"}),timelineId=(await worlds.getWorld("creator",worldId)).selectedTimeline.id,town=(await towns.changeWorldTown("creator",worldId,{action:"save",requestId:randomUUID(),id:null,revision:null,geographyRevision:null,draft:townDraftSchema.parse({name:"Preserved source Town",category:"town",description:"Existing typed content"})})).townId,place=(await business.changeWorldBusiness("creator",worldId,{action:"save-place",requestId:randomUUID(),id:null,revision:null,draft:{townId:town,placeKind:"building",name:"Preserved place",category:"market",description:"Existing source place",locationNotes:"",godNotes:"",sortOrder:0}})).id;
 await seedLegacyReferences(pool,worldId,timelineId,town,place);
 const campaignId=(await pool.query("insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id)values('Owned existing Campaign',150,100,50,25,100,10,'Credits','Assigned',0,'creator')returning id")).rows[0].id;
 const runtime=await withWorldRequestAuthority({userId:"creator",sessionId:"session-creator",proof:null,review:false,operationId:randomUUID(),reads:new Map()},()=>db.transaction(async tx=>({town:await constructors.createTownDefinitionInTransaction(tx,"creator",{campaignId,name:"Existing gameplay Town",category:"town",overview:"Retained",locationNotes:"",godNotes:""}),shop:await constructors.createShopDefinitionInTransaction(tx,"creator",{...emptyShop,name:"Existing gameplay Shop",campaignId,balanceCredits:123})})));
 await pool.query("insert into town_shop_membership(campaign_id,town_id,shop_id)values($1,$2,$3)",[campaignId,runtime.town,runtime.shop]);const contextId=randomUUID();await pool.query("insert into world_campaign_context(id,campaign_id,world_id,timeline_id,creator_id,starting_year)values($1,$2,$3,$4,'creator',12)",[contextId,campaignId,worldId,timelineId]);
 const before=await tableDigests(pool),ledger=(await pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;assert.equal(ledger.length,168);
 const paired=path.join(root,"paired-private-storage");await mkdir(paired);const storage:Record<string,Record<string,string>>={};for(const[kind,variable]of [["terrain","SERRIAN_TERRAIN_ROOT"],["artwork","SERRIAN_ASSET_ROOT"],["raster","SERRIAN_RASTER_ROOT"]]){const source=process.env[variable]!;assert.ok(path.resolve(source).startsWith(path.resolve(root)+path.sep));await mkdir(source,{recursive:true});storage[kind]=await files(source);await cp(source,path.join(paired,kind),{recursive:true});assert.deepEqual(await files(path.join(paired,kind)),storage[kind]);}
 const bin=process.env.SERRIAN_TEST_POSTGRES_BIN??(process.platform==="win32"?"C:/Program Files/PostgreSQL/18/bin":""),exe=(name:string)=>bin?path.join(bin,name+(process.platform==="win32"?".exe":"")):name,dump=path.join(root,"pre-0168-owned.dump");execFileSync(exe("pg_dump"),["--dbname",databaseUrl,"--format=custom","--file",dump],{stdio:"pipe",windowsHide:true});assert.deepEqual(await tableDigests(pool),before);
 await migrateCurrent();const upgraded=await tableDigests(pool);for(const[key,value]of Object.entries(before))if(key!=="drizzle.__drizzle_migrations")assert.deepEqual(upgraded[key],value,`Old table bytes changed: ${key}`);
 const addedTables=Object.keys(upgraded).filter(key=>!(key in before));
 // Inventory the reviewed delta by name. An unrelated replacement cannot satisfy the count.
 const through0191 = [
   "public.artwork_collection",
   "public.artwork_collection_asset",
   "public.artwork_collection_version",
   "public.artwork_grant",
   "public.artwork_license_review",
   "public.artwork_operation",
   "public.artwork_publication",
   "public.atlas_pixel_artwork",
   "public.atlas_pixel_bundled_artwork",
   "public.sprite_appearance_pin",
   "public.sprite_appearance_target",
   "public.sprite_appearance_version",
   "public.sprite_bundled_asset",
   "public.world_campaign_continuity",
   "public.world_continuity_operation",
   "public.world_continuity_preview",
   "public.world_continuity_record",
   "public.world_continuity_unit",
   "public.world_gameplay_mapping",
   "public.world_pixel_appearance",
   "public.world_pixel_appearance_choice",
   "public.world_pixel_asset_use",
   "public.world_pixel_chunk",
   "public.world_pixel_chunk_overview",
   "public.world_pixel_construction_use",
   "public.world_pixel_map",
   "public.world_pixel_map_checkpoint",
   "public.world_pixel_map_version",
   "public.world_pixel_parent_use",
   "public.world_pixel_structure_use",
   "public.world_pixel_transition",
   "public.world_pixel_transition_version",
   "public.world_source_blob",
   "public.world_source_record",
   "public.world_source_release",
   "public.world_usage_change",
   "public.world_usage_grant"
 ];
 const preparation = [
   "public.campaign_invitation",
   "public.session_chat_message",
   "public.tabletop_award_supplement",
   "public.tabletop_live_decision",
   "public.tabletop_map_state",
   "public.tabletop_moment",
   "public.tabletop_preparation",
   "public.tabletop_receipt"
 ];
 const adventures=["public.tabletop_adventure","public.tabletop_adventure_revision","public.tabletop_adventure_instance"];
 const gameRules=["public.campaign_fate_policy","public.character_fate_roll","public.item_armor_layer"];
 for(const key of gameRules)assert.equal((upgraded[key] as {rows:number}).rows,0,key+" requires an explicit decision");
 assert.equal(addedTables.length,53);
 assert.deepEqual([...addedTables].sort(),[...through0191,...preparation,...adventures,...gameRules,"public.campaign_creature","public.campaign_creature_selection"].sort());
 const mismatch=await pool.query(`with expected as (select a.id campaign_id,c.id creature_id from campaign a join creatures c
   on c.is_system_canon or c.created_by_user_id=a.created_by_user_id where c.archived_at is null)
   (select * from expected except select * from campaign_creature) union all
   (select * from campaign_creature except select * from expected)`);
 assert.equal(mismatch.rowCount,0);
 assert.equal((await pool.query("select count(*)::int n from campaign")).rows[0].n,(upgraded["public.campaign_creature_selection"] as {rows:number}).rows);
 for(const key of preparation)assert.equal((upgraded[key] as {rows:number}).rows,0,key+" must not synthesize Tabletop history on upgrade");
 assert.deepEqual(addedTables.filter(key=>key.startsWith("public.sprite_")),["public.sprite_appearance_pin","public.sprite_appearance_target","public.sprite_appearance_version","public.sprite_bundled_asset"]);
 assert.deepEqual(addedTables.filter(key=>key.startsWith("public.world_pixel_appearance")),["public.world_pixel_appearance","public.world_pixel_appearance_choice"]);
 assert.deepEqual((await pool.query("select * from drizzle.__drizzle_migrations order by id limit 168")).rows,ledger);
 assert.equal((await pool.query("select continuity_entrance,place_id from town_shop_membership where shop_id=$1",[runtime.shop])).rows[0].continuity_entrance,false);assert.equal((await pool.query("select count(*)::int n from world_campaign_continuity")).rows[0].n,0);assert.equal((await pool.query("select count(*)::int n from world_campaign_context where id=$1",[contextId])).rows[0].n,1);
 // Existing exclusivity still produces its original unique-constraint refusal.
 const secondTown=(await pool.query("insert into town(campaign_id,name,category,overview,location_notes,god_notes)values($1,'Second legacy Town','town','','','')returning id",[campaignId])).rows[0].id;await assert.rejects(pool.query("insert into town_shop_membership(campaign_id,town_id,shop_id)values($1,$2,$3)",[campaignId,secondTown,runtime.shop]),e=>(e as{code?:string}).code==="23505");
 const restoredName="serrian_atlas_v2_restored";await pool.query(`create database ${restoredName}`);const restoredUrl=`postgresql://postgres@127.0.0.1:${port}/${restoredName}`;const restoreEnv:NodeJS.ProcessEnv={NODE_ENV:"production",...Object.fromEntries(["PATH","Path","SystemRoot","WINDIR","TEMP","TMP"].flatMap(key=>process.env[key]?[[key,process.env[key]!]]:[]))};await restoreTerrainBackup({pgRestore:exe("pg_restore"),psql:exe("psql"),dump,sql:path.join(root,"owned-restore.sql"),host:"127.0.0.1",port,user:"postgres",database:restoredName,env:restoreEnv,singleTransaction:true,streaming:true});const restored=new pg.Pool({connectionString:restoredUrl});try{assert.deepEqual(await tableDigests(restored),before);await migrate(drizzle(restored),{migrationsFolder:"drizzle"});assert.deepEqual(await tableDigests(restored),upgraded,"The independently restored migration must retain every table and ledger entry from the first upgrade");assert.equal((await restored.query("select count(*)::int n from drizzle.__drizzle_migrations")).rows[0].n,198);}finally{await restored.end();}
 for(const[kind,value]of Object.entries(storage))assert.deepEqual(await files(path.join(paired,kind)),value);report.oldLedgerEntries=168;report.currentLedgerEntries=198;report.oldTablesPreserved=Object.keys(before).length;report.newTables=Object.keys(upgraded).filter(key=>!(key in before)).length;report.populatedLegacyAndGameplayExact=true;report.pairedPrivateFileCounts=Object.fromEntries(Object.entries(storage).map(([kind,value])=>[kind,Object.keys(value).length]));report.actualPg18DumpRestoreAndRestoredUpgrade=true;report.actualOwnerEnvironmentAccess=false;report.unspecifiedOlderBackupInspected=false;
 });await writeFile("artifacts/atlas-v2/pass-1f-upgrade-recovery-results.json",JSON.stringify({passed:true,report},null,2));console.log(JSON.stringify({passed:true,report},null,2));}
main().catch(e=>{console.error(e);process.exitCode=1;});
