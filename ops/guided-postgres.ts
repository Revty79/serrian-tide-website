/** Independently owned PG18 for prefix construction and migration rehearsal.
 * No supplied live database connection is ever started, stopped or restored. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomBytes,randomUUID} from "node:crypto";
import {readFile,writeFile,lstat} from "node:fs/promises";
import {createServer} from "node:net";
import path from "node:path";
import pg from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import {migrate} from "drizzle-orm/node-postgres/migrator";
import {privatePermissions,createPrivateDirectory} from "../scripts/environment/private-files";
import type {EnvironmentProfile,DatabaseState} from "../scripts/environment/model";
import {historicalMigrationBytes,type JournalEntry,type LedgerEntry} from "./guided-migration-plan";

const namePattern=/^[a-z][a-z0-9_]{2,60}$/;
export type GuidedCluster={root:string;port:number;pgBin:string;url:(database:string)=>string;createDatabase:(name:string)=>Promise<void>};
/** Use the same provisioning choices as the existing paired restore, against
 * a new empty database in this positively owned cluster. No source URL/data. */
export async function verifyGuidedLocale(cluster:GuidedCluster,locale:DatabaseState["locale"]){
 const name="serrian_guided_locale_"+randomUUID().replaceAll("-",""),literal=(value:string)=>"E'"+value.replaceAll("\\","\\\\").replaceAll("'","''")+"'",provider=locale.provider==="c"?"libc":locale.provider==="i"?"icu":"builtin";
 const selection=locale.provider==="c"?`lc_collate ${literal(locale.collate)} lc_ctype ${literal(locale.ctype)}`:locale.provider==="i"?`icu_locale ${literal(locale.locale!)}`:`builtin_locale ${literal(locale.locale!)}`;
 const admin=new pg.Pool({connectionString:cluster.url("postgres"),max:1});
 try{assert.equal(path.resolve((await admin.query("select current_setting('data_directory') directory")).rows[0].directory),path.join(cluster.root,"data"),"OWNED_LOCALE_PROBE_REQUIRED");await admin.query(`create database "${name}" with template template0 encoding 'UTF8' locale_provider ${provider} ${selection}`);}finally{await admin.end();}
 const pool=new pg.Pool({connectionString:cluster.url(name),max:1});
 try{const actual=(await pool.query("select datlocprovider provider,datcollate collate,datctype ctype,datlocale locale,datcollversion version from pg_database where datname=current_database()")).rows[0];assert.deepEqual(actual,locale,"SOURCE_LOCALE_REQUIRES_MATCHING_RUNTIME");return {verified:true,locale:actual};}finally{await pool.end();}
}
export async function withGuidedPostgres<T>(operation:string,run:(cluster:GuidedCluster)=>Promise<T>,options:{locale?:DatabaseState["locale"]}={}):Promise<T>{
 assert.ok(path.isAbsolute(operation));const info=await lstat(operation);assert.ok(info.isDirectory()&&!info.isSymbolicLink());await privatePermissions(operation);
 const marker=JSON.parse(await readFile(path.join(operation,"guided-operation.json"),"utf8"));assert.equal(marker.kind,"serrian-guided-operation");assert.equal(marker.version,1);assert.match(marker.id,/^[a-f0-9-]{36}$/);
 const root=path.join(operation,"postgres-"+randomUUID());await createPrivateDirectory(root);const data=path.join(root,"data"),passwordFile=path.join(root,"postgres.password"),password=randomBytes(32).toString("hex");await writeFile(passwordFile,password,{flag:"wx",mode:0o600});
 const postgresEnv={...process.env};
 if(options.locale?.provider==="c"){
  const names=[...new Set([options.locale.collate,options.locale.ctype])].filter(name=>!["C","POSIX","C.UTF-8","C.utf8"].includes(name));
  if(names.length){assert.equal(process.platform,"linux","A source locale requires a matching reviewed Linux runtime");const localeRoot=path.join(root,"locales");await createPrivateDirectory(localeRoot);
   for(const name of names){const match=/^([a-z]{2,3}_[A-Z]{2})\.(?:UTF-?8|utf-?8)(@[a-z]+)?$/.exec(name);assert.ok(match,"UNSUPPORTED_SOURCE_LIBC_LOCALE");execFileSync("localedef",["--no-archive","--inputfile",match[1]+(match[2]??""),"--charmap","UTF-8",path.join(localeRoot,name)],{stdio:"pipe",windowsHide:true});}
   postgresEnv.LOCPATH=localeRoot;
  }
 }
 const listener=createServer();await new Promise<void>((resolve,reject)=>{listener.once("error",reject);listener.listen(0,"127.0.0.1",resolve);});const address=listener.address();assert.ok(address&&typeof address==="object");const port=address.port;await new Promise<void>(resolve=>listener.close(()=>resolve()));assert.ok(![3000,3001,3003,5432,5433].includes(port));
 const pgBin=process.env.SERRIAN_TEST_POSTGRES_BIN??(process.platform==="win32"?"C:/Program Files/PostgreSQL/18/bin":"/usr/lib/postgresql/18/bin"),exe=(name:string)=>path.join(pgBin,name+(process.platform==="win32"?".exe":""));
 const url=(database:string)=>{assert.match(database,namePattern);return `postgresql://postgres:${password}@127.0.0.1:${port}/${database}`;};let started=false,failed=false;
 try{
  assert.match(execFileSync(exe("initdb"),["--version"],{encoding:"utf8",windowsHide:true}),/\b18\./);
  execFileSync(exe("initdb"),["-D",data,"-U","postgres","--auth-local=scram-sha-256","--auth-host=scram-sha-256","--pwfile",passwordFile,"--encoding=UTF8","--locale=C"],{stdio:"pipe",env:postgresEnv,windowsHide:true});
  // No standard owner service port or default Unix socket directory is used.
  const sockets=process.platform==="win32"?"":' -k ""';execFileSync(exe("pg_ctl"),["-D",data,"-l",path.join(root,"postgres.log"),"-o",`-h 127.0.0.1 -p ${port}${sockets}`,"-w","start"],{stdio:"ignore",env:postgresEnv,windowsHide:true});started=true;
  const createDatabase=async(name:string)=>{assert.match(name,namePattern);const admin=new pg.Pool({connectionString:url("postgres"),max:1});try{await admin.query(`create database "${name}" with template template0 encoding 'UTF8' lc_collate 'C' lc_ctype 'C'`);}finally{await admin.end();}};
  return await run({root,port,pgBin,url,createDatabase});
 }catch(error){failed=true;throw error;}finally{
  const text=await readFile(path.join(data,"postmaster.pid"),"utf8").catch((error:NodeJS.ErrnoException)=>{if(error.code==="ENOENT")return null;throw error;});
  if(text){const pid=text.trimEnd().split(/\r?\n/);assert.equal(path.resolve(pid[1]),path.resolve(data));assert.equal(Number(pid[3]),port);execFileSync(exe("pg_ctl"),["-D",data,"-m","fast","-w","stop"],{stdio:"pipe",windowsHide:true});}
  else if(started&&!failed)throw Error("The owned rehearsal PostgreSQL exited unexpectedly; no source service was touched.");
 }
}
export async function expectedPrefix(cluster:GuidedCluster,name:string,journal:readonly JournalEntry[],files:ReadonlyMap<string,Buffer>,ledger:readonly LedgerEntry[]){
 assert.ok(ledger.length>0&&ledger.length<=journal.length);await cluster.createDatabase(name);
 const folder=path.join(cluster.root,"migrations-"+name);await createPrivateDirectory(folder);await createPrivateDirectory(path.join(folder,"meta"));
 const entries=journal.slice(0,ledger.length);await writeFile(path.join(folder,"meta","_journal.json"),JSON.stringify({version:"7",dialect:"postgresql",entries}),{flag:"wx",mode:0o600});
 for(const [n,entry]of entries.entries()){assert.equal(entry.idx,n);assert.equal(String(entry.when),ledger[n].created_at);const raw=files.get(entry.tag);assert.ok(raw);await writeFile(path.join(folder,entry.tag+".sql"),historicalMigrationBytes(raw,entry.tag,ledger[n].hash),{flag:"wx",mode:0o600});}
 const pool=new pg.Pool({connectionString:cluster.url(name),max:1});try{await migrate(drizzle(pool),{migrationsFolder:folder});return await guidedState(pool,cluster,name);}finally{await pool.end();}
}
export async function guidedState(pool:pg.Pool,cluster:GuidedCluster,name:string){
 const {databaseState}=await import("../scripts/environment/database");
 const profile:EnvironmentProfile={version:1,environmentId:"guided-owned-schema",purpose:"source",database:{urlEnv:"SERRIAN_INFRA_GUIDED_UNUSED",expectedName:name,expectedRole:"postgres",expectedHost:"127.0.0.1",expectedPort:cluster.port},roots:{terrain:path.join(cluster.root,"terrain"),artwork:path.join(cluster.root,"artwork"),raster:path.join(cluster.root,"raster")},application:{directory:process.cwd(),origin:"http://127.0.0.1:1",trustFile:path.join(cluster.root,"not-used"),hosting:"local"},reserveBytes:0};
 const client=await pool.connect();try{await client.query("begin isolation level repeatable read read only");const state=await databaseState(client,profile);await client.query("commit");return state;}finally{await client.query("rollback").catch(()=>{});client.release();}
}
