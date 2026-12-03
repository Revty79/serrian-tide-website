import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { emptyMap } from "../src/features/map-rendering/map-document";
import { paintMap, type MapDraft } from "../src/features/map-rendering/map-edit";
import { worldContentHash } from "../src/features/worlds/world-continuity-codec";

async function main(){
 await mkdir("artifacts/atlas-v2-major-pass-3",{recursive:true});
 const results:string[]=[];
 await withAtlasV2Database(async fixture=>{
  const before=(await fixture.pool.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id")).rows;
  await fixture.migrateCurrent();
  assert.deepEqual((await fixture.pool.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id limit 176")).rows,before);
  const actor="large-map-owned-owner";
  await fixture.pool.query('insert into "user"(id,name,email,email_verified)values($1,$1,$2,true)',[actor,"large-map@example.invalid"]);
  await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);
  const {createWorld}=await import("../src/features/worlds/world-service"),maps=await import("../src/features/worlds/pixel-map-service");
  const worldId=await createWorld(actor,{name:"Owned large-map qualification"});
  for(const[family,width,height]of [["building",1024,1024],["interior",1024,1024],["underground",4096,4096],["settlement",8192,8192],["regional",8192,8192],["continental",16384,16384],["world",32768,16384]] as const){
   const layer=randomUUID(),id=randomUUID(),document=emptyMap(layer,family,width,height);
   document.layers[0].background={artwork:"starter",frame:4};
   let draft:MapDraft={document,bodies:{}};
   // Real populated distant areas and connected dense local terrain, not an
   // empty giant dimension: all-world repeated ocean plus sparse land/details.
   for(const point of [{x:10,y:10},{x:width-40,y:height-40},{x:Math.floor(width/2),y:Math.floor(height/2)}])draft=await paintMap(draft,layer,"rectangle",[point,{x:point.x+20,y:point.y+20}],{artwork:"starter",frame:0});
   const created=await maps.changePixelMap(actor,worldId,{action:"create",requestId:randomUUID(),mapId:id,name:`Owned ${family}`,description:"Disposable populated window fixture",geographyId:null,protected:false,document:draft.document,bodies:draft.bodies});
   assert.equal(created.revision,1);
   const manifest=await maps.getPixelMap(actor,worldId,id,undefined,false,true);
   assert.equal(manifest.windowed,true);assert.deepEqual(manifest.bodies,{});assert.deepEqual(manifest.document,draft.document);
   assert.ok(Object.keys(manifest.overviews??{}).length>0);
   const window=await maps.getPixelMapWindow(actor,worldId,id,1,{x:Math.floor((width-40)/32),y:Math.floor((height-40)/32),across:1,down:1});
   assert.ok(Object.keys(window.bodies).length);for(const[hash,body]of Object.entries(window.bodies))assert.equal(worldContentHash(body),hash);
   const unchanged=new Set(Object.values(draft.document.chunks));
   const edit=await paintMap({...draft,bodies:window.bodies,baseChunks:draft.document.chunks},layer,"brush",[{x:width-39,y:height-39}],{artwork:"starter",frame:1});
   const bodies=Object.fromEntries(Object.entries(edit.bodies).filter(([hash])=>!unchanged.has(hash)));assert.equal(Object.keys(bodies).length,1);
   await maps.changePixelMap(actor,worldId,{action:"save",requestId:randomUUID(),mapId:id,revision:1,name:`Owned ${family}`,description:"Disposable populated window fixture",geographyId:null,protected:false,document:edit.document,bodies});
   const reopened=await maps.getPixelMap(actor,worldId,id,undefined,false,true);assert.deepEqual(reopened.document,edit.document);
   const ordinary=await maps.getPixelMap(actor,worldId,id,undefined,true,true);
   const publicWindow=await maps.getPixelMapWindow(actor,worldId,id,2,{x:Math.floor((width-40)/32),y:Math.floor((height-40)/32),across:1,down:1},true);
   for(const[key,hash]of Object.entries(publicWindow.chunks)){assert.equal(ordinary.document.chunks[key],hash);assert.deepEqual(publicWindow.bodies[hash].mechanics,{});assert.equal(worldContentHash(publicWindow.bodies[hash]),hash);}
   const historical=await maps.getPixelMap(actor,worldId,id,1,false,true);assert.deepEqual(historical.document,draft.document);
   await assert.rejects(maps.getPixelMapWindow(actor,worldId,id,1,{x:0,y:0,across:1,down:1},true));
   const duplicate=await maps.changePixelMap(actor,worldId,{action:"duplicate",requestId:randomUUID(),mapId:id,revision:2,name:`Copied ${family}`});
   assert.notEqual(duplicate.id,id);assert.deepEqual((await maps.getPixelMap(actor,worldId,duplicate.id,undefined,false,true)).document,edit.document);
   const recovered=await maps.changePixelMap(actor,worldId,{action:"create",requestId:randomUUID(),mapId:randomUUID(),from:{mapId:id,revision:1},name:`Recovered ${family}`,description:"Exact older-base copy with only its changed body",geographyId:null,protected:false,document:edit.document,bodies});
   assert.deepEqual((await maps.getPixelMap(actor,worldId,recovered.id,undefined,false,true)).document,edit.document);
   await assert.rejects(maps.changePixelMap(actor,worldId,{action:"create",requestId:randomUUID(),mapId:randomUUID(),from:{mapId:randomUUID(),revision:1},name:"Invalid copy",description:"",geographyId:null,protected:false,document:edit.document,bodies}),/source map revision/);
   results.push(`${family} ${width}x${height}: repeated full coverage, three populated regions, manifest-only opening, exact window, one-body save, reopen/history/ordinary projection and server-side duplication`);
  }
  const summaries=(await fixture.pool.query("select c.hash,c.body,o.visual_hash,o.summary from world_pixel_chunk c join world_pixel_chunk_overview o using(hash)")).rows;
  for(const row of summaries){assert.equal(row.visual_hash,worldContentHash({...row.body,mechanics:{}}));assert.ok(row.summary.coverage>=0&&row.summary.coverage<=1);}
  await assert.rejects(fixture.pool.query("update world_pixel_chunk_overview set summary='{}'"),/immutable/i);
  const privateLayer=randomUUID(),privateDocument=emptyMap(privateLayer),privateBody={version:1 as const,runs:[],mechanics:{"0":{notes:"OWNED PRIVATE-ONLY LOCATION"}}},privateHash=worldContentHash(privateBody);
  privateDocument.chunks[`${privateLayer}:0:0`]=privateHash;
  await maps.changePixelMap(actor,worldId,{action:"create",requestId:randomUUID(),mapId:randomUUID(),name:"Private-only cell fixture",description:"",geographyId:null,protected:false,document:privateDocument,bodies:{[privateHash]:privateBody}});
  const {db}=await import("../src/db"),{ordinaryPixelSource}=await import("../src/features/worlds/pixel-map-source");
  const ordinarySource=await db.transaction(tx=>ordinaryPixelSource(tx,privateDocument));assert.deepEqual(ordinarySource.chunks,{},"A private-only annotation cannot disclose its location through ordinary source manifests");
  const backgroundSource=await db.transaction(tx=>ordinaryPixelSource(tx,{...privateDocument,layers:[{...privateDocument.layers[0],background:{artwork:"starter",frame:4}}]}));assert.equal(Object.keys(backgroundSource.chunks).length,1,"A real visible erased background hole must survive projection");
  // Cross the legacy hydration boundary with real immutable bodies. Batches
  // remain below the unchanged save budget; private notes make distinct hashes
  // without manufacturing a huge logical grid or costly artwork workload.
  const bigId=randomUUID(),bigLayer=randomUUID(),big=emptyMap(bigLayer,"world",32768,16384);
  let revision=0,bodyBytes=0;
  for(let start=0;start<208;start+=32){
   const bodies:Record<string,import("../src/features/map-rendering/map-document").MapChunk>={};
   for(let index=start;index<Math.min(208,start+32);index++){
    const body={version:1 as const,runs:[[0,1024,{artwork:"starter",frame:0}]] as [number,number,{artwork:string;frame:number}][],mechanics:Object.fromEntries(Array.from({length:100},(_,n)=>[String(n),{notes:`Owned private window fixture ${index}/${n} `.padEnd(1700,".")}]))};
    const hash=worldContentHash(body);bodyBytes+=Buffer.byteLength(JSON.stringify(body));bodies[hash]=body;big.chunks[`${bigLayer}:${index}:0`]=hash;
   }
   const result=await maps.changePixelMap(actor,worldId,{action:revision?"save":"create",requestId:randomUUID(),mapId:bigId,...(revision?{revision}:{}),name:"Owned beyond hydration boundary",description:"Disposable private-note body fixture",geographyId:null,protected:false,document:big,bodies});revision=result.revision;
  }
  assert.ok(bodyBytes>32*1024*1024);
  await assert.rejects(maps.getPixelMap(actor,worldId,bigId),/32 MiB/);
  const bounded=await maps.getPixelMap(actor,worldId,bigId,undefined,false,true);assert.deepEqual(bounded.bodies,{});assert.equal(Object.keys(bounded.document.chunks).length,208);
  const boundedWindow=await maps.getPixelMapWindow(actor,worldId,bigId,revision,{x:200,y:0,across:4,down:1});assert.equal(Object.keys(boundedWindow.bodies).length,4);
  const publicManifest=await maps.getPixelMap(actor,worldId,bigId,undefined,true,true);assert.equal(new Set(Object.values(publicManifest.document.chunks)).size,1,"Private notes never enter ordinary manifest identities");
  results.push(`${bodyBytes} actual body bytes exceed legacy hydration: full read refuses, manifest and bounded windows work, ordinary hashes omit all private notes`);
  results.push("new immutable overview index matches browser/server canonical visual hashes and refuses mutation; every old migration ledger row is retained");
 },175);
 await writeFile("artifacts/atlas-v2-major-pass-3/large-database-results.json",JSON.stringify({passed:true,results},null,2));console.log(JSON.stringify({passed:true,results},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
