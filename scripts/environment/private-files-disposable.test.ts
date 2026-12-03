import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,writeFile,readFile,link,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import test from "node:test";
import {copyFiles,createPrivateDirectory,inventoryFiles} from "./private-files";
import {ROOT_KINDS} from "./model";

test("complete private catalogs and independent copies preserve deterministic bytes and split hardlinks; changed content never reuses an old hash",async()=>{
 const root=await mkdtemp(path.join(tmpdir(),"serrian-private-file-io-"));
 async function roots(name:string){const parent=path.join(root,name);await createPrivateDirectory(parent);const value={terrain:path.join(parent,"terrain"),artwork:path.join(parent,"artwork"),raster:path.join(parent,"raster")};for(const kind of ROOT_KINDS)await createPrivateDirectory(value[kind]);return value;}
 const source=await roots("source"),destination=await roots("independent-copy"),refused=await roots("refused-copy"),content=Buffer.alloc(32768,0x6d),sha=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex"),original=path.join(source.terrain,"z-original.bin");
 await writeFile(original,content,{mode:0o600});for(let n=0;n<514;n++)await link(original,path.join(source.terrain,`a-link-${String(n).padStart(4,"0")}.bin`));
 for(const kind of ROOT_KINDS)for(let n=0;n<64;n++)await writeFile(path.join(source[kind],`file-${String(n).padStart(4,"0")}.bin`),Buffer.alloc(32768,n),{mode:0o600});
 const first=await inventoryFiles(source);assert.equal(first.length,707);assert.deepEqual(await inventoryFiles(source),first);
 const aliases=first.filter(file=>file.root==="terrain"&&file.key.startsWith("a-link-"));assert.equal(aliases[0].sha256,sha(content));assert.equal(aliases[0].linkTo,undefined);assert.equal(aliases[511].linkTo,"terrain/a-link-0000.bin");assert.equal(aliases[512].linkTo,undefined);assert.equal(aliases[513].linkTo,"terrain/a-link-0512.bin");assert.ok(first.every(file=>/^[a-f0-9]{64}$/.test(file.sha256)));
 await copyFiles(first,source,destination);assert.deepEqual(await inventoryFiles(destination),first);assert.deepEqual(await readFile(path.join(destination.terrain,"z-original.bin")),content);const before=await stat(original,{bigint:true}),copied=await stat(path.join(destination.terrain,"a-link-0000.bin"),{bigint:true});assert.notEqual(`${before.dev}:${before.ino}`,`${copied.dev}:${copied.ino}`);
 await writeFile(original,"changed owner-independent fixture bytes");const changed=await inventoryFiles(source);assert.notEqual(changed.find(file=>file.root==="terrain"&&file.key==="z-original.bin")!.sha256,sha(content));assert.deepEqual(await inventoryFiles(destination),first);
 await assert.rejects(copyFiles(first,source,refused),/mismatch|match|integrity|hash|changed|differ/i);
 assert.deepEqual(await inventoryFiles(destination),first);
 console.log("PASS exact bounded private-file catalog/copy, 512-link grouping, independent recovery bytes and fresh corruption refusal");
});
