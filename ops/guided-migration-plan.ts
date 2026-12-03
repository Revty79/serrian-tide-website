/** Pure reviewed-prefix classification. This never connects, executes SQL,
 * changes a ledger or authorizes a live migration by itself. */
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {migrationHashes} from "../scripts/environment/migration-hashes";

export type JournalEntry={idx:number;tag:string;when:number};
export type LedgerEntry={hash:string;created_at:string};
export type ReviewedMigration={idx:number;tag:string;when:number;sha256:string};
const sha=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");
function refuse(code:string):never{throw Error(`GUIDED_MIGRATION_REFUSED: ${code}`);}
/** Construct the exact already accepted historical representation for an
 * independent prefix-schema builder. Never normalize actual function bodies
 * or infer arbitrary mixed-ending aliases to make a schema compare pass. */
export function historicalMigrationBytes(raw:Buffer,tag:string,hash:string){
 if(!migrationHashes(raw,tag).includes(hash))refuse("UNKNOWN_HISTORICAL_CHECKSUM");
 const lf=Buffer.from(raw.toString("utf8").replaceAll("\r\n","\n")),candidates=[raw,lf,Buffer.from(lf.toString("utf8").replaceAll("\n","\r\n"))];
 if(tag==="0172_world_continuity_unit_updates"&&sha(lf)==="56b78b1389735f0fb07633b6d048266537898a6a2421e17103ae15bc37c2043c"&&lf.at(-1)===10)candidates.push(Buffer.concat([lf.subarray(0,-1),Buffer.from("\r\n")]));
 if(tag==="0174_artwork_library"&&sha(lf)==="8becf58319ed2d04cc4935ce77dbdab2185eb543824b420d4e48a65ba18cecc5"&&hash==="06cc5fdde9e7dc842464376fa55b8fd9f9dfe794c2ee6331da0a7aefe39a6d7a"){
  const draft=readFileSync("ops/historical-migrations/0174_artwork_library.initial-dev.sql");if(sha(draft)!==hash)refuse("REVIEWED_DRAFT_BYTES_CHANGED");candidates.push(draft);
 }
 const exact=candidates.find(bytes=>sha(bytes)===hash);if(!exact)refuse("UNREVIEWED_HISTORICAL_REPRESENTATION");return exact;
}
export function migrationPlan(journal:readonly JournalEntry[],sqlFiles:ReadonlyMap<string,Buffer>,observed:readonly LedgerEntry[],reviewed:readonly ReviewedMigration[]){
 if(!journal.length||journal.length>10000||journal.some((e,i)=>e.idx!==i||!/^\d{4}_[A-Za-z0-9_]+$/.test(e.tag)||!Number.isSafeInteger(e.when)||e.when<1||i>0&&e.when<=journal[i-1].when))refuse("INVALID_RELEASE_JOURNAL");
 if(observed.length>journal.length)refuse("DATABASE_AHEAD");
 for(const [i,row]of observed.entries()){
  const raw=sqlFiles.get(journal[i].tag);if(!raw)refuse("MISSING_IMMUTABLE_SQL");
  if(String(journal[i].when)!==row.created_at||!migrationHashes(raw,journal[i].tag).includes(row.hash))refuse("DIVERGENT_LEDGER");
  historicalMigrationBytes(raw,journal[i].tag,row.hash);
 }
 const baseline=observed.length;
 if(baseline===journal.length)return {version:1 as const,kind:"current" as const,from:baseline,to:journal.length,steps:[],planHash:sha(Buffer.from(JSON.stringify({baseline,ledger:observed})))};
 // Only the separately reviewed Atlas range is executable. Fresh initialization
 // and an unknown future migration use their own reviewed workflow.
 if(baseline<168)refuse("UNSUPPORTED_OLDER_PREFIX");
 const steps=journal.slice(baseline).map(entry=>{
  const approval=reviewed.find(r=>r.idx===entry.idx),raw=sqlFiles.get(entry.tag);if(!raw)refuse("MISSING_IMMUTABLE_SQL");
  const hash=sha(raw),canonical=sha(Buffer.from(raw.toString("utf8").replaceAll("\r\n","\n")));
  if(!approval||approval.tag!==entry.tag||approval.when!==entry.when||approval.sha256!==canonical)refuse("UNREVIEWED_MIGRATION");
  if(entry.idx>=173&&(raw.includes(13)||!raw.length||raw.at(-1)!==10))refuse("NONDETERMINISTIC_NEW_LINE_ENDINGS");
  return {idx:entry.idx,tag:entry.tag,created_at:String(entry.when),sha256:hash,canonicalSha256:canonical};
 });
 return {version:1 as const,kind:"reviewed-prefix" as const,from:baseline,to:journal.length,steps,planHash:sha(Buffer.from(JSON.stringify({baseline,ledger:observed,steps})))};
}
