import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {migrationHashes} from "../scripts/environment/migration-hashes";
import {bootstrapReleaseSupported} from "./bootstrap-release-schema";
import {bootstrapLedgerLengthSupported} from "./bootstrap-probe.mjs";

test("the actual old-image probe and reviewed release classifier agree for every journal prefix and the unknown successor",async()=>{
 const journal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8"));
 for(let length=0;length<=journal.entries.length+1;length++){
  const entries=length<=journal.entries.length?journal.entries.slice(0,length):[...journal.entries,{tag:"unreviewed_successor"}];
  assert.equal(bootstrapLedgerLengthSupported(length),bootstrapReleaseSupported({entries}),`Actual probe drift at ledger ${length}`);
 }
});

test("bootstrap recovery recognizes the actual shared-erosion release and preserves explicit older and unknown-schema gates",async()=>{
 const current=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")),journal={...current,entries:current.entries.slice(0,167)};assert.equal(journal.entries.length,167);assert.equal(journal.entries[166].tag,"0166_atlas_shared_erosion");assert(bootstrapReleaseSupported(journal));
 for(const count of [162,163,164,165,166])assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,count)}));
 assert.equal(bootstrapReleaseSupported({entries:journal.entries.slice(0,161)}),false);
 const altered=structuredClone(journal);altered.entries[166].tag="0166_unknown";assert.equal(bootstrapReleaseSupported(altered),false);
 const oldAltered={entries:structuredClone(journal.entries.slice(0,166))};oldAltered.entries[165].tag="0165_unknown";assert.equal(bootstrapReleaseSupported(oldAltered),false);
 assert.equal(bootstrapReleaseSupported({entries:[...journal.entries,{tag:"0167_unknown"}]}),false);
});

test("bootstrap recovery recognizes the exact168-entry source-capacity release and refuses unknown current or later schemas",async()=>{
 const current=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")),journal={...current,entries:current.entries.slice(0,168)};assert.equal(journal.entries.length,168);assert.equal(journal.entries[167].tag,"0167_atlas_source_capacity");assert(bootstrapReleaseSupported(journal));
 const altered=structuredClone(journal);altered.entries[167].tag="0167_unknown";assert.equal(bootstrapReleaseSupported(altered),false);
 assert.equal(bootstrapReleaseSupported({entries:[...journal.entries,{tag:"0168_unknown"}]}),false);
});

test("bootstrap recovery recognizes only the reviewed Atlas V2 173-entry release and still refuses changed or future identities",async()=>{
 const current=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")),journal={...current,entries:current.entries.slice(0,173)};assert.equal(journal.entries.length,173);assert.equal(journal.entries[172].tag,"0172_world_continuity_unit_updates");assert(bootstrapReleaseSupported(journal));
 const altered=structuredClone(journal);altered.entries[172].tag="0172_unknown";assert.equal(bootstrapReleaseSupported(altered),false);
 assert.equal(bootstrapReleaseSupported({entries:journal.entries.slice(0,172)}),false);
 assert.equal(bootstrapReleaseSupported({entries:[...journal.entries,{tag:"0173_unknown"}]}),false);
});

test("bootstrap recovery accepts the exact reviewed 198-entry game rulings schema with the reviewed 174-entry prefix and refuses unknown successors",async()=>{
 const journal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8"));assert.equal(journal.entries.length,198);assert.equal(journal.entries[173].tag,"0173_world_pixel_maps");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,174)}));assert.equal(journal.entries[174].tag,"0174_artwork_library");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,175)}));assert.equal(journal.entries[175].tag,"0175_artwork_draft_forward_repair");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,176)}));assert.equal(journal.entries[176].tag,"0176_large_map_windows");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,177)}));assert.equal(journal.entries[177].tag,"0177_map_geographic_construction");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,178)}));assert.equal(journal.entries[178].tag,"0178_map_settlement_structures");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,179)}));assert.equal(journal.entries[179].tag,"0179_connected_maps_and_construction");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,180)}));assert.equal(journal.entries[180].tag,"0180_map_floor_plans");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,181)}));assert.equal(journal.entries[181].tag,"0181_map_levels");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,182)}));assert.equal(journal.entries[182].tag,"0182_map_transitions");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,183)}));assert.equal(journal.entries[183].tag,"0183_celestial_map_families");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,184)}));assert.equal(journal.entries[184].tag,"0184_pixel_map_appearances");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,185)}));assert.equal(journal.entries[185].tag,"0185_artwork_source_export_sharing");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,186)}));assert.equal(journal.entries[186].tag,"0186_atlas_joined_fence_artwork");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,187)}));assert.equal(journal.entries[187].tag,"0187_atlas_household_fixtures");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,188)}));assert.equal(journal.entries[188].tag,"0188_sprite_appearances");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,189)}));assert.equal(journal.entries[189].tag,"0189_sprite_collection_integrity");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,190)}));assert.equal(journal.entries[190].tag,"0190_equipment_sprite_appearances");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,191)}));assert.equal(journal.entries[191].tag,"0191_directional_sprite_artwork");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,192)}));assert.equal(journal.entries[192].tag,"0192_tabletop_preparation");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,193)}));assert.equal(journal.entries[193].tag,"0193_tabletop_live_decisions");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,194)}));assert.equal(journal.entries[194].tag,"0194_tabletop_map_state");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,195)}));assert.equal(journal.entries[195].tag,"0195_campaign_creatures");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,196)}));assert.equal(journal.entries[196].tag,"0196_private_adventures");assert(bootstrapReleaseSupported({entries:journal.entries.slice(0,197)}));assert.equal(journal.entries[197].tag,"0197_game_rulings");assert(bootstrapReleaseSupported(journal));
 const badRuling=structuredClone(journal);badRuling.entries[197].tag="0197_unknown";assert.equal(bootstrapReleaseSupported(badRuling),false);
 const badAdventure={entries:structuredClone(journal.entries.slice(0,197))};badAdventure.entries[196].tag="0196_unknown";assert.equal(bootstrapReleaseSupported(badAdventure),false);
 const badCreatures=structuredClone(journal);badCreatures.entries[195].tag="0195_unknown";assert.equal(bootstrapReleaseSupported(badCreatures),false);
 const badMap=structuredClone(journal);badMap.entries[194].tag="0194_unknown";assert.equal(bootstrapReleaseSupported(badMap),false);
 const badLive=structuredClone(journal);badLive.entries[193].tag="0193_unknown";assert.equal(bootstrapReleaseSupported(badLive),false);
 const badTable=structuredClone(journal);badTable.entries[192].tag="0192_unknown";assert.equal(bootstrapReleaseSupported(badTable),false);
 const unknown=structuredClone(journal);unknown.entries[189].tag="0189_unknown";assert.equal(bootstrapReleaseSupported(unknown),false);
 const oldUnknown=structuredClone(journal);oldUnknown.entries[186].tag="0186_unknown";assert.equal(bootstrapReleaseSupported({entries:oldUnknown.entries.slice(0,187)}),false);
 const altered=structuredClone(journal);altered.entries[173].tag="0173_unknown";assert.equal(bootstrapReleaseSupported(altered),false);
 assert.equal(bootstrapReleaseSupported({entries:[...journal.entries,{tag:"0174_unknown"}]}),false);
});

