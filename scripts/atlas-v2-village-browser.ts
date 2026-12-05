import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import type {Page,Request} from "playwright-core";
import type pg from "pg";
import {expandChunk,type MapDocument,type MapChunk} from "../src/features/map-rendering/map-document";

/** Visible native authoring only; read-only database proof follows explicit Save. */
export async function villageMapBrowser(page:Page,pool:pg.Pool,mapId:string){
 const before=(await pool.query("select document,revision from world_pixel_map where id=$1",[mapId])).rows[0],width=before.document.width,height=before.document.height;
 const saves:{bodies:number;bytes:number}[]=[],operationMs:Record<string,number>={};
 const capture=(request:Request)=>{if(request.method()!=="POST"||!new URL(request.url()).pathname.endsWith("/pixel-maps"))return;const body=request.postDataBuffer();if(!body)return;const packet=JSON.parse(body.toString("utf8"));if(packet.action==="save")saves.push({bodies:Object.keys(packet.bodies).length,bytes:body.length});};page.on("request",capture);
 assert.equal(width,64);assert.equal(height,64);
 const canvas=page.locator("canvas");
 async function rendered(){await page.getByRole("region",{name:/^Map canvas:/}).and(page.locator('[aria-busy="false"]')).waitFor();await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));}
 // End-to-end observations include native input, Playwright scheduling and two
 // rendered frames. They are individual samples, not pure algorithm CPU times.
 async function measure(name:string,run:()=>Promise<unknown>){const start=performance.now();await run();await rendered();operationMs[name]=performance.now()-start;}
 async function tile(name:string){await page.getByLabel("Map artwork collection",{exact:true}).selectOption("starter");await page.getByLabel("Find tiles",{exact:true}).fill(name);await page.getByRole("button",{name,exact:true}).click();}
 async function point(x:number,y:number){await canvas.evaluate(el=>el.scrollIntoView({block:"end"}));const b=await canvas.boundingBox();assert.ok(b);const unit=Math.min(b.width/width,b.height/height)*.94;return{x:b.x+(b.width-width*unit)/2+(x+.5)*unit,y:b.y+(b.height-height*unit)/2+(y+.5)*unit};}
 async function click(x:number,y:number){const p=await point(x,y);await page.mouse.move(p.x,p.y);await page.getByText(new RegExp(`^Column ${x}, row ${y} `)).waitFor();await page.mouse.click(p.x,p.y);}
 async function drag(x0:number,y0:number,x1:number,y1:number){const a=await point(x0,y0),b=await point(x1,y1);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:8});await page.mouse.up();}
 await page.getByRole("button",{name:"Fit map",exact:true}).click();await page.getByLabel("Active layer",{exact:true}).selectOption(before.document.layers[0].id);
 await tile("Grass");await page.getByRole("button",{name:"fill",exact:true}).click();
 await measure("fill4096Cells",async()=>{
  await click(16,20);
  await page.getByRole("region",{name:"Review map edit",exact:true}).getByRole("button",{name:"Apply fill",exact:true}).click();
 });
 await tile("Sand");await page.getByRole("button",{name:"rectangle",exact:true}).click();await drag(42,17,58,34);
 await tile("Water");await page.getByRole("button",{name:"rectangle",exact:true}).click();await measure("paintWaterRectangle",()=>drag(44,19,56,32));
 await tile("Road isolated");await page.getByLabel("Automatically join matching tiles",{exact:true}).check();
 for(const line of [[8,40,56,40],[30,12,30,56],[17,28,17,40],[44,40,44,53]]){await page.getByRole("button",{name:"line",exact:true}).click();await drag(...line as [number,number,number,number]);}
 await page.getByText("Rename or manage layer",{exact:true}).click();await page.getByLabel("Layer name",{exact:true}).fill("Village structures and vegetation");await page.getByRole("button",{name:"Add layer",exact:true}).click();
 for(const [name,positions] of [["Cottage",[[13,24],[22,24],[13,34],[22,34],[35,34],[35,46],[49,47]]],["Well",[[34,40]]],["Tree",[[8,19],[21,17],[38,21],[56,39],[8,50],[20,51],[51,54]]],["Shrub",[[12,28],[26,29],[35,25]]],["Boulder",[[39,17],[59,30]]],["Bench",[[34,42]]]] as const){
  await tile(name);await page.getByRole("button",{name:"object",exact:true}).click();for(const[x,y]of positions)await click(x,y);
 }
 const active=page.getByLabel("Active layer",{exact:true});await measure("selectGroundLayer",()=>active.selectOption(before.document.layers[0].id));assert.equal(await active.inputValue(),before.document.layers[0].id);
 await page.getByLabel("Find tiles",{exact:true}).fill("");await page.getByLabel("Grid",{exact:true}).uncheck();const revision=before.revision+1;await measure("saveVillage",async()=>{await page.getByRole("button",{name:"Save map",exact:true}).click();await page.locator("strong[role=status]").filter({hasText:new RegExp(`^Saved.*revision ${revision}$`)}).waitFor();});
 const saved=(await pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document as MapDocument;
 assert.equal(saved.layers.length,2);assert.ok(saved.objects.length>=24);assert.deepEqual(saved.calibration,{unit:"ft",x:3,y:3});assert.ok(saved.artwork.some(a=>a.id==="starter"&&a.version===2));
 const bodyRows=(await pool.query("select hash,body from world_pixel_chunk where hash=any($1::text[])",[[...new Set(Object.values(saved.chunks))]])).rows as{hash:string;body:MapChunk}[],bodies=new Map(bodyRows.map(r=>[r.hash,expandChunk(r.body)]));
 const ground=saved.layers[0].id,at=(x:number,y:number)=>bodies.get(saved.chunks[`${ground}:${Math.floor(x/32)}:${Math.floor(y/32)}`])?.[y%32*32+x%32];
 assert.equal(at(50,25)?.frame,4);assert.equal(at(3,50)?.frame,0);assert.equal(at(30,40)?.frame,63,"Native crossing saved the automatic four-way transition");assert.ok(saved.objects.filter(o=>o.tile.artwork==="starter"&&o.tile.frame===32).length>=7);
 await canvas.evaluate(el=>el.scrollIntoView({block:"end"}));await page.screenshot({path:"artifacts/atlas-v2/pass-2f-village-editor.png"});
 const metrics=await page.evaluate(String.raw`(async()=>{const frames=[];let previous=performance.now();await new Promise(resolve=>{function frame(now){frames.push(now-previous);previous=now;if(frames.length<240)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame);});const memory=performance.memory,resources=performance.getEntriesByType("resource");return{frames:frames.length,medianFrameMs:[...frames].sort((a,b)=>a-b)[Math.floor(frames.length*.5)],p95FrameMs:[...frames].sort((a,b)=>a-b)[Math.floor(frames.length*.95)],heapSampleBytes:memory?.usedJSHeapSize??null,heapLimitBytes:memory?.jsHeapSizeLimit??null,resourceTransferBytes:resources.reduce((n,r)=>n+r.transferSize,0),resourceBodyBytes:resources.reduce((n,r)=>n+r.encodedBodySize,0),deviceMemoryGiB:navigator.deviceMemory??null,hardwareConcurrency:navigator.hardwareConcurrency};})()`);
 await tile("Dirt");await page.getByRole("button",{name:"brush",exact:true}).click();await measure("paintOneCell",()=>click(6,55));const finalRevision=revision+1;await measure("saveOneChunk",async()=>{await page.getByRole("button",{name:"Save map",exact:true}).click();await page.locator("strong[role=status]").filter({hasText:new RegExp(`^Saved.*revision ${finalRevision}$`)}).waitFor();});
 const final=(await pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document as MapDocument;
 assert.equal(Object.keys(final.chunks).filter(key=>final.chunks[key]!==saved.chunks[key]).length,1);assert.equal(saves.at(-1)?.bodies,1);assert.ok(saves.at(-1)!.bytes<saves[0].bytes,"One-cell save sends only its modified chunk body");
 await measure("reloadSavedEditor",async()=>{await page.reload();await canvas.waitFor();await page.locator("strong[role=status]").filter({hasText:new RegExp(`^Saved.*revision ${finalRevision}$`)}).waitFor();});assert.deepEqual((await pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document,final);
 const navigation=page.getByRole("navigation",{name:"World workspace",exact:true}),closeStart=performance.now();await navigation.getByRole("button",{name:"Overview",exact:true}).click();await canvas.waitFor({state:"detached"});await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));operationMs.closeEditor=performance.now()-closeStart;assert.equal(await page.locator("canvas").count(),0);
 await measure("reopenAtlasTab",async()=>{await navigation.getByRole("button",{name:"Atlas",exact:true}).click();await canvas.waitFor();await page.locator("strong[role=status]").filter({hasText:new RegExp(`^Saved.*revision ${finalRevision}$`)}).waitFor();});assert.deepEqual((await pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document,final);page.off("request",capture);
 await writeFile("artifacts/atlas-v2/pass-2f-village-results.json",JSON.stringify({passed:true,revision:finalRevision,width,height,layers:saved.layers.length,objects:saved.objects.length,chunks:Object.keys(saved.chunks).length,uniqueBodies:bodyRows.length,estimatedPinnedRgbaBytes:saved.artwork.reduce((n,a)=>n+a.columns*a.rows*a.framePixels**2*4,0),saves,metrics,operationMs,operationTimingBoundary:"Native input through ready acknowledgement and two frames; fill includes explicit confirmation. Includes browser automation overhead and warm browser caches. Close waits for zero canvases.",physicalLowEndOrPhoneAcceptance:false},null,2));
 return "native multi-layer village: grass, sand shore/water, automatically joined roads, seven buildings, well, trees/shrubs/rocks/objects and retained imported cross-genre artwork; exact database readback/reopen and measured 240-frame/heap/network samples";
}
