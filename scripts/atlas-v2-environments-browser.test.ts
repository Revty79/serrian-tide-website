import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { PDFDocument } from "pdf-lib";
import type { Locator, Page, Request } from "playwright-core";
import sharp from "sharp";
import { bundledArtwork, bundledArtworkDownload, bundledArtworkImage } from "../src/features/map-rendering/bundled-artwork";
import type { MapDocument } from "../src/features/map-rendering/map-document";
import { MAP_FAMILIES } from "../src/features/map-rendering/map-family";
import { defaultPixelExportRendering, type PixelMapExportOptions } from "../src/features/map-rendering/pixel-map-export";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { chooseTile, clickCell, createMap, ready, saveMap } from "./atlas-v2-native-map-actions";

const evidence = "artifacts/atlas-v2-major-pass-5/environments";
const user = "environment-owner";
const username = "environmentfixture";
const password = "Owned-Environment-Browser-Only!";
type Scope = { id: string; name: string; document: MapDocument };
type Point = readonly [number,number];

const button = (page:Page, name:string) => page.getByRole("button",{name,exact:true});
const label = (page:Page, name:string) => page.getByLabel(name,{exact:true});
const canvas = (page:Page, name:string) => page.getByRole("region",{name:`Map canvas: ${name}`,exact:true});

async function expand(summary:Locator){
  if(!await summary.evaluate(element=>element.closest("details")!.open))await summary.click();
}

async function useCollection(page:Page, slug:string){
  await expand(page.getByText("Built-in starter artwork",{exact:true}));
  const show = label(page,"Show all collections");
  if(!await show.isChecked()){
    await expand(page.getByText("Filter artwork",{exact:true}));
    await show.check();
  }
  const pack=bundledArtwork.find(entry=>entry.slug===slug)!;
  await button(page,`Use ${pack.name}`).click();
  assert.equal(await label(page,"Map artwork collection").inputValue(),pack.asset.id);
}

async function pathway(page:Page, tool:string, points:readonly Point[], name:string, floor=false){
  await button(page,tool).click();
  for(const [x,y] of points)await clickCell(page,x,y);
  await button(page,floor ? "Finish path" : tool === "Fill by points" ? "Fill outlined area" : "Finish outline").click();
  await label(page,"Feature name").fill(name);
}

async function marker(page:Page, tile:string, point:Point, name:string){
  await chooseTile(page,tile);
  await pathway(page,"Draw marker",[point],name);
}

async function room(page:Page, tile:string, corners:readonly [Point,Point], name:string){
  await chooseTile(page,tile);
  await button(page,"Draw room").click();
  for (const [x,y] of corners)await clickCell(page,x,y);
  await label(page,"Feature name").fill(name);
}

async function object(page:Page, tile:string, point:Point){
  await chooseTile(page,tile);
  await button(page,"object").click();
  await clickCell(page,...point);
}

async function structure(page:Page,tile:string,point:Point,name:string,mobile=false){
  await chooseTile(page,tile);
  await label(page,"New structure name").fill(name);
  await button(page,"Place structure").click();
  await clickCell(page,...point);
  if(mobile)await label(page,"Mobile structure").check();
}

async function linkParent(page:Page,parent:Scope,point:Point,featureName?:string,kind:"feature"|"object"="feature"){
  await expand(page.getByText("Parent map and footprint",{exact:true}));
  await label(page,"Parent map").selectOption(parent.id);
  if(featureName){
    await label(page,"Footprint type").selectOption(kind);
    await label(page,"Parent feature").selectOption({label:featureName});
  }else{
    await label(page,"Parent x").fill(String(point[0]));
    await label(page,"Parent y").fill(String(point[1]));
  }
  await button(page,"Apply parent link to draft").click();
}

async function addEntrance(page:Page,name:string,map:Scope,from:Point,to:Point){
  await button(page,"Add entrance").click();
  await label(page,"Entrance name").fill(name);
  await label(page,"Start column").fill(String(from[0]));
  await label(page,"Start row").fill(String(from[1]));
  await label(page,"Destination map").selectOption(map.id);
  await label(page,"Destination column").fill(String(to[0]));
  await label(page,"Destination row").fill(String(to[1]));
  await button(page,"Save entrance").click();
  await page.getByRole("status").filter({hasText:"Entrance saved."}).waitFor();
}

async function detailLevel(page:Page,name:string,order:number){
  await expand(page.getByText("Add a level",{exact:true}));
  await label(page,"New level name").fill(name);
  await label(page,"New level order").fill(String(order));
  await button(page,"Create level").click();
  await canvas(page,name).waitFor();
  await ready(page);
  return label(page,"Open map").inputValue();
}

