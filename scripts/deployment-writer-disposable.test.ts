/** Real PostgreSQL 18 client visibility and strict observer exclusion. Owned
 * random loopback cluster only; never reads an owner environment file. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import pg from "pg";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
async function main(){const evidence={cycles:40,selfExcluded:0,otherClientRefusals:0,closingBackendObservations:0,restrictedMetadataRefused:false,queryTextAndCredentialLabelsExcluded:true};await withAtlasV2Database(async({pool,databaseUrl})=>{
 const {noOtherClients}=await import("./environment/database");
 const observer=await pool.connect();try{await observer.query("begin isolation level repeatable read read only");const self=(await observer.query("select pg_backend_pid() pid")).rows[0].pid;await noOtherClients(observer);evidence.selfExcluded++;
  for(let n=0;n<evidence.cycles;n++){
   // Matching an operator application name grants no exception. Only the
   // observer's actual backend PID is excluded by the database predicate.
   const other=new pg.Client({connectionString:databaseUrl,application_name:n%2?"serrian-website-check":"postgresql://synthetic-credential-label-must-not-leak"});await other.connect();await other.query("begin read only");const pid=(await other.query("select pg_backend_pid() pid,'synthetic-query-secret-must-not-leak' witness")).rows[0].pid;assert.notEqual(pid,self);
   await assert.rejects(noOtherClients(observer),error=>{const e=error as Error&{code?:string;writerClients?:{pid:number}[]};assert.equal(e.code,"WRITERS_ACTIVE");assert.ok(e.writerClients?.some(c=>c.pid===pid));const text=JSON.stringify(e);assert.ok(!text.includes("synthetic-credential-label")&&!text.includes("synthetic-query-secret"));return true;});evidence.otherClientRefusals++;
   await other.end();const deadline=Date.now()+3000;for(;;){try{await noOtherClients(observer);break;}catch(error){assert.equal((error as{code?:string}).code,"WRITERS_ACTIVE");evidence.closingBackendObservations++;assert.ok(Date.now()<deadline,"A closed test backend did not disappear");await new Promise(r=>setTimeout(r,5));}}
   evidence.selfExcluded++;
  }
  await observer.query("commit");
  await observer.query("create role serrian_owned_visibility_fixture login");
  const restrictedUrl=new URL(databaseUrl);restrictedUrl.username="serrian_owned_visibility_fixture";
  const restrictedPool=new pg.Pool({connectionString:restrictedUrl.toString(),max:1}),restricted=await restrictedPool.connect();try{await restricted.query("begin read only");await assert.rejects(noOtherClients(restricted),error=>{const e=error as{code?:string;writerClients?:{pid:number;state:string|null}[]};assert.equal(e.code,"WRITERS_ACTIVE");assert.ok(e.writerClients?.some(c=>c.pid===self&&c.state===null));return true;});evidence.restrictedMetadataRefused=true;await restricted.query("rollback");}finally{restricted.release();await restrictedPool.end();}
 }finally{await observer.query("rollback").catch(()=>{});observer.release();}
 },172);await writeFile("artifacts/atlas-v2/production-writer-regression.json",JSON.stringify({passed:true,evidence},null,2));console.log(JSON.stringify({passed:true,evidence},null,2));}
main().catch(error=>{console.error(error);process.exitCode=1;});
