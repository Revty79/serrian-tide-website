import {expandLargeWorld,saveMap} from "./atlas-v2-native-map-actions";
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {hashPassword} from "better-auth/crypto";
import type {Page} from "playwright-core";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {withAtlasV2Browser} from "./atlas-v2-owned-browser";
import {chooseTile,clickCell,createMap} from "./atlas-v2-native-map-actions";

async function ready(page:Page){await page.waitForFunction(()=>document.querySelector('[aria-label^="Map canvas:"]')?.getAttribute("aria-busy")==="false");await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));}
async function main(){await mkdir("artifacts/atlas-v2-major-pass-3",{recursive:true});const groups:string[]=[];
await withAtlasV2Database(async fixture=>{
 await fixture.migrateCurrent();const actor="construction-browser-owner",username="constructionfixture",password="Owned-Construction-Browser-Only!";
 await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[actor,"construction-browser@example.invalid",username]);await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('construction-browser-credential','local:credential',$1,'credential',$1,$2,now())",[actor,await hashPassword(password)]);
 const {createWorld}=await import("../src/features/worlds/world-service"),worldId=await createWorld(actor,{name:"Owned native geographic World"});
 await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
  const context=await browser.newContext({viewport:{width:1800,height:1150}}),page=await context.newPage(),errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>void d.accept());
  try{
   assert.equal((await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}})).status(),200);await page.goto(`${base}/worlds/${worldId}?tab=atlas`);await page.getByText("You are editing",{exact:true}).waitFor();
   await page.getByText("Create a map",{exact:true}).click();await page.getByLabel("New map name",{exact:true}).fill("Asterra · native planet");await page.getByLabel("Map type",{exact:true}).selectOption("world");await page.getByLabel("Width in cells",{exact:true}).fill("1024");await page.getByLabel("Height in cells",{exact:true}).fill("512");await page.getByLabel("Starting terrain",{exact:true}).selectOption("5");await page.getByLabel("Physical units",{exact:true}).selectOption("m");await page.getByLabel(/Independent axes/).check();await page.getByLabel("Physical width",{exact:true}).fill("1250000");await page.getByLabel("Physical height",{exact:true}).fill("593750");await page.getByLabel("Wrap east/west",{exact:true}).check();await page.getByRole("button",{name:"Create map",exact:true}).click();await ready(page);
   await expandLargeWorld(page);await saveMap(page);
   console.log("Native create complete");const mapId=await page.getByLabel("Open map",{exact:true}).inputValue(),canvas=page.locator("canvas");await page.getByRole("button",{name:"Full Screen",exact:true}).click();await ready(page);
   async function screenPoint(x:number,y:number) {
    return canvas.evaluate((element,point)=>{
     const box=element.getBoundingClientRect();
     const camera=JSON.parse(element.closest("[data-map-camera]")!.getAttribute("data-map-camera")!);
     return {x:box.x+box.width/2+(point.x-camera.x)*64*camera.zoom,y:box.y+box.height/2+(point.y-camera.y)*64*camera.zoom};
    },{x,y});
   }
   async function at(x:number,y:number){const point=await screenPoint(x,y);await page.mouse.click(point.x,point.y);await ready(page);}
   await page.getByRole("button",{name:"Fit map",exact:true}).click();await ready(page);
   await page.locator('[aria-label="Physical map scale"]').filter({hasText:/km horizontally.*km vertically/u}).waitFor();
   const panes=[page.getByRole("button",{name:"Artwork and layers",exact:true}),page.getByRole("button",{name:"Properties panel",exact:true})];
   for(const pane of panes)await pane.click();
   await page.getByRole("button",{name:"Fit map",exact:true}).click();
   await ready(page);
   assert.match(await canvas.evaluate(el=>getComputedStyle(el).clipPath),/^inset/);
   for(let zoom=0;zoom<4;zoom++)await page.getByRole("button",{name:"Zoom in",exact:true}).click();
   await page.waitForFunction(()=>getComputedStyle(document.querySelector("canvas")!).clipPath==="none");
   for(const pane of panes)await pane.click();
   await page.getByRole("button",{name:"Fit map",exact:true}).click();
   await ready(page);
   await page.getByLabel("Find tiles",{exact:true}).fill("Shallow water");
   const water = page.getByRole("button",{name:"Shallow water",exact:true});
   await water.click();await page.getByRole("button",{name:"fill",exact:true}).click();await at(20000,8000);
   await page.getByText("This fill sets the background across the active layer.",{exact:false}).waitFor();
   const brush = page.getByRole("button",{name:"brush",exact:true});
   assert.ok(await brush.evaluate(button => {
    const box = button.getBoundingClientRect(), toolbar = button.closest('[role="toolbar"]')!.getBoundingClientRect();
    return box.left >= toolbar.left && box.right <= toolbar.right;
   }), "Brush is visible in the initial world drawing tools");
   await page.getByRole("searchbox",{name:"Search all built-in artwork",exact:true}).fill("Moss");
   const moss = page.getByRole("button",{name:"Select Moss from Village and wilderness",exact:true});
   await moss.click();
   assert.equal(await moss.getAttribute("aria-pressed"),"true");
   await brush.click();
   await page.getByRole("region",{name:"Review map edit",exact:true}).waitFor({ state: "hidden" });
   assert.equal(await brush.getAttribute("aria-pressed"),"true");
   await page.getByRole("status").filter({hasText:"Saved · revision 2"}).first().waitFor();

   await page.getByRole("searchbox",{name:"Search all built-in artwork",exact:true}).fill("");
   await page.getByText("Built-in starter artwork",{exact:true}).click();
   await page.getByLabel("Find tiles",{exact:true}).fill("Shallow water");await water.click();
   await page.getByRole("button",{name:"fill",exact:true}).click();await at(20000,8000);
   await page.getByRole("button",{name:"Apply fill",exact:true}).click();await ready(page);
   console.log("Native world-size bucket fill complete");
   async function shape(name:string,tile:string,points:[number,number][],classification:string,moveFirst?:[number,number]){
    await page.getByLabel("Find tiles",{exact:true}).fill("");await page.getByRole("button",{name:tile,exact:true}).click();await page.getByRole("button",{name:"Fill by points",exact:true}).click();await page.getByRole("button",{name:"Fit map",exact:true}).click();await ready(page);
    const fill=page.getByRole("button",{name:"Fill outlined area",exact:true});
    for (const [index,[x,y]] of points.entries()) {
     await at(x,y);
     if (index === 1) assert.equal(await fill.isDisabled(),true);
    }
    if (moveFirst) {
     await at(...points[0]);
     const start=await screenPoint(...points[0]), end=await screenPoint(...moveFirst);
     await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:6});await page.mouse.up();await ready(page);
     await page.getByText(new RegExp(`^${points.length} points placed`)).waitFor();
     await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/3b-fill-by-points.png"});
    }
    await fill.click();await ready(page);await page.getByLabel("Round terrain corners",{exact:true}).check();await page.getByLabel("Feature name",{exact:true}).fill(name);await page.getByLabel("Terrain or location classification",{exact:true}).fill(classification);await ready(page);return await page.getByLabel("Geographic feature",{exact:true}).inputValue();
   }
   const shore:[number,number][]=[[2000,3000],[6500,1800],[9000,2400],[12000,1600],[14800,3400],[14000,5500],[16000,7800],[13500,9000],[14200,11800],[11200,14600],[9400,12900],[7000,13500],[6200,10400],[4100,10000],[3200,7600],[1400,6000]];
   const coast=await shape("Veyra coast","Sand",shore,"Landmass",[2750,3750]);const land=await shape("Veyra","Grass",shore.map(([x,y])=>[8500+(x-8500)*.96,8000+(y-8000)*.96]),"Continent");
   console.log("Native coast and continent complete");
   // Create a real World record using the existing authorized definition service.
   const picker=page.getByLabel("Feature World record",{exact:true}).locator("..").locator("..");await picker.getByText("Find or create a World location",{exact:true}).click();await picker.getByLabel("Location name",{exact:true}).fill("Veyra");await picker.getByLabel("Location type",{exact:true}).selectOption("continent");await picker.getByRole("button",{name:"Save World location",exact:true}).click();await page.waitForFunction(()=>Array.from(document.querySelectorAll('select[aria-label="Feature World record"]')).some(e=>(e as HTMLSelectElement).value!==""));const geographyId=await page.getByLabel("Feature World record",{exact:true}).inputValue();assert.ok(geographyId);
   await shape("Crown Range","Stone",[[6800,3600],[8300,3000],[10900,6000],[10100,7200],[8200,5700]],"Mountains");await shape("Velwood","Moss",[[4500,6500],[6500,5600],[9000,7400],[10300,9700],[8000,11300],[5000,9600]],"Forest");await shape("Southern sands","Sand",[[9000,11300],[11700,10400],[13100,11900],[11200,13800]],"Desert");await shape("Pale Reach","Snow",[[5600,2400],[8600,2100],[10700,2900],[8500,3500],[6500,3200]],"Tundra");
   await shape("East island","Grass",[[23000,5300],[25500,4800],[27300,6300],[26000,8500],[24000,7900]],"Island");
   const broad = await shape("Southern shelf","Grass",[[5100,15100],[23400,14900],[25100,15100],[16100,15700],[6200,15600]],"Landmass");
   const properties=page.getByRole("button",{name:"Properties panel",exact:true});
   const outline=page.getByRole("region",{name:"Geographic outline controls",exact:true});
   const finish=outline.getByRole("button",{name:"Finish outline",exact:true});
   await page.getByRole("button",{name:"Draw label",exact:true}).click();
   assert.equal(await finish.isEnabled(),false);
   await properties.click();
   await at(8500,8000);
   await outline.getByText("1 point placed.",{exact:true}).waitFor();
   await finish.click();
   await properties.click();
   await page.getByLabel("Feature name",{exact:true}).fill("VEYRA");
   await ready(page);
   await page.getByRole("button",{name:"Draw boundary",exact:true}).click();
   for(const p of [[7500,3400],[9300,5400],[9500,8000],[8500,10700]]as const)await at(p[0],p[1]);
   await outline.getByText("4 points placed.",{exact:true}).waitFor();
   await finish.click();
   await page.getByLabel("Feature name",{exact:true}).fill("Highland border");
   await page.getByLabel("Find tiles",{exact:true}).fill("Well");await page.getByRole("button",{name:"Well",exact:true}).click();await page.getByRole("button",{name:"Draw marker",exact:true}).click();await at(11000,9200);await page.getByRole("button",{name:"Finish outline",exact:true}).click();await page.getByLabel("Feature name",{exact:true}).fill("Port Vey");await ready(page);
   console.log("Native geographic features complete");
   // Refine the geographic base using the actual native brush at close zoom.
   await page.getByRole("button",{name:"Fit map",exact:true}).click();await ready(page);const detailBox=(await canvas.boundingBox())!,detailPoint={x:detailBox.x+detailBox.width*.35,y:detailBox.y+detailBox.height*.5};await page.mouse.move(detailPoint.x,detailPoint.y);for(let n=0;n<5;n++){await page.mouse.wheel(0,-1000);await ready(page);}await page.getByLabel("Find tiles",{exact:true}).fill("Dirt");await page.getByRole("button",{name:"Dirt",exact:true}).click();await page.getByRole("button",{name:"brush",exact:true}).click();await page.mouse.click(detailPoint.x,detailPoint.y);await ready(page);await page.getByRole("button",{name:"Fit map",exact:true}).click();await ready(page);
   // An unfinished outline must survive full-screen exit and an actual reload.
   await page.getByRole("button",{name:"Fill by points",exact:true}).click();
   await at(20000,12000);
   await at(20200,12000);
   await page.getByText(/^2 points placed\./).waitFor();
   await at(20200,12000);
   await page.getByText(/^2 points placed\./).waitFor();
   await page.getByLabel("Add points only",{exact:true}).check();
   await at(20200,12200);
   await page.getByText(/^3 points placed\./).waitFor();
   await page.getByRole("button",{name:"Remove last point",exact:true}).click();
   await page.getByLabel("Add points only",{exact:true}).uncheck();
   await page.getByRole("button",{name:"Exit Full Screen",exact:true}).click();await page.getByText(/^2 points placed\./).waitFor();await page.waitForTimeout(400);await page.reload();await ready(page);await page.getByRole("button",{name:/^Recover draft /}).first().click();await page.getByText(/^2 points placed\./).waitFor();await page.getByRole("button",{name:"Cancel outline",exact:true}).click();
   await page.getByRole("button",{name:"Full Screen",exact:true}).click();await ready(page);await page.getByRole("button",{name:"Fit map",exact:true}).click();await page.getByLabel("Geographic feature",{exact:true}).selectOption(land);await page.getByLabel("Feature name",{exact:true}).fill("Veyra continent");await page.getByRole("button",{name:"Save changes",exact:true}).click();await page.getByRole("status").filter({hasText:"Saved · revision 3"}).first().waitFor();await ready(page);
   const record=(await fixture.pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document;assert.equal(record.width,32768);assert.equal(record.height,16384);assert.equal(record.wrapEastWest,true);assert.equal(record.calibration.x,40000000/32768);assert.equal(record.calibration.y,19000000/16384);assert.equal(Object.keys(record.chunks).length,1);const overlay=(await fixture.pool.query("select body from world_pixel_chunk where hash=$1",[Object.values(record.chunks)[0]])).rows[0].body;assert.equal(overlay.version,2);assert.ok(overlay.runs.some((r:[number,number,{frame:number}])=>r[2].frame===1));assert.equal(record.geography.length,11);assert.equal(record.geography.find((f:{id:string})=>f.id===land).geographyId,geographyId);assert.equal((await fixture.pool.query("select kind,name from world_geography where id=$1",[geographyId])).rows[0].kind,"continent");
   const filledCoast=record.geography.find((f:{id:string})=>f.id===coast);
   assert.equal(filledCoast.kind,"terrain");assert.equal(filledCoast.points.length,shore.length);
   assert.ok(Math.abs(filledCoast.points[0].x-2750)<100 && Math.abs(filledCoast.points[0].y-3750)<100,"The saved filled coast includes the dragged corner without adding a point");
   const shelf = record.geography.find((f:{id:string})=>f.id===broad);
   assert.ok(Math.abs(shelf.points[1].x-23400)<100 && shelf.points[1].x-shelf.points[0].x>record.width/2,"The wrapped world saves the broad outline where the author placed it");
   assert.equal(record.layers[0].background.frame,6,"The world-size fill persisted as background terrain");
   await canvas.focus();await page.keyboard.down("ArrowRight");const sample=await page.evaluate(async()=>{const deltas:number[]=[];let prior=performance.now();for(let n=0;n<120;n++)await new Promise<void>(r=>requestAnimationFrame(now=>{deltas.push(now-prior);prior=now;r();}));deltas.sort((a,b)=>a-b);return{p95:deltas[Math.floor(deltas.length*.95)],sampledHeap:(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null};});await page.keyboard.up("ArrowRight");assert.ok(sample.p95<=100);if(sample.sampledHeap!==null)assert.ok(sample.sampledHeap<=512*1024*1024);await writeFile("artifacts/atlas-v2-major-pass-3/3b-native-performance.json",JSON.stringify(sample));await page.getByRole("button",{name:"Fit map",exact:true}).click();await ready(page);
   await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/3b-native-world.png"});
   await page.getByLabel("Geographic feature",{exact:true}).selectOption(land);
   await page.getByRole("button",{name:"Center on feature",exact:true}).click();
   for(let n=0;n<4;n++)await page.getByRole("button",{name:"Zoom in",exact:true}).click();
   await page.waitForTimeout(350);await ready(page);
   await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/3b-native-continent.png"});
   await page.getByRole("button",{name:"Exit Full Screen",exact:true}).click();await page.reload();await ready(page);assert.equal(await page.getByLabel("Geographic feature",{exact:true}).locator("option").count(),12);
   await page.getByRole("button",{name:"Full Screen",exact:true}).click();await ready(page);
   await page.getByRole("button",{name:"Fit map",exact:true}).click();await ready(page);
   const [,chunkX,chunkY] = Object.keys(record.chunks)[0].split(":").map(Number);
   const pinnedWindow = (url: URL) => url.pathname.endsWith("/pixel-maps") && url.searchParams.get("window") === "1";
   let release!: () => void;
   const paused = new Promise<void>(resolve => { release = resolve; });
   await page.route(pinnedWindow, async route => { await paused; await route.continue().catch(() => {}); });
   try {
    await page.getByRole("button",{name:"fill",exact:true}).click();
    const request = page.waitForRequest(req => pinnedWindow(new URL(req.url())));
    await at(chunkX * 32 + 16, chunkY * 32 + 16);
    await request;
    await page.getByText("Loading map area",{exact:true}).waitFor();
    await brush.click();
    await page.getByRole("status").filter({hasText:"Saved · revision 3"}).first().waitFor();
    assert.equal(await brush.getAttribute("aria-pressed"),"true");
    assert.equal(await page.getByRole("region",{name:"Review map edit",exact:true}).count(),0);
   } finally {
    release();
    await page.unroute(pinnedWindow);
   }
   assert.deepEqual((await fixture.pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document,record);assert.deepEqual(errors,[]);
   await page.getByRole("button",{name:"Exit Full Screen",exact:true}).click();
   await page.getByRole("navigation",{name:"World workspace",exact:true}).getByRole("button",{name:"Regions",exact:true}).click();
   const region=page.getByRole("heading",{name:/^Veyra.*place$/u}).locator("..");
   await region.getByText("Find in Atlas",{exact:true}).click();
   const linkedMap=region.getByRole("link",{name:/^Open Asterra.*native planet in Atlas$/u});
   await linkedMap.waitFor();
   const destination=new URL((await linkedMap.getAttribute("href"))!,page.url());
   assert.equal(destination.pathname,`/worlds/${worldId}`);
   assert.equal(destination.searchParams.get("pixelMap"),mapId);
   assert.equal(destination.searchParams.get("pixelMapExact"),"1");
   const ordinaryQuery=new URLSearchParams({timeline:destination.searchParams.get("timeline")!,knowledge:"ordinary",subject:JSON.stringify({kind:"region",id:geographyId})});
   const ordinary=await context.request.get(`${base}/api/worlds/${worldId}/atlas-discovery?${ordinaryQuery}`);
   assert.equal(ordinary.status(),200);
   assert.deepEqual((await ordinary.json()).pixelMaps,[]);
   const datedQuery=new URLSearchParams(ordinaryQuery);
   datedQuery.delete("knowledge");
   datedQuery.set("year","1500");
   const dated=await context.request.get(`${base}/api/worlds/${worldId}/atlas-discovery?${datedQuery}`);
   assert.equal(dated.status(),200);
   assert.deepEqual((await dated.json()).pixelMaps,[]);
   groups.push("native Regions links open the actual saved map inherited from a geographic feature; ordinary and dated views withhold current positions");
   await page.getByRole("navigation",{name:"World workspace",exact:true}).getByRole("button",{name:"Towns",exact:true}).click();
   await page.getByRole("button",{name:"Create Town",exact:true}).click();
   const townEditor=page.getByRole("dialog",{name:"Create Town",exact:true});
   await townEditor.getByLabel("Town name",{exact:true}).fill("Port Vey settlement");
   await townEditor.getByLabel("Town overview",{exact:true}).fill("A fictional harbor used to verify that saved profiles open immediately.");
   await townEditor.getByRole("button",{name:"Save and close",exact:true}).click();
   const townProfile=page.getByRole("article",{name:"Town details",exact:true});
   await townProfile.getByRole("heading",{name:"Port Vey settlement",exact:true}).waitFor();
   await townProfile.getByText("A fictional harbor used to verify that saved profiles open immediately.",{exact:true}).waitFor();
   assert.equal(await page.getByRole("region",{name:"Atlas Coming Soon",exact:true}).count(),0);
   groups.push("native Town save opens the acknowledged profile immediately and opens its exact settlement map through a saved structure");
   const townId=new URL(page.url()).searchParams.get("town");
   assert.ok(townId);
   const workspace=page.getByRole("navigation",{name:"World workspace",exact:true});
   await workspace.getByRole("button",{name:"Atlas",exact:true}).click();
   const townMap=await createMap(page,"Port Vey practice map","settlement","0",undefined,[64,48],"town");
   await chooseTile(page,"Well");
   await page.getByLabel("New structure name",{exact:true}).fill("Public well");
   await page.getByRole("button",{name:"Place structure",exact:true}).click();
   await clickCell(page,24,20);
   await page.getByLabel("Structure Town",{exact:true}).selectOption(townId);
   await page.getByRole("button",{name:"Save changes",exact:true}).click();
   await page.getByRole("status").filter({hasText:/^Saved.*revision 2$/u}).first().waitFor();
   await workspace.getByRole("button",{name:"Towns",exact:true}).click();
   await page.getByRole("navigation",{name:"Town list",exact:true}).getByRole("button",{name:/^Port Vey settlement ?/u}).click();
   await townProfile.getByText("Find in Atlas",{exact:true}).click();
   const throughStructure=townProfile.getByRole("link",{name:"Open Port Vey practice map in Atlas",exact:true});
   await throughStructure.waitFor();
   assert.equal(new URL((await throughStructure.getAttribute("href"))!,page.url()).searchParams.get("pixelMap"),townMap);

   const shops=page.getByRole("button",{name:"Shops",exact:true});
   await shops.click();
   await page.getByRole("button",{name:"Create Shop",exact:true}).click();
   const shopEditor=page.getByRole("dialog",{name:"Create Shop",exact:true});
   const shopName="Port Vey trade kiosk";
   await shopEditor.getByLabel("Shop name",{exact:true}).fill(shopName);
   await shopEditor.getByRole("button",{name:"Towns & entrances",exact:true}).click();
   await shopEditor.getByLabel("Initial Town (optional)",{exact:true}).selectOption(townId);
   await shopEditor.getByRole("button",{name:"Save and close",exact:true}).click();
   const shopProfile=page.getByRole("heading",{name:shopName,exact:true}).locator("xpath=ancestor::article[1]");
   const finders=shopProfile.locator("summary").filter({hasText:/^Find in Atlas$/u});
   await finders.first().click();
   await shopProfile.getByText(/No geographic relationship or map representation is established/u).waitFor();

   await page.goto(`${base}/worlds/${worldId}?tab=atlas&pixelMap=${townMap}&pixelMapExact=1`);
   const object=page.getByLabel("Selected object",{exact:true});
   const wellOption=object.locator("option").filter({hasText:/^Public well/u});
   await wellOption.waitFor({state:"attached"});
   await object.selectOption((await wellOption.getAttribute("value"))!);
   const shopChoice=page.getByLabel("Structure Shop",{exact:true});
   await shopChoice.selectOption({label:`${shopName} · location/place`});
   await page.getByRole("button",{name:"Save changes",exact:true}).click();
   await page.getByRole("toolbar",{name:"Map view and history",exact:true}).getByRole("status").filter({hasText:/^Saved.*revision 3$/u}).waitFor();
   await workspace.getByRole("button",{name:"Towns",exact:true}).click();
   await shops.click();
   // Shops reloads its profiles after Atlas navigation. Wait for both native
   // disclosures before enumerating them and checking their saved map links.
   await finders.nth(1).waitFor();
   assert.equal(await finders.count(),2);
   for(const finder of await finders.all()){
     if(await finder.locator("..").getAttribute("open")===null)await finder.click();
     const linkedMap=finder.locator("..").getByRole("link",{name:"Open Port Vey practice map in Atlas",exact:true});
     await linkedMap.waitFor();
     assert.equal(new URL((await linkedMap.getAttribute("href"))!,page.url()).searchParams.get("pixelMap"),townMap);
   }
   groups.push("Shop and branch Find in Atlas follow the saved current structure; sharing its Town alone reveals no map");
   groups.push("actual 32768 by 16384 planet with independent calibration, one visible world at widescreen fit and seamless east/west wrap","native fill preview and sparse background replacement across the whole world","native Brush and pinned artwork are reachable during fill review; Brush cancels a fill while a saved chunk is deliberately delayed","native fill by points with movable corners and a wide outline that spans more than half the wrapped world; the editable coast, mountains, forest, desert, tundra, islands, labels, borders and marker remain sparse","native continent definition and stable geographic association; full-screen outline recovery through actual IndexedDB reload; explicit database save and exact reopen");
  }catch(error){await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/3b-native-failure.png"});console.error("Native page errors",errors);throw error;}finally{await context.close();}
 });
});await writeFile("artifacts/atlas-v2-major-pass-3/3b-construction-browser-results.json",JSON.stringify({passed:true,groups},null,2));console.log(JSON.stringify({passed:true,groups},null,2));}
main().catch(e=>{console.error(e);process.exitCode=1;});
