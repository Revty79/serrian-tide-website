import {expandLargeWorld} from "./atlas-v2-native-map-actions";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import type { Page, Request } from "playwright-core";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";

const families=[["building",1024,1024],["underground",4096,4096],["settlement",8192,8192],["regional",8192,8192],["continental",16384,16384],["world",32768,16384]] as const;
async function ready(page:Page){await page.waitForFunction(()=>document.querySelector('[aria-label^="Map canvas:"]')?.getAttribute("aria-busy")==="false"&&!Array.from(document.querySelectorAll('[role="status"]')).some(el=>el.textContent==="Working…"));await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));}
async function main(){
 await mkdir("artifacts/atlas-v2-major-pass-3",{recursive:true});
 const measurements:Record<string,unknown>[]=[];
 await withAtlasV2Database(async fixture=>{
  await fixture.migrateCurrent();const actor="large-browser-owner",username="largefixture",password="Owned-Large-Map-Browser-Only!";
  await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[actor,"large-browser@example.invalid",username]);
  await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);
  await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('large-browser-credential','local:credential',$1,'credential',$1,$2,now())",[actor,await hashPassword(password)]);
  const {createWorld}=await import("../src/features/worlds/world-service"),worldId=await createWorld(actor,{name:"Owned large browser World"});
  await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base,serverMemory)=>{
   const context=await browser.newContext({viewport:{width:1680,height:1100}}),page=await context.newPage(),errors:string[]=[],transfers:{url:string;bytes:number;navigation:number}[]=[],pending:Promise<unknown>[]=[],saves:{bytes:number;bodies:number}[]=[];
   const requestNavigations=new WeakMap<Request,number>();
   const windowRequests:{url:string;navigation:number}[]=[];
   let navigation=0;
   page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>void d.accept());
   page.on("response",response=>{if(response.url().includes("/pixel-maps?"))pending.push(response.body().then(bytes=>transfers.push({url:response.url(),bytes:bytes.length,navigation:requestNavigations.get(response.request())??-1})));});
   page.on("request",request=>{
    requestNavigations.set(request,navigation);
    if(request.url().includes("/pixel-maps?")&&new URL(request.url()).searchParams.get("window")==="1")windowRequests.push({url:request.url(),navigation});
    if(request.method()==="POST"&&request.url().endsWith("/pixel-maps")){const bytes=request.postDataBuffer();assert.ok(bytes);const packet=JSON.parse(bytes.toString());if(packet.action==="save")saves.push({bytes:bytes.length,bodies:Object.keys(packet.bodies).length});}
   });
   try{
    assert.equal((await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}})).status(),200);
    await page.goto(`${base}/worlds/${worldId}?tab=atlas`);await page.getByText("You are editing",{exact:true}).waitFor();
    for(const[family,width,height]of families){
     await Promise.all(pending);const transferOffset=transfers.length;
     const create=page.getByText("Create a map",{exact:true});if(!await create.evaluate(el=>(el.parentElement as HTMLDetailsElement).open))await create.click();
     await page.getByLabel("New map name",{exact:true}).fill(`Native ${family}`);await page.getByLabel("Map type",{exact:true}).selectOption(family);await page.getByLabel("Width in cells",{exact:true}).fill(String(family==="world"?1024:width));await page.getByLabel("Height in cells",{exact:true}).fill(String(family==="world"?512:height));
     const createStart=performance.now();await page.getByRole("button",{name:"Create map",exact:true}).click();await ready(page);const createThroughFirstRenderMs=Math.round(performance.now()-createStart),overviewEdits:number[]=[];
     if(family==="world")await expandLargeWorld(page);
     const canvas=page.locator("canvas");await canvas.scrollIntoViewIfNeeded();
     await page.getByRole("button",{name:"Deep water",exact:true}).click();await page.getByRole("button",{name:"Set background terrain",exact:true}).click();
     await page.getByRole("button",{name:"Grass",exact:true}).click();await page.getByRole("button",{name:"rectangle",exact:true}).click();
     // Author three spatially separated land patches in the fitted overview.
     for(const fraction of [.2,.5,.8]){
      const b=await canvas.boundingBox();assert.ok(b);const zoom=.94*Math.min(b.width/(width*64),b.height/(height*64));
      const x=b.x+b.width/2+(fraction-.5)*width*64*zoom,y=b.y+b.height/2+(fraction-.5)*height*64*zoom;
      const editStart=performance.now();await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+8,y+8,{steps:4});await page.mouse.up();await ready(page);overviewEdits.push(Math.round(performance.now()-editStart));
     }
     await page.getByRole("button",{name:"Save map",exact:true}).click();await page.getByRole("status").filter({hasText:"Saved · revision 2"}).first().waitFor();await ready(page);
     const mapId=await page.getByLabel("Open map",{exact:true}).inputValue();
     const populated=(await fixture.pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document;
     assert.equal(populated.width,width);assert.equal(populated.height,height);assert.ok(Object.keys(populated.chunks).length>=3);assert.equal(populated.layers[0].background.frame,5);
     await page.getByRole("button",{name:"Full Screen",exact:true}).click();await page.getByRole("dialog",{name:"Atlas V2 mapmaker",exact:true}).waitFor();await ready(page);
     // Zoom around the populated central region, then use native road/object tools.
     const b=await canvas.boundingBox();assert.ok(b);await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
     for(let step=0;step<5;step++){await page.mouse.wheel(0,-1000);await ready(page);}
     await page.getByLabel("Find tiles",{exact:true}).fill("Road");await page.getByRole("button",{name:"Road isolated",exact:true}).click();await page.getByRole("button",{name:"line",exact:true}).click();
     await page.mouse.move(b.x+b.width*.4,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.6,b.y+b.height*.5,{steps:8});await page.mouse.up();await ready(page);
     await page.getByLabel("Find tiles",{exact:true}).fill("Cottage");await page.getByRole("button",{name:"Cottage",exact:true}).click();await page.getByRole("button",{name:"object",exact:true}).click();await canvas.click({position:{x:b.width*.5,y:b.height*.45}});await ready(page);
     await page.getByRole("button",{name:"Save changes",exact:true}).click();await page.getByRole("status").filter({hasText:"Saved · revision 3"}).first().waitFor();await ready(page);
     const detailed=(await fixture.pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document;assert.equal(detailed.objects.length,1);
     await canvas.focus();await page.keyboard.down("ArrowRight");
     const sample=await page.evaluate(async()=>{const deltas:number[]=[];let prior=performance.now();for(let n=0;n<120;n++)await new Promise<void>(resolve=>requestAnimationFrame(now=>{deltas.push(now-prior);prior=now;resolve();}));deltas.sort((a,b)=>a-b);const memory=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory;return{panP95:deltas[Math.floor(deltas.length*.95)],sampledHeap:memory?.usedJSHeapSize??null};});
     await page.keyboard.up("ArrowRight");assert.ok(sample.panP95<=100,`${family} p95 ${sample.panP95} exceeds 100 ms`);if(sample.sampledHeap!==null)assert.ok(sample.sampledHeap<=512*1024*1024);
     // A one-cell native save retains every other CAS identity.
     await page.getByRole("button",{name:"brush",exact:true}).click();await page.getByLabel("Find tiles",{exact:true}).fill("");await page.getByRole("button",{name:"Dirt",exact:true}).click();const recoveryStart=Date.now();await canvas.click({position:{x:b.width*.5,y:b.height*.5}});await ready(page);
     let retained:{bytes:number;document:unknown;baseRevision:number}|false=false;
     while(!retained&&Date.now()-recoveryStart<10000){
      retained=await page.evaluate(async({mapId,since})=>{const database=await new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open("serrian-atlas-pixel-drafts-v1",1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});try{return await new Promise<{bytes:number;document:unknown;baseRevision:number}|false>((resolve,reject)=>{const request=database.transaction("drafts","readonly").objectStore("drafts").getAll();request.onsuccess=()=>{const value=request.result.find(row=>row.scope.mapId===mapId&&row.savedAt>=since);resolve(value?{bytes:new TextEncoder().encode(JSON.stringify(value)).byteLength,document:value.draft.document,baseRevision:value.baseRevision}:false);};request.onerror=()=>reject(request.error);});}finally{database.close();}},{mapId,since:recoveryStart});
      if(!retained)await page.waitForTimeout(25);
     }
     assert.ok(retained&&retained.bytes>0,"The latest edit must actually reach IndexedDB");assert.equal(retained.baseRevision,3);
     const deviceRecovery={retainMs:Date.now()-recoveryStart,bytes:retained.bytes,baseRevision:retained.baseRevision};
     await page.getByRole("button",{name:"Save changes",exact:true}).click();await page.getByRole("status").filter({hasText:"Saved · revision 4"}).first().waitFor();await ready(page);assert.equal(saves.at(-1)?.bodies,1);
     assert.deepEqual(retained.document,(await fixture.pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document,"The retained device edit matches the actual saved document");
     await page.getByRole("button",{name:"Fit map",exact:true}).click();await ready(page);await page.screenshot({path:`artifacts/atlas-v2-major-pass-3/large-${family}-overview.png`});
     await page.getByRole("button",{name:"Exit Full Screen",exact:true}).click();await ready(page);
     await Promise.all(pending);
     // Attribute each body transfer to its request, including responses that
     // arrive late. Observe a complete additional viewport hydration interval.
     navigation++;const start=performance.now();await page.reload();await ready(page);const reopenMs=Math.round(performance.now()-start);
     await page.waitForTimeout(300);await Promise.all(pending);
     const reopened=(await fixture.pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document;assert.equal(reopened.objects.length,1);assert.equal(await canvas.count(),1);
     const loaded=transfers.filter(t=>t.navigation===navigation),manifest=loaded.filter(t=>t.url.includes("manifest=1")),windows=windowRequests.filter(t=>t.navigation===navigation);
     assert.equal(manifest.length,1);assert.equal(windows.length,0,family+" overview opening must use only the bounded manifest/summaries. Started windows: "+JSON.stringify(windows));
     const storage=(await fixture.pool.query("select pg_column_size(document)::int document_bytes,(select sum(pg_column_size(snapshot))::text from world_pixel_map_version where map_id=$1) history_bytes,(select count(*)::int from world_pixel_map_version where map_id=$1) revisions,(select sum(pg_column_size(body))::text from world_pixel_chunk where hash=any($2::text[])) unique_stored_body_bytes from world_pixel_map where id=$1",[mapId,[...new Set(Object.values(reopened.chunks))]])).rows[0];
     const fixtureStorage=(await fixture.pool.query("select pg_total_relation_size('world_pixel_map')::text maps,pg_total_relation_size('world_pixel_chunk')::text chunks,pg_total_relation_size('world_pixel_map_version')::text history")).rows[0];
     measurements.push({family,width,height,...sample,reopenMs,createThroughFirstRenderMs,overviewEditThroughRenderMs:overviewEdits,deviceRecovery,serverMemory:await serverMemory(),manifestBytes:manifest[0].bytes,navigationBytes:transfers.slice(transferOffset).filter(t=>t.url.includes("window=1")).reduce((n,t)=>n+t.bytes,0),lastSave:saves.at(-1),chunkReferences:Object.keys(reopened.chunks).length,objects:reopened.objects.length,storedMapBytes:storage,wholeFixtureRelationBytes:fixtureStorage});
    }
    assert.deepEqual(errors,[]);
   }catch(error){await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/large-browser-failure.png",fullPage:true}).catch(()=>{});await writeFile("artifacts/atlas-v2-major-pass-3/large-browser-failure.json",JSON.stringify({errors,measurements,body:await page.locator("body").innerText()},null,2));throw error;}
   finally{await context.close();}
  });
 },175);
 await writeFile("artifacts/atlas-v2-major-pass-3/large-browser-results.json",JSON.stringify({passed:true,measurements},null,2));console.log(JSON.stringify({passed:true,measurements},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
