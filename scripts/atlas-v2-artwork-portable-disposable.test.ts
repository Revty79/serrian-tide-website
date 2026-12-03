/** Independent host reimport and established signed paired recovery, using only
 * owned temporary PG18, operator keys and three new private storage roots. */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {emptyMap} from "../src/features/map-rendering/map-document";
import {profileSchema} from "./environment/model";

async function main(){const groups:string[]=[];await withAtlasV2Database(async fixture=>{
 await fixture.migrateCurrent();
 const {pool,root,databaseUrl,port}=fixture;
 const privateFiles=await import("./environment/private-files");
 const roots={terrain:path.join(root,"terrain"),artwork:path.join(root,"assets"),raster:path.join(root,"raster")};for(const directory of Object.values(roots))await privateFiles.createPrivateDirectory(directory);
 await pool.query('insert into "user"(id,name,email,username)values(\'portable-owner\',\'Portable owner\',\'portable@example.invalid\',\'portableowner\')');
 await pool.query("insert into user_role(user_id,role)values('portable-owner','admin')");await pool.query("insert into session(id,token,user_id,expires_at,updated_at)values('portable-session','portable-session','portable-owner',(clock_timestamp()at time zone 'UTC')+interval '2 hours',now())");
 const artwork=await import("../src/features/worlds/artwork-library-service"),{withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context"),{db}=await import("../src/db"),worlds=await import("../src/features/worlds/world-service"),maps=await import("../src/features/worlds/pixel-map-service");
 const as=<T,>(run:()=>Promise<T>)=>withWorldRequestAuthority({userId:"portable-owner",sessionId:"portable-session",proof:null,review:false,operationId:randomUUID(),reads:new Map()},run);
 const bytes=await readFile("artifacts/atlas-v2/artwork-browser-version-two.zip"),preview=await as(()=>artwork.previewArtworkZip("portable-owner",randomUUID(),bytes,true,false));assert.ok(preview.stage);const manifest=preview.stage.manifest,asset=manifest.assets[0];assert.equal(manifest.collection.version,2);
 const command={action:"commit",requestId:randomUUID(),previewId:preview.id,manifest},result=await as(()=>artwork.changeArtwork("portable-owner",command));assert.deepEqual(await as(()=>artwork.changeArtwork("portable-owner",command)),result);
 assert.deepEqual((await pool.query("select version from artwork_collection_version order by version")).rows,[{version:2}],"A version-two portable snapshot must not invent missing history");
 assert.equal(await as(()=>artwork.pixelArtworkEntitled(db,"portable-owner",asset.id,asset.version)),true);
 await as(()=>artwork.changeArtwork("portable-owner",{action:"publish",requestId:randomUUID(),collectionId:manifest.collection.id,revision:1,version:2,reviewedLicense:true}));
 const worldId=await worlds.createWorld("portable-owner",{name:"Independent portable import World"}),document=emptyMap(randomUUID(),"tactical");document.artwork.push({id:asset.id,version:asset.version,framePixels:asset.slicing.framePixels,columns:asset.slicing.columns,rows:asset.slicing.rows});document.objects.push({id:randomUUID(),layer:document.layers[0].id,tile:{artwork:asset.id,frame:0},x:12,y:12,width:2,height:3,anchorX:.5,anchorY:1,turn:0,mirrorX:false,mirrorY:false,mechanics:{notes:"Independent restored private object"}});
 const saved=await maps.changePixelMap("portable-owner",worldId,{action:"create",requestId:randomUUID(),mapId:randomUUID(),name:"Portable map",description:"Exact imported version",protected:false,geographyId:null,document,bodies:{}});
 assert.deepEqual((await maps.getPixelMap("portable-owner",worldId,saved.id)).document,document);
 assert.equal(await maps.pixelMapArtworkPinned("portable-owner",worldId,saved.id,asset.id,asset.version,undefined,true),true);
 const exported=await as(()=>artwork.exportArtwork("portable-owner",manifest.collection.id,2));assert.deepEqual(exported,bytes,"Export is byte-identical after an independent host import");
 const repeat=await as(()=>artwork.previewArtworkZip("portable-owner",randomUUID(),exported,true,false));assert.ok(repeat.stage);const repeated=await as(()=>artwork.changeArtwork("portable-owner",{action:"commit",requestId:randomUUID(),previewId:repeat.id,manifest:repeat.stage!.manifest}));assert.equal((repeated as{repeated:boolean}).repeated,true);assert.equal((await pool.query("select count(*)::int n from atlas_asset_version")).rows[0].n,1);
 groups.push("independent empty host imports exact portable version two without invented history, reviews rights locally, persists an exact-ID/version tactical map and round-trips byte-identically; repeated import duplicates no assets");
 // Stop only our test clients; the established backup must observe zero others.
 await fixture.quiesce();
 const snapshot=await import("./environment/snapshot"),restore=await import("./environment/restore");
 const operator=path.join(root,"operator");await privateFiles.createPrivateDirectory(operator);
 const keyFile=path.join(operator,"test.key"),trustFile=path.join(operator,"trust.json");await privateFiles.keygen(keyFile,trustFile);
 process.env.SERRIAN_INFRA_ARTWORK_SOURCE=databaseUrl;process.env.SERRIAN_INFRA_ARTWORK_ADMIN=`postgresql://postgres@127.0.0.1:${port}/postgres`;process.env.SERRIAN_INFRA_ARTWORK_TARGET=`postgresql://postgres@127.0.0.1:${port}/serrian_atlas_artwork_restored`;
 const source=profileSchema.parse({version:1,environmentId:"owned-artwork-source",purpose:"source",database:{urlEnv:"SERRIAN_INFRA_ARTWORK_SOURCE",expectedName:"serrian_atlas_v2_dev",expectedHost:"127.0.0.1",expectedPort:port,expectedRole:"postgres",adminUrlEnv:"SERRIAN_INFRA_ARTWORK_ADMIN"},roots,pgBin:process.env.SERRIAN_TEST_POSTGRES_BIN??(process.platform==="win32"?"C:/Program Files/PostgreSQL/18/bin":undefined),application:{directory:process.cwd(),origin:"http://127.0.0.1:1",trustFile,hosting:"local"},reserveBytes:0});
 const leasePool=process.argv.includes("--provided-observer")?new pg.Pool({connectionString:databaseUrl,max:1}):undefined,lease=await leasePool?.connect();
 try{
 if(lease){await lease.query("select pg_advisory_lock(19372026,175)");const contender=new pg.Pool({connectionString:databaseUrl,max:1});try{assert.equal((await contender.query("select pg_try_advisory_lock(19372026,175) acquired")).rows[0].acquired,false);}finally{await contender.end();}}
 const destination=path.join(operator,"paired-snapshot"),backup=await snapshot.backupEnvironment(source,destination,keyFile,"Owned artwork regression","ALL_APPLICATION_JOB_IMPORT_AND_DIRECT_WRITERS_STOPPED",undefined,lease);assert.equal(backup.migrations,178);assert.ok(backup.files>=2);
 const targetDir=path.join(operator,"isolated-restoration"),target=profileSchema.parse({...source,environmentId:"owned-artwork-restored",purpose:"dev",environmentDirectory:targetDir,database:{...source.database,urlEnv:"SERRIAN_INFRA_ARTWORK_TARGET",expectedName:"serrian_atlas_artwork_restored"},roots:{terrain:path.join(targetDir,"terrain"),artwork:path.join(targetDir,"artwork"),raster:path.join(targetDir,"raster")}});
 assert.equal((await restore.restoreEnvironment(target,destination,keyFile,`${target.environmentId}/${target.database.expectedName}`)).restored,true);assert.equal((await restore.checkRestored(target)).verified,true);
 const restored=new pg.Pool({connectionString:process.env.SERRIAN_INFRA_ARTWORK_TARGET});try{assert.deepEqual((await restored.query("select document from world_pixel_map where id=$1",[saved.id])).rows[0].document,document);assert.equal((await restored.query("select count(*)::int n from session where id='portable-session'")).rows[0].n,1);}finally{await restored.end();}
 if(lease){const d=await import("./environment/database"),manifest=await snapshot.verifySnapshot(destination,await privateFiles.trustKey(trustFile));await lease.query("begin isolation level repeatable read read only");await d.noOtherClients(lease);assert.deepEqual(d.comparableDatabase(await d.databaseState(lease,source)),d.comparableDatabase(manifest.database));await lease.query("commit");assert.equal((await lease.query("select exists(select 1 from pg_locks where pid=pg_backend_pid() and locktype='advisory' and granted) held")).rows[0].held,true);groups.push("one provided source observer retains its actual session advisory lock across paired backup and independent rehearsal; competing lock refused; fresh full source witness remains exact with zero other clients");}
 }finally{if(lease){await lease.query("select pg_advisory_unlock(19372026,175)").catch(()=>{});lease.release();}await leasePool?.end();}
 groups.push("established signed paired backup and independent PG18 restore preserve all 178 migrations, complete schema/table/sequence/large-object checks, sessions, map/artwork/library/license histories and every file in all three private roots");
 },173);await writeFile("artifacts/atlas-v2/pass-2e-portable-restoration-results.json",JSON.stringify({passed:true,groups},null,2));console.log(JSON.stringify({passed:true,groups},null,2));}
main().catch(error=>{console.error(error);process.exitCode=1;});
