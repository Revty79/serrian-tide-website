/** Tests the real Admin gallery on a fresh, independently owned PostgreSQL/private storage. */
import assert from "node:assert/strict";
import {createHash, randomUUID} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {hashPassword} from "better-auth/crypto";
import sharp from "sharp";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {withAtlasV2Browser} from "./atlas-v2-owned-browser";
import {openOfficialArtwork} from "./official-artwork-browser-helpers";
import {artworkPackage,type ArtworkPackage} from "../src/features/map-rendering/artwork-package";
import {emptyMap} from "../src/features/map-rendering/map-document";
import type {ArtworkReviewRequest} from "../src/features/worlds/official-artwork-model";

const evidence="artifacts/atlas-v2/official-artwork-admin";
const fixtureSize=2048;
const assetsPerCollection=16;
const password="Owned-Library-Workspace-Only!";

async function main() {
  await mkdir(evidence,{recursive:true});
  await withAtlasV2Database(async fixture=>{
    await fixture.migrateCurrent();
    const {pool}=fixture;
    const admin="officialadmin",creator="officialcreator";
    for (const [id,role] of [[admin,"admin"],[creator,"god"]]) {
      await pool.query('insert into "user"(id,name,email,username,display_username,email_verified) values($1,$1,$2,$1,$1,true)',[id,id+"@example.invalid"]);
      await pool.query("insert into user_role(user_id,role) values($1,$2)",[id,role]);
      await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())",[id+"-account",id,await hashPassword(password)]);
      await pool.query("insert into session(id,token,user_id,expires_at,updated_at) values($1,$1,$2,(clock_timestamp() at time zone 'UTC')+interval '2 hours',now())",[id+"-service",id]);
    }
    const {withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context");
    const as=<T,>(userId:string,run:()=>Promise<T>)=>withWorldRequestAuthority({
      userId,sessionId:userId+"-service",proof:null,review:false,operationId:randomUUID(),reads:new Map(),
    },run);
    const artwork=await import("../src/features/worlds/artwork-library-service");
    const {changeOfficialArtwork}=await import("../src/features/worlds/official-artwork-changes");
    const {inspectOfficialArtwork,listOfficialArtwork}=await import("../src/features/worlds/official-artwork-service");
    const {officialArtworkFilters}=await import("../src/features/worlds/official-artwork-model");
    const bundled=JSON.parse(await readFile("data/sprites/movement-v1/components.json","utf8"));
    const hairName=bundled.assets.find((asset:{sprite:{component?:string}})=>asset.sprite.component==="hair")?.name;
    assert.ok(hairName);
    const tree=await sharp("public/atlas-v2/starter/v2/sample-tree.png").resize(64,64,{fit:"contain",background:"#00000000",kernel:"nearest"}).png().toBuffer();
    const donorBytes=await sharp({create:{width:128,height:64,channels:4,background:"#00000000"}})
      .composite([{input:tree,left:0,top:0},{input:await sharp(tree).flop().png().toBuffer(),left:64,top:0}]).png().toBuffer();
    const donorId=randomUUID(),donorCollection=randomUUID();
    const donorName="Harbor gallery lantern";
    const manifest:ArtworkPackage=artworkPackage.parse({
      format:"serrian-artwork-package",version:1,collection:{id:donorCollection,version:1,name:"Owned library collection",description:"Disposable preview and archive fixture.",genres:[],tags:[]},
      assets:[{id:donorId,version:1,kind:"tile-sheet",name:donorName,genres:[],tags:["harbor"],
        file:{path:"images/lantern.png",bytes:donorBytes.length,sha256:createHash("sha256").update(donorBytes).digest("hex")},width:128,height:64,
        slicing:{width:64,height:64,margin:0,spacing:0,columns:2,rows:1,framePixels:64},
        frames:[0,1].map(index=>({index,name:index?"Lantern alternate":"Lantern",category:"Roads and paths",subcategory:"Fixture",tags:[],footprint:[1,1],anchor:[.5,.5]})),
        families:["tactical"],animations:[{id:"Light",frames:[0,1],milliseconds:250}],
        autotiles:[{id:"Lantern alcove",neighbors:"cardinal-4",frames:Array.from({length:16},(_,index)=>index%2)}],
        license:{creator:"Owned fixture artist",copyright:"Owned fixture only",name:"Fixture permission",url:"https://example.invalid/license",
          source:"Serrian Tide starter art test fixture",cost:"no-cost",credits:"Owned fixture",terms:"Synthetic test usage.",display:true,modify:true,recipients:true,export:true}}],
      dependencies:[],
    });
    const donor=await as(admin,()=>artwork.previewArtworkImport(admin,randomUUID(),manifest,new Map([["images/lantern.png",donorBytes]]),true,true));
    assert.ok(donor.stage);
    await as(admin,()=>artwork.changeArtwork(admin,{action:"commit",requestId:randomUUID(),previewId:donor.id,manifest:donor.stage!.manifest}));
    await as(admin,()=>artwork.changeArtwork(admin,{action:"publish",requestId:randomUUID(),collectionId:donorCollection,revision:1,version:1,reviewedLicense:true}));
    const official={collectionId:donorCollection,id:donorId,kind:"asset" as const};
    const review={action:"archive",items:[official]};
    await assert.rejects(as(creator,()=>changeOfficialArtwork(creator,{command:"review",review})),/administrator/);
    await assert.rejects(as(admin,()=>artwork.changeArtwork(admin,{action:"archive",requestId:randomUUID(),collectionId:donorCollection,revision:2,archived:true})),/Admin gallery/);
    const reviewBeforePin=await as(admin,()=>changeOfficialArtwork(admin,{command:"review",review}));
    assert.ok(typeof reviewBeforePin==="object"&&reviewBeforePin!==null&&"witness" in reviewBeforePin);
    const world=await import("../src/features/worlds/world-service");
    const maps=await import("../src/features/worlds/pixel-map-service");
    const worldId=await world.createWorld(creator,{name:"Private Fixture World Title"});
    await pool.query("insert into user_role(user_id,role) values($1,'god')",[admin]);
    const adminWorldId=await world.createWorld(admin,{name:"Owned Admin legacy artwork request"});
    const document=emptyMap(randomUUID(),"tactical");
    document.artwork.push({id:donorId,version:1,framePixels:64,columns:2,rows:1});
    document.objects.push({id:randomUUID(),layer:document.layers[0].id,tile:{artwork:donorId,frame:0},x:2,y:3,width:1,height:1,anchorX:.5,anchorY:.5,turn:0,mirrorX:false,mirrorY:false,mechanics:{}});
    const mapId=randomUUID();
    await maps.changePixelMap(creator,worldId,{action:"create",requestId:randomUUID(),mapId,name:"Private Fixture Map Title",description:"",protected:true,geographyId:null,document,bodies:{}});
    await assert.rejects(as(admin,()=>changeOfficialArtwork(admin,{command:"confirm",review,witness:reviewBeforePin.witness,confirmed:true,requestId:randomUUID()})),/usage changed/);
    const inspected=await as(admin,()=>inspectOfficialArtwork(admin,official));
    assert.ok(inspected.usage.some(row=>row.label==="Protected Atlas maps"&&row.active===1&&row.protected===1));
    assert.doesNotMatch(JSON.stringify(inspected),/Private Fixture (Map|World) Title/);
    const hair=bundled.assets.find((asset:{name:string})=>asset.name===hairName);
    const hairDetail=await as(admin,()=>inspectOfficialArtwork(admin,{collectionId:bundled.collection.id,id:hair.id,kind:"asset"}));
    assert.ok(hairDetail.bodies.length>0,"The saved hairstyle has an exactly registered built-in body");
    const before=(await pool.query("select * from atlas_asset_version order by asset_id,version")).rows;
    const sample=donor.stage.manifest.assets[0];
    const client=await pool.connect();
    try {
      await client.query("begin");
      for(let start=0;start<fixtureSize;start+=assetsPerCollection) {
        const collectionId=randomUUID(), index=start/assetsPerCollection;
        const assets=Array.from({length:assetsPerCollection},(_,offset)=>({...sample,id:randomUUID(),name:"Workshop study "+String(start+offset).padStart(4,"0")}));
        const batch={...manifest,collection:{...manifest.collection,id:collectionId,name:"Library study collection "+(index+1)},assets};
        const owner="fixture-curator-"+Math.floor(index/7);
        await client.query('insert into "user"(id,name,email) values($1,$1,$2) on conflict do nothing',[owner,owner+"@example.invalid"]);
        await client.query("insert into artwork_collection(id,owner_id,official,revision,head_version) values($1,$2,true,1,1)",[collectionId,owner]);
        await client.query("insert into atlas_asset(id,owner_id,revision,head_version) select (v->>'id'),$2,1,1 from jsonb_array_elements($1::jsonb) v",[JSON.stringify(assets),owner]);
        await client.query("insert into atlas_asset_version(asset_id,version,metadata,filename,format,width,height,bytes,objects) select v->>'id',1,a.metadata,a.filename,a.format,a.width,a.height,a.bytes,a.objects from jsonb_array_elements($1::jsonb) v cross join atlas_asset_version a where a.asset_id=$2 and a.version=1",[JSON.stringify(assets),donorId]);
        await client.query("insert into atlas_pixel_artwork(asset_id,version,frame_pixels,columns,rows,manifest) select v->>'id',1,64,2,1,v from jsonb_array_elements($1::jsonb) v",[JSON.stringify(assets)]);
        await client.query("insert into artwork_collection_version(collection_id,version,author_id,manifest,content_hash) values($1,1,$2,$3,$4)",[collectionId,owner,JSON.stringify(batch),createHash("sha256").update(JSON.stringify(batch)).digest("hex")]);
        await client.query("insert into artwork_collection_asset(collection_id,collection_version,asset_id,asset_version) select $1,1,v->>'id',1 from jsonb_array_elements($2::jsonb) v",[collectionId,JSON.stringify(assets)]);
      }
      await client.query("commit");
    } catch(error) {await client.query("rollback");throw error;}
    finally {client.release();}
    const noAssignments=await as(admin,()=>listOfficialArtwork(admin,officialArtworkFilters.parse({search:"Workshop study",status:"unassigned"})));
    assert.equal(noAssignments.items.length,36);
    const [first,second]=noAssignments.items.map(({collectionId,id,kind})=>({collectionId,id,kind}));
    async function reviewCommand(request:ArtworkReviewRequest) {
      const prepared=await as(admin,()=>changeOfficialArtwork(admin,{command:"review",review:request}));
      assert.ok(typeof prepared==="object"&&prepared!==null&&"witness" in prepared);
      return {command:"confirm",review:request,confirmed:true,requestId:randomUUID(),witness:prepared.witness};
    }
    const batch=await reviewCommand({action:"archive",items:[first,second]});
    const single=await reviewCommand({action:"archive",items:[first]});
    await as(admin,()=>changeOfficialArtwork(admin,single));
    assert.deepEqual(await as(admin,()=>changeOfficialArtwork(admin,single)),{updated:[{id:first.id,name:"Workshop study 0000"}],archived:true});
    await assert.rejects(as(admin,()=>changeOfficialArtwork(admin,batch)),/requested change|usage changed/);
    assert.equal((await pool.query("select archived from atlas_asset where id=$1",[second.id])).rows[0].archived,false);
    const restore=await reviewCommand({action:"restore",items:[first]});
    await as(admin,()=>changeOfficialArtwork(admin,restore));
    const samples:Record<string,number>={};
    await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
      const desktop=await browser.newContext({viewport:{width:1480,height:1000}});
      const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
      const ordinary=await browser.newContext();
      try {
        for (const [context,username] of [[desktop,admin],[phone,admin],[ordinary,creator]] as const) {
          assert.equal((await context.request.post(base+"/api/auth/sign-in/username",{headers:{Origin:base},data:{username,password}})).status(),200);
        }
        assert.equal((await ordinary.request.get(base+"/api/artwork/official")).status(),403);
        assert.equal((await ordinary.request.post(base+"/api/artwork/official",{headers:{Origin:base},data:{command:"review",review}})).status(),403);
        assert.equal((await desktop.request.post(base+"/api/artwork/official",{data:{command:"review",review}})).status(),403);
        assert.equal((await desktop.request.post(base+"/api/artwork/official",{headers:{Origin:base},data:{command:"delete",review}})).status(),400);
        const unreviewed=await desktop.request.post(base+"/api/artwork/collections",{
          headers:{Origin:base},data:{action:"archive",requestId:randomUUID(),collectionId:donorCollection,revision:2,archived:true},
        });
        assert.equal(unreviewed.status(),409);
        assert.match(await unreviewed.text(),/Admin gallery/);
        const legacyArchive=await desktop.request.post(`${base}/api/worlds/${adminWorldId}/assets`,{
          headers:{Origin:base},data:{action:"archive",requestId:randomUUID(),assetId:donorId,revision:1,archived:true},
        });
        assert.equal(legacyArchive.status(),410);
        const page=await desktop.newPage();
        const errors:string[]=[];
        page.on("pageerror",error=>errors.push(error.message));
        const gallery=page.getByRole("list",{name:"Artwork results"});
        let start=performance.now();
        await page.goto(base+"/admin/artwork");
        await gallery.locator("img").first().evaluate((image:HTMLImageElement)=>image.decode());
        samples.loadFirstDecodedMs=performance.now()-start;
        await page.screenshot({path:evidence+"/desktop-gallery.png"});
        await openOfficialArtwork(page,base,hairName);
        const bodyChooser=page.getByLabel("Body foundation",{exact:true});
        await bodyChooser.waitFor();
        const compatible=await bodyChooser.locator('option').allTextContents();
        assert.ok(compatible.length>1,"A saved modular layer must show a compatible body");
        await bodyChooser.selectOption({index:1});
        const directions=page.getByLabel("Facing",{exact:true});
        for (const direction of await directions.locator("option").all()) {
          await directions.selectOption((await direction.getAttribute("value"))!);
        }
        await page.getByLabel("Animation",{exact:true}).selectOption("move");
        await page.getByRole("button",{name:"Play animation",exact:true}).click();
        await page.getByRole("button",{name:"Pause animation",exact:true}).waitFor();
        await page.getByRole("button",{name:"Pause animation",exact:true}).scrollIntoViewIfNeeded();
        await page.screenshot({path:evidence+"/modular-motion.png"});
        await page.getByRole("button",{name:"Pause animation",exact:true}).click();
        const search=page.getByLabel("Search artwork",{exact:true});
        start=performance.now();
        await search.fill("Workshop study");
        await gallery.getByRole("button",{name:/Workshop study 0000/}).waitFor();
        samples.searchMs=performance.now()-start;
        assert.equal(await gallery.locator("li").count(),36);
        start=performance.now();
        await page.getByRole("button",{name:"Next page",exact:true}).click();
        await gallery.getByRole("button",{name:/Workshop study 0036/}).waitFor();
        await gallery.locator("img").last().scrollIntoViewIfNeeded();
        await gallery.locator("img").last().evaluate((image:HTMLImageElement)=>image.decode());
        samples.pageAndScrollMs=performance.now()-start;
        await gallery.getByRole("checkbox",{name:"Select Workshop study 0036",exact:true}).check();
        await page.getByText("Atlas and environments",{exact:true}).click();
        start=performance.now();
        await page.getByRole("button",{name:"Connecting tiles",exact:true}).click();
        await gallery.getByRole("button",{name:/Workshop study 0000/}).waitFor();
        samples.filterMs=performance.now()-start;
        assert.equal(await page.getByText("1 selected",{exact:true}).count(),0);
        await search.fill(donorName);
        await gallery.getByRole("button",{name:new RegExp("^"+donorName)}).waitFor();
        assert.equal(await page.getByText("1 selected",{exact:true}).count(),0);
        start=performance.now();
        await gallery.getByRole("button",{name:new RegExp("^"+donorName)}).click();
        const inspector=page.getByRole("region",{name:"Selected artwork inspector"});
        await inspector.getByText("Protected Atlas maps",{exact:true}).waitFor();
        samples.inspectMs=performance.now()-start;
        await inspector.getByLabel("View",{exact:true}).selectOption("connected");
        await inspector.getByLabel("Connected pieces using the saved neighbor rules").waitFor();
        await page.screenshot({path:evidence+"/connected-and-usage.png"});
        await inspector.getByRole("button",{name:"Expand preview",exact:true}).click();
        await page.getByRole("dialog",{name:"Expanded preview of "+donorName}).waitFor();
        await page.getByRole("button",{name:"Close preview",exact:true}).click();
        await page.getByRole("button",{name:"Archive artwork",exact:true}).click();
        const archive=page.getByRole("dialog",{name:"Review archive"});
        await archive.getByText("Protected Atlas maps",{exact:true}).waitFor();
        assert.equal(await archive.getByRole("button",{name:"Confirm archive",exact:true}).isDisabled(),true);
        await page.screenshot({path:evidence+"/archive-confirmation.png"});
        await archive.getByRole("checkbox").check();
        await archive.getByRole("button",{name:"Confirm archive",exact:true}).click();
        await archive.waitFor({state:"hidden"});
        assert.equal((await as(creator,()=>artwork.readArtworkCollection(creator,donorCollection,1))).archivedAssetIds.includes(donorId),true);
        const image=await ordinary.request.get(base+"/api/worlds/"+worldId+"/pixel-artwork?id="+donorId+"&version=1&mapId="+mapId);
        assert.equal(image.status(),200);
        const card=gallery.getByRole("button",{name:new RegExp("^"+donorName)});
        await card.waitFor({state:"hidden"});
        await page.getByRole("button",{name:"Archived artwork",exact:true}).click();
        await card.waitFor();
        await card.click();
        await page.getByRole("button",{name:"Restore artwork",exact:true}).click();
        await page.getByRole("dialog",{name:"Review restore"}).getByRole("checkbox").check();
        await page.screenshot({path:evidence+"/restore-confirmation.png"});
        await page.getByRole("button",{name:"Confirm restore",exact:true}).click();
        await page.getByRole("dialog",{name:"Review restore"}).waitFor({state:"hidden"});
        await page.getByRole("button",{name:"Archived artwork",exact:true}).click();
        await card.waitFor();
        const mobile=await phone.newPage();
        await openOfficialArtwork(mobile,base,donorName);
        assert.equal(await mobile.evaluate(()=>globalThis.document.documentElement.scrollWidth<=window.innerWidth),true);
        await mobile.screenshot({path:evidence+"/phone-inspector.png"});
        const collection=page.getByLabel("Collection",{exact:true});
        await page.getByLabel("Search collection names",{exact:true}).fill("Owned library");
        await collection.selectOption(donorCollection);
        await page.getByText("Edit collection details",{exact:true}).click();
        await page.getByLabel("Collection name",{exact:true}).fill("Owned collection, reviewed");
        await page.getByLabel("Tags, separated by commas",{exact:true}).fill("reviewed fixture");
        await page.getByRole("button",{name:"Save collection details",exact:true}).click();
        await page.getByRole("status").filter({hasText:"Collection details saved"}).waitFor();
        const organized=await as(admin,()=>artwork.readArtworkCollection(admin,donorCollection));
        assert.equal(organized.manifest.assets[0].id,donorId);
        assert.equal(organized.manifest.assets[0].version,1);
        assert.equal(organized.publishedVersion,1);
        assert.equal(organized.manifest.collection.name,"Owned collection, reviewed");
        await collection.selectOption("");
        await page.getByRole("button",{name:"All artwork",exact:true}).click();
        await search.fill("Workshop study 004");
        await gallery.getByRole("checkbox",{name:"Select Workshop study 0040",exact:true}).check();
        await gallery.getByRole("checkbox",{name:"Select Workshop study 0041",exact:true}).check();
        await page.getByRole("button",{name:"Review archive",exact:true}).click();
        const bulk=page.getByRole("dialog",{name:"Review archive"});
        await bulk.getByText("Workshop study 0040",{exact:true}).waitFor();
        await bulk.getByText("Workshop study 0041",{exact:true}).waitFor();
        assert.equal(await bulk.getByText("Workshop study 0042",{exact:true}).count(),0);
        await bulk.getByRole("checkbox").check();
        await bulk.getByRole("button",{name:"Confirm archive",exact:true}).click();
        await bulk.waitFor({state:"hidden"});
        assert.equal((await pool.query("select count(*)::int n from atlas_asset where archived")).rows[0].n,2);
        assert.deepEqual(errors,[]);
      } finally {await Promise.all([desktop.close(),phone.close(),ordinary.close()]);}
    },{artworkReadObjects:[...new Set(Object.values(donor.stage.files).map(object=>object.sha256))]});
    assert.deepEqual((await pool.query("select * from atlas_asset_version where asset_id=$1",[donorId])).rows,before);
    assert.deepEqual((await maps.getPixelMap(creator,worldId,mapId)).document,document);
    const results={fixtureAssets:fixtureSize+1,fixtureCollections:fixtureSize/assetsPerCollection+1,pageSize:36,desktopAndPhone:true,staleReviewAfterNewMapPin:true,archiveRestoreRetention:true,bulkSelectedOnly:true,
      sameAssetVersionBytes:true,organizationPreservesPins:true,authenticatedAdminOnly:true,timings:samples,fixture:"Dedicated PG18 and Chrome; synthetic catalog rows share validated object bytes."};
    await writeFile(evidence+"/results.json",JSON.stringify(results,null,2)+"\n");
    console.log(JSON.stringify(results));
  });
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
