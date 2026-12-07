import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import sharp from "sharp";
import type { PixelMapExportOptions } from "../src/features/map-rendering/pixel-map-export";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { chooseTile, clickCell, createMap, ready, saveMap } from "./atlas-v2-native-map-actions";

const evidence="artifacts/atlas-v2-major-pass-5";
const password="Owned-Private-Artwork-Browser-Only!";
const actors=["atlasartist","atlasrecipient","atlasvisitor"];

async function main(){
  await mkdir(evidence,{recursive:true});
  await withAtlasV2Database(async fixture=>{
    await fixture.migrateCurrent();
    for(const actor of actors){
      await fixture.pool.query('insert into "user"(id,name,email,username)values($1,$1,$2,$1)',[actor,`${actor}@example.invalid`]);
      await fixture.pool.query("insert into user_role(user_id,role)values($1,'god'),($1,'player')",[actor]);
      await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())",[`${actor}-password`,actor,await hashPassword(password)]);
    }
    const worlds=await import("../src/features/worlds/world-service");
    const recipientWorld=await worlds.createWorld(actors[1],{name:"Recipient’s private collection test"});
    const ownerWorld=await worlds.createWorld(actors[0],{name:"Artist’s private collection test"});
    const image=await sharp({create:{width:64,height:64,channels:4,background:"#cf8d51"}}).png().toBuffer();
    const input=path.join(fixture.root,"verified-private-yard-art.png");
    await writeFile(input,image);
    await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
      const contexts=await Promise.all(actors.map(async username=>{
        const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
        const login=await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}});
        assert.equal(login.status(),200,await login.text());
        return context;
      }));
      const [ownerContext,recipientContext,visitorContext]=contexts;
      const manager=await ownerContext.newPage(), recipient=await recipientContext.newPage();
      try{
        await manager.goto(`${base}/artwork`);
        await manager.getByRole("heading",{name:"My artwork & tilesets",exact:true}).waitFor();
        const browse=manager.getByRole("button",{name:"Browse files",exact:true});
        const advanced=manager.getByText("Advanced upload and portable ZIPs",{exact:true});
        if(!await browse.isVisible())await advanced.click();
        const [chooser]=await Promise.all([manager.waitForEvent("filechooser"),browse.click()]);
        await chooser.setFiles(input);
        await manager.getByRole("status").filter({hasText:"verified-private-yard-art.png"}).waitFor();
        const dropData=await manager.evaluateHandle(base64=>{
          const bytes=Uint8Array.from(atob(base64),character=>character.charCodeAt(0));
          const transfer=new DataTransfer();
          transfer.items.add(new File([bytes],"private-yard-dropped.png",{type:"image/png"}));
          return transfer;
        },image.toString("base64"));
        await manager.getByRole("button",{name:"Browse files",exact:true}).locator("..").dispatchEvent("drop",{dataTransfer:dropData});
        await manager.getByRole("status").filter({hasText:"private-yard-dropped.png"}).waitFor();
        await manager.getByLabel("Collection name",{exact:true}).fill("Private yard tiles");
        await manager.getByLabel("Asset name",{exact:true}).fill("Private yard surface");
        await manager.getByLabel("Artwork kind",{exact:true}).selectOption("tile-sheet");
        await manager.getByText("Source and usage rights",{exact:true}).click();
        for(const [field,value]of Object.entries({creator:"Owned fixture artist",copyright:"Synthetic fixture",name:"Owned license",url:"https://example.invalid/license",source:"Original test raster",credits:"Owned fixture artist",terms:"Local fixture permission for display, use, recipients and exports."})){
          await manager.getByLabel(`License ${field}`,{exact:true}).fill(value);
        }
        await manager.getByLabel("Artwork acquisition",{exact:true}).selectOption("no-cost");
        for(const capability of ["display","modify","recipients","export"])await manager.getByLabel(`License permits ${capability}`,{exact:true}).check();
        await manager.getByLabel("I created all uploaded artwork",{exact:false}).check();
        await manager.getByRole("button",{name:"Validate and preview",exact:true}).click();
        await manager.getByRole("button",{name:"Import collection",exact:true}).click();
        await manager.getByRole("button",{name:"Review rights for sharing",exact:true}).waitFor();
        const collection=(await fixture.pool.query("select c.id,v.manifest from artwork_collection c join artwork_collection_version v on v.collection_id=c.id where c.owner_id=$1",[actors[0]])).rows[0];
        const asset=collection.manifest.assets[0];
        const collectionUrl=`${base}/api/artwork/collections?id=${collection.id}&version=1`;
        for(const context of [recipientContext,visitorContext])assert.equal((await context.request.get(collectionUrl)).status(),404);

        const owner=await ownerContext.newPage();
        await owner.goto(`${base}/worlds/${ownerWorld}?tab=atlas`);
        await owner.getByText("You are editing",{exact:true}).waitFor();
        const ownerMap=await createMap(owner,"Artist’s first private artwork map","tactical");
        await owner.getByRole("button",{name:"Full Screen",exact:true}).click();
        const properties=owner.getByRole("button",{name:"Properties panel",exact:true});
        if(await properties.getAttribute("aria-expanded")==="true")await properties.click();
        const visibility=owner.getByLabel("Map visibility",{exact:true});
        assert.equal(await visibility.inputValue(),"private");
        const help=owner.getByRole("button",{name:"Help with who can see this map",exact:true});
        await help.focus();
        await help.press("Enter");
        const explanation=owner.getByRole("dialog",{name:"who can see this map",exact:true});
        await explanation.getByText(/people who already have access to this World/).waitFor();
        await explanation.getByRole("button",{name:"Close help",exact:true}).click();
        await visibility.selectOption("world");
        await owner.getByRole("button",{name:"Exit Full Screen",exact:true}).click();
        function imageUrl(scope:string,mapId:string,audience:PixelMapExportOptions["audience"]){
          const options:PixelMapExportOptions={mapId,revision:2,audience,format:"png",rendering:"detail",area:{x:0,y:0,width:64,height:48},
            layers:[],longEdge:256,quality:90,grid:false,labels:false,title:true,scale:false,legend:false,
            background:"white",paper:"Letter",orientation:"landscape",marginsMm:12,print:"fit",cellMm:10};
          return `${base}/api/worlds/${scope}/pixel-maps/export?options=${encodeURIComponent(JSON.stringify(options))}`;
        }
        const packageUrl=(scope:string,mapId:string)=>`${base}/api/worlds/${scope}/pixel-maps/portable?id=${mapId}&revision=2`;
        async function place(page:typeof owner){
          await page.locator("summary").filter({hasText:/^Artwork library$/u}).click();
          await page.getByLabel("Artwork collection",{exact:true}).selectOption(collection.id);
          await page.getByRole("button",{name:/^Private yard surface .*v1$/}).click();
          await chooseTile(page,asset.frames[0].name);
          const brush=page.getByRole("button",{name:"brush",exact:true});
          if(!await brush.isVisible())await page.getByRole("button",{name:"Browse tools",exact:true}).click();
          await brush.click();
          await clickCell(page,31,24);
          await saveMap(page,2);
        }
        await place(owner);
        manager.once("dialog",dialog=>{void dialog.accept();});
        await manager.getByRole("button",{name:"Review rights for sharing",exact:true}).click();
        await manager.getByRole("status").filter({hasText:"Artwork rights reviewed"}).waitFor();
        assert.equal((await recipientContext.request.get(collectionUrl)).status(),404);
        await owner.getByRole("button",{name:"Manage access",exact:true}).click();
        const access=owner.getByRole("dialog",{name:"Manage World access",exact:true});
        await access.getByRole("button",{name:"Invite Viewer or Editor",exact:true}).click();
        await access.getByRole("textbox",{name:/^Exact registered username Exact usernames only/}).fill(actors[2]);
        await access.getByLabel(/^World role/).selectOption("viewer");
        await access.getByRole("button",{name:"Review invitation",exact:true}).click();
        await access.getByRole("button",{name:"Send invitation",exact:true}).click();
        await access.getByText("Access settings saved.",{exact:false}).waitFor();
        await owner.close();
        const viewer=await visitorContext.newPage();
        await viewer.goto(`${base}/worlds`);
        await viewer.getByRole("button",{name:"Accept invitation",exact:true}).click();
        await viewer.getByRole("button",{name:"Accept invitation",exact:true}).waitFor({state:"hidden"});
        await viewer.goto(`${base}/worlds/${ownerWorld}?tab=atlas&pixelMap=${ownerMap}`);
        await viewer.getByRole("region",{name:"Map canvas: Artist’s first private artwork map",exact:true}).waitFor();
        assert.equal((await visitorContext.request.get(`${base}/api/worlds/${ownerWorld}/pixel-artwork?id=${asset.id}&version=1&mapId=${ownerMap}&ordinary=1`)).status(),200);
        assert.equal((await visitorContext.request.get(`${collectionUrl}&export=1`)).status(),404);
        const viewerHeaders={"X-World-Actor":actors[2]};
        assert.equal((await visitorContext.request.get(imageUrl(ownerWorld,ownerMap,"player"),{headers:viewerHeaders})).status(),403);
        assert.equal((await visitorContext.request.get(packageUrl(ownerWorld,ownerMap),{headers:viewerHeaders})).status(),403);
        assert.equal(await viewer.getByText("Export or print map",{exact:true}).count(),0);
        await viewer.close();
        await manager.getByText("Share an exact version",{exact:true}).click();
        await manager.getByLabel("Share with username",{exact:true}).fill(actors[1]);
        async function share(access:string){
          await manager.getByLabel("Recipient access",{exact:true}).selectOption(access);
          const reply=manager.waitForResponse(response=>new URL(response.url()).pathname==="/api/artwork/collections"&&response.request().method()==="POST");
          await manager.getByRole("button",{name:"Update recipient access",exact:true}).click();
          const response=await reply;
          assert.equal(response.status(),200,await response.text());
          await manager.getByRole("status").filter({hasText:"Collection updated"}).waitFor();
        }
        await share("use");
        assert.equal((await recipientContext.request.get(`${collectionUrl}&export=1`)).status(),403);
        await recipient.goto(`${base}/worlds/${recipientWorld}?tab=atlas`);
        await recipient.getByText("You are editing",{exact:true}).waitFor();
        const recipientMap=await createMap(recipient,"Recipient’s first licensed artwork map","tactical");
        await place(recipient);
        const recipientHeaders={"X-World-Actor":actors[1]};
        const previewImage=await recipientContext.request.get(imageUrl(recipientWorld,recipientMap,"referee"),{headers:recipientHeaders});
        assert.equal(previewImage.status(),200,previewImage.ok()?undefined:await previewImage.text());
        assert.equal((await sharp(await previewImage.body()).metadata()).format,"png");
        assert.equal((await recipientContext.request.get(packageUrl(recipientWorld,recipientMap),{headers:recipientHeaders})).status(),403);
        assert.equal(await recipient.getByRole("link",{name:"Download licensed source package",exact:true}).count(),0);
        for(const [scope,map]of [[ownerWorld,ownerMap],[recipientWorld,recipientMap]]) {
          const row=(await fixture.pool.query("select document from world_pixel_map where id=$1 and world_id=$2",[map,scope])).rows[0];
          assert.ok(row.document.artwork.some((pin:{id:string})=>pin.id===asset.id));
        }
        await share("use-and-export");
        assert.equal((await recipientContext.request.get(`${collectionUrl}&export=1`)).status(),200);
        assert.equal((await recipientContext.request.get(packageUrl(recipientWorld,recipientMap),{headers:recipientHeaders})).status(),200);
        assert.equal((await visitorContext.request.get(`${collectionUrl}&export=1`)).status(),404);
        await manager.screenshot({path:`${evidence}/5e-private-artwork-sharing.png`});
        await share("revoked");
        assert.equal((await recipientContext.request.get(collectionUrl)).status(),404);
        assert.equal((await recipientContext.request.get(packageUrl(recipientWorld,recipientMap),{headers:recipientHeaders})).status(),403);
        const exact=`${base}/api/worlds/${recipientWorld}/pixel-artwork?id=${asset.id}&version=1&mapId=${recipientMap}`;
        const retained=await recipientContext.request.get(exact);
        assert.equal(retained.status(),200);assert.match(retained.headers()["cache-control"],/no-store/);
        assert.equal((await visitorContext.request.get(exact)).status(),404);

        if(!await browse.isVisible())await advanced.click();
        const [externalChooser]=await Promise.all([manager.waitForEvent("filechooser"),browse.click()]);
        await externalChooser.setFiles(input);
        await manager.getByLabel("Collection name",{exact:true}).fill("External workshop collection");
        await manager.getByLabel("Asset name",{exact:true}).fill("External workshop tile");
        await manager.getByLabel("Artwork kind",{exact:true}).selectOption("tile-sheet");
        for(const [field,value]of Object.entries({creator:"Independent fixture workshop",copyright:"Synthetic workshop image",name:"Workshop display terms",url:"https://example.invalid/license",source:"Independent synthetic fixture",credits:"Fixture workshop",terms:"Display is permitted after the source review."})){
          await manager.getByLabel(`License ${field}`,{exact:true}).fill(value);
        }
        await manager.getByLabel("Artwork acquisition",{exact:true}).selectOption("no-cost");
        await manager.getByLabel("License permits display",{exact:true}).check();
        await manager.getByLabel("License permits modify",{exact:true}).check();
        await manager.getByLabel("I created all uploaded artwork",{exact:false}).uncheck();
        await manager.getByRole("button",{name:"Validate and preview",exact:true}).click();
        await manager.getByRole("button",{name:"Import collection",exact:true}).click();
        await manager.getByRole("status").filter({hasText:"Review the rights for this edition"}).waitFor();
        const held=await ownerContext.newPage();
        await held.goto(`${base}/worlds/${ownerWorld}?tab=atlas`);
        const reclaim=held.getByRole("button",{name:"Reclaim control",exact:true});
        if(await reclaim.isVisible())await reclaim.click();
        await held.getByText("You are editing",{exact:true}).waitFor();
        const heldMap=await createMap(held,"Room with artwork on hold","interior");
        await held.getByRole("button",{name:"Full Screen",exact:true}).click();
        await held.locator("summary").filter({hasText:/^Artwork library$/}).click();
        await held.getByLabel("Artwork collection",{exact:true}).selectOption({label:"External workshop collection"});
        await held.getByRole("button",{name:/^External workshop tile .*v1$/}).click();
        await held.getByRole("alert").filter({hasText:"Source licensing hold"}).waitFor();
        assert.equal(await held.getByLabel("Map artwork collection",{exact:true}).inputValue(),"starter");
        await ready(held);
        await chooseTile(held,"Stone floor");
        const brush=held.getByRole("button",{name:"brush",exact:true});
        if(!await brush.isVisible())await held.getByRole("button",{name:"Browse tools",exact:true}).click();
        await brush.click();
        await clickCell(held,31,24);
        await saveMap(held,2);
        const heldDocument=(await fixture.pool.query("select document from world_pixel_map where id=$1",[heldMap])).rows[0].document;
        assert.deepEqual(heldDocument.artwork.map((pin:{id:string})=>pin.id),["starter"]);
        assert.equal(Object.keys(heldDocument.chunks).length,1);
        await held.screenshot({path:`${evidence}/5e-artwork-hold-keeps-canvas.png`});
      }catch(error){await manager.screenshot({path:`${evidence}/5e-private-artwork-native-failure.png`}).catch(()=>{});throw error;}
      finally{await Promise.all(contexts.map(context=>context.close()));}
    },{artworkWrites:true});
  },183);
  console.log("PASS native private file chooser, drop, preview, import, immediate use, licensing refusal with usable canvas, grant, export choice and revocation");
}

main().catch(error=>{console.error(error);process.exitCode=1;});
