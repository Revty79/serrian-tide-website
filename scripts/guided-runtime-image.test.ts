/** Real exact-image source observer + offline paired restore/normal startup.
 * All database rows, credentials, mounts and containers are newly owned fixtures. */
import assert from "node:assert/strict";
import {execFileSync,spawn,type ChildProcessWithoutNullStreams} from "node:child_process";
import {randomUUID} from "node:crypto";
import {writeFile} from "node:fs/promises";
import {createInterface} from "node:readline";
import path from "node:path";
import {tmpdir} from "node:os";
import pg from "pg";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {createPrivateDirectory} from "./environment/private-files";
import {guidedFailureCode} from "../ops/guided-errors";

async function main(){
 assert.equal(process.platform,"linux");assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.RUNNER_ENVIRONMENT,"github-hosted");assert.equal(process.env.SERRIAN_A5_OWNED_DOCKER,"1");
 const commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),image=process.env.SERRIAN_ATLAS_V2_TEST_IMAGE;assert.equal(image,`serriantide:${commit}`);
 const docker=(args:string[])=>execFileSync("docker",args,{encoding:"utf8",maxBuffer:8*1024*1024});
 assert.equal(docker(["image","inspect","--format",'{{index .Config.Labels "org.opencontainers.image.revision"}}',image!]).trim(),commit);
 const imageId=docker(["image","inspect","--format","{{.Id}}",image!]).trim();assert.match(imageId,/^sha256:[a-f0-9]{64}$/);
 const build=JSON.parse(docker(["run","--rm","--network","none",image!,"node","-e","console.log(require('node:fs').readFileSync('.serrian-build.json','utf8'))"]));assert.equal(build.commit,commit);
 // This acceptance predates registry publication; final signed acceptance must
 // bind the same image through the existing publisher, not treat this tag as signature.
 const bindingDigest=imageId;
 await withAtlasV2Database(async fixture=>{
  const {pool,root,databaseUrl,port}=fixture;assert.ok(root.startsWith(path.join(tmpdir(),"serrian-atlas-v2-")));
  await pool.query('insert into "user"(id,name,email,username)values(\'runtime-owner\',\'Runtime owner\',\'runtime@example.invalid\',\'runtimeowner\')');await pool.query("insert into user_role(user_id,role)values('runtime-owner','god')");await pool.query("insert into session(id,token,user_id,expires_at,updated_at)values('runtime-session','runtime-session','runtime-owner',(clock_timestamp()at time zone 'UTC')+interval '2 hours',now())");
  await (await import("../src/features/worlds/world-service")).createWorld("runtime-owner",{name:"Owned guided runtime World"});
  const roots={terrain:path.join(root,"terrain"),artwork:path.join(root,"assets"),raster:path.join(root,"raster")};for(const directory of Object.values(roots))await createPrivateDirectory(directory);await writeFile(path.join(roots.artwork,"retained.txt"),"Actual image paired storage fixture\n",{flag:"wx",mode:0o600});
  const operation=path.join(root,"guided-runtime");await createPrivateDirectory(operation);await createPrivateDirectory(path.join(operation,"peer"));const operationId=randomUUID();await writeFile(path.join(operation,"guided-operation.json"),JSON.stringify({kind:"serrian-guided-operation",version:1,id:operationId}),{flag:"wx",mode:0o600});
  const config={version:1,commit,digest:bindingDigest,sourceHash:build.sourceHash,profile:{version:1,environmentId:"owned-guided-runtime",purpose:"source",database:{urlEnv:"SERRIAN_INFRA_GUIDED_SOURCE",expectedName:"serrian_atlas_v2_dev",expectedHost:"127.0.0.1",expectedPort:port,expectedRole:"postgres"},roots:{terrain:"/source/terrain",artwork:"/source/artwork",raster:"/source/raster"},application:{directory:"/app",commit,origin:"http://127.0.0.1:3003",trustFile:"/guided/input/trust.json",hosting:"ubuntu"},reserveBytes:1073741824}};
  await writeFile(path.join(operation,"source-config.json"),JSON.stringify(config),{flag:"wx",mode:0o600});await fixture.quiesce();
  // Scope is proven above to newly created fixture roots. No owner path or
  // service receives a permission change or a writable image mount.
  for(const directory of [operation,...Object.values(roots)])docker(["run","--rm","--network","none","--user","0","--mount",`type=bind,src=${directory},dst=/owned`,image!,"chown","-R","1000:1000","/owned"]);
  const owned=new Set<string>();let process:ChildProcessWithoutNullStreams|undefined;let request:((command:string,extra?:Record<string,unknown>)=>Promise<Record<string,unknown>>)|undefined;let stage="source-start",hadFailure=false;
  async function start(){
   // The fixture owns explicit labelled cleanup; auto-removal races with that
   // cleanup after close and can mask the actual assertion result.
   const name="serrian-guided-source-"+randomUUID(),args=["run","-i","--name",name,"--label",`serrian.guided-owned=${operationId}`,"--network","host","--read-only","--memory","1024m","--memory-swap","1024m","--tmpfs","/tmp:uid=1000,gid=1000,mode=700,size=256m","--mount",`type=bind,src=${operation},dst=/guided`];
   for(const kind of ["terrain","artwork","raster"] as const)args.push("--mount",`type=bind,src=${roots[kind]},dst=/source/${kind},readonly`);
   for(const [key,value]of Object.entries({DATABASE_URL:databaseUrl,BETTER_AUTH_URL:"http://127.0.0.1:3003",BETTER_AUTH_SECRET:"owned-guided-runtime-no-owner-credential",SERRIAN_PROBE_READ_ONLY_ROOTS:"1",SERRIAN_TERRAIN_ROOT:"/source/terrain",SERRIAN_ASSET_ROOT:"/source/artwork",SERRIAN_RASTER_ROOT:"/source/raster"}))args.push("--env",key+"="+value);
   args.push(image!,"node","--conditions=react-server","--import","tsx","ops/guided-source.ts","--source-observer","/guided");process=spawn("docker",args,{stdio:"pipe"});owned.add(name);const lines=createInterface({input:process.stdout});let nextId=0;const pending=new Map<number,{resolve:(value:Record<string,unknown>)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>();let readyResolve:()=>void,readyReject:(error:Error)=>void;const ready=new Promise<void>((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
   let stderr="";process.stderr.on("data",chunk=>{stderr=(stderr+String(chunk)).slice(-2048);});
   lines.on("line",line=>{const value=JSON.parse(line);if(value.ready){readyResolve();return;}const item=pending.get(value.id);assert.ok(item);pending.delete(value.id);clearTimeout(item.timer);if(value.error)item.reject(Object.assign(Error(String(value.error)),{code:value.error}));else item.resolve(value.result);});
   process.once("exit",code=>{const error=Error("Owned source worker exited: "+code+" "+stderr);readyReject(error);for(const item of pending.values()){clearTimeout(item.timer);item.reject(error);}lines.close();});
   request=(command,extra={})=>new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(Error("Owned source worker request deadline"));},600000);pending.set(id,{resolve,reject,timer});process!.stdin.write(JSON.stringify({id,command,...extra})+"\n");});
   await Promise.race([ready,new Promise<never>((_,reject)=>{const timer=setTimeout(()=>reject(Error("Owned source worker startup deadline")),60000);ready.finally(()=>clearTimeout(timer)).catch(()=>{});})]);return name;
  }
  function remove(name:string){const found=docker(["inspect","--format",'{{index .Config.Labels "serrian.guided-owned"}}',name]).trim();assert.equal(found,operationId);docker(["rm","--force",name]);owned.delete(name);}
  try{
   stage="preflight-and-freeze";
   const first=await start(),initial=await request!("preflight");assert.equal(initial.readOnly,true);assert.equal(initial.rehearsalLocaleVerified,true);assert.equal((initial.plan as{from:number}).from,173);assert.equal(typeof initial.observerPid,"number");const frozen=await request!("freeze");assert.equal(frozen.from,173);assert.equal(frozen.to,177);assert.equal(frozen.alreadyCommitted,false);
   const outsider=new pg.Pool({connectionString:databaseUrl,max:1});try{assert.equal((await outsider.query("select pg_try_advisory_lock(19372026,175) acquired")).rows[0].acquired,false);await assert.rejects(request!("observe"),/WRITERS_ACTIVE/);}finally{await outsider.end();}
   const peer="serrian-guided-peer-"+randomUUID();owned.add(peer);
   const peerArgs=["run","--name",peer,"--label",`serrian.guided-owned=${operationId}`,"--network","none","--read-only","--memory","3072m","--memory-swap","3072m","--tmpfs","/tmp:uid=1000,gid=1000,mode=700,size=256m","--tmpfs","/app/.next/cache:uid=1000,gid=1000,mode=700,size=128m","--mount",`type=bind,src=${operation}/input,dst=/input,readonly`,"--mount",`type=bind,src=${operation}/peer,dst=/operation`,image!,"node","--conditions=react-server","--import","tsx","ops/guided-rehearsal.ts","--offline-rehearsal","/input","/operation"];
   stage="offline-rehearsal";const rehearsed=JSON.parse(docker(peerArgs));assert.equal(rehearsed.passed,true);remove(peer);
   const rehearsedState=JSON.parse(docker(["run","--rm","--network","none","--mount",`type=bind,src=${operation}/peer,dst=/proof,readonly`,image!,"node","-e","console.log(require('node:fs').readFileSync('/proof/rehearsal-complete.json','utf8'))"]));
   assert.deepEqual(rehearsedState.after.database.locale,{provider:"c",collate:"en_US.UTF-8",ctype:"en_US.UTF-8",locale:null,version:"2.39"});
   stage="approval-and-commit";const approval=await request!("approval");assert.equal(approval.alreadyCommitted,false);await assert.rejects(request!("apply",{approval:"0".repeat(64)}));assert.equal((await request!("observe")).stateHash,approval.beforeHash);
   const applied=await request!("apply",{approval:approval.approval});assert.equal(applied.committed,true);assert.equal(applied.alreadyApplied,false);assert.equal((await request!("frozen-check")).passed,true);
   // Simulate lost acknowledgement/process death after SQL commit. A new
   // observer must recognize exact committed state without rerunning SQL.
   stage="committed-interruption-resume";remove(first);await start();const resumed=await request!("freeze");assert.equal(resumed.alreadyCommitted,true);const secondApproval=await request!("approval");assert.equal(secondApproval.alreadyCommitted,true);assert.equal((await request!("apply",{approval:secondApproval.approval})).alreadyApplied,true);await request!("close");
   stage="final-ledger-session-and-client-checks";
   const proof=new pg.Pool({connectionString:databaseUrl,max:1});try{assert.equal((await proof.query("select count(*)::int n from drizzle.__drizzle_migrations")).rows[0].n,177);assert.equal((await proof.query("select count(*)::int n from session where id='runtime-session'")).rows[0].n,1);assert.equal((await proof.query("select count(*)::int n from pg_stat_activity where datname=current_database() and backend_type='client backend' and pid<>pg_backend_pid()")).rows[0].n,0);}finally{await proof.end();}
  }catch(error){hadFailure=true;console.error("GUIDED_RUNTIME_STAGE_REFUSED",stage,guidedFailureCode(error));throw error;}finally{let cleanupFailure:unknown;for(const name of [...owned]){try{remove(name);}catch(error){if(!String(error).includes("No such object")&&!String(error).includes("No such container")){cleanupFailure??=error;console.error("GUIDED_RUNTIME_OWNED_CLEANUP_REFUSED",guidedFailureCode(error));}}}if(cleanupFailure&&!hadFailure)throw cleanupFailure;}
 },172,{productionLocale:true});
 await writeFile("artifacts/atlas-v2/guided-runtime-image-results.json",JSON.stringify({passed:true,commit,registrySignatureClaim:false,groups:["one actual source observer and advisory lock; full independent prefix schema and signed paired source backup","network-none peer without source credentials/roots restores PG18, rehearses exact migrations and starts ordinary production Next.js without data/file/session changes","bad approval/foreign client refuse, source matches rehearsal, final provided-connection frozen witness passes; killed observer resumes exact committed state without SQL replay","final signed installed-command frontend acceptance remains mandatory"]},null,2));console.log("PASS actual image guided source/offline rehearsal and committed-interruption primitives");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
