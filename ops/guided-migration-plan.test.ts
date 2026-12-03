import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import test from "node:test";
import {migrationPlan,historicalMigrationBytes,type JournalEntry,type LedgerEntry,type ReviewedMigration} from "./guided-migration-plan";
const journal:JournalEntry[]=JSON.parse(readFileSync("drizzle/meta/_journal.json","utf8")).entries;
const reviewed:ReviewedMigration[]=JSON.parse(readFileSync("ops/guided-database-plan.json","utf8")).migrations;
const files=new Map(journal.map(e=>[e.tag,readFileSync(`drizzle/${e.tag}.sql`)])),sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
const ledger:LedgerEntry[]=journal.map(e=>({created_at:String(e.when),hash:sha(files.get(e.tag)!)}));
test("historical schema rehearsal gets the exact accepted SQL bytes, including the sole reviewed mixed 0172 representation",()=>{
 for(const e of journal){const raw=files.get(e.tag)!;assert.deepEqual(historicalMigrationBytes(raw,e.tag,sha(raw)),raw);}
 const tag="0172_world_continuity_unit_updates",lf=Buffer.from(files.get(tag)!.toString("utf8").replaceAll("\r\n","\n")),mixed=Buffer.concat([lf.subarray(0,-1),Buffer.from("\r\n")]);assert.equal(sha(mixed),"704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0");assert.deepEqual(historicalMigrationBytes(lf,tag,sha(mixed)),mixed);assert.throws(()=>historicalMigrationBytes(lf,tag,"0".repeat(64)),/UNKNOWN_HISTORICAL_CHECKSUM/);
});
test("exact accepted 168 through 173 prefixes and every additive successor have pinned reviewed plans",()=>{for(let n=168;n<journal.length;n++){const p=migrationPlan(journal,files,ledger.slice(0,n),reviewed);assert.equal(p.kind,"reviewed-prefix");assert.equal(p.from,n);assert.equal(p.steps.length,journal.length-n);assert.equal(p.steps[0].idx,n);assert.equal(migrationPlan(journal,files,ledger.slice(0,n),reviewed).planHash,p.planHash);}assert.equal(migrationPlan(journal,files,ledger,reviewed).kind,"current");});
test("reviewed 0172 mixed checksum remains an exact prefix, never a general alias",()=>{const mixed=structuredClone(ledger.slice(0,173));mixed[172].hash="704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0";assert.equal(migrationPlan(journal,files,mixed,reviewed).from,173);mixed[171].hash=mixed[172].hash;assert.throws(()=>migrationPlan(journal,files,mixed,reviewed),/DIVERGENT_LEDGER/);});
test("the exact distinct historical DEV artwork draft has one explicit forward repair, never an inferred SQL alias",()=>{
 const tag="0174_artwork_library",draft=readFileSync("ops/historical-migrations/0174_artwork_library.initial-dev.sql"),hash="06cc5fdde9e7dc842464376fa55b8fd9f9dfe794c2ee6331da0a7aefe39a6d7a";
 assert.equal(sha(draft),hash);assert.notDeepEqual(draft,files.get(tag));assert.deepEqual(historicalMigrationBytes(files.get(tag)!,tag,hash),draft);
 const old=structuredClone(ledger.slice(0,175));old[174].hash=hash;const plan=migrationPlan(journal,files,old,reviewed);assert.equal(plan.from,175);assert.equal(plan.to,journal.length);assert.deepEqual(plan.steps.map(e=>e.tag),journal.slice(175).map(e=>e.tag));assert.equal(plan.steps[0].tag,"0175_artwork_draft_forward_repair");
 const changed=new Map(files);changed.set(tag,Buffer.concat([files.get(tag)!,Buffer.from("-- different SQL\n")]));assert.throws(()=>migrationPlan(journal,changed,old,reviewed),/DIVERGENT_LEDGER/);
 old[174].hash="0".repeat(64);assert.throws(()=>migrationPlan(journal,files,old,reviewed),/DIVERGENT_LEDGER/);
});
test("ahead, divergent, missing/duplicate/out-of-order, changed SQL and unknown future plans refuse",()=>{
 assert.throws(()=>migrationPlan(journal,files,[...ledger,ledger.at(-1)!],reviewed),/DATABASE_AHEAD/);
 for(const mutate of [(l:LedgerEntry[])=>l[40].hash="0".repeat(64),(l:LedgerEntry[])=>l.splice(90,1),(l:LedgerEntry[])=>l[40].created_at="1",(l:LedgerEntry[])=>l[40]=l[41]]){const copy=structuredClone(ledger.slice(0,173));mutate(copy);assert.throws(()=>migrationPlan(journal,files,copy,reviewed),/DIVERGENT_LEDGER/);}
 assert.throws(()=>migrationPlan(journal,files,ledger.slice(0,167),reviewed),/UNSUPPORTED_OLDER_PREFIX/);
 const changed=new Map(files),last=journal.at(-1)!;changed.set(last.tag,Buffer.concat([changed.get(last.tag)!,Buffer.from("\n-- different SQL bytes\n")]));assert.throws(()=>migrationPlan(journal,changed,ledger.slice(0,173),reviewed),/UNREVIEWED_MIGRATION/);
 assert.throws(()=>migrationPlan(journal,files,ledger.slice(0,173),[]),/UNREVIEWED_MIGRATION/);
 assert.throws(()=>migrationPlan([...journal,{idx:journal.length,tag:"0177_unreviewed",when:last.when+1}],new Map([...files,["0177_unreviewed",Buffer.from("select 1;\n")]]),ledger,reviewed),/UNREVIEWED_MIGRATION/);
});