async function main(){
  await mkdir(evidence,{recursive:true});
  await withAtlasV2Database(async fixture=>{
    const householdPack=bundledArtwork.find(pack=>pack.slug==="household")!;
    const {pool}=fixture;
    await pool.query('insert into "user"(id,name,email,username,display_username,email_verified) values($1,$1,$2,$3,$3,true)',[user,`${user}@example.invalid`,username]);
    await pool.query("insert into user_role(user_id,role) values($1,'god'),($1,'player')",[user]);
    await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values('environment-password','local:credential',$1,'credential',$1,$2,now())",[user,await hashPassword(password)]);
    const sessionId="environment-artwork-guard-session";
    await pool.query("insert into session(id,token,user_id,expires_at,updated_at) values($1,$1,$2,(clock_timestamp() at time zone 'UTC')+interval '2 hours',now())",[sessionId,user]);
    const {previewArtworkZip}=await import("../src/features/worlds/artwork-library-service");
    const {withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context");
    const householdZip=await readFile(`public${bundledArtworkDownload(householdPack)}`);
    async function verifyBuiltInImportDoesNotReservePrivateArtwork() {
      const request=randomUUID();
      const preview=withWorldRequestAuthority({userId:user,sessionId,proof:null,review:false,operationId:request,reads:new Map()},()=>previewArtworkZip(user,request,householdZip,false,false));
      await assert.rejects(preview,/is a built-in collection/);
      assert.equal((await pool.query("select 1 from artwork_operation where id=$1",[request])).rowCount,0);
      assert.equal((await pool.query("select 1 from atlas_asset where id=$1",[householdPack.asset.id])).rowCount,0);
    }
    const readBuiltIns=async()=>(await fixture.pool.query("select asset_id,version,columns,rows,images from atlas_pixel_bundled_artwork order by asset_id,version")).rows;
    const ledger=async()=>(await fixture.pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;
    const oldLedger=await ledger();
    assert.equal(oldLedger.length,187);
    const oldBuiltIns=await readBuiltIns();
    assert.ok(oldBuiltIns.length>0&&!oldBuiltIns.some(row=>row.asset_id===householdPack.asset.id));
    await verifyBuiltInImportDoesNotReservePrivateArtwork();
    await fixture.migrateCurrent();
    const nextLedger=await ledger();
    assert.equal(nextLedger.length,196);
    assert.deepEqual(nextLedger.slice(0,oldLedger.length),oldLedger);
    const nextBuiltIns=await readBuiltIns();
    assert.deepEqual(nextBuiltIns.filter(row=>row.asset_id!==householdPack.asset.id),oldBuiltIns);
    assert.deepEqual(nextBuiltIns.find(row=>row.asset_id===householdPack.asset.id),{
      asset_id:householdPack.asset.id,version:1,columns:4,rows:4,images:householdPack.output,
    });
    await verifyBuiltInImportDoesNotReservePrivateArtwork();
    const {createWorld}=await import("../src/features/worlds/world-service");
    const maps=await import("../src/features/worlds/pixel-map-service");
    const worldId=await createWorld(user,{name:"Windward Reach qualification"});
    const saves: Array<{name:string;id:string;family:string;canvasMs:number;requests:{sheets:string[];mapPaths:string[];bytes:number};bytes:number;revision:number;performance?:{panP95:number;usedHeap:number|null}}> = [];
    const all: Scope[]=[];

    await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base,serverMemory)=>{
      const context=await browser.newContext({viewport:{width:1680,height:1050},acceptDownloads:true});
      const page=await context.newPage();
      page.setDefaultTimeout(20000);
      const errors:string[]=[];
      page.on("pageerror",error=>errors.push(error.message));
      page.on("console",message=>{if(/two children with the same key/i.test(message.text()))errors.push(message.text());});
      const resourcePaths=new Set<string>();
      const pending = new Set<Request>();
      let npcRequests = 0;
      page.on("request", request => {
        pending.add(request);
        if (new URL(request.url()).pathname === "/worlds/npcs") npcRequests++;
      });
      page.on("requestfinished", request => pending.delete(request));
      page.on("requestfailed", request => pending.delete(request));
      page.on("request",request=>{const path=new URL(request.url()).pathname;if(path.includes("/environments/"))resourcePaths.add(path);});
      try{
        const login=await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}});
        assert.equal(login.status(),200);
        const artwork=await context.newPage();
        await artwork.goto(`${base}/artwork`);
        const localImage=await sharp({create:{width:64,height:64,channels:4,background:"#8e673d"}}).png().toBuffer();
        await artwork.getByText("Advanced upload and portable ZIPs",{exact:true}).click();
        const [chooser]=await Promise.all([artwork.waitForEvent("filechooser"),button(artwork,"Browse files").click()]);
        await chooser.setFiles({name:"windward-service-plate.png",mimeType:"image/png",buffer:localImage});
        await artwork.getByRole("status").filter({hasText:"windward-service-plate.png"}).waitFor();
        await label(artwork,"Collection name").fill("Windward fixture artwork");
        await label(artwork,"Asset name").fill("Windward service plate");
        await label(artwork,"Artwork kind").selectOption("tile-sheet");
        await artwork.getByText("Source and usage rights",{exact:true}).click();
        for(const [field,value]of Object.entries({creator:"Owned Windward fixture",copyright:"Original synthetic fixture",name:"Fixture permission",url:"https://example.invalid/fixture",source:"Original owned test raster",credits:"Owned Windward fixture",terms:"This owned qualification fixture permits placement and image or print export."})){
          await label(artwork,`License ${field}`).fill(value);
        }
        await label(artwork,"Artwork acquisition").selectOption("no-cost");
        for(const capability of ["display","modify","recipients","export"])await label(artwork,`License permits ${capability}`).check();
        await artwork.getByLabel("I created all uploaded artwork",{exact:false}).check();
        await button(artwork,"Validate and preview").click();
        await button(artwork,"Import collection").click();
        const reviewArtwork=button(artwork,"Review rights for sharing");
        await reviewArtwork.waitFor();
        artwork.once("dialog",dialog=>{void dialog.accept();});
        await reviewArtwork.click();
        await artwork.getByRole("status").filter({hasText:"Artwork rights reviewed"}).waitFor();
        const custom=(await pool.query("select c.id,v.manifest from artwork_collection c join artwork_collection_version v on v.collection_id=c.id where c.owner_id=$1",[user])).rows[0];
        await artwork.close();
        await page.bringToFront();
        await page.goto(`${base}/worlds/${worldId}?tab=atlas`);
        await page.getByText("You are editing",{exact:true}).waitFor();

        for(const pack of bundledArtwork){
          for(const pixels of [32,64,128] as const){
            const image=await context.request.get(`${base}${bundledArtworkImage(pack,pixels)}`);
            assert.equal(image.status(),200);
            const content=await image.body();
            assert.equal(createHash("sha256").update(content).digest("hex"),pack.output[pixels].sha256);
            assert.equal(content.length,pack.output[pixels].bytes);
          }
          assert.equal((await context.request.get(`${base}${bundledArtworkDownload(pack)}`)).status(),200);
        }

        async function start(name:string,family:string,background="blank",scale?:"au"|"ly",size:[number,number]=[64,48],settlement?:string){
          if(await button(page,"Exit Full Screen").count())await button(page,"Exit Full Screen").click();
          const id=await createMap(page,name,family,background,scale,size,settlement);
          await button(page,"Full Screen").click();
          await ready(page);
          return id;
        }

        async function finish(id:string,name:string,revision=2){
          const saveRequest=page.waitForRequest(request=>request.method()==="POST"&&new URL(request.url()).pathname.endsWith("/pixel-maps"));
          await saveMap(page,revision);
          const bytes=(await saveRequest).postDataBuffer()!.length;
          const current=await maps.getPixelMap(user,worldId,id,undefined,false,true);
          assert.equal(current.revision,revision);
          assert.ok(current.document.geography?.length||current.document.objects.length,"This fixture must contain actual authored artwork or geometry");
          await page.screenshot({path:`${evidence}/${name.toLowerCase().replaceAll(/[^a-z0-9]+/g,"-")}.png`});
          await page.evaluate(()=>performance.clearResourceTimings());
          const loadedMapIds=new Set<string>();
          const trackManifest=(request:Request)=>{
            const url=new URL(request.url()),mapId=url.searchParams.get("id");
            if(mapId&&url.pathname.endsWith("/pixel-maps")&&url.searchParams.get("manifest")==="1")loadedMapIds.add(mapId);
          };
          page.on("request",trackManifest);
          const started=performance.now();
          const manifest=page.waitForResponse(response=>{
            const url=new URL(response.url());
            return url.pathname.endsWith("/pixel-maps")&&url.searchParams.get("manifest")==="1"&&url.searchParams.get("id")===id;
          });
          try{
            await button(page,"Reload saved map").click();
            const response=await manifest;
            assert.equal(response.status(),200);
            assert.equal(await response.finished(),null);
            await canvas(page,name).waitFor();
            await ready(page);
          }finally{page.off("request",trackManifest);}
          const transfers=await page.evaluate(()=>{
            const fetches=performance.getEntriesByType("resource") as PerformanceResourceTiming[];
            const urls=fetches.map(entry=>new URL(entry.name));
            return {sheets:[...new Set(urls.map(url=>url.pathname).filter(path=>path.includes("/environments/")))],bytes:fetches.reduce((total,entry)=>total+entry.transferSize,0)};
          });
          const measured={...transfers,mapPaths:[...loadedMapIds]};
          assert.deepEqual(measured.mapPaths,[id],"Reopening a floor or map loads its own manifest without loading every connection");
          assert.equal(await label(page,"Open map").inputValue(),id);
          assert.deepEqual((await maps.getPixelMap(user,worldId,id,undefined,false,true)).document,current.document);
          const canvasMs=Math.round(performance.now()-started);
          let sample:typeof saves[number]["performance"];
          if(["galaxy","star-system","interior","underground","mobile","tactical"].includes(current.document.family)){
            await button(page,"Zoom in").click();
            await canvas(page,name).focus();
            await page.keyboard.down("ArrowRight");
            try{
              sample=await page.evaluate(async()=>{
                let previous=performance.now();
                const frames:number[]=[];
                for(let index=0;index<120;index++)await new Promise<void>(resolve=>requestAnimationFrame(now=>{frames.push(now-previous);previous=now;resolve();}));
                frames.sort((a,b)=>a-b);
                const details=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory;
                return {panP95:frames[Math.floor(frames.length*.95)],usedHeap:details?.usedJSHeapSize??null};
              });
            }finally{await page.keyboard.up("ArrowRight");}
            console.log(`${name} pan p95 ${sample.panP95.toFixed(1)} ms, sampled heap ${sample.usedHeap??"unavailable"}`);
            assert.ok(sample.panP95<=100,`${name} pan p95 ${sample.panP95} ms exceeds 100 ms`);
            if(sample.usedHeap!==null)assert.ok(sample.usedHeap<=512*1024*1024,`${name} exceeds 512 MiB of browser heap`);
          }
          saves.push({name,id,family:current.document.family,revision,canvasMs,bytes,requests:measured,performance:sample});
          const scope={id,name,document:current.document};
          all.push(scope);
          console.log(`Saved and reopened ${name}`);
          return scope;
        }

        const galaxyId=await start("Windward galaxy","galaxy","blank","ly");
        assert.equal(npcRequests, 0, "Opening Atlas must not fetch the Campaign NPC workspace");
        await marker(page,"Spiral galaxy",[24,22],"Windward spiral");
        await marker(page,"Nebula",[37,17],"Blue Lantern Nebula");
        await marker(page,"Celestial waypoint",[34,29],"Windward system");
        const galaxy=await finish(galaxyId,"Windward galaxy");
        assert.deepEqual(galaxy.document.calibration,{unit:"ly",x:1,y:1});
        assert.equal(await label(page,"Grid").isChecked(),false);
        assert.equal([...resourcePaths].filter(path=>path.includes("tiles-")).length,2,"A first galaxy must load only its two pinned starter sheets");

        const systemId=await start("Windward system","star-system","blank","au");
        await marker(page,"Golden sun",[31,24],"Ember Sun");
        await marker(page,"Terrestrial planet",[41,25],"Caldera");
        await marker(page,"Cratered moon",[45,28],"Tide Moon");
        await marker(page,"Ringed planet",[19,16],"Glass Giant");
        await pathway(page,"Draw boundary",[[17,20],[22,14],[36,14],[43,19],[44,26],[35,33],[22,32],[16,27]],"Inner orbit");
        await label(page,"Closed border").check();
        await marker(page,"Orbital station",[43,33],"Caldera orbital station");
        await linkParent(page,galaxy,[34,29],"Windward system");
        const system=await finish(systemId,"Windward system");
        assert.deepEqual(system.document.calibration,{unit:"au",x:1,y:1});

        const planetId=await start("Caldera planetary map","world","5");
        await useCollection(page,"terrain");
        await chooseTile(page,"Deciduous forest");
        await pathway(page,"Fill by points",[[15,15],[24,12],[31,9],[44,13],[48,18],[44,22],[50,27],[46,32],[38,36],[27,35],[23,30],[16,33],[13,26],[18,22]],"Windward continent");
        await chooseTile(page,"Snowy tundra");
        await pathway(page,"Fill by points",[[6,7],[10,4],[20,4],[26,5],[36,7],[27,10],[22,12],[12,11]],"Polar shore");
        await chooseTile(page,"Desert dunes");
        await pathway(page,"Fill by points",[[19,23],[27,22],[33,25],[29,31],[20,29]],"Red Salt Desert");
        await chooseTile(page,"Coastal shallows");
        await pathway(page,"Fill by points",[[30,15],[35,14],[38,17],[36,20],[31,19]],"Lighthouse Lake");
        await linkParent(page,system,[41,25],"Caldera");
        const planet=await finish(planetId,"Caldera planetary map");

        const skyId=await start("Caldera night sky","sky-chart");
        await marker(page,"Blue star",[22,18],"Lantern's point");
        await marker(page,"White star",[30,24],"Lantern's handle");
        await marker(page,"Red star",[36,18],"Lantern's flame");
        await pathway(page,"Draw boundary",[[22,18],[30,24],[36,18]],"The Lantern");
        await label(page,"Show name on map").check();
        const locationBox=page.getByText("Find or create a World location",{exact:true}).filter({visible:true}).last();
        await expand(locationBox);
        const location=page.locator("details[open]").filter({has:locationBox}).filter({has:label(page,"World location")}).last();
        await location.getByLabel("Location name",{exact:true}).fill("Caldera night-sky observatory");
        await location.getByRole("button",{name:"Save World location",exact:true}).click();
        await page.waitForFunction(()=>!!(document.querySelector('select[aria-label="World location"]') as HTMLSelectElement)?.value);
        await linkParent(page,planet,[46,25]);
        const sky=await finish(skyId,"Caldera night sky");
        assert.ok((await maps.getPixelMap(user,worldId,skyId,undefined,false,true)).geographyId);

        const constellationId=await start("The Lantern constellation","constellation");
        await marker(page,"Blue star",[22,18],"Lantern's point");
        await marker(page,"Red star",[37,25],"Lantern's flame");
        await pathway(page,"Draw boundary",[[22,18],[37,25]],"Lantern figure");
        await linkParent(page,sky,[30,24]);
        await finish(constellationId,"The Lantern constellation");

        const continentId=await start("Windward continent","continental","5");
        await useCollection(page,"terrain");
        await chooseTile(page,"Agricultural fields");
        await pathway(page,"Fill by points",[[10,14],[28,8],[43,11],[51,24],[38,37],[16,33]],"Eastern basin");
        await useCollection(page,"settlement");
        await marker(page,"Mountain ridge marker",[27,17],"Greywall Range");
        await linkParent(page,planet,[25,20],"Windward continent");
        const continent=await finish(continentId,"Windward continent");

        const regionId=await start("Eastern basin","regional","0");
        await useCollection(page,"terrain");
        await chooseTile(page,"Coastal shallows");
        await pathway(page,"Fill by points",[[39,9],[55,12],[57,36],[42,39],[36,25]],"Eastern harbour");
        await useCollection(page,"settlement");
        await marker(page,"Fortified tower",[24,24],"Lanternhaven");
        await linkParent(page,continent,[27,24],"Eastern basin");
        const region=await finish(regionId,"Eastern basin");

        const villageId=await start("Lanternhaven","settlement","0",undefined,[64,48],"village");
        await useCollection(page,"settlement");
        await structure(page,"Timber tavern",[29,21],"Lamplighter Tavern");
        await structure(page,"Red-roof shop",[37,24],"Mercer Shop");
        await structure(page,"Fortified tower",[22,18],"Harbour watch");
        await label(page,"Map artwork collection").selectOption("starter");
        await structure(page,"Cottage",[23,31],"Caretaker cottage");
        await linkParent(page,region,[24,24],"Lanternhaven");
        const village=await finish(villageId,"Lanternhaven");

        const modernId=await start("Harbor Junction","settlement","0",undefined,[64,48],"modern urban area");
        await useCollection(page,"settlement");
        await structure(page,"Office block",[27,20],"Harbor administration");
        await structure(page,"Corner supermarket",[37,25],"Market Square");
        await structure(page,"Rail crossing",[23,28],"Rail junction");
        await linkParent(page,region,[32,20]);
        const modern=await finish(modernId,"Harbor Junction");

        const colonyId=await start("Caldera research colony","settlement","2",undefined,[64,48],"science-fiction colony");
        await useCollection(page,"settlement");
        await structure(page,"Frontier habitat",[22,22],"Crew habitat");
        await structure(page,"Greenhouse dome",[34,23],"Food dome");
        await structure(page,"Technology station",[42,28],"Observation station");
        await linkParent(page,region,[36,30]);
        const colony=await finish(colonyId,"Caldera research colony");

        const groundsId=await start("Lamplighter Tavern grounds","building","0");
        await useCollection(page,"settlement");
        await structure(page,"Timber tavern",[29,21],"Lamplighter Tavern");
        await label(page,"Map artwork collection").selectOption("starter");
        await chooseTile(page,"Road isolated");
        await pathway(page,"Draw route",[[19,30],[29,30],[29,23]],"Tavern lane");
        await linkParent(page,village,[29,21],"Lamplighter Tavern","object");
        const grounds=await finish(groundsId,"Lamplighter Tavern grounds");
        await label(page,"Selected object").selectOption(grounds.document.objects[0].id);
        await button(page,"Create interior map").click();
        const tavernName="Lamplighter Tavern interior";
        await canvas(page,tavernName).waitFor();
        await ready(page);
        const tavernId=await label(page,"Open map").inputValue();
        await room(page,"Wood floor",[[18,14],[42,31]],"Taproom");
        await chooseTile(page,"Stone wall east–west");
        await pathway(page,"Draw wall",[[18,14],[42,14]],"Street wall",true);
        await chooseTile(page,"Closed door");
        await button(page,"Place door").click();
        await clickCell(page,30,14);
        await useCollection(page,"interiors");
        await object(page,"Tavern counter",[24,19]);
        await object(page,"Bookshelf",[33,20]);
        await object(page,"Worktable",[31,23]);
        await object(page,"Stone brazier",[35,18]);
        const tavern=await finish(tavernId,tavernName);
        assert.deepEqual(tavern.document.parent,{mapId:grounds.id,anchor:{kind:"object",id:grounds.document.objects[0].id}});
        await addEntrance(page,"Taproom street door",village,[30,14],[29,21]);
        const cellarId=await detailLevel(page,"Lamplighter cellar",-1);
        await room(page,"Stone floor",[[18,13],[40,29]],"Cellar stocks");
        await object(page,"Barrel",[28,18]);
        const cellar=await finish(cellarId,"Lamplighter cellar");
        await addEntrance(page,"Cellar stair",tavern,[27,21],[21,23]);
        const innId=await detailLevel(page,"Lamplighter upper floor",1);
        await room(page,"Wood floor",[[22,13],[41,31]],"Guest room");
        await object(page,"Bed",[28,20]);
        const inn=await finish(innId,"Lamplighter upper floor");
        await addEntrance(page,"Guest stair",tavern,[25,20],[24,22]);
        assert.deepEqual([cellar.document.level?.rootId,inn.document.level?.rootId],[tavern.id,tavern.id]);

        await label(page,"Open map").selectOption(village.id);
        await canvas(page,village.name).waitFor();
        await ready(page);
        const cottage=village.document.objects.find(object=>object.structure?.name==="Caretaker cottage")!;
        assert.ok(cottage);
        await label(page,"Selected object").selectOption(cottage.id);
        await button(page,"Create interior map").click();
        const cottageName="Caretaker cottage interior";
        await canvas(page,cottageName).waitFor();
        await ready(page);
        const cottageId=await label(page,"Open map").inputValue();
        await room(page,"Wood floor",[[28,13],[34,21]],"Dining floor");
        await room(page,"Wood floor",[[18,22],[34,34]],"Living and entry floor");
        await room(page,"Stone floor",[[18,13],[27,21]],"Kitchen floor");
        await room(page,"Wood floor",[[35,13],[46,24]],"Bedroom floor");
        await room(page,"Stone floor",[[35,25],[46,34]],"Bathroom floor");
        await chooseTile(page,"Timber wall east–west");
        await pathway(page,"Draw wall",[[18,13],[46,13],[46,34],[18,34],[18,13]],"Cottage perimeter",true);
        await chooseTile(page,"Wood floor");
        await button(page,"Lay floor inside walls").click();
        await label(page,"Feature name").fill("Cottage foundation");
        await chooseTile(page,"Timber wall east–west");
        await pathway(page,"Draw wall",[[34,13],[34,34]],"Private rooms partition",true);
        await pathway(page,"Draw wall",[[34,24],[46,24]],"Bathroom partition",true);
        await chooseTile(page,"Window");
        await button(page,"Place window").click();
        await clickCell(page,45,18);
        await label(page,"Feature name").fill("East window");
        await chooseTile(page,"Closed door");
        await button(page,"Place door").click();
        await clickCell(page,27,34);
        await label(page,"Feature name").fill("Front door");
        await clickCell(page,33,18);
        await label(page,"Feature name").fill("Bedroom door");
        await clickCell(page,33,29);
        await label(page,"Feature name").fill("Bathroom door");
        await chooseTile(page,"Stairs down");
        await button(page,"Place stairs").click();
        await clickCell(page,31,29);
        await object(page,"Bed",[41,16]);
        await object(page,"Table",[30,16]);
        await object(page,"Chair",[30,15]);
        await object(page,"Chair",[31,16]);
        await object(page,"Crate",[25,19]);
        await useCollection(page,"interiors");
        await object(page,"Bookshelf",[41,21]);
        await useCollection(page,"household");
        await object(page,"Cast iron stove",[19,15]);
        await object(page,"Kitchen sink",[22,15]);
        await object(page,"Kitchen prep counter",[25,15]);
        await object(page,"Pantry icebox",[19,19]);
        await object(page,"Ceramic toilet",[44,28]);
        await object(page,"Bathroom washbasin",[37,27]);
        await object(page,"Claw-foot bathtub",[43,31]);
        await object(page,"Woven rug",[24,29]);
        await object(page,"Two-seat settee",[23,27]);
        await object(page,"Leather armchair",[27,29]);
        const cottageInterior=await finish(cottageId,cottageName);
        const fittedWindow=cottageInterior.document.geography?.find(feature=>feature.name==="East window");
        assert.ok(fittedWindow?.kind==="terrain");
        assert.deepEqual(fittedWindow.points[0],{x:46,y:18});
        assert.deepEqual(cottageInterior.document.parent,{mapId:village.id,anchor:{kind:"object",id:cottage.id}});
        assert.deepEqual(cottageInterior.document.geography?.filter(feature=>feature.floorPlan?.role==="room").map(feature=>feature.name),["Cottage foundation","Dining floor","Living and entry floor","Kitchen floor","Bedroom floor","Bathroom floor"]);
        assert.equal(cottageInterior.document.objects.length,16);
        const fixtures=cottageInterior.document.objects.filter(object=>object.tile.artwork===householdPack.asset.id);
        assert.deepEqual(fixtures.map(object=>[object.tile.frame,object.width,object.height,object.anchorX,object.anchorY]),
          [0,1,2,3,4,5,6,10,8,9].map(index=>[index,...householdPack.asset.frames[index].footprint,...householdPack.asset.frames[index].anchor]));
        await label(page,"Grid").uncheck();
        await button(page,"Fit map").click();
        for(let n=0;n<3;n++)await button(page,"Zoom out").click();
        await ready(page);
        await page.screenshot({path:`${evidence}/caretaker-cottage-wide.png`});
        for(let n=0;n<6;n++)await button(page,"Zoom in").click();
        await ready(page);
        await page.screenshot({path:`${evidence}/caretaker-cottage-detail.png`});

        const cottageBasementName="Caretaker cottage basement";
        const cottageBasementId=await detailLevel(page,cottageBasementName,-1);
        await room(page,"Stone floor",[[18,12],[40,32]],"Cellar floor");
        await chooseTile(page,"Stone wall east–west");
        await pathway(page,"Draw wall",[[18,12],[40,12],[40,32],[18,32],[18,12]],"Cellar perimeter",true);
        await chooseTile(page,"Stairs down");
        await button(page,"Place stairs").click();
        await clickCell(page,31,27);
        await object(page,"Barrel",[23,18]);
        const cottageBasement=await finish(cottageBasementId,cottageBasementName);
        assert.equal(cottageBasement.document.level?.rootId,cottageInterior.id);
        await addEntrance(page,"Cottage basement stair",cottageInterior,[31,27],[31,29]);
        for(const [target,x,y] of [[cottageName,31.5,29.5],[cottageBasementName,31.5,27.5]] as const){
          await button(page,`Go to ${target}`).click();
          const destination=canvas(page,target);
          await destination.waitFor();
          await ready(page);
          const camera=JSON.parse((await destination.getAttribute("data-map-camera"))!);
          assert.ok(Math.abs(camera.x-x)<.001&&Math.abs(camera.y-y)<.001);
        }

        await label(page,"Open map").selectOption(modern.id);
        await canvas(page,modern.name).waitFor();
        await ready(page);
        await label(page,"Selected object").selectOption(modern.document.objects[0].id);
        await button(page,"Create interior map").click();
        const officeName="Harbor administration interior";
        await canvas(page,officeName).waitFor();
        await ready(page);
        const officeId=await label(page,"Open map").inputValue();
        await room(page,"Stone floor",[[18,12],[30,26]],"Public enquiries");
        await room(page,"Stone floor",[[34,14],[45,31]],"Staff records");
        await useCollection(page,"interiors");
        await object(page,"Office desk",[25,18]);
        await object(page,"Office partition",[38,22]);
        await expand(page.getByText("Object properties",{exact:true}));
        await page.locator('details[aria-label="Object properties"]').getByLabel("Cover",{exact:true}).fill("Tall modular office partition.");
        await object(page,"Diner booth",[21,20]);
        await object(page,"Industrial shelves",[42,18]);
        const officeLocation=page.getByText("Find or create a World location",{exact:true}).filter({visible:true}).last();
        await expand(officeLocation);
        await page.getByRole("group",{name:"Create a linked World definition"}).filter({visible:true}).last().getByLabel("Location name",{exact:true}).fill("Harbor administration building");
        await page.getByRole("button",{name:"Save World location",exact:true}).filter({visible:true}).last().click();
        await page.waitForFunction(()=>!!(document.querySelector('select[aria-label="World location"]') as HTMLSelectElement)?.value);
        const office=await finish(officeId,officeName);
        await addEntrance(page,"Administration access",modern,[24,13],[27,20]);
        assert.ok((await maps.getPixelMap(user,worldId,officeId,undefined,false,true)).geographyId);
        assert.equal(office.document.objects[1].mechanics.cover,"Tall modular office partition.");

        const dungeonId=await start("Windward dungeon","underground");
        await useCollection(page,"terrain");
        await room(page,"Weathered masonry",[[16,12],[29,25]],"Guard chamber");
        await room(page,"Weathered masonry",[[32,27],[45,37]],"Vault chamber");
        await chooseTile(page,"Weathered masonry");
        await pathway(page,"Draw corridor",[[26,23],[33,23],[33,28]],"Guard corridor",true);
        await pathway(page,"Draw secret passage",[[19,23],[19,34],[32,34]],"Hidden watch passage",true);
        await label(page,"G.O.D.-only floor-plan notes").fill("The hidden passage connects the chamber and vault.");
        await button(page,"Place secret door").click();
        await clickCell(page,19,22);
        await label(page,"Feature name").fill("Concealed vault door");
        await useCollection(page,"underground");
        await object(page,"Sarcophagus",[38,32]);
        await linkParent(page,village,[22,18]);
        await label(page,"Map visibility").selectOption("world");
        const dungeon=await finish(dungeonId,"Windward dungeon");
        assert.equal(dungeon.document.geography?.find(feature=>feature.name==="Hidden watch passage")?.protected,true);
        assert.equal(dungeon.document.geography?.find(feature=>feature.name==="Concealed vault door")?.protected,true);
        const ordinaryDungeon=await maps.getPixelMap(user,worldId,dungeon.id,undefined,true,true);
        assert.ok(ordinaryDungeon.document.geography?.some(feature=>feature.name==="Guard chamber"));
        assert.ok(!ordinaryDungeon.document.geography?.some(feature=>feature.protected||feature.name==="Hidden watch passage"||feature.name==="Concealed vault door"));
        await addEntrance(page,"Watch tower stair",village,[18,14],[22,18]);

        const caveId=await start("Caverns below Windward","underground");
        await useCollection(page,"terrain");
        await chooseTile(page,"Slate cavern floor");
        await pathway(page,"Fill by points",[[15,16],[27,11],[43,14],[50,24],[38,36],[22,32]],"Broken slate cave");
        await label(page,"Round terrain corners").check();
        await chooseTile(page,"Coastal shallows");
        await pathway(page,"Fill by points",[[26,22],[38,19],[40,24],[33,31],[25,28]],"Flooded floor");
        await useCollection(page,"underground");
        await object(page,"Cavern spires",[20,22]);
        await object(page,"Mine cart",[43,24]);
        await linkParent(page,dungeon,[38,32]);
        const cave=await finish(caveId,"Caverns below Windward");
        await addEntrance(page,"Vault to cavern",dungeon,[42,24],[38,32]);

        const sewerId=await start("Harbor stormwater tunnels","underground");
        await useCollection(page,"terrain");
        await chooseTile(page,"Weathered masonry");
        await pathway(page,"Draw route",[[17,17],[32,17],[32,32],[45,32]],"Stormwater trunk");
        await pathway(page,"Draw route",[[44,17],[32,17],[23,26]],"Market branch");
        await pathway(page,"Draw route",[[32,32],[26,35],[18,35]],"Gate bypass");
        await useCollection(page,"utility-pipes");
        await chooseTile(page,"North-south utility pipe");
        await label(page,"New path width in cells").fill("1");
        await pathway(page,"Draw route",[[19,18],[32,18],[32,30]],"Utility trunk");
        await pathway(page,"Draw route",[[32,18],[43,18]],"Utility branch");
        await useCollection(page,"underground");
        await object(page,"Maintenance hatch",[17,17]);
        await object(page,"Barred gate",[26,35]);
        await object(page,"Pipe junction",[32,17]);
        await linkParent(page,modern,[27,20]);
        const sewer=await finish(sewerId,"Harbor stormwater tunnels");
        const utility=sewer.document.geography?.find(feature=>feature.name==="Utility trunk");
        assert.ok(utility?.kind==="route"&&utility.transition?.frames.length===16);
        await addEntrance(page,"Market access hatch",modern,[17,17],[26,20]);

        const harborId=await start("Windward harbor","regional","4");
        await useCollection(page,"mobile");
        await structure(page,"Sailing ship",[32,24],"Dawn Tern",true);
        await linkParent(page,region,[46,25]);
        const harbor=await finish(harborId,"Windward harbor");
        await label(page,"Selected object").selectOption(harbor.document.objects[0].id);
        await button(page,"Create interior map").click();
        const deckName="Dawn Tern interior";
        await canvas(page,deckName).waitFor();
        await ready(page);
        const deckId=await label(page,"Open map").inputValue();
        await room(page,"Wood floor",[[20,14],[39,33]],"Main deck");
        await useCollection(page,"decks");
        await object(page,"Steering helm",[29,17]);
        await object(page,"Rope capstan",[29,24]);
        await useCollection(page,"interiors");
        await object(page,"Crew bunk",[25,20]);
        const deck=await finish(deckId,deckName);
        await addEntrance(page,"Dawn Tern gangway",harbor,[27,19],[32,24]);
        const holdId=await detailLevel(page,"Dawn Tern hold",-1);
        await room(page,"Wood floor",[[22,16],[36,29]],"Cargo bay");
        await useCollection(page,"interiors");
        await object(page,"Cargo locker",[28,21]);
        const hold=await finish(holdId,"Dawn Tern hold");
        await addEntrance(page,"Ship companionway",deck,[25,21],[28,25]);
        assert.equal(hold.document.level?.rootId,deck.id);

        await label(page,"Open map").selectOption(harbor.id);
        await canvas(page,harbor.name).waitFor();
        await ready(page);
        const ship=harbor.document.objects[0];
        await label(page,"Selected object").selectOption(ship.id);
        await expand(page.getByText("Relocate mobile structure",{exact:true}));
        await label(page,"Relocation map").selectOption(region.id);
        await label(page,"Relocation column").fill("48");
        await label(page,"Relocation row").fill("24");
        await button(page,"Move structure to this map").click();
        await canvas(page,region.name).waitFor();
        await ready(page);
        const portAfter=await maps.getPixelMap(user,worldId,region.id,undefined,false,true);
        assert.equal(portAfter.document.objects.find(entry=>entry.id===ship.id)?.x,48);
        assert.equal((await maps.getPixelMap(user,worldId,deck.id,undefined,false,true)).document.parent?.mapId,region.id);
        const gangway=(await pool.query("select target_map_id,target_x,target_y from world_pixel_transition where name=$1",["Dawn Tern gangway"])).rows[0];
        assert.deepEqual(gangway,{target_map_id:region.id,target_x:48,target_y:24});

        const stationId=await start("Caldera orbital station","mobile");
        await useCollection(page,"terrain");
        await room(page,"Industrial floor",[[20,13],[42,32]],"Docking bay");
        await useCollection(page,"interiors");
        await object(page,"Bridge console",[26,18]);
        await useCollection(page,"mobile");
        await object(page,"Airlock",[29,29]);
        await useCollection(page,"decks");
        await object(page,"Docking collar",[33,29]);
        await object(page,"Life-support pods",[35,18]);
        await linkParent(page,system,[43,33],"Caldera orbital station");
        const station=await finish(stationId,"Caldera orbital station");

        const vehicleId=await start("Crawler service bay","local");
        await useCollection(page,"mobile");
        await structure(page,"Tracked crawler",[30,21],"Survey crawler",true);
        await object(page,"Engine machinery",[40,23]);
        await expand(page.locator("summary").filter({hasText:/^Artwork library$/u}));
        await label(page,"Artwork collection").selectOption(custom.id);
        await page.getByRole("button",{name:/^Windward service plate .*v1$/}).click();
        await object(page,custom.manifest.assets[0].frames[0].name,[33,24]);
        await linkParent(page,colony,[32,23]);
        const vehicle=await finish(vehicleId,"Crawler service bay");
        assert.ok(vehicle.document.objects.some(object=>object.tile.artwork===custom.manifest.assets[0].id));

        const tacticalId=await start("Rail crossing tactical yard","tactical");
        await useCollection(page,"terrain");
        await chooseTile(page,"Industrial floor");
        await pathway(page,"Fill by points",[[19,14],[43,14],[43,31],[19,31]],"Restricted maintenance yard");
        await expand(page.getByText("Area properties",{exact:true}));
        await label(page,"Passability").selectOption("blocked");
        await label(page,"Environmental hazard").fill("Exposed electrical trench.");
        await useCollection(page,"interiors");
        await object(page,"Industrial shelves",[28,19]);
        await linkParent(page,modern,[23,28]);
        const tactical=await finish(tacticalId,"Rail crossing tactical yard");
        assert.deepEqual(tactical.document.calibration,{unit:"ft",x:3,y:3});
        assert.equal(tactical.document.geography?.[0].mechanics?.hazard,"Exposed electrical trench.");

        const consistId=await start("Briarport passenger and goods train","mobile");
        await useCollection(page,"rail-track");
        await chooseTile(page,"Isolated siding");
        await label(page,"New path width in cells").fill("1");
        await pathway(page,"Draw route",[[32,10],[32,38]],"Station track");
        await useCollection(page,"railway");
        await object(page,"Steam locomotive",[32,16]);
        await object(page,"Rail coupling",[32,19]);
        await object(page,"Passenger coach",[32,22]);
        await object(page,"Rail coupling",[32,25]);
        await object(page,"Freight boxcar",[32,28]);
        await linkParent(page,tactical,[27,21]);
        const consist=await finish(consistId,"Briarport passenger and goods train");
        assert.equal(consist.document.objects.length,5);
        const track=consist.document.geography?.find(feature=>feature.name==="Station track");
        assert.ok(track?.kind==="route"&&track.transition?.frames.length===16);
        await label(page,"Grid").uncheck();
        await button(page,"Fit map").click();
        await ready(page);
        const railCanvas=canvas(page,consist.name).locator("canvas");
        const camera=JSON.parse((await canvas(page,consist.name).getAttribute("data-map-camera"))!);
        const {data:railPixels,info:railImage}=await sharp(await railCanvas.screenshot()).removeAlpha().raw().toBuffer({resolveWithObject:true});
        const unit=64*camera.zoom;
        const column=Math.round(railImage.width/2+(32.5-camera.x)*unit);
        const top=Math.round(railImage.height/2+(32-camera.y)*unit);
        const bottom=Math.round(railImage.height/2+(37-camera.y)*unit);
        let visibleRows=0;
        for(let y=top;y<bottom;y++){
          const at=(x:number)=>((y*railImage.width+x)*railImage.channels);
          if(Math.abs(railPixels[at(column)]-railPixels[at(column+Math.ceil(unit))])>12)visibleRows++;
        }
        assert.ok(visibleRows>(bottom-top)*.8,"The fitted train map shows continuous track beyond the final car, even when its saved route uses the isolated frame.");
        await railCanvas.screenshot({path:`${evidence}/briarport-rail-continuity-fit.png`});
        const carId=await start("Passenger coach interior","mobile");
        await room(page,"Wood floor",[[28,14],[36,34]],"Passenger aisle");
        await useCollection(page,"railway");
        await object(page,"Coach seats",[30,19]);
        await object(page,"Luggage shelf",[34,21]);
        await object(page,"Coach access door",[32,15]);
        await useCollection(page,"interiors");
        await object(page,"Cargo locker",[34,28]);
        await linkParent(page,consist,[32,22]);
        await addEntrance(page,"Coach boarding door",consist,[32,15],[32,22]);
        const carriage=await finish(carId,"Passenger coach interior");
        assert.equal(carriage.document.objects.length,4);

        for(const [parent,child] of [[galaxy,system],[system,planet],[planet,continent],[continent,region],[region,village],[village,grounds],[grounds,tavern],[village,dungeon],[dungeon,cave],[modern,sewer],[harbor,deck],[deck,hold],[system,station],[colony,vehicle],[modern,tactical]]){
          assert.equal(child.document.parent?.mapId,parent.id);
        }
        await label(page,"Open map").selectOption(galaxy.id);
        await canvas(page,galaxy.name).waitFor();
        await ready(page);
        for (const current of [system,planet,continent,region,village,grounds,tavern]){
          await button(page,`Open ${current.name}`).click();
          await canvas(page,current.name).waitFor();
          await ready(page);
          assert.equal(await label(page,"Open map").inputValue(),current.id);
        }
        assert.ok(all.length>=17);
        assert.deepEqual(errors,[]);
        const formats=[];
        for (const family of MAP_FAMILIES) {
          const sample=all.find(entry=>entry.document.family===family);
          assert.ok(sample,`A populated ${family} map is required for export proof`);
          const record=await maps.getPixelMap(user,worldId,sample.id,undefined,false,true);
          const area={x:0,y:0,width:sample.document.width,height:sample.document.height};
          const options:PixelMapExportOptions={mapId:sample.id,revision:record.revision,audience:"referee",format:"png",rendering:defaultPixelExportRendering(family,area),
            area,layers:[],longEdge:384,quality:90,grid:false,
            title:true,labels:true,legend:false,scale:true,background:"white",paper:"A4",orientation:"landscape",marginsMm:12,print:"fit",cellMm:10};
          const address=`${base}/api/worlds/${worldId}/pixel-maps/export?options=`;
          async function download(format:"pdf"|"png") {
            const response=await context.request.get(`${address}${encodeURIComponent(JSON.stringify({...options,format}))}`,{headers:{"X-World-Actor":user}});
            assert.equal(response.status(),200,`${sample!.name} ${format} ${response.status()}${response.ok()?"":` ${await response.text()}`}`);
            return response.body();
          }
          const png=await download("png"), pdf=await download("pdf");
          assert.equal((await sharp(png).metadata()).format,"png");
          assert.equal((await PDFDocument.load(pdf)).getPageCount(),1);
          await writeFile(`${evidence}/export-${family}.png`,png);
          await writeFile(`${evidence}/export-${family}.pdf`,pdf);
          formats.push({family,name:sample.name,pngBytes:png.length,pdfBytes:pdf.length});
        }
        console.log(`PNG and one-page PDF verified across ${formats.length} populated map families`);
        const measurement={worldId,passes:saves,formats,serverMemory:await serverMemory(),screenshots:all.length};
        await writeFile(`${evidence}/built-in-environments-browser.json`,JSON.stringify(measurement,null,2));
        console.log(JSON.stringify({environments:saves.length,serverMemory:measurement.serverMemory,samples:saves.map(({name,family,bytes,canvasMs,performance,requests})=>({name,family,bytes,canvasMs,performance,transferBytes:requests.bytes}))},null,2));
      }catch(error){
        // The hosted runner discards screenshots. Log only counts and renderer state,
        // never URLs, credentials, error contents or records from the workspace.
        const state = await page.evaluate(() => {
          const region = document.querySelector('[aria-label^="Map canvas:"]');
          const box = region?.getBoundingClientRect();
          const canvas = region?.querySelector("canvas");
          return {
            visibility: document.visibilityState, focused: document.hasFocus(),
            busy: region?.getAttribute("aria-busy"), alert: !!region?.querySelector('[role="alert"]'),
            inView: !!box && box.top < innerHeight && box.bottom > 0 && box.left < innerWidth && box.right > 0,
            frame: box && [box.width, box.height], canvas: canvas && [canvas.width, canvas.height],
            sheets: performance.getEntriesByType("resource").filter(entry => entry.name.includes("/environments/")).length,
          };
        }).catch(() => null);
        console.error("Atlas environment failure", JSON.stringify({
          state, saved: saves.length, errors: errors.length, npcRequests,
          pending: [...pending].map(request => request.resourceType()).sort(),
        }));
        await page.screenshot({path:`${evidence}/built-in-environments-interrupted.png`}).catch(()=>{});
        await writeFile(`${evidence}/built-in-environments-interrupted.json`,JSON.stringify({passes:saves,errors},null,2));
        throw error;
      }finally{
        await context.close();
      }
    },{softwareRendering:true,artworkWrites:true});
  },186);
}

main().catch(error=>{console.error(error);process.exitCode=1;});