test("exact LF and Windows CRLF migration bytes are recognized without accepting SQL edits",async()=>{
 const sql=await readFile("drizzle/0161_atlas_expanded_numerical_terrain.sql"),lf=sql.toString().replaceAll("\r\n","\n"),crlf=lf.replaceAll("\n","\r\n"),hash=(s:string)=>createHash("sha256").update(s).digest("hex");
 assert.deepEqual(new Set(migrationHashes(Buffer.from(lf))),new Set([hash(lf),hash(crlf)]));
 assert.deepEqual(new Set(migrationHashes(Buffer.from(crlf))),new Set([hash(lf),hash(crlf)]));
 assert(!migrationHashes(sql).includes(hash(lf.replace("2048","4096"))));
 assert(!migrationHashes(sql).includes(hash(lf+"\n-- unreviewed alteration\n")));
});

test("bootstrap recovery reaches its explicit input guard without an implicit application database",()=>{
 const env={...process.env};delete env.DATABASE_URL;
 const result=spawnSync(process.execPath,["--conditions=react-server","--import","tsx","ops/bootstrap-recovery.ts"],{env,input:"{}",encoding:"utf8",timeout:30000,windowsHide:true});
 assert.equal(result.status,1);
 assert.equal(result.stdout,"");
 assert.equal(result.stderr.trim(),"HOST_PROBE_FAILED: BOOTSTRAP_RECOVERY_PATH");
});

test("0172 accepts only its exact reviewed historical mixed representation",async()=>{
 const tag="0172_world_continuity_unit_updates",lf=(await readFile(`drizzle/${tag}.sql`,"utf8")).replaceAll("\r\n","\n"),hash=(text:string)=>createHash("sha256").update(text).digest("hex"),mixed=lf.slice(0,-1)+"\r\n",alias="704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0";
 assert.equal(hash(lf),"56b78b1389735f0fb07633b6d048266537898a6a2421e17103ae15bc37c2043c");assert.equal(hash(mixed),alias);
 assert(migrationHashes(Buffer.from(lf),tag).includes(alias));assert(migrationHashes(Buffer.from(lf.replaceAll("\n","\r\n")),tag).includes(alias));
 assert(!migrationHashes(Buffer.from(lf),"0171_continuity_entrance_places").includes(alias));assert(!migrationHashes(Buffer.from(lf.replace("BEFORE INSERT","AFTER INSERT")),tag).includes(alias));
 assert(!migrationHashes(Buffer.from(lf),tag).includes(hash(lf.replace("\n","\r\n"))));assert(!migrationHashes(Buffer.from(lf),tag).includes("0".repeat(64)));
});

test("all future migration paths use deterministic LF without changing historical attributes",async()=>{
 for(const name of ["0173_future","0179_future","0180_future","0199_future","0200_future","0999_future","1000_future","9999_future"]){const result=spawnSync("git",["check-attr","eol","--",`drizzle/${name}.sql`],{encoding:"utf8",windowsHide:true});assert.equal(result.status,0);assert(result.stdout.trim().endsWith(": lf"));}
 const old=spawnSync("git",["check-attr","eol","--","drizzle/0172_world_continuity_unit_updates.sql"],{encoding:"utf8",windowsHide:true});assert(old.stdout.trim().endsWith(": unspecified"));
 const journal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8"));for(const entry of journal.entries.filter((e:{idx:number})=>e.idx>=173)){const bytes=await readFile(`drizzle/${entry.tag}.sql`);assert(!bytes.includes(13),"New migration SQL must contain LF only");assert.equal(bytes.at(-1),10,"New migration SQL requires a final LF");}
});
