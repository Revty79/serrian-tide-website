import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { hashPassword } from "better-auth/crypto";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { emptyMap, type MapDocument } from "../src/features/map-rendering/map-document";
import { defaultPixelExportRendering, pixelExportViewBounds, planPixelMapPrint, type PixelMapExportOptions } from "../src/features/map-rendering/pixel-map-export";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { ready } from "./atlas-v2-native-map-actions";

const owner="map-export-owner", username="atlasexportfixture", password="Owned-Export-Browser-Only!";
const evidence="artifacts/atlas-v2-major-pass-5";

async function importInFreshEnvironment() {
  const previous=process.env.DATABASE_URL;
  await withAtlasV2Database(async fixture=>{
    assert.notEqual(fixture.databaseUrl,previous);
    await fixture.migrateCurrent();
    await fixture.pool.query("insert into \"user\"(id,name,email,username) values($1,$1,$2,$3)",[owner,"independent@example.invalid",username]);
    await fixture.pool.query("insert into user_role(user_id,role) values($1,'god'),($1,'player')",[owner]);
    const worlds=await import("../src/features/worlds/world-service");
    const maps=await import("../src/features/worlds/pixel-map-service");
    const {inspectPixelMapPackage,importPixelMapPackage}=await import("../src/features/worlds/pixel-map-portable-service");
    const worldId=await worlds.createWorld(owner,{name:"Independent Atlas import environment"});
    assert.equal((await maps.listPixelMaps(owner,worldId)).records.length,0);
    const zip=await readFile(`${evidence}/5d-tactical-editable.zip`);
    const preview=await inspectPixelMapPackage(owner,worldId,zip);
    assert.deepEqual(preview.missingArtwork,[]);
    const result=await importPixelMapPackage(owner,worldId,zip,{mapId:randomUUID(),requestId:randomUUID(),name:"Imported independently",sha256:preview.sha256});
    const retained=await maps.getPixelMap(owner,worldId,result.id);
    assert.deepEqual(retained.document.calibration,{unit:"ft",x:3,y:3});
    assert.equal(retained.document.layers[0].background?.frame,15);
    assert.ok(!JSON.stringify(retained.document).includes("Private shaft"));
    assert.equal((await maps.listPixelMaps(owner,worldId)).records.length,1);
    await writeFile(`${evidence}/5d-independent-portable-import.json`,JSON.stringify({passed:true,separateOwnedPostgres:true,exactScale:true,privateContentExcluded:true}));
  },183);
}

