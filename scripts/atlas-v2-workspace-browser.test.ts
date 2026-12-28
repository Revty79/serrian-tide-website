import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { clickCell } from "./atlas-v2-native-map-actions";
import { bundledArtwork } from "../src/features/map-rendering/bundled-artwork";
import { draftTile } from "../src/features/map-rendering/map-edit";
import type { MapDraft } from "../src/features/map-rendering/map-edit";

async function main() {
 await mkdir("artifacts/atlas-v2-major-pass-3",{recursive:true});
 const results: string[] = [];
 await withAtlasV2Database(async fixture => {
  await fixture.migrateCurrent();
  const actor="workspace-fixture-owner",username="workspacefixture",password="Owned-Workspace-Only-Password!";
  await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[actor,"workspace@example.invalid",username]);
  await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);
  await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('workspace-credential','local:credential',$1,'credential',$1,$2,now())",[actor,await hashPassword(password)]);
  const {createWorld}=await import("../src/features/worlds/world-service");
  const worldId=await createWorld(actor,{name:"Owned workspace World"});
  await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
   const context=await browser.newContext({viewport:{width:1680,height:1100}}),page=await context.newPage(),errors:string[]=[];
   page.on("pageerror",error=>errors.push(error.message));
   try {
    assert.equal((await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}})).status(),200);
    const mapIndex = `${base}/api/worlds/${worldId}/pixel-maps?*`;
    await page.route(mapIndex, async route => {
      const response = await route.fetch();
      await route.fulfill({response,json:{...await response.json(),largeMaps:false,celestial:false}});
    });
    await page.goto(`${base}/worlds/${worldId}?tab=atlas`);
    await page.getByText("Create a map",{exact:true}).click();
    const familyPicker = page.getByLabel("Map type",{exact:true});
    const unavailable = familyPicker.locator('option:is([value="galaxy"],[value="star-system"],[value="constellation"],[value="sky-chart"],[value="continental"])');
    const explanation = page.getByText("Ask the server owner to update Atlas to add",{exact:false});
    await explanation.waitFor();
    assert.equal(await familyPicker.getAttribute("aria-describedby"),await explanation.getAttribute("id"));
    assert.match(await explanation.innerText(), /Galaxy, Star system, Constellation, Sky chart, Continent/);
    assert.equal(await unavailable.count(),0);
    assert.equal(await familyPicker.locator('option').count(),9);
    assert.equal(await familyPicker.locator('option:disabled').count(),0);
    await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-map-family-availability.png"});
    await page.unroute(mapIndex);
    await page.goto(`${base}/worlds/${worldId}?tab=atlas`);
    await page.getByText("You are editing",{exact:true}).waitFor();
    await page.getByText("Create a map",{exact:true}).click();
    assert.equal(await unavailable.count(),5);
    assert.equal(await explanation.count(),0);
    assert.equal(await familyPicker.locator('option:not(:disabled)').count(),14);
    results.push("only usable map types appear in the picker; an older schema explains what the update adds, and the updated database offers all 14 types");
    const mapTypeHelp=page.getByRole("button",{name:"Help with map types",exact:true});
    await mapTypeHelp.focus();await page.keyboard.press("Enter");
    const typeDialog=page.getByRole("dialog",{name:"map types",exact:true});
    await typeDialog.waitFor();
    assert.match(await typeDialog.innerText(),/Underground.*dungeon/);
    await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-map-type-help.png"});
    await page.keyboard.press("Escape");await typeDialog.waitFor({state:"hidden"});
    assert.equal(await mapTypeHelp.evaluate(el=>document.activeElement===el),true);
    await familyPicker.selectOption("galaxy");
    await page.getByLabel("Physical units",{exact:true}).selectOption("ly");
    await page.getByLabel("Starting terrain",{exact:true}).selectOption("blank");
    assert.equal(await page.getByLabel("Physical width",{exact:true}).inputValue(),"1");
    await page.getByLabel("New map name",{exact:true}).fill("Workspace village");
    await familyPicker.selectOption("tactical");
    assert.equal(await page.getByLabel("Width in cells",{exact:true}).inputValue(),"40");
    assert.equal(await page.getByLabel("Height in cells",{exact:true}).inputValue(),"40");
    // Restore the original 64-square fixture for the four camera-edge stroke checks.
    await page.getByLabel("Width in cells",{exact:true}).fill("64");
    await page.getByLabel("Height in cells",{exact:true}).fill("64");
    await page.getByRole("button",{name:"Create map",exact:true}).click();
    const workspace=page.getByRole("region",{name:"Atlas V2 mapmaker",exact:true}),canvas=page.locator("canvas");
    const artworkPanel=page.locator('[id^="atlas-palette-"]'),propertiesPanel=page.locator('[id^="atlas-properties-"]');
    const toggleArtwork=page.getByRole("button",{name:"Artwork and layers",exact:true});
    const toggleProperties=page.getByRole("button",{name:"Properties panel",exact:true});
    await page.getByRole("status").filter({hasText:"Saved · revision 1"}).first().waitFor();
    await canvas.waitFor(); await canvas.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('[aria-label^="Map canvas:"]')?.getAttribute("aria-busy")==="false");
    const identity=await canvas.elementHandle();assert.ok(identity);
    const box=async()=>{const b=await canvas.boundingBox();assert.ok(b);return b;};
    const idle=async()=>{await page.waitForFunction(()=>![...document.querySelectorAll('[role="status"]')].some(s=>s.textContent==="Working…"));await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));};
    const position=async()=>{const b=await box();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await idle();return (await page.locator('p').filter({hasText:/^Column /}).innerText()).match(/^Column (-?\d+), row (-?\d+)/)?.[0];};
    const undo=()=>page.getByRole("button",{name:/^Undo \(/}).innerText();
    await page.getByRole("button",{name:"Grass",exact:true}).click();
    const startUndo=await undo(),b=await box(),pageY=await page.evaluate(()=>window.scrollY);
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
    await page.mouse.move(b.x+b.width+20,b.y+b.height/2,{steps:6});await page.mouse.up();await idle();
    assert.equal(await undo(),startUndo,"Leaving the canvas cancels the incomplete stroke");
    assert.equal(await page.evaluate(()=>window.scrollY),pageY);
    // Native middle-click must never start browser autoscroll.
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down({button:"middle"});await page.mouse.move(b.x+b.width+20,b.y+b.height/2);await page.mouse.up({button:"middle"});await idle();
    assert.equal(await page.evaluate(()=>window.scrollY),pageY);
    assert.equal(await undo(),startUndo);
    // Focus can be interrupted before a pointerup ever reaches the browser.
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
    await page.evaluate(()=>window.dispatchEvent(new Event("blur")));await page.mouse.up();await idle();
    assert.equal(await undo(),startUndo,"Losing window focus cancels the active stroke");
    await canvas.focus();await page.keyboard.down("ArrowRight");
    await page.getByLabel("New map name",{exact:true}).focus();await page.keyboard.up("ArrowRight");
    const afterBlur=await position();await page.waitForTimeout(100);assert.equal(await position(),afterBlur,"Canvas blur clears held pan keys");
    await page.getByRole("button",{name:"Center map",exact:true}).click();await idle();
    results.push("embedded pointer exit/release and native middle-button drag leave the page and draft intact");
    await canvas.click({position:{x:b.width/2,y:b.height/2}});await idle();
    assert.equal(await undo(),"Undo (1)");
    const center=await position();
    const embeddedArtwork=await artworkPanel.boundingBox(),embeddedProperties=await propertiesPanel.boundingBox();
    assert.ok(embeddedArtwork&&embeddedProperties);
    for(let i=0;i<3;i++){
      await page.getByRole("button",{name:"Full Screen",exact:true}).click();
      await page.getByRole("dialog",{name:"Atlas V2 mapmaker",exact:true}).waitFor();await idle();
      assert.equal(await page.evaluate(el=>el===document.querySelector("canvas"),identity),true);
      assert.equal(await canvas.count(),1);assert.equal(await undo(),"Undo (1)");
      assert.equal(await position(),center,"Camera center survives a renderer resize");
      assert.equal(await page.getByLabel("Map artwork collection",{exact:true}).inputValue(),"starter");
      assert.equal(await page.getByRole("button",{name:"Grass",exact:true}).getAttribute("aria-pressed"),"true");
      if(i===0){
        const artwork=await artworkPanel.boundingBox(),properties=await propertiesPanel.boundingBox();
        assert.ok(artwork&&artwork.width>=embeddedArtwork.width+48);
        assert.ok(properties&&properties.width>=embeddedProperties.width+32);
        const both=await box();
        assert.ok(both.width>500,"Both expanded desktop panels leave substantial room for the map");
        await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-native-fullscreen.png"});
        await toggleArtwork.click();await artworkPanel.waitFor({state:"hidden"});await idle();
        const onlyProperties=await box();assert.ok(onlyProperties.width>both.width);
        await propertiesPanel.waitFor();
        await toggleProperties.click();await propertiesPanel.waitFor({state:"hidden"});await idle();
        assert.ok((await box()).width>onlyProperties.width);
        await toggleArtwork.click();await artworkPanel.waitFor();
        await toggleProperties.click();await propertiesPanel.waitFor();await idle();
        assert.equal((await box()).width,both.width);
        assert.equal(await position(),center);
      }
      if(i===1)await page.keyboard.press("Escape");else await page.getByRole("button",{name:"Exit Full Screen",exact:true}).click();
      await workspace.waitFor();await idle();assert.equal(await position(),center);
    }
    results.push("three native full-screen transitions, explicit exit/Escape, one stable canvas, unsaved draft/undo/artwork/camera retained");
    // A refused native request uses the viewport top layer with the same surface.
    await page.evaluate(()=>{Element.prototype.requestFullscreen=()=>Promise.reject(new DOMException("Owned fallback test","NotAllowedError"));});
    await page.getByRole("button",{name:"Full Screen",exact:true}).click();await page.getByRole("dialog",{name:"Atlas V2 mapmaker",exact:true}).waitFor();await idle();
    assert.equal(await page.evaluate(()=>!!document.querySelector('[aria-label="Atlas V2 mapmaker"]:popover-open')),true);
    assert.equal(await page.evaluate(el=>el===document.querySelector("canvas"),identity),true);
    const layerHelp=page.getByRole("button",{name:"Help with layers",exact:true});
    await layerHelp.click();
    const layerDialog=page.getByRole("dialog",{name:"layers",exact:true});
    await layerDialog.waitFor();
    assert.match(await layerDialog.innerText(),/dungeon.*Move down/);
    await page.keyboard.press("Escape");await layerDialog.waitFor({state:"hidden"});
    await page.getByRole("dialog",{name:"Atlas V2 mapmaker",exact:true}).waitFor();
    assert.equal(await layerHelp.evaluate(el=>document.activeElement===el),true);
    const y=await page.evaluate(()=>window.scrollY),c=await box();
    await page.mouse.move(c.x+c.width/2,c.y+c.height/2);await page.mouse.wheel(0,-300);await idle();
    assert.equal(await page.evaluate(()=>window.scrollY),y,"Canvas wheel zoom is locally contained");
    const beforePan=await position();
    await canvas.focus();await page.keyboard.down("Space");await page.mouse.move(c.x+c.width*.6,c.y+c.height*.5);await page.mouse.down();await page.mouse.move(c.x+c.width*.4,c.y+c.height*.5,{steps:5});await page.mouse.up();await page.keyboard.up("Space");await idle();
    assert.notEqual(await position(),beforePan);assert.equal(await undo(),"Undo (1)","Pan is independent from painting");
     const palette=page.getByRole("region",{name:"Artwork palette",exact:true});
     const layers=page.getByLabel("Active layer",{exact:true});
     assert.equal(await palette.evaluate(el=>getComputedStyle(el.closest('section')!).backdropFilter),"none");
     const layerPosition=await layers.boundingBox();assert.ok(layerPosition);
    await palette.evaluate(el=>{el.scrollTop=0;});const p=await palette.boundingBox();assert.ok(p);
    const panPosition=await position();await page.mouse.move(p.x+p.width/2,p.y+p.height-20);await page.mouse.wheel(0,600);await idle();
     assert.ok(await palette.evaluate(el=>el.scrollTop)>0);assert.deepEqual(await layers.boundingBox(),layerPosition);assert.equal(await position(),panPosition);assert.equal(await page.evaluate(()=>window.scrollY),y);
    await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-fallback.png"});
    results.push("refused native full screen uses top layer; wheel zoom, deliberate Space-pan and independent palette scroll do not paint or scroll the page");
    await page.setViewportSize({width:1280,height:820});await idle();const resizedCenter=await position();
    await page.keyboard.press("Escape");await workspace.waitFor();await idle();assert.equal(await position(),resizedCenter);
    // Older browsers without either top-layer API still use the same element.
    await page.evaluate(()=>Object.defineProperty(HTMLElement.prototype,"showPopover",{configurable:true,value:undefined}));
    await page.getByRole("button",{name:"Full Screen",exact:true}).click();await idle();
    assert.equal(await page.getByRole("dialog",{name:"Atlas V2 mapmaker",exact:true}).evaluate(el=>el.parentElement===document.body),true);
    assert.equal(await page.evaluate(el=>el===document.querySelector("canvas"),identity),true);
    await page.keyboard.press("Escape");await workspace.waitFor();await idle();
    assert.equal(await workspace.evaluate(el=>el.parentElement===document.body),false);
    await page.getByRole("button",{name:"Full Screen",exact:true}).click();await idle();
    const edges=await box();await page.mouse.move(edges.x+edges.width/2,edges.y+edges.height/2);
    for(let i=0;i<2;i++){await page.mouse.wheel(0,-1000);await idle();}
    for(const[x,y]of [[2,edges.height/2],[edges.width-2,edges.height/2],[edges.width/2,2],[edges.width/2,edges.height-2]]){await canvas.click({position:{x,y}});await idle();}
    assert.equal(await undo(),"Undo (5)","All four canvas edges accept one intentional stroke each");
    const beforeTyping=await position(),nameField=page.getByLabel("Name",{exact:true});await nameField.fill("Workspace village w a s d");await nameField.press("Home");await nameField.fill("Workspace village");assert.equal(await position(),beforeTyping,"Text-field shortcuts do not pan the map");
    await page.keyboard.press("Escape");await workspace.waitFor();await idle();
    results.push("no-fullscreen/no-popover fallback retains and restores the same DOM; all four canvas edges paint once; text-field shortcuts leave the camera intact");
    await page.getByRole("button",{name:"Save map",exact:true}).click();await page.getByRole("status").filter({hasText:"Saved · revision 2"}).first().waitFor();
    const row=(await fixture.pool.query("select id,document from world_pixel_map where world_id=$1",[worldId])).rows[0];
    assert.ok(Object.keys(row.document.chunks).length);assert.deepEqual(row.document.calibration,{unit:"ft",x:3,y:3});
    await page.reload();await canvas.waitFor();await page.getByRole("status").filter({hasText:"Saved · revision 2"}).first().waitFor();
    assert.equal(await canvas.count(),1);
    await page.setViewportSize({width:1680,height:1100});
    await page.getByRole("button",{name:"Full Screen",exact:true}).click();await idle();
    const artworkSearch=page.getByLabel("Search all built-in artwork",{exact:true});
    await page.getByText("255 built-in pieces",{exact:true}).waitFor();
    assert.ok(await artworkSearch.evaluate(input=>{
      const palette=input.closest('[role="region"][aria-label="Artwork palette"]')!;
      return input.getBoundingClientRect().bottom <= palette.getBoundingClientRect().bottom;
    }),"The search across all built-in collections appears before the creator scrolls through the tiles.");
    const drawingTools=page.getByRole("group",{name:"Common drawing tools",exact:true});
    for(const name of ["brush","erase","object"]){
      assert.ok(await drawingTools.getByRole("button",{name,exact:true}).evaluate(tool=>{
        const strip=tool.closest('[role="toolbar"]')!.getBoundingClientRect();
        const bounds=tool.getBoundingClientRect();
        return bounds.left>=strip.left-1&&bounds.right<=strip.right+1;
      }),`The ${name} tool is visible without scrolling.`);
    }
    const collection = page.getByLabel("Map artwork collection",{exact:true});
    const tilePicker = page.getByRole("button",{name:"Cave entrance",exact:true});
    await collection.selectOption("starter");
    await page.getByLabel("Tile category",{exact:true}).selectOption("Structures");
    await tilePicker.click();
    await page.getByRole("button",{name:"brush",exact:true}).click();
    await page.getByText("Selected Cave entrance",{exact:false}).waitFor();
    await clickCell(page,29,29);
    const railway=bundledArtwork.find(pack=>pack.slug==="railway")!.asset;
    await collection.selectOption(railway.id);
    await page.getByRole("button",{name:"Coach seats",exact:true}).waitFor();
    await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-artwork-collections.png"});
    await artworkSearch.fill("nebula");
    await page.getByRole("button",{name:"Select Nebula from Stars, planets and galaxies",exact:true}).waitFor();
    await artworkSearch.fill("bathroom toilet");
    await page.getByRole("button",{name:"Select Ceramic toilet from Kitchens, bathrooms and living rooms",exact:true}).waitFor();
    await artworkSearch.fill("train seat");
    const coachSeats=page.getByRole("button",{name:"Select Coach seats from Railway cars and interiors",exact:true});
    await coachSeats.click();
    assert.equal(await coachSeats.getAttribute("aria-pressed"),"true");
    assert.ok(await coachSeats.locator('[aria-hidden="true"]').evaluate(element=>{
      const preview=element.getBoundingClientRect();
      return preview.width>=36&&preview.height>=36&&getComputedStyle(element).backgroundImage.includes("railway");
    }),"A named result displays its full artwork thumbnail");
    await artworkSearch.scrollIntoViewIfNeeded();
    await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-artwork-search.png"});
    await page.getByRole("button",{name:"object",exact:true}).click();
    await clickCell(page,31,31);
    await page.getByRole("button",{name:"Add layer",exact:true}).click();
    const fenceLayer = await page.getByLabel("Active layer",{exact:true}).inputValue();
    const fences = bundledArtwork.find(pack=>pack.slug==="fences")!.asset;
    await collection.selectOption(fences.id);
    await page.getByRole("button",{name:"Timber fence",exact:true}).click();
    await page.getByRole("button",{name:"brush",exact:true}).click();
    const join = page.getByLabel("Automatically join matching tiles",{exact:true});
    await join.check();
    for(const [x,y] of [[30,30],[31,30],[32,30],[32,31],[33,30]]) await clickCell(page,x,y);
    await join.uncheck();
    await page.getByRole("button",{name:"East-west fence",exact:true}).click();
    await clickCell(page,38,30);
    await join.check();
    await collection.selectOption("starter");
    await page.getByRole("button",{name:"Grass",exact:true}).click();
    await page.getByRole("button",{name:"erase",exact:true}).click();
    await clickCell(page,33,30);
    await page.getByRole("button",{name:"Save map",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Saved · revision 3"}).first().waitFor();
    const seats=railway.frames.find(asset=>asset.name==="Coach seats")!;
    const placements=(await fixture.pool.query("select document from world_pixel_map where id=$1",[row.id])).rows[0].document;
    assert.deepEqual(placements.objects.map((object:{tile:unknown})=>object.tile),[{artwork:railway.id,frame:seats.index}]);
    assert.ok(placements.artwork.some((pin:{id:string;version:number})=>pin.id===railway.id&&pin.version===railway.version));
    const bodies = Object.fromEntries((await fixture.pool.query("select hash,body from world_pixel_chunk where hash = any($1::text[])",[Object.values(placements.chunks)])).rows
      .map(({hash,body})=>[hash,body]));
    const persisted: MapDraft = { document: placements, bodies };
    assert.deepEqual(draftTile(persisted,placements.layers[0].id,29,29),{artwork:"starter",frame:47});
    const fenceAt = (x:number,y:number) => draftTile(persisted,fenceLayer,x,y)?.frame;
    assert.deepEqual([fenceAt(30,30),fenceAt(31,30),fenceAt(32,30),fenceAt(32,31),fenceAt(33,30),fenceAt(38,30)],[2,10,12,1,undefined,10]);
    await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-connected-fences.png"});
    await page.getByRole("button",{name:"Exit Full Screen",exact:true}).click();await workspace.waitFor();await idle();
    await page.setViewportSize({width:390,height:844});await page.getByRole("button",{name:"Full Screen",exact:true}).click();await idle();
    const small=await box();assert.ok(small.width>250&&small.height>150);
    await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-phone-viewport.png"});
    for(const [toggle,panel,other,name]of [
      [toggleArtwork,artworkPanel,propertiesPanel,"artwork"],
      [toggleProperties,propertiesPanel,artworkPanel,"properties"],
    ] as const){
      await toggle.click();await panel.waitFor();await idle();
      const overlay=await panel.boundingBox();
      assert.ok(overlay&&overlay.x>=0&&overlay.x+overlay.width<=390&&overlay.width>=300);
      await other.waitFor({state:"hidden"});
      assert.equal((await box()).width,small.width,"Phone panels overlay the canvas without shrinking it");
      await page.screenshot({path:`artifacts/atlas-v2-major-pass-3/workspace-phone-${name}.png`});
      if(name==="artwork"){
        await page.getByRole("button",{name:"Help with finding artwork",exact:true}).click();
        const artDialog=page.getByRole("dialog",{name:"finding artwork",exact:true});
        await artDialog.waitFor();
        const helpBounds=await artDialog.boundingBox();
        assert.ok(helpBounds&&helpBounds.x>=0&&helpBounds.x+helpBounds.width<=390&&helpBounds.height<844);
        await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-phone-artwork-help.png"});
        await artDialog.getByRole("button",{name:"Close help",exact:true}).click();
      }
      await toggle.click();await panel.waitFor({state:"hidden"});
    }
    await page.keyboard.press("Escape");await workspace.waitFor();await idle();
    assert.equal(await page.evaluate(()=>document.body.style.overflow),"");
    await page.getByRole("navigation",{name:"World workspace",exact:true}).getByRole("button",{name:"Overview",exact:true}).click();await canvas.waitFor({state:"detached"});assert.equal(await canvas.count(),0);
    assert.deepEqual(errors,[]);
    results.push("resize, full-screen save/readback/reopen, phone viewport, restored body scroll and zero canvases after leaving Atlas");
    results.push("wider full-screen artwork and properties panels, independently reclaimable desktop canvas space, and bounded phone overlays");
    results.push("direct artwork collections, named thumbnails, cross-family search, cave entrance painted after choosing Brush, and exact pins after save");
    results.push("timber fence ends, corner and straight sections connect across a chunk edge, repair after erasing with other artwork selected, and preserve a manual piece with automatic joining off");
    results.push("contextual question-mark help opens with keyboard and pointer, explains the action, returns focus, and stays inside the phone viewport");
   }catch(error){await page.screenshot({path:"artifacts/atlas-v2-major-pass-3/workspace-failure.png",fullPage:true}).catch(()=>{});await writeFile("artifacts/atlas-v2-major-pass-3/workspace-failure.json",JSON.stringify({url:page.url(),errors,body:await page.locator("body").innerText()},null,2));throw error;}
   finally{await context.close();}
  });
 },175);
 await writeFile("artifacts/atlas-v2-major-pass-3/workspace-results.json",JSON.stringify({passed:true,results},null,2));console.log(JSON.stringify({passed:true,results},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
