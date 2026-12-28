import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import type { Page } from "playwright-core";
import sharp from "sharp";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { chooseTile, clickCell, createMap, expandLargeWorld, ready, saveMap } from "./atlas-v2-native-map-actions";
import { bundledArtwork } from "../src/features/map-rendering/bundled-artwork";
import type { MapDocument } from "../src/features/map-rendering/map-document";

const evidence="artifacts/atlas-v2-geographic-correction";
const worldMap="Larkwater Coast";
const regionalMap="Westfell Region";
const localMap="Alderford";

async function openDisclosure(page:Page,name:string){
  const summary=page.locator("summary").getByText(name,{exact:true}).or(page.locator("summary").filter({hasText:new RegExp(`^${name}$`)})).first();
  if(!(await summary.evaluate(element=>(element.closest("details") as HTMLDetailsElement).open)))await summary.click();
}

async function fit(page:Page){
  await page.getByRole("button",{name:"Fit map",exact:true}).click();
  await ready(page);
}

async function expectRoadSurface(page:Page) {
  const region=page.getByRole("region",{name:`Map canvas: ${localMap}`,exact:true});
  await ready(page);
  const camera=JSON.parse((await region.getAttribute("data-map-camera"))!) as {x:number;y:number;zoom:number};
  const {data,info}=await sharp(await region.locator("canvas").screenshot({scale:"css"})).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const sample=(column:number,row:number)=>{
    const x=Math.floor(info.width/2+(column+.5-camera.x)*64*camera.zoom);
    const y=Math.floor(info.height/2+(row+.5-camera.y)*64*camera.zoom);
    const index=(y*info.width+x)*info.channels;
    return [...data.subarray(index,index+3)];
  };
  for(const row of [126,127,128,129,130]){
    const [red,green,blue]=sample(129,row);
    assert.ok(red>green+15&&red>blue+25,`Road row ${row} shows a dirt surface at zoom ${camera.zoom}, observed ${[red,green,blue]}.`);
  }
  const [red,green,blue]=sample(129,135);
  assert.ok(blue>red&&green>=red,"The land outside the road retains the snowy ground.");
}

async function navigationSample(page:Page){
  const canvas=page.getByRole("region",{name:/^Map canvas:/}).locator("canvas");
  await canvas.focus();
  await page.keyboard.down("ArrowRight");
  try{
    return await page.evaluate(async()=>{
      const frames:number[]=[];
      let previous=performance.now();
      for(let index=0;index<120;index++)await new Promise<void>(resolve=>requestAnimationFrame(now=>{
        frames.push(now-previous);previous=now;resolve();
      }));
      frames.sort((left,right)=>left-right);
      const memory=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory;
      return {p95:frames[Math.floor(frames.length*.95)],heap:memory?.usedJSHeapSize??null};
    });
  }finally{await page.keyboard.up("ArrowRight");}
}

async function fill(page:Page,preset:string,name:string,points:readonly [number,number][]){
  await page.getByRole("button",{name:"Fill by points",exact:true}).click();
  await page.getByLabel("Terrain to draw",{exact:true}).selectOption(preset);
  for(const [x,y] of points)await clickCell(page,x,y);
  await page.getByRole("button",{name:"Fill outlined area",exact:true}).click();
  await page.getByLabel("Feature name",{exact:true}).fill(name);
}

async function drawRegion(page:Page,name:string,points:readonly [number,number][]){
  await page.getByRole("button",{name:"Draw region",exact:true}).click();
  for(const [index,[x,y]] of points.entries()){
    await clickCell(page,x,y);
    if(index===1)assert.ok(await page.getByRole("button",{name:"Finish region",exact:true}).isDisabled());
  }
  await page.getByRole("button",{name:"Finish region",exact:true}).click();
  await page.getByLabel("Feature name",{exact:true}).fill(name);
  assert.equal(await page.getByLabel("Closed border",{exact:true}).isChecked(),true);
}

