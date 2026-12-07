import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import type {Pool} from "pg";
import type {Page} from "playwright-core";
import type {DeviceMapDraft} from "../src/features/map-rendering/map-draft-storage";
import type {MapDocument} from "../src/features/map-rendering/map-document";
/** Continues the actual connected-map journey; every authoring change uses UI. */
export async function genreConstructionBrowser(p:Page,manager:Page,pool:Pool,base:string,worldId:string,regionId:string){
 const read=async(id:string)=>(await pool.query("select document,revision from world_pixel_map where id=$1",[id])).rows[0] as {document:MapDocument;revision:number};
 const ready=async()=>{await p.bringToFront();await p.waitForFunction(()=>document.querySelector('[aria-label^="Map canvas:"]')?.getAttribute("aria-busy")==="false",undefined,{timeout:60000});await p.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));};
 const fit=async()=>{await p.getByRole("button",{name:"Fit map",exact:true}).click();await ready();};
 const at=async(id:string,x:number,y:number)=>{
  assert.equal(new URL(p.url()).searchParams.get("pixelMap"),id);
  const canvas=p.getByRole("region",{name:/^Map canvas:/}).locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  await ready();
  const position=await canvas.evaluate((element,{x,y})=>{
   const viewport=element as HTMLCanvasElement;
   const camera=JSON.parse(viewport.closest("[data-map-camera]")!.getAttribute("data-map-camera")!) as {x:number;y:number;zoom:number};
   return{x:viewport.width/2+(x+.5-camera.x)*64*camera.zoom,y:viewport.height/2+(y+.5-camera.y)*64*camera.zoom};
  },{x,y});
  assert.ok(Number.isFinite(position.x)&&Number.isFinite(position.y));
  // Native locator input waits for the canvas to receive events between
  // redraws. The cell center avoids rounding across a logical cell boundary.
  await canvas.click({position});
  await ready();
 };
 const placeObject=async(id:string,x:number,y:number)=>{
  const objects=p.getByLabel("Selected object",{exact:true}).locator("option");
  const expected=await objects.count()+1;
  await at(id,x,y);
  await p.waitForFunction(count=>document.querySelector('select[aria-label="Selected object"]')?.children.length===count,expected);
 };
 const save=async(id:string)=>{const revision=(await read(id)).revision;await p.getByRole("button",{name:"Save changes",exact:true}).click();await p.locator('strong[role="status"]').filter({hasText:new RegExp(`^Saved.*revision ${revision+1}$`)}).waitFor();await ready();assert.equal((await read(id)).revision,revision+1);};
 const create=async(name:string,kind:string,edge:number)=>{
  await p.bringToFront();if(await p.getByRole("button",{name:"Exit Full Screen",exact:true}).isVisible()){await p.getByRole("button",{name:"Exit Full Screen",exact:true}).click();await p.waitForFunction(()=>!document.querySelector('[aria-label="Atlas V2 mapmaker"]')?.hasAttribute("data-expanded"));}
  if(!await p.getByLabel("New map name",{exact:true}).isVisible())await p.getByText("Create a map",{exact:true}).click();await p.getByLabel("New map name",{exact:true}).fill(name);await p.getByLabel("Map type",{exact:true}).selectOption("settlement");await p.getByLabel("Width in cells",{exact:true}).fill(String(edge));await p.getByLabel("Height in cells",{exact:true}).fill(String(edge));await p.getByLabel("Settlement type",{exact:true}).fill(kind);await p.getByLabel("Starting terrain",{exact:true}).selectOption(kind.includes("colony")?"11":"0");await p.getByLabel("Physical units",{exact:true}).selectOption("ft");await p.getByLabel("Physical width",{exact:true}).fill(String(edge*3));await p.getByLabel("Physical height",{exact:true}).fill(String(edge*3));await p.getByRole("button",{name:"Create map",exact:true}).click();await p.getByRole("heading",{name,exact:true}).waitFor();await ready();const id=await p.getByLabel("Open map",{exact:true}).inputValue();await p.getByRole("button",{name:"Full Screen",exact:true}).click();await ready();await p.getByText("Parent map and footprint",{exact:true}).click();await p.getByLabel("Parent map",{exact:true}).selectOption(regionId);await p.getByLabel("Footprint type",{exact:true}).selectOption("point");await p.getByLabel("Parent x",{exact:true}).fill(kind.includes("colony")?"5000":"2500");await p.getByLabel("Parent y",{exact:true}).fill("4000");await p.getByRole("button",{name:"Apply parent link to draft",exact:true}).click();return id;
 };
 await manager.bringToFront();await manager.goto(`${base}/admin/artwork?workshop=1`);await manager.getByLabel("Artwork file",{exact:true}).setInputFiles("public/atlas-v2/packages/serrian-starter-v2.zip");await manager.getByRole("button",{name:"Validate and preview",exact:true}).click();await manager.getByRole("button",{name:"Import collection",exact:true}).click();await manager.getByRole("button",{name:"Review license and publish",exact:true}).click();await manager.getByRole("status").filter({hasText:"Published."}).waitFor();
 const starter=JSON.parse(await readFile("public/atlas-v2/starter/v2/manifest.json","utf8")),collectionId=starter.collection.id,genreAsset=starter.assets.find((a:{name:string})=>a.name==="Modern and science-fiction objects").id;
 const addGenre=async()=>{const current=(await pool.query("select v.manifest from artwork_collection c join artwork_collection_version v on v.collection_id=c.id and v.version=c.head_version where c.id=$1",[collectionId])).rows[0].manifest.assets.find((a:{id:string})=>a.id===genreAsset);if(!await p.getByLabel("Artwork collection",{exact:true}).isVisible())await p.locator("summary").filter({hasText:/^Artwork library$/u}).click();await p.getByRole("button",{name:"Refresh artwork",exact:true}).click();await p.getByLabel("Artwork collection",{exact:true}).selectOption(collectionId);await p.getByRole("button",{name:new RegExp(`^${current.name} .*v${current.version}$`)}).click();await ready();};
 const palette=async(art:string,label:string)=>{await p.getByLabel("Map artwork collection",{exact:true}).selectOption(art);await p.getByLabel("Find tiles",{exact:true}).fill(label);await p.getByRole("button",{name:label,exact:true}).click();};
 const structure=async(id:string,label:string,name:string,x:number,y:number,width:number,height:number)=>{await palette(genreAsset,label);await p.getByLabel("New structure name",{exact:true}).fill(name);await p.getByLabel("New structure classification",{exact:true}).fill("Infrastructure");await p.getByLabel("Object width",{exact:true}).fill(String(width));await p.getByLabel("Object height",{exact:true}).fill(String(height));await p.getByRole("button",{name:"Place structure",exact:true}).click();await fit();await placeObject(id,x,y);};
 const decoration=async(id:string,label:string,x:number,y:number,width=1,height=1)=>{await palette(genreAsset,label);await p.getByLabel("Object width",{exact:true}).fill(String(width));await p.getByLabel("Object height",{exact:true}).fill(String(height));await p.getByRole("button",{name:"object",exact:true}).click();await fit();await placeObject(id,x,y);};
 const road=async(id:string,name:string,points:number[][])=>{await palette("starter","Stone");await p.getByLabel("New path width in cells",{exact:true}).fill("4");await p.getByRole("button",{name:"Draw route",exact:true}).click();await fit();for(const[x,y]of points)await at(id,x,y);await p.getByRole("button",{name:"Finish outline",exact:true}).click();await p.getByLabel("Feature name",{exact:true}).fill(name);};
 const fantasy=await p.getByLabel("Open map",{exact:true}).inputValue();await p.bringToFront();await road(fantasy,"Vey main street",[[10,50],[50,50],[60,95],[115,95]]);await palette("starter","Water");await p.getByRole("button",{name:"Fill by points",exact:true}).click();await fit();for(const[x,y]of[[90,15],[115,20],[110,45],[90,40]])await at(fantasy,x,y);await p.getByRole("button",{name:"Fill outlined area",exact:true}).click();await p.getByLabel("Feature name",{exact:true}).fill("Vey pond");await p.getByLabel("Round terrain corners",{exact:true}).check();await palette("starter","Tree");await p.getByRole("button",{name:"object",exact:true}).click();for(const[x,y]of[[12,80],[22,85],[95,65],[105,70],[110,100],[80,110]])await placeObject(fantasy,x,y);await save(fantasy);const fantasyDoc=(await read(fantasy)).document;assert.equal(fantasyDoc.objects.length,14);assert.equal(fantasyDoc.constructionSources!.length,1);assert.ok(fantasyDoc.geography?.some(f=>f.name==="Vey pond"));assert.ok(fantasyDoc.geography?.some(f=>f.name==="Vey main street"));await fit();await p.screenshot({path:"artifacts/atlas-v2-major-pass-3/3f-native-fantasy.png"});
 const exports:string[]=[];
 const retainKit=async(id:string,name:string,ordinal:number)=>{
  if(!await p.getByRole("button",{name:"Export kit arrangement",exact:true}).isVisible())await p.getByText("Save reusable construction",{exact:true}).click();const[download]=await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"Export kit arrangement",exact:true}).click()]);const file=`artifacts/atlas-v2-major-pass-3/3f-native-genre-${ordinal}.json`;await download.saveAs(file);exports.push(file);
  await manager.bringToFront();
  const collection=manager.getByLabel("Manage collection",{exact:true});
  if(await collection.inputValue()!==collectionId)await collection.selectOption(collectionId);
  await manager.getByText(new RegExp(`^Version ${ordinal} · .*Published version ${ordinal}$`)).waitFor();
  const add=manager.getByLabel("Add Atlas construction",{exact:true});
  await manager.waitForFunction(()=>document.querySelector<HTMLInputElement>('input[aria-label="Add Atlas construction"]')?.disabled===false);
  await add.setInputFiles(file);
  const status=manager.getByRole("status").filter({hasText:"Construction added to a draft collection."});
  try{await status.waitFor();}
  catch(error){const alerts=await manager.getByRole("alert").allTextContents();throw new Error("The native kit transfer did not become draft "+ordinal+". "+alerts.join(" "),{cause:error});}
  await manager.getByLabel(`Construction ${ordinal} name`,{exact:true}).fill(name);
  await manager.getByLabel(`Construction ${ordinal} creator`,{exact:true}).fill("Owned genre qualification author");
  await manager.getByLabel(`Construction ${ordinal} terms`,{exact:true}).fill("Original disposable arrangement; fixture permission for display, modification, recipient use and editable export. Artwork retains its independent exact provenance and reviewed terms.");
  for(const field of["display","modify","recipients","export"])await manager.getByLabel(`Construction ${ordinal} permits ${field}`,{exact:true}).check();
  await manager.getByRole("button",{name:"Validate and preview",exact:true}).click();
  await manager.getByRole("button",{name:"Import collection",exact:true}).click();
  await manager.getByRole("button",{name:"Review license and publish",exact:true}).click();
  await manager.getByText(new RegExp(`^Version ${ordinal+1} · .*Published version ${ordinal+1}$`)).waitFor();
  await p.bringToFront();
  assert.ok((await read(id)).document.parent);
 };
 const modern=await create("Kestrel modern district","modern urban area",64);await addGenre();await structure(modern,"Cargo container","Transit depot",16,16,10,5);await structure(modern,"Utility cabinet","Public utility station",44,16,5,5);await structure(modern,"Cargo container","Workshop row",16,48,12,5);await structure(modern,"Cargo container","Community store",45,48,10,6);await road(modern,"North-south avenue",[[32,4],[32,60]]);await road(modern,"East-west avenue",[[4,32],[60,32]]);await decoration(modern,"Sedan",29,20,2,5);await decoration(modern,"Van",35,44,2,6);for(const[x,y]of[[26,28],[38,28],[26,36],[38,36]])await decoration(modern,"Streetlamp",x,y,1,2);await decoration(modern,"Park bench",45,26,3,1);await save(modern);assert.equal((await read(modern)).document.objects.filter(o=>o.tile.artwork===genreAsset).length,11);await fit();await p.screenshot({path:"artifacts/atlas-v2-major-pass-3/3f-native-modern.png"});await retainKit(modern,"Kestrel services block",1);
 const colony=await create("Aurora science-fiction colony","science-fiction colony",64);await addGenre();await structure(colony,"Cargo pod","Research habitat",16,16,9,7);await structure(colony,"Energy unit","Colony power station",46,16,6,6);await structure(colony,"Antenna dish","Communications array",16,48,8,8);await structure(colony,"Cargo pod","Supply habitat",46,48,10,8);await road(colony,"Colony transport spine",[[6,32],[58,32]]);await road(colony,"Habitat access",[[32,5],[32,59]]);await decoration(colony,"Spacecraft",48,31,10,7);await decoration(colony,"Rover",28,18,4,3);await decoration(colony,"Console",23,48,2,2);await decoration(colony,"Bulkhead door",16,21,3,1);await save(colony);assert.equal((await read(colony)).document.settlementType,"science-fiction colony");await fit();await p.screenshot({path:"artifacts/atlas-v2-major-pass-3/3f-native-colony.png"});await retainKit(colony,"Aurora habitat block",2);
 // Reuse two cross-genre components in an independently editable map. Neither update changes prior instances.
 const reusable=await create("Reusable infrastructure district","science-fiction colony",128);await addGenre();await p.getByRole("button",{name:"Place kit: Kestrel services block - v1",exact:true}).click();await fit();await at(reusable,2,2);await p.getByRole("button",{name:"Place kit: Aurora habitat block - v1",exact:true}).click();await fit();await at(reusable,66,66);await save(reusable);const placed=(await read(reusable)).document;assert.equal(placed.objects.length,19);assert.equal(placed.constructionSources!.length,2);assert.deepEqual(placed.constructionSources!.map(pin=>pin.collectionVersion),[3,3]);assert.equal(new Set(placed.objects.map(o=>o.id)).size,19);assert.deepEqual(placed.calibration,{unit:"ft",x:3,y:3});
 // Edit an existing arrangement and its artwork through native management.
 const openSaved=async(id:string,title:string)=>{await p.bringToFront();if(await p.getByRole("button",{name:"Exit Full Screen",exact:true}).isVisible()){await p.getByRole("button",{name:"Exit Full Screen",exact:true}).click();await p.waitForFunction(()=>!document.querySelector('[aria-label="Atlas V2 mapmaker"]')?.hasAttribute("data-expanded"));}await p.getByLabel("Open map",{exact:true}).selectOption(id);await p.getByRole("region",{name:`Map canvas: ${title}`,exact:true}).waitFor();await ready();await p.getByRole("button",{name:"Full Screen",exact:true}).click();await ready();};
 await openSaved(modern,"Kestrel modern district");const depot=(await read(modern)).document.objects.find(o=>o.structure?.name==="Transit depot")!;await p.getByLabel("Selected object",{exact:true}).selectOption(depot.id);await p.getByLabel("Selected object x",{exact:true}).fill(String(depot.x+2));await save(modern);if(!await p.getByRole("button",{name:"Export kit arrangement",exact:true}).isVisible())await p.getByText("Save reusable construction",{exact:true}).click();const[replacement]=await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"Export kit arrangement",exact:true}).click()]);const replacementFile="artifacts/atlas-v2-major-pass-3/3f-native-revised-arrangement.json";await replacement.saveAs(replacementFile);
 await manager.bringToFront();await manager.getByRole("button",{name:"Prepare collection update",exact:true}).click();await manager.getByLabel("Construction 1 name",{exact:true}).fill("Kestrel services block revised");await manager.getByLabel("Configure asset",{exact:true}).selectOption({index:1});await manager.getByLabel("Asset name",{exact:true}).fill("Modern and science-fiction objects revised");await manager.getByLabel("Replace construction 1 arrangement",{exact:true}).setInputFiles(replacementFile);await manager.getByRole("status").filter({hasText:"New arrangement loaded into this draft definition."}).waitFor();await manager.getByRole("button",{name:"Validate and preview",exact:true}).click();await manager.getByRole("button",{name:"Import collection",exact:true}).click();await manager.getByRole("button",{name:"Review license and publish",exact:true}).click();await manager.getByText(/^Version 4 ? .*Published version 4$/).waitFor();const revised=(await pool.query("select manifest from artwork_collection_version where collection_id=$1 and version=4",[collectionId])).rows[0].manifest;assert.equal(revised.assets[1].version,2);assert.equal(revised.assets[0].version,1);assert.equal(revised.constructions[0].version,2);assert.equal(revised.constructions[0].document.artwork.find((a:{id:string})=>a.id===genreAsset).version,2);assert.equal((await pool.query("select count(*)::int n from atlas_asset_version where asset_id=$1",[genreAsset])).rows[0].n,2);assert.deepEqual((await read(reusable)).document,placed);
 const revisedMap=await create("Revised infrastructure kit review","modern urban area",128);await addGenre();await p.getByRole("button",{name:"Place kit: Kestrel services block revised - v2",exact:true}).click();await fit();await at(revisedMap,10,10);await save(revisedMap);const newPlacement=(await read(revisedMap)).document;assert.equal(newPlacement.constructionSources![0].definitionVersion,2);assert.equal(newPlacement.constructionSources![0].collectionVersion,4);assert.equal(newPlacement.artwork.find(a=>a.id===genreAsset)!.version,2);const expectedDepot=revised.constructions[0].document.objects.find((o:{structure?:{name:string}})=>o.structure?.name==="Transit depot");assert.equal(newPlacement.objects.find(o=>o.structure?.name==="Transit depot")!.x,expectedDepot.x+10);assert.deepEqual((await read(reusable)).document,placed);await openSaved(reusable,"Reusable infrastructure district");await p.screenshot({path:"artifacts/atlas-v2-major-pass-3/3f-native-preserved-library-instance.png"});
 await manager.bringToFront();const[portable]=await Promise.all([manager.waitForEvent("download"),manager.getByRole("link",{name:"Export exact version",exact:true}).click()]);await portable.saveAs("artifacts/atlas-v2-major-pass-3/3f-native-genres.zip");await manager.close();await p.bringToFront();await fit();await p.getByRole("button",{name:"Open connected map",exact:true}).click();await p.locator("canvas").focus();await p.keyboard.down("ArrowRight");const sample=await p.evaluate(async()=>{const intervals:number[]=[];let prior=performance.now();for(let n=0;n<120;n++)await new Promise<void>(r=>requestAnimationFrame(now=>{intervals.push(now-prior);prior=now;r();}));intervals.sort((a,b)=>a-b);return{p95:intervals[Math.floor(intervals.length*.95)],sampledHeap:(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null};});await p.keyboard.up("ArrowRight");assert.ok(sample.p95<=100);if(sample.sampledHeap!==null)assert.ok(sample.sampledHeap<=512*1024*1024);await fit();await p.screenshot({path:"artifacts/atlas-v2-major-pass-3/3f-native-reusable-district.png"});await writeFile("artifacts/atlas-v2-major-pass-3/3f-native-genres-results.json",JSON.stringify({passed:true,worldId,maps:{modern,colony,reusable},exports,sample},null,2));await p.reload();await ready();assert.deepEqual((await read(reusable)).document,placed);
 // Commit a real save but deliberately lose its acknowledgement, navigate,
 // recover the original base/request, and prove the exact retry adds no revision.
 const beforeLoss=await read(reusable),bodies:string[]=[];
 let actor:string|undefined,committedStatus:number|undefined;
 const handler=async(route:import("playwright-core").Route)=>{
  const request=route.request();
  if(request.method()!=="POST"||request.postDataJSON().action!=="save"){await route.continue();return;}
  bodies.push(request.postData()!);
  if(bodies.length!==1){await route.continue();return;}
  actor=await request.headerValue("X-World-Actor")??undefined;
  committedStatus=(await route.fetch()).status();
  await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Owned fixture: committed acknowledgement deliberately lost"})});
 };
 await p.route(`**/api/worlds/${worldId}/pixel-maps`,handler);await p.getByLabel("Name",{exact:true}).fill("Recovered infrastructure district");await p.getByRole("button",{name:"Save changes",exact:true}).click();await p.getByRole("button",{name:"Retry original save",exact:true}).waitFor();await p.getByRole("alert").filter({hasText:"Owned fixture: committed acknowledgement deliberately lost"}).waitFor();assert.equal((await read(reusable)).revision,beforeLoss.revision+1);
 await p.getByRole("navigation",{name:"Map breadcrumbs",exact:true}).getByRole("button",{name:"Port Vey region",exact:true}).click();
 await p.getByRole("region",{name:"Map canvas: Port Vey region",exact:true}).waitFor();await ready();
 await p.getByRole("button",{name:"Return to Recovered infrastructure district",exact:true}).click();
 await p.getByRole("region",{name:"Map canvas: Recovered infrastructure district",exact:true}).waitFor();await ready();
 const original=JSON.parse(bodies[0]);
 const retained=await p.evaluate(({worldId,reusable,requestId})=>new Promise<DeviceMapDraft[]>((resolve,reject)=>{
  const open=indexedDB.open("serrian-atlas-pixel-drafts-v1",1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const database=open.result;
   const read=database.transaction("drafts","readonly").objectStore("drafts").getAll();
   read.onerror=()=>{database.close();reject(read.error);};
   read.onsuccess=()=>{database.close();resolve((read.result as DeviceMapDraft[]).filter(value=>value.scope.worldId===worldId&&value.scope.mapId===reusable&&value.request?.requestId===requestId));};
  };
 }),{worldId,reusable,requestId:original.requestId});
 assert.equal(retained.length,1);
 const [packet]=retained;
 assert.equal(packet.baseRevision,beforeLoss.revision);
 assert.equal(packet.scope.contextId,"original");
 assert.ok(actor);
 assert.equal(packet.scope.actorId,actor);
 assert.equal(committedStatus,200);
 assert.deepEqual(packet.request,original);
 await p.getByRole("button",{name:`Recover draft ${packet.id.slice(0,8)}`,exact:true}).click();
 const retry=p.getByRole("button",{name:"Retry original save",exact:true});
 try{
  await retry.waitFor();
  // Let the ordinary device autosave finish before observing the notice.
  // A user must still see which immutable revision was recovered.
  await p.waitForFunction(({key,savedAt})=>new Promise<boolean>((resolve,reject)=>{
   const open=indexedDB.open("serrian-atlas-pixel-drafts-v1",1);
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const database=open.result;
    const read=database.transaction("drafts","readonly").objectStore("drafts").get(key);
    read.onerror=()=>{database.close();reject(read.error);};
    read.onsuccess=()=>{database.close();resolve((read.result?.savedAt??0)>savedAt);};
   };
  }),{key:packet.key,savedAt:packet.savedAt},{polling:100});
  await ready();
  await p.getByRole("status").filter({hasText:`Recovered at original database revision ${beforeLoss.revision}.`}).waitFor();
 }catch(error){
  const recovery=p.locator("details").filter({has:p.getByText("Device recovery",{exact:true})});
  const messages=await recovery.locator('[role="status"], [role="alert"]').allTextContents();
  const open=await recovery.evaluate(element=>element.hasAttribute("open"));
  throw new Error(`Original save recovery at revision ${packet.baseRevision}, panel open ${open}. ${messages.join(" | ")}`,{cause:error});
 }
 await retry.click();
 await p.locator('strong[role="status"]').filter({hasText:new RegExp(`^Saved.*revision ${beforeLoss.revision+1}$`)}).waitFor();
 assert.equal((await read(reusable)).revision,beforeLoss.revision+1);
 assert.equal(bodies.length,2);
 assert.equal(bodies[1],bodies[0]);
 await p.unroute(`**/api/worlds/${worldId}/pixel-maps`,handler);
 await writeFile("artifacts/atlas-v2-major-pass-3/3f-navigation-exact-retry.json",JSON.stringify({passed:true,originalRevision:beforeLoss.revision,acknowledgedRevision:beforeLoss.revision+1,requestsExact:true}));
 return "native fantasy terrain/water/streets/vegetation/reusable buildings, modern district and science-fiction colony use imported published artwork, independent named infrastructure, connected roads/intersections, regional links, configured footprints, newly published reusable cross-genre kits, native stable-ID arrangement/artwork update and new-version placement while historical instances stay exact, portable export and unchanged single-editor resource gates; a committed/lost acknowledgement survives navigation and exact recovered retry without an extra revision";
}