async function main() {
  if(process.argv.includes("--separate-import"))return importInFreshEnvironment();
  await mkdir(evidence, { recursive: true });
  await withAtlasV2Database(async fixture => {
    await fixture.migrateCurrent();
    const wrap = { width: 600, height: 300, wrapEastWest: true };
    assert.throws(()=>pixelExportViewBounds(wrap,{x0:572,y0:15,x1:622,y1:55}),/crosses the east–west map seam/);
    assert.deepEqual(pixelExportViewBounds(wrap,{x0:-80,y0:15,x1:680,y1:55}),{x:0,y:15,width:600,height:40});
    assert.deepEqual(pixelExportViewBounds(wrap,{x0:210,y0:11.2,x1:252.5,y1:55}),{x:210,y:11,width:43,height:44});
    assert.equal(defaultPixelExportRendering("world",{x:0,y:0,width:64,height:48}),"overview");
    assert.equal(defaultPixelExportRendering("tactical",{x:0,y:0,width:64,height:48}),"detail");
    const { pool } = fixture;
    await pool.query('insert into "user"(id,name,email,username) values($1,$1,$2,$3)', [owner, "fixture@example.invalid", username]);
    await pool.query("insert into user_role(user_id,role) values($1,'god'),($1,'player')", [owner]);
    await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values('map-export-password','local:credential',$1,'credential',$1,$2,now())", [owner,await hashPassword(password)]);
    const worlds = await import("../src/features/worlds/world-service");
    const { changePixelMap } = await import("../src/features/worlds/pixel-map-service");
    const { preparePixelMapExport } = await import("../src/features/worlds/pixel-map-export-source");
    const { renderPixelMapOutput } = await import("../src/features/worlds/pixel-map-export-render");
    const { exportPixelMapPackage, inspectPixelMapPackage, importPixelMapPackage } = await import("../src/features/worlds/pixel-map-portable-service");
    const worldId = await worlds.createWorld(owner, { name: "Tactical print fixture" });
    const mapId = randomUUID(), layer = randomUUID(), overlay = randomUUID();
    const document = emptyMap(layer, "tactical", 32, 24);
    document.layers[0].background = { artwork: "starter", frame: 15 };
    document.layers.push({ id:overlay,name:"Reference overlay",visible:false,locked:true,opacity:.7 });
    document.constructionVersion=2;
    document.geography = [
      { id:randomUUID(),layer,name:"Archive room",classification:"Rooms",geographyId:null,visible:true,protected:false,minZoom:.00001,maxZoom:8,kind:"label",point:{x:13,y:5},size:24,color:"#ecf6ff" },
      { id:randomUUID(),layer,name:"Private shaft",classification:"Passage",geographyId:null,visible:true,protected:true,minZoom:.00001,maxZoom:8,kind:"boundary",points:[{x:17,y:8},{x:29,y:8}],closed:false,width:12,color:"#ff00ff" },
    ];
    const create = (id: string, name: string, map: MapDocument) => changePixelMap(owner, worldId, {
      action:"create",requestId:randomUUID(),mapId:id,name,description:"",geographyId:null,protected:false,document:map,bodies:{},
    });
    await create(mapId, "Archive room", document);
    const options: PixelMapExportOptions = {
      mapId,revision:1,area:{x:0,y:0,width:32,height:24},format:"png",audience:"player",rendering:"detail",layers:[],
      longEdge:640,quality:90,grid:true,labels:true,title:true,scale:true,legend:true,background:"white",
      paper:"Letter",orientation:"landscape",marginsMm:12,print:"fit",cellMm:14,
    };
    const player = await preparePixelMapExport(owner,worldId,options);
    assert.deepEqual(player.document.geography?.map(feature=>feature.name),["Archive room"]);
    await assert.rejects(preparePixelMapExport(owner,worldId,{...options,layers:[overlay]}),/available layers/);
    const png=await renderPixelMapOutput(player,options);
    const image = await sharp(png.bytes).metadata();
    assert.equal(image.width,640);
    assert.ok(image.height!>480);
    assert.equal(image.format,"png");
    const raw=await sharp(png.bytes).removeAlpha().raw().toBuffer();
    const at=(24*3)+(640*34*3);
    assert.ok(raw[at]<230 && raw[at]>30,"The actual wood texture is visible on the exported area");
    await writeFile(`${evidence}/5d-player-print-map.png`,png.bytes);

    const referee = await preparePixelMapExport(owner,worldId,{...options,audience:"referee"});
    assert.ok(referee.document.geography?.some(feature=>feature.name==="Private shaft"));
    const refereePng = await renderPixelMapOutput(referee, { ...options, audience:"referee" });
    assert.notDeepEqual(refereePng.bytes,png.bytes);
    const vector = await renderPixelMapOutput(player,{...options,format:"svg"});
    assert.match(vector.bytes.toString(),/data:image\/png;base64,/);
    assert.match(vector.bytes.toString(), /Each map cell represents 3 ft by 3 ft\./);
    assert.doesNotMatch(vector.bytes.toString(),/Private shaft|sheet0f15/);
    await writeFile(`${evidence}/5d-player-print-map.svg`,vector.bytes);
    const jpeg = await renderPixelMapOutput(player,{...options,format:"jpeg"});
    assert.equal((await sharp(jpeg.bytes).metadata()).format,"jpeg");
    await writeFile(`${evidence}/5d-player-print-map.jpeg`,jpeg.bytes);

    const printOptions = { ...options, format:"pdf",print:"tiled",longEdge:720 } as const;
    const printSource = await preparePixelMapExport(owner,worldId,printOptions);
    const layout = planPixelMapPrint(printOptions,30,80);
    assert.equal(layout.cell,14*72/25.4);
    assert.equal(layout.pages.reduce((n,page)=>n+page.width*page.height,0),32*24);
    const pdf = await renderPixelMapOutput(printSource, printOptions);
    const rendered = await PDFDocument.load(pdf.bytes);
    assert.ok(rendered.getPageCount()>1);
    assert.equal(rendered.getPageCount(),layout.pages.length);
    await writeFile(`${evidence}/5d-tactical-tiled-print.pdf`,pdf.bytes);

    const worldMap = emptyMap(randomUUID(),"world",32768,16384);
    worldMap.layers[0].background={artwork:"starter",frame:0};
    worldMap.calibration = { unit: "m", x: 40_075_000 / 32768, y: 20_004_000 / 16384 };
    const overviewId = randomUUID();
    await create(overviewId,"Wide world overview",worldMap);
    const overview = {...options,mapId:overviewId,area:{x:0,y:0,width:32768,height:16384},grid:false,longEdge:1024};
    await assert.rejects(preparePixelMapExport(owner,worldId,overview),/smaller detail area/);
    const wide = {...overview,rendering:"overview" as const};
    const worldSource = await preparePixelMapExport(owner, worldId, wide);
    const compressed = await renderPixelMapOutput(worldSource,wide);
    assert.equal((await sharp(compressed.bytes).metadata()).width,1024);
    const worldVector = await renderPixelMapOutput(worldSource, { ...wide, format: "svg" });
    assert.match(worldVector.bytes.toString(), /Each map cell represents 1\.223 km by 1\.221 km\./);
    await writeFile(`${evidence}/5d-large-world-overview.png`,compressed.bytes);

    const zip = await exportPixelMapPackage(owner,worldId,mapId,1);
    const destinationWorld = await worlds.createWorld(owner,{name:"Independent print-portable destination"});
    const portable = await inspectPixelMapPackage(owner,destinationWorld,zip);
    assert.deepEqual(portable.pack.document.calibration,{unit:"ft",x:3,y:3});
    assert.equal(portable.pack.document.layers.length,1);
    assert.deepEqual(portable.pack.document.geography?.map(feature=>feature.name),["Archive room"]);
    await assert.rejects(inspectPixelMapPackage(owner,destinationWorld,Buffer.from("invalid")),/complete Atlas editable map ZIP/);
    const importOptions = {mapId:randomUUID(),requestId:randomUUID(),name:"Independent imported archive",sha256:portable.sha256};
    await assert.rejects(importPixelMapPackage(owner,destinationWorld,zip,{...importOptions,sha256:"0".repeat(64)}),/ZIP changed/);
    const copied = await importPixelMapPackage(owner,destinationWorld,zip,importOptions);
    assert.deepEqual(await importPixelMapPackage(owner,destinationWorld,zip,importOptions),copied);
    const savedCopy=(await pool.query("select document,protected from world_pixel_map where id=$1 and world_id=$2",[copied.id,destinationWorld])).rows[0];
    assert.equal(savedCopy.protected,true);
    assert.notEqual(savedCopy.document.layers[0].id,layer);
    assert.deepEqual(savedCopy.document.calibration,document.calibration);
    await writeFile(`${evidence}/5d-tactical-editable.zip`,zip);
    await promisify(execFile)(process.execPath,["--conditions=react-server","--import","tsx",process.argv[1],"--separate-import"],{timeout:120000,windowsHide:true});

    if (process.argv.includes("--browser")) await withAtlasV2Browser(fixture.root, fixture.databaseUrl, async (browser, base) => {
      const context = await browser.newContext({ viewport:{width:1280,height:960},acceptDownloads:true });
      const page=await context.newPage();
      try {
        const login = await context.request.post(`${base}/api/auth/sign-in/username`,{ headers:{Origin:base},data:{username,password} });
        assert.equal(login.status(),200);
        await page.goto(`${base}/worlds/${worldId}?tab=atlas&pixelMap=${mapId}`);
        await page.getByRole("region",{name:"Map canvas: Archive room",exact:true}).waitFor();
        await ready(page);
        assert.equal((await context.request.get(`${base}/api/worlds/${worldId}/pixel-maps/export?options=%7B`,{headers:{"X-World-Actor":owner}})).status(),400);
        await page.getByText("Export or print map",{exact:true}).click();
        await page.getByLabel("Export area",{exact:true}).selectOption("view");
        await page.getByText(/^Captured \d+ by \d+ cells/).waitFor();
        await page.getByLabel("Export area",{exact:true}).selectOption("entire");
        await page.getByLabel("Export format",{exact:true}).selectOption("pdf");
        await page.getByLabel("Paper size",{exact:true}).selectOption("A4");
        await page.getByLabel("Print layout",{exact:true}).selectOption("tiled");
        await page.getByLabel("Printed cell width in mm",{exact:true}).fill("10");
        const [download] = await Promise.all([
          page.waitForEvent("download"),page.getByRole("button",{name:"Download print PDF",exact:true}).click(),
        ]);
        assert.match(download.suggestedFilename(),/Archive room-r1\.pdf/);
        await download.saveAs(`${evidence}/5d-native-a4-tiled-print.pdf`);
        await page.getByText("Export downloaded.",{exact:true}).waitFor();
        await page.screenshot({path:`${evidence}/5d-native-export-controls.png`});
        await page.getByText("Download editable map",{exact:true}).click();
        const [packageFile]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download map ZIP",exact:true}).click()]);
        const zipPath=`${evidence}/5d-native-editable-map.zip`;
        await packageFile.saveAs(zipPath);
        await page.goto(`${base}/worlds/${destinationWorld}?tab=atlas`);
        await page.getByText("You are editing",{exact:true}).waitFor();
        await page.getByText("Import editable map",{exact:true}).click();
        const [chooser]=await Promise.all([page.waitForEvent("filechooser"),page.getByRole("button",{name:"Browse map packages",exact:true}).click()]);
        await chooser.setFiles(zipPath);
        await page.getByRole("button",{name:"Preview map import",exact:true}).click();
        await page.getByLabel("Imported map name",{exact:true}).fill("Native imported tactical archive");
        await page.getByRole("button",{name:"Import as a new map",exact:true}).click();
        await page.getByRole("region",{name:"Map canvas: Native imported tactical archive",exact:true}).waitFor();
      } finally { await context.close(); }
    });
    console.log(JSON.stringify({ passed:true,formats:["png","jpeg","svg","pdf"],artworkPixels:true,protectedGeometry:true,pages:rendered.getPageCount(),maximumWorldOverview:true,native:process.argv.includes("--browser") }));
  },183);
}

main().catch(error=>{console.error(error);process.exitCode=1;});