async function drawPath(page:Page,tile:string,name:string,classification:string,points:readonly [number,number][]){
  await chooseTile(page,tile);
  await page.getByRole("button",{name:"Browse tools",exact:true}).click();
  await page.getByRole("button",{name:"Draw route",exact:true}).click();
  await page.getByRole("button",{name:"Browse tools",exact:true}).click();
  for(const [x,y] of points)await clickCell(page,x,y);
  await page.getByRole("button",{name:"Finish outline",exact:true}).click();
  await page.getByLabel("Feature name",{exact:true}).fill(name);
  await page.getByLabel("Terrain or location classification",{exact:true}).fill(classification);
}

async function makeLinked(page:Page,name:string,family:string){
  await openDisclosure(page,"Create a detailed map");
  await page.getByRole("img",{name:"Parent footprint preview",exact:true}).waitFor();
  await page.getByLabel("Detail map name",{exact:true}).fill(name);
  await page.getByLabel("Detail map type",{exact:true}).selectOption(family);
  await page.getByRole("button",{name:"Create linked detail map",exact:true}).click();
  await page.getByRole("region",{name:`Map canvas: ${name}`,exact:true}).waitFor();
  await ready(page);
}

async function main(){
  await mkdir(evidence,{recursive:true});
  await withAtlasV2Database(async fixture=>{
    await fixture.migrateCurrent();
    const actor="geographic-browser-owner",username="geographicfixture",password="Owned-Geographic-Browser-Only!";
    await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[actor,"geographic-browser@example.invalid",username]);
    await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);
    await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('geographic-credential','local:credential',$1,'credential',$1,$2,now())",[actor,await hashPassword(password)]);
    const {createWorld}=await import("../src/features/worlds/world-service");
    const worldId=await createWorld(actor,{name:"Owned illustrated geographic World"});
    await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
      const context=await browser.newContext({viewport:{width:1800,height:1200}}),page=await context.newPage();
      const errors:string[]=[];
      page.on("pageerror",error=>errors.push(error.message));
      try{
        assert.equal((await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}})).status(),200);
        await page.goto(`${base}/worlds/${worldId}?tab=atlas`);
        await page.getByText("You are editing",{exact:true}).waitFor();
        await createMap(page,worldMap,"world","5",undefined,[1024,512]);
        page.once("dialog",dialog=>{assert.match(dialog.message(),/8192 by 4608/);void dialog.accept();});
        await expandLargeWorld(page,8192,4608);
        await page.getByRole("button",{name:"Full Screen",exact:true}).click();
        await fit(page);
        assert.equal(await page.getByLabel("Map style",{exact:true}).inputValue(),"illustrated");
        await fill(page,"land","Larkwater mainland",[[1060,1360],[1720,980],[2550,830],[3270,960],[3980,777],[5070,850],[5740,1170],[6270,1200],[6500,1670],[6940,2100],[6610,2790],[6150,2940],[5940,3350],[5350,3610],[4870,3360],[4590,3000],[4120,3310],[3800,3780],[3070,3830],[2380,3680],[1920,3240],[1450,3200],[1050,2750],[890,2120]]);
        await fill(page,"shallows","Outer island shallows",[[6450,3270],[6720,2980],[7270,3000],[7630,3240],[7800,3550],[7640,3810],[7120,3900],[6710,3810]]);
        await fill(page,"land","Outer islands",[[6580,3260],[6820,3100],[7310,3170],[7580,3490],[7310,3720],[6960,3760],[6670,3610]]);
        await fill(page,"jungle","Outer island canopy",[[6800,3340],[7030,3210],[7320,3310],[7420,3490],[7220,3600],[6950,3550]]);
        await fill(page,"ice","North cape ice",[[1450,565],[1690,520],[1800,650],[1640,790],[1400,750]]);
        await fill(page,"mountains","North ridge",[[1650,1510],[2160,1210],[2730,1150],[3190,1250],[3880,1120],[4390,980],[4670,1160],[4510,1480],[3940,1640],[3330,1740],[2690,1680],[2160,1740]]);
        await fill(page,"snowy-peaks","High divide",[[2340,1295],[2720,1190],[3190,1320],[3830,1210],[4160,1110],[4400,1200],[4180,1400],[3770,1510],[3380,1450],[2900,1500],[2500,1460]]);
        await fill(page,"forest","Western broadleaf woods",[[1170,1950],[1680,1710],[2190,1810],[2660,1960],[2500,2330],[2790,2660],[2290,3090],[1820,2920],[1430,3020],[1250,2760]]);
        await fill(page,"evergreen","Pine highlands",[[3550,1840],[4050,1610],[4600,1550],[5140,1700],[5210,2050],[4900,2280],[4150,2150],[3820,2230]]);
        await fill(page,"dunes","Eastern desert",[[5410,1460],[5980,1410],[6340,1740],[6560,2120],[6390,2480],[6020,2690],[5630,2580],[5300,2190],[5390,1890]]);
        await fill(page,"lake","Lake Alder",[[2960,2140],[3220,1970],[3580,2010],[3800,2260],[3660,2460],[3510,2500],[3300,2430],[3040,2520],[2890,2380]]);
        await fill(page,"wetland","Alder estuary",[[3820,2910],[4170,2710],[4560,2770],[4740,3050],[4400,3240],[4110,3370],[3810,3300]]);
        await fill(page,"farmland","Valley farms",[[2650,2900],[2940,2630],[3260,2680],[3410,2870],[3220,3230],[2830,3210]]);
        await fill(page,"cliffs","Southern sea cliffs",[[4970,3250],[5240,3300],[5510,3260],[5760,3170],[5650,3420],[5350,3520],[5100,3430]]);
        await fill(page,"beach","Southwestern strand",[[1510,2980],[1830,3070],[2070,3240],[2200,3380],[1980,3310],[1800,3180],[1520,3140]]);
        await drawPath(page,"Shallow water","River Alder","River",[[3290,1620],[3250,1790],[3390,1860],[3350,2020],[3470,2390],[3630,2640],[3890,2740],[4140,2940],[4470,2940],[4610,3130]]);
        await drawPath(page,"Dirt","Westfell road","Road",[[2140,2130],[2630,2410],[2840,2530],[3200,2570],[3520,2610],[3820,2550],[4240,2460],[4700,2580],[5090,2740],[5660,2710]]);
        await page.screenshot({path:`${evidence}/01-world-illustrated.png`});
        await page.getByLabel("Map style",{exact:true}).selectOption("cartographic");
        await ready(page);
        await page.screenshot({path:`${evidence}/02-world-cartographic.png`});
        await page.getByLabel("Map style",{exact:true}).selectOption("illustrated");
        await page.getByRole("button",{name:"Zoom in",exact:true}).click();
        await ready(page);
        await page.screenshot({path:`${evidence}/03-world-intermediate.png`});
        for(let zoom=0;zoom<3;zoom++)await page.getByRole("button",{name:"Zoom in",exact:true}).click();
        await ready(page);
        await page.screenshot({path:`${evidence}/07-world-detail.png`});
        const sample=await navigationSample(page);
        assert.ok(sample.p95<=100,`Illustrated world p95 ${sample.p95} exceeds 100 ms`);
        if(sample.heap!==null)assert.ok(sample.heap<=512*1024*1024,"Illustrated world sampled heap exceeds 512 MiB");
        await fit(page);
        await drawRegion(page,"Westfell",[[1400,1500],[4200,1500],[4200,2040],[2700,2040],[2700,3250],[1400,3250]]);
        await clickCell(page,3700,2700);
        assert.equal(await page.getByLabel("Geographic feature",{exact:true}).inputValue(),"");
        await clickCell(page,2000,2750);
        assert.equal(await page.getByLabel("Geographic feature",{exact:true}).locator("option:checked").textContent(),"Westfell");
        await saveMap(page);
        const worldMapId=await page.getByLabel("Open map",{exact:true}).inputValue();
        const {rows:[savedWorld]}=await fixture.pool.query<{document:MapDocument}>("select document from world_pixel_map where id=$1",[worldMapId]);
        const terrain=savedWorld.document.geography?.flatMap(feature=>feature.kind==="terrain"&&feature.illustration?[feature.illustration]:[])??[];
        for(const kind of ["land","shallows","jungle","ice","mountains","snowy-peaks","forest","evergreen","dunes","lake","wetland","farmland","cliffs","beach"]){
          assert.ok(terrain.some(feature=>feature===kind), `Saved terrain should include ${kind}.`);
        }
        await openDisclosure(page,"Export or print map");
        await page.getByLabel("Map detail",{exact:true}).selectOption("overview");
        const [image]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download map image",exact:true}).click()]);
        await image.saveAs(`${evidence}/06-world-export.png`);
        const metadata=await sharp(`${evidence}/06-world-export.png`).metadata();
        assert.equal(metadata.format,"png");
        assert.equal(metadata.width,1536);
        await openDisclosure(page,"Export or print map");
        await page.getByLabel("Geographic feature",{exact:true}).selectOption({label:"Westfell"});
        await makeLinked(page,regionalMap,"regional");
        console.log("Illustrated world and polygon-linked region saved");
        await fit(page);
        await fill(page,"grassland","Alder valley",[[10,10],[245,15],[249,169],[211,183],[34,179],[11,150]]);
        await fill(page,"foothills","Alder slopes",[[16,47],[89,22],[159,35],[217,26],[237,57],[167,79],[96,68],[50,91]]);
        await fill(page,"forest","Wooded hillside",[[20,99],[63,71],[95,88],[107,127],[87,155],[36,141]]);
        await fill(page,"lake","Upper Alder",[[140,89],[182,74],[202,90],[210,112],[187,122],[153,114]]);
        await drawRegion(page,"Alderford district",[[107,93],[137,93],[137,143],[194,143],[194,175],[107,175]]);
        await saveMap(page);
        await page.getByLabel("Geographic feature",{exact:true}).selectOption({label:"Alderford district"});
        await page.screenshot({path:`${evidence}/04-linked-region.png`});
        await makeLinked(page,localMap,"settlement");
        await fit(page);
        await chooseTile(page,"Grass");
        await page.getByRole("button",{name:"Fill by points",exact:true}).click();
        for(const [x,y] of [[14,18],[238,12],[243,176],[10,171]])await clickCell(page,x,y);
        await page.getByRole("button",{name:"Fill outlined area",exact:true}).click();
        await drawPath(page,"Dirt","Alderford lane","Road",[[20,116],[75,112],[123,99],[175,108],[225,110]]);
        await chooseTile(page,"Cottage");
        await page.getByRole("button",{name:"object",exact:true}).click();
        for(const [x,y] of [[83,104],[111,110],[132,87],[146,111],[171,98]])await clickCell(page,x,y);
        await chooseTile(page,"Snow");
        await page.getByRole("button",{name:"Fill by points",exact:true}).click();
        for(const [x,y] of [[90,120],[175,120],[175,147],[90,147]])await clickCell(page,x,y);
        await page.getByRole("button",{name:"Fill outlined area",exact:true}).click();
        await page.getByLabel("Feature name",{exact:true}).fill("Winter meadow");
        await page.getByLabel("New path width in cells",{exact:true}).fill("5");
        await drawPath(page,"Road isolated","Winter market road","Road",[[78,128],[185,128]]);
        await saveMap(page);
        await expectRoadSurface(page);
        for(let zoom=0;zoom<3;zoom++)await page.getByRole("button",{name:"Zoom in",exact:true}).click();
        await expectRoadSurface(page);
        await fit(page);
        await page.screenshot({path:`${evidence}/05-linked-settlement.png`});
        const breadcrumbs=page.getByRole("navigation",{name:"Map breadcrumbs"});
        await breadcrumbs.getByRole("button",{name:worldMap,exact:true}).click();
        await page.getByRole("region",{name:`Map canvas: ${worldMap}`,exact:true}).waitFor();
        await fit(page);
        const follow=page.getByRole("button",{name:"Open connected map",exact:true});
        await follow.click();
        await clickCell(page,3700,2700);
        await page.getByRole("region",{name:`Map canvas: ${worldMap}`,exact:true}).waitFor();
        await clickCell(page,2000,2750);
        await page.getByRole("region",{name:`Map canvas: ${regionalMap}`,exact:true}).waitFor();
        await fit(page);
        await follow.click();
        await clickCell(page,175,108);
        await page.getByRole("region",{name:`Map canvas: ${regionalMap}`,exact:true}).waitFor();
        await clickCell(page,124,125);
        await page.getByRole("region",{name:`Map canvas: ${localMap}`,exact:true}).waitFor();
        await page.reload();
        await ready(page);
        for(const name of [worldMap,regionalMap])await breadcrumbs.getByRole("button",{name,exact:true}).waitFor();
        const localId=await page.getByLabel("Open map",{exact:true}).inputValue();
        const getLane=async()=>{
          const {rows}=await fixture.pool.query<{document:MapDocument}>("select document from world_pixel_map where id=$1",[localId]);
          const lane=rows[0].document.geography?.find(feature=>feature.name==="Alderford lane");
          assert.ok(lane?.kind==="route");
          return lane;
        };
        const originalLane=await getLane();
        await page.getByLabel("Geographic feature",{exact:true}).selectOption(originalLane.id);
        await chooseTile(page,"Road isolated");
        await page.getByRole("button",{name:"Use selected artwork",exact:true}).click();
        await saveMap(page,3);
        const connectedLane=await getLane();
        assert.equal(connectedLane.transition?.interiorFrame,1);
        assert.deepEqual(connectedLane.points,originalLane.points);
        const railway=bundledArtwork.find(pack=>pack.slug==="rail-track")!.asset;
        await page.getByLabel("Geographic feature",{exact:true}).selectOption(originalLane.id);
        await page.getByLabel("Map artwork collection",{exact:true}).selectOption(railway.id);
        await chooseTile(page,"Isolated siding");
        await page.getByRole("button",{name:"Use selected artwork",exact:true}).click();
        await page.getByLabel("Path width in cells",{exact:true}).fill("1");
        await saveMap(page,4);
        await page.reload();
        await ready(page);
        const converted=await getLane();
        assert.equal(converted.tile.artwork,railway.id);
        assert.deepEqual(converted.transition?.frames,railway.autotiles[0].frames);
        assert.equal(converted.transition?.interiorFrame,undefined);
        assert.deepEqual(converted.points,originalLane.points);
        assert.deepEqual(errors,[]);
        await writeFile(`${evidence}/native-receipt.json`,JSON.stringify({worldId,worldMap,regionalMap,localMap,worldDimensions:[8192,4608],terrain:[...new Set(terrain)].sort(),outsideClicks:2,insideClicks:2,breadcrumbsAfterReload:true,roadMaterialAtFitAndDetail:true,pathArtworkRetainedPoints:true,sample,export:{format:metadata.format,width:metadata.width,height:metadata.height}},null,2));
      }catch(error){
        await page.screenshot({path:`${evidence}/native-failure.png`});
        await writeFile(`${evidence}/native-failure.txt`,`${error}\n${await page.locator("body").innerText()}`);
        throw error;
      }finally{await context.close();}
    });
  });
}

main().catch(error=>{console.error(error);process.exitCode=1;});
