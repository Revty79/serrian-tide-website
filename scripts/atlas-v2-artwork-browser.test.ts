import {openOfficialArtwork,confirmOfficialAvailability} from "./official-artwork-browser-helpers";
/** Native management and Atlas use against owned PostgreSQL/private storage.
 * Never loads an owner environment, account, World or runtime. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {hashPassword} from "better-auth/crypto";
import sharp from "sharp";
import type {Page} from "playwright-core";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {withAtlasV2Browser} from "./atlas-v2-owned-browser";

async function browseForArtwork(page:Page,path:string){
 const browse=page.getByRole("button",{name:"Browse files",exact:true});
 if(!await browse.isVisible())await page.getByText("Advanced upload and portable ZIPs",{exact:true}).click();
 const [chooser]=await Promise.all([page.waitForEvent("filechooser"),browse.click()]);
 assert.equal(chooser.isMultiple(),false);
 await chooser.setFiles(path);
 await page.getByRole("status").filter({hasText:`Selected for validation: ${path.split("/").at(-1)}`}).waitFor();
}

async function main(){
 const groups:string[]=[];
 await withAtlasV2Database(async fixture=>{
  await fixture.migrateCurrent();
  const password="Owned-Artwork-Browser-Only!";
  for(const [id,role] of [["art-admin","admin"],["art-creator","god"]]){
   await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[id,`${id}@example.invalid`,id.replaceAll("-","")]);
   await fixture.pool.query("insert into user_role(user_id,role)values($1,$2)",[id,role]);
   await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values($1,'local:credential',$2,'credential',$2,$3,now())",[`${id}-credential`,id,await hashPassword(password)]);
  }
  const worldId=await(await import("../src/features/worlds/world-service")).createWorld("art-creator",{name:"Owned portable artwork World"});
  await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
   const admin=await browser.newContext({viewport:{width:1440,height:1000}}),creator=await browser.newContext({viewport:{width:1680,height:1100}}),errors:string[]=[];
   const pages:Page[]=[];
   try{
    for(const [context,username] of [[admin,"artadmin"],[creator,"artcreator"]] as const){const response=await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}});assert.equal(response.status(),200,await response.text());}
    const page=await admin.newPage(),map=await creator.newPage();pages.push(page,map);for(const p of pages)p.on("pageerror",error=>errors.push(error.message));
    await page.goto(`${base}/admin/artwork?workshop=1`);await page.getByRole("heading",{name:"Official artwork & tilesets",exact:true}).waitFor();
    await browseForArtwork(page,"public/atlas-v2/starter/v2/sample-tree.png");
    await page.getByRole("heading",{name:"Required for image validation",exact:true}).waitFor();
    await page.getByRole("button",{name:"Validate and preview",exact:true}).click();
    await page.getByRole("alert").filter({hasText:"Enter License creator and License name"}).waitFor();
    assert.equal(await page.getByLabel("License creator",{exact:true}).evaluate(field=>field===document.activeElement),true);
    assert.equal((await fixture.pool.query("select count(*)::int n from artwork_operation")).rows[0].n,0);
    await page.getByLabel("Collection name",{exact:true}).fill("Owned native tree");await page.getByLabel("Asset name",{exact:true}).fill("Owned native tree");
    await page.getByLabel("Collection genres",{exact:true}).fill("fantasy, modern, science-fiction");await page.getByLabel("Asset genres",{exact:true}).fill("fantasy, science-fiction");
    await page.getByLabel("Artwork kind",{exact:true}).selectOption("object-sheet");
    await page.getByText("Source and usage rights",{exact:true}).click();
    for(const [field,value] of Object.entries({creator:"Synthetic fixture artist",copyright:"Owner-requested fixture copy",name:"Owned browser test permission",url:"https://example.invalid/artwork-license",source:"Original project image used only in disposable verification",credits:"Original project artwork",terms:"Synthetic test approval covering display, modification, recipients and editable export."}))await page.getByLabel(`License ${field}`,{exact:true}).fill(value);
    await page.getByLabel("Artwork acquisition",{exact:true}).selectOption("no-cost");
    for(const capability of ["display","modify","recipients","export"])await page.getByLabel(`License permits ${capability}`,{exact:true}).check();
    await page.getByLabel("I created all uploaded artwork",{exact:false}).check();
    await page.getByText("Frame names, categories and object footprints",{exact:true}).click();
    await page.getByLabel("Frame 0 name",{exact:true}).fill("Portable tree");await page.getByLabel("Frame 0 footprint X",{exact:true}).fill("2");await page.getByLabel("Frame 0 footprint Y",{exact:true}).fill("3");await page.getByLabel("Frame 0 anchor Y",{exact:true}).fill("1");
    await page.getByRole("button",{name:"Validate and preview",exact:true}).click();await page.getByRole("button",{name:"Import collection",exact:true}).waitFor();
    assert.equal((await fixture.pool.query("select count(*)::int n from artwork_collection")).rows[0].n,0);
    const preview=page.getByRole("img",{name:"Artwork preview: Owned native tree",exact:true});await preview.waitFor();await preview.evaluate(async image=>{await(image as HTMLImageElement).decode();});
    await page.screenshot({path:"artifacts/atlas-v2/pass-2e-native-preview.png",fullPage:true});
    await page.getByRole("button",{name:"Import collection",exact:true}).click();await page.getByRole("button",{name:"Review license and publish",exact:true}).waitFor();
    page.once("dialog",dialog=>{void dialog.accept();});await page.getByRole("button",{name:"Review license and publish",exact:true}).click();await page.getByRole("status").filter({hasText:"Published."}).waitFor();
    const first=(await fixture.pool.query("select c.id,v.manifest from artwork_collection c join artwork_collection_version v on v.collection_id=c.id and v.version=1 where c.owner_id='art-admin'")).rows[0],asset=first.manifest.assets[0];
    assert.deepEqual(first.manifest.collection.genres,["fantasy","modern","science-fiction"]);
    await map.goto(`${base}/worlds/${worldId}?tab=atlas`);await map.getByText("You are editing",{exact:true}).waitFor();await map.getByText("Create a map",{exact:true}).click();await map.getByLabel("New map name",{exact:true}).fill("Portable artwork village");await map.getByLabel("Map type",{exact:true}).selectOption("tactical");
    // Keep the original 64-square village and its gate at column 44. The
    // recommended 40 by 30 encounter is a separate creation scenario.
    for(const field of ["Width in cells","Height in cells"]){
      const size=map.getByLabel(field,{exact:true});
      assert.equal(await size.inputValue(),field==="Width in cells"?"40":"30");
      await size.fill("64");
    }
    await map.getByRole("button",{name:"Create map",exact:true}).click();await map.locator("canvas").waitFor();await map.locator("strong[role=status]").filter({hasText:/^Saved.*revision 1$/}).waitFor();
    await map.locator("summary").filter({hasText:/^Artwork library$/u}).click();await map.getByRole("button",{name:"Refresh artwork",exact:true}).click();await map.getByLabel("Artwork collection",{exact:true}).selectOption(first.id);await map.getByRole("button",{name:/^Owned native tree .*v1$/}).click();await map.getByRole("button",{name:"Portable tree",exact:true}).waitFor();
    await map.getByRole("button",{name:"object",exact:true}).click();const canvas=map.locator("canvas");await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();assert.ok(box);await canvas.click({position:{x:box.width*.5,y:box.height*.6}});
    await map.getByRole("button",{name:"Save map",exact:true}).click();await map.locator("strong[role=status]").filter({hasText:/^Saved.*revision 2$/}).waitFor();
    const saved=(await fixture.pool.query("select id,document from world_pixel_map where world_id=$1",[worldId])).rows[0];assert.deepEqual([saved.document.width,saved.document.height],[64,64]);assert.ok(saved.document.artwork.some((a:{id:string;version:number})=>a.id===asset.id&&a.version===1));assert.equal(saved.document.objects[0].tile.artwork,asset.id);assert.equal(saved.document.objects[0].width,2);assert.equal(saved.document.objects[0].height,3);assert.equal(saved.document.objects[0].anchorY,1);assert.deepEqual(saved.document.calibration,{unit:"ft",x:3,y:3});
    await map.screenshot({path:"artifacts/atlas-v2/pass-2e-native-atlas-use.png",fullPage:true});
    // Native replacement uses a different transparent image with the same slicing.
    const replacement="artifacts/atlas-v2/official-replacement.png";
    await sharp("public/atlas-v2/starter/v2/sample-tree.png").flop().png().toFile(replacement);
    await page.getByRole("button",{name:"Prepare collection update",exact:true}).click();
    await browseForArtwork(page,replacement);
    await page.getByLabel("Description",{exact:true}).fill("Version two: original version remains available to saved maps.");
    await page.getByRole("button",{name:"Validate and preview",exact:true}).click();
    const comparison=page.getByRole("region",{name:"Compare artwork versions"});
    for(const name of ["Saved artwork","Proposed artwork"]) {
      const image=comparison.getByRole("img",{name,exact:true});
      await image.scrollIntoViewIfNeeded({timeout:30_000});
      await image.evaluate((element:HTMLImageElement)=>element.decode(),undefined,{timeout:30_000});
    }
    await comparison.screenshot({path:"artifacts/atlas-v2/official-replacement-comparison.png"});
    await page.getByRole("button",{name:"Import collection",exact:true}).click();await page.getByRole("button",{name:"Review license and publish",exact:true}).waitFor();page.once("dialog",dialog=>{void dialog.accept();});await page.getByRole("button",{name:"Review license and publish",exact:true}).click();await page.getByRole("status").filter({hasText:"Published."}).waitFor();
    const [versionTwo]=await Promise.all([page.waitForEvent("download"),page.getByRole("link",{name:"Export exact version",exact:true}).click()]);await versionTwo.saveAs("artifacts/atlas-v2/artwork-browser-version-two.zip");
    await openOfficialArtwork(page,base,"Owned native tree");await confirmOfficialAvailability(page,"Archive collection");
    await page.goto(base+"/admin/artwork?workshop=1&collection="+first.id);
    await page.getByLabel("Collection version",{exact:true}).selectOption("1");await page.getByLabel("Configure asset",{exact:true}).getByRole("option",{name:/v1$/}).waitFor({state:"attached"});await page.getByLabel("Collection version",{exact:true}).selectOption("2");
    await map.reload();await map.locator("canvas").waitFor();await map.locator("strong[role=status]").filter({hasText:/^Saved.*revision 2$/}).waitFor();await map.getByLabel("Map artwork collection",{exact:true}).selectOption(asset.id);await map.getByRole("button",{name:"Portable tree",exact:true}).waitFor();
    const retained=await creator.request.get(`${base}/api/worlds/${worldId}/pixel-artwork?id=${asset.id}&version=1&mapId=${saved.id}`);assert.equal(retained.status(),200);assert.equal(retained.headers()["content-type"],"image/png");
    // Configure an individual spritesheet in the native interface as well.
    await browseForArtwork(page,"public/atlas-v2/starter/v2/genres-128.png");await page.getByLabel("Collection name",{exact:true}).fill("Owned native cross-genre sheet");
    await page.getByLabel("Artwork kind",{exact:true}).selectOption("object-sheet");for(const[key,value]of Object.entries({width:128,height:128,columns:4,rows:4}))await page.getByLabel(`Slice ${key}`,{exact:true}).fill(String(value));
    if(!await page.getByLabel("License copyright",{exact:true}).isVisible())await page.getByText("Source and usage rights",{exact:true}).click();
    for(const [field,value] of Object.entries({creator:"Synthetic fixture artist",copyright:"Original project example sheet",name:"Owned spritesheet test permission",url:"https://example.invalid/artwork-license",source:"Original project genre examples used only in disposable verification",credits:"Original project artwork",terms:"Synthetic test approval covering display, modification, recipients and editable export."}))await page.getByLabel(`License ${field}`,{exact:true}).fill(value);
    await page.getByLabel("Artwork acquisition",{exact:true}).selectOption("no-cost");for(const capability of ["display","modify","recipients","export"])await page.getByLabel(`License permits ${capability}`,{exact:true}).check();
    await page.getByRole("button",{name:"Validate and preview",exact:true}).click();await page.getByRole("button",{name:"Import collection",exact:true}).click();await page.getByRole("button",{name:"Review license and publish",exact:true}).waitFor();page.once("dialog",dialog=>{void dialog.accept();});await page.getByRole("button",{name:"Review license and publish",exact:true}).click();await page.getByRole("status").filter({hasText:"Published."}).waitFor();
    const sheet=(await fixture.pool.query("select manifest from artwork_collection_version where manifest->'collection'->>'name'='Owned native cross-genre sheet'")).rows[0].manifest.assets[0];assert.deepEqual([sheet.slicing.columns,sheet.slicing.rows,sheet.slicing.width,sheet.frames.length],[4,4,128,16]);
    await page.screenshot({path:"artifacts/atlas-v2/pass-2e-native-sheet.png",fullPage:true});
    // Full portable spritesheet/package includes fantasy, modern and science fiction.
    await browseForArtwork(page,"public/atlas-v2/packages/serrian-starter-v2.zip");await page.getByRole("button",{name:"Validate and preview",exact:true}).click();await page.getByRole("button",{name:"Import collection",exact:true}).click();await page.getByRole("button",{name:"Review license and publish",exact:true}).waitFor();page.once("dialog",dialog=>{void dialog.accept();});await page.getByRole("button",{name:"Review license and publish",exact:true}).click();await page.getByRole("status").filter({hasText:"Published."}).waitFor();
    const [download]=await Promise.all([page.waitForEvent("download",{timeout:15000}),page.getByRole("link",{name:"Export exact version",exact:true}).click()]);await download.saveAs("artifacts/atlas-v2/artwork-browser-export.zip");
    await map.locator("summary").filter({hasText:/^Artwork library$/u}).click();await map.getByRole("button",{name:"Refresh artwork",exact:true}).click();await map.getByLabel("Artwork collection",{exact:true}).selectOption("de7007ad-d2df-4ca4-8d5b-f5337978df92");await map.getByRole("button",{name:/^Modern and science-fiction objects .*v1$/}).click();
    await map.getByRole("button",{name:"object",exact:true}).click();
    for(const[name,fraction]of [["Sedan",.35],["Spacecraft",.7]] as const){await map.getByRole("button",{name,exact:true}).click();await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox();assert.ok(b);await canvas.click({position:{x:b.width*fraction,y:b.height*.65}});}
    const {bundledArtwork}=await import("../src/features/map-rendering/bundled-artwork");
    const {chooseTile,clickCell}=await import("./atlas-v2-native-map-actions");
    const builtin=bundledArtwork.filter(pack=>pack.slug==="interiors"||pack.slug==="underground");
    await map.getByText("Built-in starter artwork",{exact:true}).click();
    for(const [index,pack] of builtin.entries()){
      await map.getByRole("button",{name:`Use ${pack.name}`,exact:true}).click();
      await chooseTile(map,pack.slug==="interiors"?"Stone brazier":"Barred gate");
      await map.getByRole("button",{name:"object",exact:true}).click();
      await clickCell(map,index===0?24:44,index===0?19:29);
    }
    await map.getByRole("button",{name:"Save map",exact:true}).click();await map.locator("strong[role=status]").filter({hasText:/^Saved.*revision 3$/}).waitFor();const genres=(await fixture.pool.query("select document->'objects' objects from world_pixel_map where id=$1",[saved.id])).rows[0].objects;assert.ok(genres.some((o:{tile:{frame:number;artwork:string}})=>o.tile.frame===0&&o.tile.artwork==="64ab47e4-72f3-4fae-b6a5-ea26368b65ac"));assert.ok(genres.some((o:{tile:{frame:number;artwork:string}})=>o.tile.frame===8&&o.tile.artwork==="64ab47e4-72f3-4fae-b6a5-ea26368b65ac"));
    assert.ok([asset.id,...builtin.map(pack=>pack.asset.id)].every(id=>genres.some((entry:{tile:{artwork:string}})=>entry.tile.artwork===id)));
    await map.reload();await map.locator("canvas").waitFor();await map.locator("strong[role=status]").filter({hasText:/^Saved.*revision 3$/}).waitFor();
    const retainedPins=(await fixture.pool.query("select document->'artwork' pins from world_pixel_map where id=$1",[saved.id])).rows[0].pins;
    for(const pack of builtin){
      assert.ok(retainedPins.some((pin:{id:string;version:number})=>pin.id===pack.asset.id&&pin.version===pack.asset.version));
      await map.getByLabel("Map artwork collection",{exact:true}).getByRole("option",{name:pack.name,exact:true}).waitFor({state:"attached"});
    }
    await map.screenshot({path:"artifacts/atlas-v2/pass-2e-native-cross-genre.png",fullPage:true});
    // Both-account import/publication/update/export checks are complete. Keep
    // the editor benchmark to one visible workspace; headless contexts can
    // continue compositing the finished Admin page as another visible window.
    if(process.argv.includes("--village")||process.argv.includes("--scalability"))await page.close();
    if(process.argv.includes("--village"))groups.push(await(await import("./atlas-v2-village-browser")).villageMapBrowser(map,fixture.pool,saved.id));
    if(process.argv.includes("--scalability"))groups.push(await(await import("./atlas-v2-scalability-browser")).scalabilityMapBrowser(map,fixture.pool,saved.id));
    assert.deepEqual(errors,[]);
    groups.push("native Admin individual upload, genre/rights/footprint configuration, validated image preview, explicit import and independent publication","separate G.O.D. immediately discovers official publication without redeployment; custom Atlas object save/reopen preserves exact ID/version, 2 by 3 footprint, bottom anchor and 3 ft tactical cells","native retained-file update and archive preserve version-one map images; portable fantasy/modern/science-fiction spritesheet package imports and publishes through the same website");
    groups.push("Native palette mixes two built-in starter collections, an authorized individual image and the official cross-genre sheet on the same saved and reopened tactical map.");
   }catch(error){for(const [n,page] of pages.entries()){if(page.isClosed())continue;await page.screenshot({path:`artifacts/atlas-v2/pass-2e-failure-${n}.png`,fullPage:true}).catch(()=>{});await writeFile(`artifacts/atlas-v2/pass-2e-failure-${n}.json`,JSON.stringify({url:page.url(),body:await page.locator("body").innerText(),errors},null,2));}throw error;}finally{await admin.close();await creator.close();}
  },{artworkWrites:true,softwareRendering:process.argv.includes("--software-renderer")});
 },173);
 await writeFile("artifacts/atlas-v2/pass-2e-browser-results.json",JSON.stringify({passed:true,groups},null,2));console.log(JSON.stringify({passed:true,groups},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
