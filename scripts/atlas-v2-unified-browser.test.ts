import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { clickCell } from "./atlas-v2-native-map-actions";
import sharp from "sharp";
import {chooseTile,ready} from "./atlas-v2-native-map-actions";
const out="artifacts/atlas-v2/unified/browser-"+Date.now();
async function main() {
 await mkdir(out,{recursive:true});
 const results: string[] = [];
 await withAtlasV2Database(async fixture => {
  await fixture.migrateCurrent();
  const actor="workspace-fixture-owner",username="workspacefixture",password="Owned-Workspace-Only-Password!";
  await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[actor,"workspace@example.invalid",username]);
  await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);
  await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('workspace-credential','local:credential',$1,'credential',$1,$2,now())",[actor,await hashPassword(password)]);
  const actors=[{username},{username:"mapimageeditor"},{username:"mapimageviewer"}];
  for(const member of actors.slice(1)){
    await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$1,$1,true)',[member.username,member.username+"@example.invalid"]);
    await fixture.pool.query("insert into user_role(user_id,role)values($1,'player')",[member.username]);
    await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values($1,'local:credential',$1,'credential',$1,$2,now())",[member.username,await hashPassword(password)]);
  }
  await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
   const context=await browser.newContext({viewport:{width:1680,height:1100}}),page=await context.newPage(),errors:string[]=[];
   page.on("pageerror",error=>errors.push(error.message));
   try {
    assert.equal((await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}})).status(),200);

    page.on("dialog",dialog=>{void dialog.accept();});
    page.on("response",res=>{if(res.status()>=400&&res.url().includes("/api/"))void res.text().then(t=>console.log(new URL(res.url()).pathname,res.status(),t.slice(0,300))).catch(()=>{});});
    page.setDefaultTimeout(25000);
    const button=(name:string)=>page.getByRole("button",{name,exact:true}),label=(name:string)=>page.getByLabel(name,{exact:true});
    await page.goto(base+"/worlds");
    await button("Create your first world").click();
    await page.getByLabel(/^World name/).fill("Image laboratory");
    await page.getByRole("dialog").getByRole("button",{name:"Create world",exact:true}).click();
    await page.getByRole("link",{name:"Open Image laboratory",exact:true}).click();
    await page.waitForURL(/\/worlds\/[0-9a-f-]{36}/);
    const worldId=new URL(page.url()).pathname.split("/").at(-1)!;
    await button("Atlas").click();await page.getByText("You are editing",{exact:true}).waitFor();
    async function upload(name:string,width:number,height:number,alpha=false){
     const background=alpha?"#e9455580":"#156695";
     const marks=await sharp({create:{width:Math.floor(width/4),height:Math.floor(height/2),channels:4,background:"#dbb964"}}).png().toBuffer();
     const grid=await sharp({create:{width:95,height:95,channels:4,background:"#00000000"}}).extend({top:0,left:0,right:5,bottom:5,background:"#ffffff"}).png().toBuffer();
     const source=sharp({create:{width,height,channels:4,background}}).composite([{input:marks,left:0,top:0},
       ...name==="Combat yard"?[{input:grid,tile:true,gravity:"northwest"}]:[]]);
     const webp=name==="Combat yard";
     const buffer=await (webp?source.webp():alpha?source.png():source.jpeg()).toBuffer();
     await page.locator("label").filter({hasText:/^Choose map image/}).locator('input[type=file]:visible').first().setInputFiles({name:name+(webp?".webp":alpha?".png":".jpg"),mimeType:webp?"image/webp":alpha?"image/png":"image/jpeg",buffer});
     await page.locator("label").filter({hasText:"Creator credit"}).locator("input:visible").first().fill("Owned test");
     await page.getByLabel(/I created this artwork/).first().check();
     await button("Save image to my library").click();
    }
    const saved=async(n:number)=>{await page.getByRole("status").filter({hasText:"Saved · revision "+n}).first().waitFor();await ready(page);};
    await page.getByText("Create a map",{exact:true}).click();
    await button("Import existing map").click();
    await label("Map type").selectOption("world");
    await upload("Blue channel",4096,2048);
    await button("Choose another image").waitFor();
    assert.equal(await label("Width in cells").inputValue(),"512");
    assert.equal(await label("Height in cells").inputValue(),"256");
    // Preserve the full 4096 source, the original 2:1 image registration,
    // distances and export samples using the standard maximum World size.
    await button("Extra Large World · 1024 × 512").click();
    await label("Physical units").selectOption("m");
    await label("Physical width").fill("2000000");
    await label("Physical height").fill("1000000");
    await label("Working detail").selectOption("4096");

    const preview=page.getByAltText("Imported image placement preview");
    await preview.evaluate(img=>(img as HTMLImageElement).decode());
    const dimensions=await preview.evaluate((img:HTMLImageElement)=>[img.naturalWidth,img.naturalHeight]);
    assert.equal(dimensions[0],2*dimensions[1]);assert.ok(dimensions[1]>0);
    await preview.scrollIntoViewIfNeeded();await page.screenshot({path:out+"/preview-loaded.png"});
    console.log("creation preview",dimensions,out);
    await button("Create imported map").click();await saved(1);
    await page.getByText("Create a map",{exact:true}).click();
    const canvas=page.locator("canvas").first();
    await canvas.screenshot({path:out+"/world.png"});
    if(process.argv.includes("--templates")){
     const original=await label("Open map").inputValue();
     const collection=(await fixture.pool.query("select id from artwork_collection where owner_id=$1",[actor])).rows[0].id;
     const read=async(id:string)=>(await fixture.pool.query("select document from world_pixel_map where id=$1",[id])).rows[0].document;
     const before=await read(original);
     await page.getByText("Save reusable construction",{exact:true}).click();
     const event=page.waitForEvent("download");
     await button("Export map template").click();
     const file=out+"/illustrated-template.json";await (await event).saveAs(file);
     const manager=await context.newPage();
     manager.setDefaultTimeout(16000);
     manager.on("dialog",d=>void d.accept());
     manager.on("pageerror",error=>errors.push(error.message));
     const control=(name:string)=>manager.getByLabel(name,{exact:true}),action=(name:string)=>manager.getByRole("button",{name,exact:true});
     try {
       await manager.goto(base+"/artwork");
       await control("Manage collection").selectOption(collection);
       await action("Prepare collection update").waitFor();
       await control("Add Atlas construction").setInputFiles(file);
       await control("Construction 1 name").fill("Channel template");
       await control("Construction 1 creator").fill("Owned fixture");
       await control("Construction 1 terms").fill("My own test image and original example arrangement.");
       for(const flag of ["display","modify","recipients","export"])await control("Construction 1 permits "+flag).check();
       async function commit(){
         await manager.getByLabel("I created all uploaded artwork",{exact:false}).check();
         await action("Validate and preview").click();
         await action("Import collection").click();
         await manager.getByRole("status").filter({hasText:"Collection imported."}).waitFor();
       }
       await commit();
       console.log("Image template imported",out);
       await page.bringToFront();
       const open=page.getByText("Create a map",{exact:true});
       if(!(await open.evaluate(n=>n.closest("details")!.open)))await open.click();
       await button("Use a template").click();
       await label("New map name").fill("Copied illustration");
       await page.getByRole("combobox",{name:"Choose collection",exact:true}).selectOption(collection+":2");
       await button("Create from Channel template").scrollIntoViewIfNeeded();
       await page.screenshot({path:out+"/illustrated-chooser.png"});
       await button("Create from Channel template").click();
       await page.getByRole("region",{name:"Map canvas: Copied illustration",exact:true}).waitFor();await saved(1);
       const copied=await label("Open map").inputValue();
       const after=await read(copied);
       assert.notEqual(copied,original);
       assert.notEqual(after.images[0].id,before.images[0].id);
       assert.equal(after.images[0].artwork,before.images[0].artwork);
       assert.deepEqual(after.artwork,before.artwork);
       await canvas.screenshot({path:out+"/illustrated-copy.png"});
       await manager.bringToFront();
       await action("Prepare collection update").click();
       await control("Asset name").fill("Blue channel new edition");await commit();
       const latest=(await fixture.pool.query("select manifest from artwork_collection_version where collection_id=$1 order by version desc limit 1",[collection])).rows[0].manifest;
       assert.equal(latest.collection.version,3);
       const pin=latest.constructions[0].document.artwork.find((p:{image?:unknown})=>p.image);
       assert.equal(pin.version,2);assert.deepEqual(pin.image,{width:4096,height:2048});
       assert.deepEqual(await read(copied),after);assert.deepEqual(await read(original),before);assert.deepEqual(errors,[]);
       results.push("Private illustrated template, independent create, exact source pin in amended template, both old maps retained.");await writeFile(out+"/passed.json",JSON.stringify(results));console.log(out,results);
     }catch(e){console.log("MANAGER",await manager.getByRole("alert").allTextContents(),await manager.getByRole("status").allTextContents());await manager.screenshot({path:out+"/manager.png"});throw e;}
     return;
    }
    if(process.argv.includes("--failures")){
      const media=/pixel-artwork.*edge=/;
      await page.route(media,route=>route.fulfill({status:503,body:"Owned working image failure"}));
      await page.reload();await button("Retry map images").waitFor();
      await page.unroute(media);await button("Retry map images").click();await ready(page);
      await canvas.screenshot({path:out+"/retry.png"});
      const panel=page.locator("summary").filter({hasText:/^Image layers/});
      await panel.click();await button("Unlock image").click();
      await button("Replace image").click();
      const chooser=page.locator('input[type=file]:visible').first();
      await chooser.setInputFiles({name:"bad.png",mimeType:"image/png",buffer:Buffer.from("not a valid image file")});
      await page.getByRole("alert").filter({hasText:"Choose a PNG"}).waitFor();
      const excessive=await sharp({create:{width:8193,height:10,channels:3,background:"#445566"}}).png().toBuffer();
      await chooser.setInputFiles({name:"oversize.png",mimeType:"image/png",buffer:excessive});
      await page.getByRole("alert").filter({hasText:"8,192"}).waitFor();
      const imports=/artwork\/imports\?/;
      await page.route(imports,route=>route.abort("connectionreset"),{times:1});
      await upload("Replace",1024,1024,true);
      await page.getByRole("alert").filter({hasText:"original file is unchanged"}).waitFor();
      await page.route(imports,route=>route.fulfill({status:413,json:{error:"Owned rejection"}}),{times:1});
      await button("Save image to my library").click();
      await page.getByRole("alert").filter({hasText:"original file is unchanged"}).waitFor();
      await button("Save image to my library").click();await button("Cancel upload").waitFor({state:"hidden"});await button("Edit image").waitFor();
      await button("Edit image").click();await page.locator("summary:visible").filter({hasText:"Custom image position and size"}).first().click();
      assert.equal(await page.getByRole("spinbutton",{name:"Image height"}).inputValue(),"1024");
      await button("Fill map and crop").click();
      await page.getByRole("status").filter({hasText:/Visible width 100% · height 50%/}).waitFor();
      assert.equal(await label("Image y").inputValue(),"-256");
      await page.getByRole("img",{name:"Image crop preview"}).screenshot({path:out+"/square-crop.png"});
      await button("Fit image to map").click();
      assert.equal(await label("Image x").inputValue(),"256");
      assert.equal(await label("Image height").inputValue(),"512");
      await button("Cancel image changes").click();
      const maps=base+"/api/worlds/"+worldId+"/pixel-maps";
      const requests:string[]=[];
      await page.route(maps,async route=>{
        if(route.request().method()!=="POST")return route.continue();
        requests.push(route.request().postData()!);
        if(requests.length!==1)return route.continue();
        const response=await route.fetch();assert.equal(response.status(),200);
        return route.abort("connectionreset");
      });
      await button("Save map").click();await page.getByRole("status").filter({hasText:"Original save retained"}).waitFor();
      await page.reload();await page.getByRole("button",{name:/^Recover draft /}).first().click();
      await page.getByRole("alert").filter({hasText:"database is at 2"}).waitFor();
      await button("Retry original save").click();await saved(2);
      assert.equal(requests.length,2);assert.equal(requests[0],requests[1]);
      assert.equal((await fixture.pool.query("select revision from world_pixel_map where world_id=$1",[worldId])).rows[0].revision,2);
      results.push("Missing derivative, invalid and overlarge files, interrupted and refused uploads, new aspect, lost acknowledgement, revision conflict and exact device retry");
      await writeFile(out+"/passed.json",JSON.stringify(results));console.log(out,results);return;
    }
    if(process.argv.includes("--mixed")){
      const openSection=async(name:string)=>{
       const summary=page.getByText(name,{exact:true}).first();
       if(!(await summary.evaluate(el=>el.closest("details")!.open)))await summary.click();
      };
      const tool=async(name:string)=>{
       if(!await button(name).isVisible()&&await button("Browse tools").isVisible())await button("Browse tools").click();
       await button(name).click();
      };
      const feature=async(tile:string,toolName:string,name:string,points:number[][])=>{
       await chooseTile(page,tile);await tool(toolName);
       for(const [x,y]of points)await clickCell(page,x,y);
       await button("Finish outline").click();await label("Feature name").fill(name);await ready(page);
      };
      await feature("Well","Draw marker","Coast",[[200,150]]);
      await feature("Well","Draw marker","Hill",[[500,250]]);
      await feature("Well","Draw marker","River",[[700,400]]);
      await feature("Road isolated","Draw route","Road to coast",[[200,150],[340,206],[500,250]]);
      const images=page.locator("summary").filter({hasText:/^Image layers/});
      await images.click();await button("Add image").click();await upload("Headland",1024,512,true);
      await button("Lower image").click();await button("Save map").click();await saved(2);await page.reload();await saved(2);
      const read=async(id:string)=>(await fixture.pool.query("select document from world_pixel_map where id=$1",[id])).rows[0].document;
      const world=await label("Open map").inputValue(),record=await read(world);
      assert.deepEqual(record.geography.map((g:{name:string})=>g.name),["Coast","Hill","River","Road to coast"]);
      assert.equal(record.images.length,2);assert.equal(record.images[1].at,0);
      await canvas.screenshot({path:out+"/network.png"});
      results.push("Three locations, route, reordered images, save and reopen");
      // Reuse existing layer controls for a removable tracing reference.
      if(!await images.evaluate(s=>s.closest("details")!.open))await images.click();
      await label("Selected image").selectOption(record.images[1].id);
      await button("Edit image").click();
      const custom=page.locator("summary:visible").filter({hasText:"Custom image position and size"}).first();
      if(!await custom.evaluate(s=>s.closest("details")!.open))await custom.click();
      await label("Image opacity").fill("0.4");await button("Apply image changes").click();
      await button("Lock image").click();await chooseTile(page,"Grass");await tool("brush");
      await clickCell(page,490,180);await button("Save map").click();await saved(3);
      const referenced=await read(world);
      assert.equal(referenced.images[1].opacity,.4);assert.equal(referenced.images[1].locked,true);
      assert.ok(Object.keys(referenced.chunks).length>0);
      await label("Selected image").selectOption(record.images[1].id);
      await button("Hide image").click();await button("Save map").click();await saved(4);
      assert.equal((await read(world)).images[1].visible,false);
      await label("Selected image").selectOption(record.images[1].id);
      await button("Show image").click();await button("Unlock image").click();await button("Remove image").click();
      await button("Save map").click();await saved(5);
      const removed=await read(world);
      assert.equal(removed.images.length,1);assert.deepEqual(removed.chunks,referenced.chunks);
      results.push("Lower, fade, lock, paint above, hide and remove a reference without losing native cells");
      const chain=[world];
      for(const [family,name,imported] of [["regional","Inland",false],["settlement","Orchard",true],["building","House",false],["interior","Upper floor",true],["underground","Vault",false]] as const){
       await openSection("Create a map");
       await button(imported?"Import existing map":"Start from scratch").click();
       await label("Map type").selectOption(family);
       if(imported){
        if(await button("Choose another image").isVisible())await button("Choose another image").click();
        await upload(name,1024,1024);await button("Choose another image").waitFor();
       }
       await label("New map name").fill(name);
       await label("Width in cells").fill("64");await label("Height in cells").fill("64");
       await label("Physical units").selectOption("ft");await label("Physical width").fill(String(64*(8-chain.length)));
       await button(imported?"Create imported map":"Create map").click();
       await page.getByRole("region",{name:"Map canvas: "+name,exact:true}).waitFor();await saved(1);
       await page.getByText("Create a map",{exact:true}).click();
       const id=await label("Open map").inputValue();
       await openSection("Parent map and footprint");
       await label("Parent map").selectOption(chain.at(-1)!);
       await label("Parent x").fill("16");await label("Parent y").fill("16");
       await button("Apply parent link to draft").click();
       if(family==="building"){
        await chooseTile(page,"Grass");await tool("brush");await clickCell(page,18,18);
        await chooseTile(page,"Large cottage");await label("New structure name").fill("Workshop");
        await tool("Place structure");await clickCell(page,31,31);
        await chooseTile(page,"Crate");await tool("object");await clickCell(page,39,42);
        await images.click();await button("Add image").click();await upload("Floor overlay",1024,1024,true);
        await button("Edit image").click();await page.locator("summary:visible").filter({hasText:"Custom image position and size"}).first().click();
        await page.getByRole("spinbutton",{name:"Image opacity"}).fill(".25");await button("Apply image changes").click();
        await button("Lock image").click();assert.equal(await button("Edit image").count(),0);
        await page.getByRole("button",{name:/^Undo \(/}).click();await button("Edit image").waitFor();
        await page.getByRole("button",{name:/^Redo \(/}).click();await button("Unlock image").waitFor();
       }
       await button("Save map").click();await saved(2);await page.reload();await saved(2);
       const data=await read(id);
       assert.ok(data.parent);assert.equal(data.calibration.x,8-chain.length);
       if(family==="building"){assert.equal(data.objects.length,2);assert.equal(data.images[0].opacity,.25);assert.equal(data.images[0].locked,true);assert.ok(Object.keys(data.chunks).length);}
       chain.push(id);
       await canvas.screenshot({path:out+"/"+family+".png"});console.log("Saved child",family);
      }
      for(const id of chain.reverse().slice(1)){await label("Open map").selectOption(id);await page.waitForFunction(expected=>new URL(location.href).searchParams.get("pixelMap")===expected,id);await ready(page);}
      assert.deepEqual(errors,[]);results.push("Native painted building and image, six mixed linked maps, separate scales and return navigation");
      console.log(out,results);await writeFile(out+"/passed.json",JSON.stringify(results));return;
    }
    const layers=page.locator("summary").filter({hasText:/^Image layers/});
    await layers.click();await button("Unlock image").waitFor();assert.equal(await button("Remove image").count(),0);
    await button("Add image").click();
    await upload("Island",1024,512,true);
    await button("Edit image").click();
    await page.locator("summary:visible").filter({hasText:"Custom image position and size"}).first().click();
    await page.getByRole("spinbutton",{name:"Image width"}).fill("256");await page.getByRole("spinbutton",{name:"Image x"}).fill("270");await page.getByRole("spinbutton",{name:"Image angle"}).fill("15");
    await button("Apply image changes").click();
    await button("Lower image").click();await button("Raise image").click();
    await label("Protected access only").check();
    await button("Lock image").click();
    await button("Save map").click();await saved(2);
    await page.reload();await saved(2);
    const worldMap=await label("Open map").inputValue();
    const row=(await fixture.pool.query("select document from world_pixel_map where world_id=$1",[worldId])).rows[0];
    assert.equal(row.document.images.length,2);
    assert.equal(row.document.images[1].angle,15);assert.equal(row.document.images[1].height,128);
    assert.equal(row.document.images[1].locked,true);
    await canvas.screenshot({path:out+"/mixed-view.png"});
    results.push("World created and exact JPEG and translucent PNG layers saved and reopened");
    await button("Grass").click();await clickCell(page,512,256);
    await button("Save map").click();await saved(3);
    const section=(name:string)=>page.locator("summary").filter({hasText:new RegExp("^"+name+"$")});
    await section("Export or print map").click();
    await section("Export settings").click();
    await label("Map title").uncheck();await label("Cell scale").uncheck();
    for(const format of ["png","pdf"]){
      await label("Export format").selectOption(format);
      const event=page.waitForEvent("download");
      await button(format==="png"?"Download map image":"Download print PDF").click();
      const item=await event;await item.saveAs(out+"/mixed."+format);
      if(format==="png"){
       const raster=sharp(out+"/mixed.png").removeAlpha().raw();
       const {data,info}=await raster.toBuffer({resolveWithObject:true});
       const pixel=(x:number,y:number)=>[...data.subarray((y*info.width+x)*3,(y*info.width+x)*3+3)];
       console.log("registered export",info.width,info.height,pixel(100,120),pixel(1200,400),pixel(600,100));
       assert.ok(pixel(100,120)[0]>180&&pixel(1200,400)[2]>90&&pixel(600,100)[0]>75);
      }
    }
    results.push("PNG visible rotated alpha and registered base colors, PDF download");
    await section("Set scale").click();
    await label("Known measurement").selectOption("distance");
    await clickCell(page,220,200);await clickCell(page,610,300);
    await label("Distance units").selectOption("mi");await label("Known distance").fill("150");
    await button("Confirm scale").click();await ready(page);
    await button("Measure distance").click();
    await clickCell(page,220,200);await clickCell(page,610,300);
    await page.getByText(/Measured 150 mi/).waitFor();

    const camera=async()=>JSON.parse((await page.locator("[data-map-camera]").first().getAttribute("data-map-camera"))!);
    const initial=await camera();
    await button("Zoom in").first().click();await ready(page);
    const zoomed=await camera();assert.ok(zoomed.zoom>initial.zoom);
    await canvas.scrollIntoViewIfNeeded();
    const box=await canvas.boundingBox();assert.ok(box);
    await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.down({button:"middle"});
    await page.mouse.move(box.x+box.width*.54,box.y+box.height*.52,{steps:6});await page.mouse.up({button:"middle"});
    await ready(page);const panned=await camera();console.log({initial,zoomed,panned});assert.notEqual(panned.x,zoomed.x);
    await page.getByText(/Measured 150 mi/).waitFor();
    await canvas.screenshot({path:out+"/zoomed.png"});
    await label("Display distances in").selectOption("km");

    await page.getByText(/Measured 241.4016 km/).waitFor();
    await clickCell(page,220,200);await clickCell(page,610,300);
    const readout=await page.getByText(/^Measured /).first().innerText();console.log("Remeasure after pan and zoom",readout);
    // Retained picks above must be exact. A second pointer hit is quantized to a
    // browser subpixel. Bound re-picking to one tenth of a logical cell (30 m).
    const measured=Number(readout.split(" ")[1]);assert.ok(Math.abs(measured-241.4016)<.03);
    await button("Fit map").first().click();await ready(page);
    await button("Stop measuring").click();
    await button("Save map").click();await saved(4);
    const savedScale=async()=> (await fixture.pool.query("select document->'calibration' c,document->>'displayUnit' unit from world_pixel_map where id=$1",[worldMap])).rows[0];
    const calibrated=await savedScale();
    assert.equal(calibrated.unit,"km");
    await page.reload();await saved(4);assert.deepEqual(await savedScale(),calibrated);

    await button("Measure distance").click();
    await clickCell(page,220,200);await clickCell(page,610,300);
    const reopened=await page.getByText(/^Measured /).first().innerText();
    console.log("Remeasure after reload",reopened,calibrated);
    assert.ok(Math.abs(Number(reopened.split(" ")[1])-241.4016)<.03);
    await button("Stop measuring").click();results.push("Camera moved, retained picks, repeated, converted, and restored");

    await page.getByText("Create a map",{exact:true}).click();
    await button("Import existing map").click();
    await label("Map type").selectOption("tactical");
    await upload("Combat yard",2400,2400);
    await button("Choose another image").waitFor();
    await label("Width in cells").fill("40");await label("Height in cells").fill("40");
    await section("Grid preferences").click();await label("Starting grid").selectOption("square");
    await button("Use five-foot spacing").click();await label("Snap to grid").check();
    await button("Create imported map").click();await saved(1);
    await page.getByText("Create a map",{exact:true}).click();

    await section("Grid and snapping").click();
    await canvas.screenshot({path:out+"/tactical-visible.png"});
    await label("Show grid").uncheck();
    await button("Measure distance").click();
    await clickCell(page,10,10);await clickCell(page,11,10);
    await page.getByText(/Measured 5 ft/).waitFor();console.log("Hidden five-foot snap measured");
    await button("Stop measuring").click();
    for(const shape of ["pointy","flat","square"]){
      await label("Grid shape").selectOption(shape);await label("Show grid").check();await ready(page);
      await canvas.screenshot({path:out+"/"+shape+".png"});
    }
    await label("Show grid").uncheck();
    await section("Gameplay information").click();
    await section("Cell properties").click();
    assert.equal(await label("Cell passability").inputValue(),"blocked");
    await label("Cell environmental hazard").fill("Loose stone");
    await section("Cell properties").click();
    await button("Property line").click();
    await clickCell(page,10,10);
    await label("Property preset").selectOption("Doorway");await clickCell(page,11,10);
    await label("Property preset").selectOption("Difficult terrain");await clickCell(page,12,10);
    await canvas.screenshot({path:out+"/properties.png"});
    await label("Show gameplay overlay").uncheck();
    await button("Save map").click();await saved(2);await page.reload();await saved(2);
    const battle=(await fixture.pool.query("select document from world_pixel_map where world_id=$1 and name='Combat yard'",[worldId])).rows[0].document;
    assert.equal(battle.grid.spacing,5/3);assert.equal(battle.grid.visible,false);assert.equal(battle.grid.snap,true);
    assert.deepEqual(battle.calibration,{unit:"ft",x:3,y:3});
    const body=(await fixture.pool.query("select body from world_pixel_chunk where hash=$1",[Object.values(battle.chunks)[0]])).rows[0].body;
    assert.equal(body.mechanics["330"].hazard,"Loose stone");
    assert.equal(body.mechanics["330"].passability,"blocked");
    assert.equal(body.mechanics["331"].hazard,undefined);
    assert.equal(body.runs.length,0);assert.equal(body.mechanics["330"].wall,true);assert.equal(body.mechanics["331"].door,"open");assert.equal(body.mechanics["332"].classification,"Difficult terrain");
    results.push("Tactical map keeps three-foot cells, five-foot hidden snapping and properties without paint");
    const owner=page,mapsUrl=base+"/api/worlds/"+worldId+"/pixel-maps",mapId=worldMap;
    await label("Open map").selectOption(worldMap);await saved(4);
    await label("Map visibility").selectOption("world");await button("Save map").click();await saved(5);

    if(!(await section("Export or print map").evaluate(summary=>summary.closest("details")!.open)))await section("Export or print map").click();
    if(!(await section("Export settings").evaluate(summary=>summary.closest("details")!.open)))await section("Export settings").click();
    await label("Export audience").selectOption("player");await label("Map title").uncheck();await label("Cell scale").uncheck();
    await label("Export format").selectOption("png");
    const download=page.waitForEvent("download");await button("Download map image").click();await (await download).saveAs(out+"/player.png");
    const readPixel=async(file:string)=>{const {data,info}=await sharp(out+"/"+file+".png").removeAlpha().raw().toBuffer({resolveWithObject:true});
      const offset=(100*info.width+600)*3;return [...data.subarray(offset,offset+3)]};
    const playerPixel=await readPixel("player"),refereePixel=await readPixel("mixed");
    console.log({playerPixel,refereePixel});assert.ok(playerPixel[0]<45&&refereePixel[0]>75);
    results.push("Player-safe export omits protected overlay, hidden grid snaps by physical distance");
    const contexts=await Promise.all(actors.slice(1).map(async member=>{
      const c=await browser.newContext({viewport:{width:1440,height:1000}});
      const login=await c.request.post(base+"/api/auth/sign-in/username",{headers:{Origin:base},data:{username:member.username,password}});
      assert.equal(login.status(),200);return c;
    }));
    const [editorContext,viewerContext]=contexts;
    const [editor,viewer]=await Promise.all(contexts.map(c=>c.newPage()));
        async function accessPanel(){
          await owner.getByRole("button",{name:"Manage access",exact:true}).click();
          const panel=owner.getByRole("dialog",{name:"Manage World access",exact:true});
          await panel.waitFor();
          return panel;
        }
        async function invite(index:1|2,role:"viewer"|"editor"){
          const panel=await accessPanel();
          await panel.getByRole("button",{name:"Invite Viewer or Editor",exact:true}).click();
          await panel.getByRole("textbox",{name:/^Exact registered username Exact usernames only/}).fill(actors[index].username);
          await panel.getByLabel(/^World role/).selectOption(role);
          const protectedAccess=panel.getByLabel(/Allow protected creator material/);
          await protectedAccess.setChecked(role==="editor");
          await panel.getByRole("button",{name:"Review invitation",exact:true}).click();
          await panel.getByRole("button",{name:"Send invitation",exact:true}).click();
          await panel.getByText("Access settings saved.",{exact:false}).waitFor();
          await panel.getByRole("button",{name:"Close",exact:true}).click();
        }
        await invite(1,"editor");
        await invite(2,"viewer");
        for(const [page,context]of [[editor,editorContext],[viewer,viewerContext]] as const){
          const pending=await context.request.get(`${mapsUrl}?id=${mapId}`);
          assert.equal(pending.status(),404,await pending.text());
          await page.goto(`${base}/worlds`);
          await page.getByRole("button",{name:"Accept invitation",exact:true}).click();
          await page.getByRole("button",{name:"Accept invitation",exact:true}).waitFor({state:"hidden"});
          await page.goto(base+"/worlds/"+worldId+"?tab=atlas&pixelMap="+mapId);
          await ready(page);
        }
    const visible=await viewerContext.request.get(mapsUrl+"?id="+mapId+"&manifest=1");
    assert.equal(visible.status(),200);
    const payload=await visible.text(),background=row.document.images[0].artwork,secret=row.document.images[1].artwork;
    assert.ok(payload.includes(background)&&!payload.includes(secret)&&!payload.includes("Island"));
    const media=base+"/api/worlds/"+worldId+"/pixel-artwork?mapId="+mapId+"&version=1&id=";
    for(const suffix of ["&edge=1024","&metadata=1",""]){
     assert.equal((await viewerContext.request.get(media+secret+suffix)).status(),404);
     assert.equal((await viewerContext.request.get(media+background+suffix)).status(),200);
     assert.equal((await editorContext.request.get(media+secret+suffix)).status(),200);
    }
    assert.equal((await viewerContext.request.get(mapsUrl+"?id="+mapId+"&revision=2")).status(),404);
    const {readAtlasModel}=await import("../src/features/worlds/atlas-read-model");
    const projection=await readAtlasModel(actor,worldId,mapId,5,"player",{x:0,y:0,across:1,down:1});
    assert.equal(projection.version,1);assert.ok(!JSON.stringify(projection).includes(secret));
    assert.equal((await readAtlasModel(actor,worldId,mapId,5,"referee")).document.images?.length,2);
    await Promise.all(contexts.map(c=>c.close()));
    results.push("Separate invitations, viewer projection, protected collaborator, direct asset authorization and approved read model");
    assert.deepEqual(errors,[]);
    await writeFile(out+"/passed.json",JSON.stringify(results));
    console.log(out,results);
   }catch(e){console.log(out,errors,(await page.locator("body").innerText()).slice(0,1250));await page.screenshot({path:out+"/failed.png"});throw e;}
   finally{await context.close();}
  });
 });
}
main().catch(error=>{console.error(error);process.exitCode=1;});
