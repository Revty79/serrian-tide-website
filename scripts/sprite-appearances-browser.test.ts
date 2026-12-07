import {openOfficialArtwork,confirmOfficialAvailability} from "./official-artwork-browser-helpers";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import sharp from "sharp";
import type { BrowserContext, Page } from "playwright-core";
import { artworkPackage } from "../src/features/map-rendering/artwork-package";
import { readArtworkZip, writeArtworkZip } from "../src/features/worlds/artwork-zip";
import { spriteWorkshopDirectory, spriteWorkshopExamples } from "../src/features/appearances/sprite-workshop-examples";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import officialParts from "../data/sprites/movement-v1/components.json";
import officialFigures from "../data/sprites/movement-v1/manifest.json";
import officialWardrobe from "../data/sprites/movement-v1/wardrobe.json";
import compactWardrobe from "../data/sprites/movement-v1/compact-wardrobe.json";
import historicalSprites from "../data/sprites/starter-v1/manifest.json";

const mobile = process.env.SERRIAN_SPRITE_REVIEW_MOBILE === "1";
const evidence = process.env.SERRIAN_SPRITE_REVIEW_EVIDENCE ?? (mobile ? "artifacts/sprite-appearances/corrective-mobile" : "artifacts/sprite-appearances");
const password = "Owned-Sprite-Qualification-Only!";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

async function waitForImage(page: Page, name: string) {
  const target = page.getByRole("img", { name, exact: true });
  await target.waitFor({ timeout: 90000 });
  await target.scrollIntoViewIfNeeded();
  await target.locator("img").evaluateAll(async layers => {
    if (!layers.length) throw new Error("A preview needs an image.");
    await Promise.all(layers.map(layer => {
      if (!(layer instanceof HTMLImageElement)) throw new Error("A preview layer needs an image element.");
      return layer.decode();
    }));
  });
}

async function choose(page: Page, name: string, action = "Choose a sprite") {
  await button(page, action).click();
  const chooser = page.getByRole("group", { name: "Sprite library" });
  await page.getByLabel("Search sprite artwork", { exact: true }).fill(name);
  await button(page, "Search").click();
  const choice = page.getByRole("button", { name, exact: true });
  await choice.waitFor({ timeout: 90000 });
  const thumbnail = choice.locator("img");
  await thumbnail.waitFor({ timeout: 90000 });
  await thumbnail.scrollIntoViewIfNeeded();
  await thumbnail.evaluate((element: HTMLImageElement) => element.decode());
  await choice.click();
  await chooser.waitFor({ state: "hidden" });
}

async function equipmentLayer(page: Page, key: string, visible: boolean) {
  const asset = officialParts.assets.find(candidate => candidate.file.path === `images/${key}.png`)!;
  const layer = page.getByRole("img", { name: "Saved character sprite", exact: true }).locator(`img[src*="asset=${asset.id}"]`);
  await layer.waitFor({ state: visible ? "visible" : "hidden", timeout: 30000 });
  if (visible) await layer.evaluate((image: HTMLImageElement) => image.decode());
}

async function equipmentState(page: Page, name: string, state: string) {
  const selector = page.getByLabel(`Equipment state for ${name}`, { exact: true });
  await selector.selectOption(state);
  await page.waitForFunction(({ name, state }) => {
    const control = Array.from(document.querySelectorAll("select")).find(el => el.getAttribute("aria-label") === `Equipment state for ${name}`);
    return control?.value === state && !control.disabled;
  }, { name, state });
}

async function buyEquipment(page: Page, names: string[]) {
  await tab(page, "Equipment").click();
  for (const name of names) {
    const card = page.locator(".character-equipment-list article").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await card.getByRole("button", { name: "Buy One", exact: true }).click();
  }
}

async function upload(page: Page, file: string) {
  const advanced = page.getByText("Advanced upload and portable ZIPs",{exact:true});
  if (!await button(page,"Browse files").isVisible()) await advanced.click();
  const picked = page.waitForEvent("filechooser");
  await button(page, "Browse files").click();
  await (await picked).setFiles(file);
}

async function qualifyDirectArtwork({ god, player, base, characterUrl, equipmentUrl, npcUrl }: {
  god: Page; player: Page; base: string; characterUrl: string; equipmentUrl: string; npcUrl: string;
}) {
  const folder=path.join(evidence,"direct-upload");
  await mkdir(folder,{recursive:true});
  async function imageFrom(key:string,destination:string,index=0) {
    const files=await readArtworkZip(await readFile(`public/sprites/workshop/${key}.zip`));
    const manifest=artworkPackage.parse(JSON.parse(files.get("manifest.json")!.toString()));
    const file=path.resolve(folder,`${destination}.png`);
    await writeFile(file,files.get(manifest.assets[index].file.path)!);
    return file;
  }
  const body=await imageFrom("body-foundations","Direct broad body");
  const hair=await imageFrom("hairstyles","Direct ash hair");
  const clothes=await imageFrom("clothing","Private harbor coat");
  const shield=await imageFrom("equipment","Direct harbor shield");
  const wolf=await imageFrom("creature","Direct wolf sprite");
  const guard=await imageFrom("npc-preset","Direct guard sprite");
  const portrait=path.resolve(folder,"Wolf illustration.png"), itemImage=path.resolve(folder,"Harbor inventory image.png");
  await sharp(wolf).extract({left:128,top:128,width:64,height:64}).resize(256,256,{kernel:"nearest"}).png().toFile(portrait);
  await sharp(shield).extract({left:0,top:0,width:64,height:64}).resize(128,128,{kernel:"nearest"}).png().toFile(itemImage);
  const saved = (page:Page) => page.getByText("Appearance saved.",{exact:true}).waitFor();
  async function start(page:Page,action:string,file:string,official=false) {
    await button(page,action).click();
    const more=(await page.getByRole("button",{name:"Choose image",exact:true}).count())-1;
    const chooseImage=page.getByRole("button",{name:"Choose image",exact:true}).nth(more);
    const chooser=page.waitForEvent("filechooser");
    await chooseImage.click();
    await (await chooser).setFiles(file);
    const panel=page.locator("section[aria-labelledby]").filter({has:page.getByRole("button",{name:/^Choose (image|a different image)$/})}).last();
    await panel.getByLabel("Artwork name",{exact:true}).waitFor();
    if(page===player)assert.equal(await panel.getByLabel("Publish in the official library",{exact:true}).count(),0);
    if(official) await panel.getByLabel("Publish in the official library",{exact:true}).check();
    await panel.getByLabel(official?"I confirm this is original Serrian Tide artwork":"I created this artwork",{exact:true}).check();
    return panel;
  }
  async function finish(page:Page,action:string,file:string,official=false,animated=true) {
    const panel=await start(page,action,file,official);
    if(animated) {
      const animation=panel.getByRole("button",{name:"Play movement",exact:true});
      await animation.click();
      await panel.getByRole("button",{name:"Pause movement",exact:true}).waitFor();
    }
    await panel.screenshot({path:path.join(folder,`${path.basename(file,".png")}-preview.png`)});
    await panel.getByRole("button",{name:official?"Publish and add artwork":"Save and add artwork",exact:true}).click();
    await panel.waitFor({state:"hidden",timeout:90000});
  }

  await god.goto(`${base}/heavens/races`);
  await god.getByRole("button",{name:/Workshop human/}).first().click();
  await button(god,"Appearance").click();
  await finish(god,"Add male body artwork",body,true);
  await button(god,"Make default body").click();
  await button(god,"Save appearance").click();
  await saved(god);
  await god.getByRole("region",{name:"Default starting look",exact:true}).getByText("Direct broad body",{exact:true}).waitFor();
  await god.getByLabel("Race artwork category",{exact:true}).selectOption("hair");
  await choose(god,"Direct broad body","Choose the body this artwork fits");
  await finish(god,"Upload hair",hair,true);
  await button(god,"Save appearance").click();
  await saved(god);

  await player.goto(characterUrl);
  await tab(player,"Appearance").click();
  await choose(player,"Direct broad body","Change body type");
  await button(player,"Customize parts").click();
  await player.getByLabel("Appearance category",{exact:true}).selectOption("hair");
  await button(player,"Direct ash hair").click();
  await button(player,"Customize parts").click();
  await player.getByLabel("Appearance category",{exact:true}).selectOption("clothing");
  assert.equal(await player.getByLabel("Publish in the official library",{exact:true}).count(),0);
  await finish(player,"Upload clothing",clothes);
  await player.getByText("Direct ash hair",{exact:true}).waitFor();
  await player.getByText("Private harbor coat",{exact:true}).waitFor();
  await button(player,"Save appearance").click();
  await saved(player);
  await player.reload();
  await tab(player,"Appearance").click();
  await waitForImage(player,"Direct broad body");
  await player.getByText("Direct ash hair",{exact:true}).waitFor();
  await player.getByText("Private harbor coat",{exact:true}).waitFor();

  await god.goto(`${base}/heavens/creatures`);
  await god.getByRole("button",{name:/Workshop wolf/}).first().click();
  await button(god,"Appearance").click();
  await finish(god,"Upload illustration",portrait,false,false);
  await finish(god,"Upload sprite",wolf,true);
  await button(god,"Save appearance").click();
  await saved(god);
  await god.reload();
  await god.getByRole("button",{name:/Workshop wolf/}).first().click();
  await button(god,"Appearance").click();
  await god.getByRole("img",{name:"Wolf illustration",exact:true}).evaluate((image:HTMLImageElement)=>image.decode());
  await waitForImage(god,"Direct wolf sprite");
  await god.screenshot({path:path.join(folder,"reopened-creature-distinct-artwork.png")});

  await god.goto(`${base}/heavens/inventory`);
  await god.getByRole("button",{name:/Workshop ledger/}).first().click();
  await god.getByLabel("Description",{exact:true}).fill("An unsaved note about the harbor.");
  await button(god,"Appearance").click();
  const inventoryUpload=await start(god,"Upload inventory image",itemImage);
  const itemAssignment=(url:URL)=>url.pathname==="/api/appearances"&&url.searchParams.get("kind")==="item";
  await god.route(itemAssignment,async route=>{
    if(route.request().method()==="POST")await route.abort();
    else await route.continue();
  });
  await inventoryUpload.getByRole("button",{name:"Save and add artwork",exact:true}).click();
  await inventoryUpload.getByRole("alert").filter({hasText:"Your artwork is saved in the library."}).waitFor();
  await god.unroute(itemAssignment);
  await inventoryUpload.getByRole("button",{name:"Retry adding artwork",exact:true}).click();
  await inventoryUpload.waitFor({state:"hidden"});
  await god.getByText("Inventory image saved.",{exact:true}).waitFor();
  await god.getByRole("img",{name:"Harbor inventory image",exact:true}).evaluate((image:HTMLImageElement)=>image.decode());
  assert.equal(await button(god,"Upload equipped artwork").count(),0);
  await button(god,"Overview").click();
  assert.equal(await god.getByLabel("Description",{exact:true}).inputValue(),"An unsaved note about the harbor.");
  await god.getByRole("img",{name:"Harbor inventory image",exact:true}).evaluate((image:HTMLImageElement)=>image.decode());

  await god.goto(equipmentUrl);
  const bucklerImage=path.resolve(folder,"Workshop buckler inventory picture.png");
  const shieldPose=await sharp(shield).extract({left:0,top:0,width:64,height:64}).png().toBuffer();
  await sharp(shieldPose).trim().png().toFile(bucklerImage);
  await finish(god,"Upload inventory image",bucklerImage,false,false);
  await god.getByText("Inventory image saved.",{exact:true}).waitFor();
  await player.reload();
  const privatePhotos=player.waitForResponse(response=>new URL(response.url()).pathname==="/api/artwork/item-images");
  await tab(player,"Equipment").click();
  const privateResponse=await privatePhotos;
  assert.equal(privateResponse.ok(),true);
  assert.equal((await privateResponse.json()).some((image:{name:string})=>image.name==="Workshop buckler inventory picture"),false);
  await finish(god,"Replace inventory image",bucklerImage,true,false);
  await god.getByText("Inventory image saved.",{exact:true}).waitFor();
  await player.reload();
  await tab(player,"Equipment").click();
  const row=player.locator(".character-owned-equipment__row").filter({has:player.getByText("Workshop buckler",{exact:true})});
  const picture=row.getByRole("img",{name:"Workshop buckler inventory picture",exact:true});
  await picture.scrollIntoViewIfNeeded();
  await picture.evaluate((image:HTMLImageElement)=>image.decode());
  const nameBounds=await row.getByText("Workshop buckler",{exact:true}).boundingBox();
  const imageBounds=await picture.boundingBox();
  assert.ok(nameBounds && imageBounds && nameBounds.x >= imageBounds.x+imageBounds.width && nameBounds.y < imageBounds.y+imageBounds.height);
  const stateBounds=await row.getByLabel("Equipment state for Workshop buckler",{exact:true}).boundingBox();
  if (!mobile) assert.ok(stateBounds && stateBounds.x>nameBounds.x && stateBounds.y<imageBounds.y+imageBounds.height);
  await row.screenshot({path:path.join(folder,"player-owned-item-picture.png")});
  await choose(god,"Direct broad body","Choose the body this artwork fits");
  const downloadingGuide=god.waitForEvent("download");
  await button(god,"Download matching frame guide").click();
  const frameGuide=await downloadingGuide;
  const guideMetadata=await sharp((await frameGuide.path())!).metadata();
  assert.deepEqual([guideMetadata.width,guideMetadata.height],[384,256]);
  await finish(god,"Upload equipped artwork",shield,true);
  await god.getByText("Equipment artwork saved.",{exact:true}).waitFor();
  const verified = await (await god.request.get(`${base}/api/appearances/library?kind=layer&gear=yes&search=Direct%20harbor%20shield`)).json();
  await tab(player,"Equipment").click();
  const gear=player.getByRole("img",{name:"Saved character sprite",exact:true}).locator(`img[src*="asset=${verified.assets[0].ref.assetId}"]`);
  await equipmentState(player,"Workshop buckler","inactive");
  await gear.waitFor({state:"hidden"});
  await equipmentState(player,"Workshop buckler","wielded");
  await gear.waitFor();
  await gear.evaluate((image:HTMLImageElement)=>image.decode());
  await equipmentState(player,"Workshop buckler","inactive");
  await gear.waitFor({state:"hidden"});

  await god.goto(npcUrl);
  await finish(god,"Upload sprite",guard);
  await button(god,"Save appearance").click();
  await saved(god);
  await god.reload();
  await waitForImage(god,"Direct guard sprite");
  await god.goto(`${base}/artwork`);
  await god.getByLabel("Find artwork",{exact:true}).fill("Direct guard sprite");
  await button(god,"Search collections").click();
  await god.getByLabel("Filter by use",{exact:true}).selectOption("npc");
  await god.getByLabel("Manage collection",{exact:true}).selectOption({label:"Direct guard sprite · v1"});
  await god.getByText("Where this artwork is used",{exact:true}).click();
  await god.getByText("NPC · Market NPC",{exact:true}).waitFor();
  const download=god.waitForEvent("download");
  await god.getByRole("link",{name:"Export exact version",exact:true}).click();
  const files=await readArtworkZip(await readFile(await (await download).path()));
  const exported=artworkPackage.parse(JSON.parse(files.get("manifest.json")!.toString()));
  assert.deepEqual(files.get(exported.assets[0].file.path),await readFile(guard));

  const availability=async(name:string)=>{
    await openOfficialArtwork(god,base,name);
    await confirmOfficialAvailability(god,"Archive artwork");
  };
  const hairSearch=`${base}/api/appearances/library?kind=layer&component=hair&search=Direct%20ash%20hair`;
  const beforeDelete=await (await player.request.get(hairSearch)).json();
  const hairRef=beforeDelete.assets.find((asset:{name:string})=>asset.name==="Direct ash hair").ref;
  const exactHair=new URLSearchParams({collection:hairRef.collectionId,collectionVersion:String(hairRef.collectionVersion),asset:hairRef.assetId,assetVersion:String(hairRef.assetVersion)});
  const forbidden=await player.request.post(`${base}/api/artwork/collections`,{
    headers:{Origin:base,"X-World-Actor":"spriteplayer"},
    data:{action:"sprite-availability",requestId:randomUUID(),collectionId:hairRef.collectionId,revision:2,assetId:hairRef.assetId,available:false},
  });
  assert.equal(forbidden.status(),404);
  assert.equal((await player.request.get(`${base}/api/appearances/library?${exactHair}`)).status(),200);
  await availability("Direct ash hair");
  assert.equal((await player.request.get(`${base}/api/appearances/library?${exactHair}`)).status(),404);
  const afterDelete=await (await player.request.get(hairSearch)).json();
  assert.equal(afterDelete.assets.length,0);
  await player.goto(characterUrl);
  await tab(player,"Appearance").click();
  await player.getByText("Direct ash hair",{exact:true}).waitFor();
  const savedHair=player.locator(`img[src*="asset=${hairRef.assetId}"]`).first();
  await savedHair.scrollIntoViewIfNeeded();
  await savedHair.evaluate((picture:HTMLImageElement)=>picture.decode());
  await god.screenshot({path:path.join(folder,"restore-retired-sprite.png")});
  await confirmOfficialAvailability(god,"Restore artwork");
  assert.equal((await player.request.get(`${base}/api/appearances/library?${exactHair}`)).status(),200);

  await availability("Direct harbor shield");
  const exactShield=verified.assets[0].ref;
  const shieldQuery=new URLSearchParams({collection:exactShield.collectionId,collectionVersion:String(exactShield.collectionVersion),asset:exactShield.assetId,assetVersion:String(exactShield.assetVersion)});
  assert.equal((await player.request.get(`${base}/api/appearances/library?${shieldQuery}`)).status(),404);
  await tab(player,"Equipment").click();
  await equipmentState(player,"Workshop buckler","wielded");
  await gear.waitFor();
  await gear.evaluate((picture:HTMLImageElement)=>picture.decode());
  await equipmentState(player,"Workshop buckler","inactive");
  await gear.waitFor({state:"hidden"});
  await confirmOfficialAvailability(god,"Restore artwork");

  const wolfSearch=`${base}/api/appearances/library?kind=complete&search=Direct%20wolf%20sprite`;
  const visibleWolf=async()=>((await (await god.request.get(wolfSearch)).json()).assets as {name:string}[]).some(asset=>asset.name==="Direct wolf sprite");
  assert.equal(await visibleWolf(),true);
  await availability("Direct wolf sprite");
  assert.equal(await visibleWolf(),false);
  const retainedCreature=await god.context().newPage();
  try {
    await retainedCreature.goto(`${base}/heavens/creatures`);
    await retainedCreature.getByRole("button",{name:/Workshop wolf/}).first().click();
    await button(retainedCreature,"Appearance").click();
    await waitForImage(retainedCreature,"Direct wolf sprite");
  } finally {await retainedCreature.close();}
  await confirmOfficialAvailability(god,"Restore artwork");
  assert.equal(await visibleWolf(),true);

  await player.goto(`${base}/artwork`);
  await player.getByLabel("Manage collection",{exact:true}).selectOption({label:"Private harbor coat · v1"});
  player.once("dialog",dialog=>{void dialog.accept();});
  await button(player,"Delete sprite").click();
  await player.getByRole("status").filter({hasText:"Private harbor coat was removed from the sprite choices"}).waitFor();
  await button(player,"Restore sprite").click();
  await player.getByRole("status").filter({hasText:"Private harbor coat is available in the sprite library again."}).waitFor();

  const padded=path.resolve(folder,"Padded custom body.png");
  const frames=await Promise.all(Array.from({length:24},async(_,index)=>{
    const pose=await sharp(body).extract({left:index%6*64,top:Math.floor(index/6)*64,width:64,height:64})
      .resize(20,20,{kernel:"nearest"}).png().toBuffer();
    return sharp(pose).extend({top:28,bottom:16,left:22,right:22,background:"#00000000"}).png().toBuffer();
  }));
  await sharp(frames,{join:{across:6}}).png().toFile(padded);
  await god.goto(`${base}/heavens/races`);
  await god.getByRole("button",{name:/Workshop human/}).first().click();
  await button(god,"Appearance").click();
  await finish(god,"Add male body artwork",padded,true);
  await button(god,"Save appearance").click();
  await saved(god);
  await player.goto(characterUrl);
  await tab(player,"Appearance").click();
  await choose(player,"Padded custom body","Change body type");
  await button(player,"Save appearance").click();
  await saved(player);
  await tab(player,"Attributes").click();
  const sheet=player.locator(".character-hit-chart");
  const pose=sheet.getByRole("img",{name:"Saved character sprite",exact:true}).locator("img[style*='scale(']").first();
  await pose.waitFor({timeout:90000});
  const fit=await pose.evaluate((image:HTMLImageElement)=>image.style.transform);
  assert.ok(Number(fit.slice(6,-1))>2.5);
  await sheet.getByLabel("Facing",{exact:true}).selectOption("east");
  assert.equal(await pose.evaluate((image:HTMLImageElement)=>image.style.transform),fit);
  const standing=await pose.evaluate((image:HTMLImageElement)=>image.style.left);
  await sheet.getByRole("button",{name:"Play movement",exact:true}).click();
  await player.waitForFunction(left=>document.querySelector<HTMLImageElement>(".character-hit-chart [aria-label='Saved character sprite'] img")?.style.left!==left,standing);
  assert.equal(await pose.evaluate((image:HTMLImageElement)=>image.style.transform),fit);
  await sheet.screenshot({path:path.join(folder,"padded-custom-sprite-fitted.png")});
  await writeFile(path.join(folder,"qualification.json"),JSON.stringify({
    raceBodyAndHair:true, existingCharacterKeptDraft:true, privateCharacterComponent:true,
    creatureHasSeparateIllustrationAndSprite:true, inventoryImage:true, equippedArtworkWieldedAndRemoved:true, npcReopened:true,
    standardSheetInferredWithoutTechnicalSetup:true,safeAssignmentRetry:true,unsavedItemKept:true,libraryAssignmentAndSourceExport:true,
    ownedItemPictureHasCorrectLayout:true, itemPicturePublicationEnforced:true, matchingFrameGuide:[guideMetadata.width,guideMetadata.height],
    retiredSpritesUnavailableForNewUse:true, retainedHairAndEquippedShieldStillRender:true, retainedCreatureDefaultStillRenders:true,
    restoredSpritesAvailableAgain:true, playerCanRetireOwnArtwork:true,
    customSpriteFittedAcrossDirectionsAndMovement:true,
  },null,2)+"\n");
}

async function qualifySpriteWorkshop({ god, player, base, characterUrl, equipmentUrl, npcUrl, creatureSourceId }: {
  god: Page; player: Page; base: string; characterUrl: string; equipmentUrl: string; npcUrl: string; creatureSourceId: number;
}) {
  const artworkUrl = `${base}/admin/artwork?workshop=1`;
  const directory = `public${spriteWorkshopDirectory}`;
  const published: string[] = [];
  const individualPngUploads: string[] = [];
  const assigned = new Map<string, string>();
  const exactLabel = (page: Page, name: string) => page.getByLabel(name, { exact: true });

  async function preview(name: string) {
    const label = `Sprite preview: ${name}`;
    await waitForImage(god, label);
    const frame = god.getByRole("img",{name:label,exact:true}).locator("img").first();
    for (const direction of ["south", "west", "east", "north"]) {
      await exactLabel(god,"Facing").selectOption(direction);
      await button(god,"Play idle").click();
      if (await frame.count()) {
        const left = await frame.evaluate((image: HTMLImageElement) => image.style.left);
        await god.waitForFunction(({label,left}) => {
          const image = Array.from(document.querySelectorAll("[role=img]")).find(element => element.getAttribute("aria-label") === label)?.querySelector("img");
          return image && image.style.left !== left;
        }, {label,left}, {timeout:4000});
      }
      await button(god,"Play movement").click();
      await button(god,"Pause movement").click();
    }
  }

  async function publish() {
    await button(god,"Import collection").click({timeout:90000});
    await button(god,"Review license and publish").waitFor({timeout:90000});
    god.once("dialog", dialog => { void dialog.accept(); });
    await button(god,"Review license and publish").click();
    await god.getByRole("status").filter({hasText:"Published."}).waitFor({timeout:90000});
  }

  await mkdir(path.join(evidence,"workshop"), { recursive: true });
  for (const [key,label] of spriteWorkshopExamples) {
    const archive = path.resolve(directory,`${key}.zip`);
    const files = await readArtworkZip(await readFile(archive));
    const edition = artworkPackage.parse(JSON.parse(files.get("manifest.json")!.toString("utf8")));
    assert.equal(edition.version,3);
    await god.goto(artworkUrl);
    await god.getByText("Sprite authoring guide and examples",{exact:true}).click();
    const download = god.waitForEvent("download");
    await god.getByRole("link",{name:`${label} example ZIP`,exact:true}).click();
    const downloaded = await download;
    assert.equal(downloaded.suggestedFilename(),`${key}.zip`);
    assert.deepEqual(await readFile(await downloaded.path()), await readFile(archive));
    await upload(god,archive);
    await button(god,"Validate and preview").click();
    for (const [index,asset] of edition.assets.entries()) {
      await exactLabel(god,"Configure asset").selectOption(String(index));
      await preview(asset.name);
    }
    await publish();
    published.push(key);
    if (key==="body-foundations") {
      const [kept,retired]=edition.assets;
      const readFromOriginalEdition=(asset:typeof kept)=>player.request.get(`${base}/api/appearances/library?${new URLSearchParams({
        collection:edition.collection.id,collectionVersion:String(edition.collection.version),asset:asset.id,assetVersion:String(asset.version),
      })}`);
      await openOfficialArtwork(god,base,retired.name);
      await confirmOfficialAvailability(god,"Archive artwork");
      assert.equal((await readFromOriginalEdition(retired)).status(),404);
      assert.equal((await readFromOriginalEdition(kept)).status(),200);
      await confirmOfficialAvailability(god,"Restore artwork");
      await god.goto(artworkUrl);
      assert.equal((await readFromOriginalEdition(retired)).status(),200);
    }

    for (const asset of edition.assets) {
      const name = `Owner-added ${asset.name.toLowerCase().replace(/^workshop /,"")}`;
      const source = path.resolve(evidence,"workshop",path.basename(asset.file.path));
      await writeFile(source,files.get(asset.file.path)!);
      await god.goto(artworkUrl);
      await upload(god,source);
      await exactLabel(god,"Collection name").fill(name);
      await exactLabel(god,"Asset name").fill(name);
      await god.getByLabel("Use this artwork for character or creature sprites",{exact:true}).check();
      const { sprite } = asset;
      await exactLabel(god,"Sprite role").selectOption(sprite.kind === "layer" ? sprite.equipment ? "gear" : "layer" : sprite.kind);
      if (sprite.kind === "layer") {
        if (!sprite.equipment) await exactLabel(god,"Component category").selectOption(sprite.component);
        await choose(god, key === "accessories" ? "Elf • feminine, willowy" : "Masculine, broad","Match an existing body");
        assert.equal(await exactLabel(god,"Frame pixels").inputValue(),"64");
        if (sprite.equipment) {
          await exactLabel(god,"Where the item appears").selectOption(sprite.equipment.slot);
          await exactLabel(god,"Show when").selectOption(sprite.equipment.state);
        }
        if (sprite.placement || sprite.hiddenFacings) {
          await god.getByText("Layer order by direction",{exact:true}).click();
          for (const [direction,value] of Object.entries(sprite.placement ?? {})) await exactLabel(god,`Layer order for ${direction}`).selectOption(value);
          for (const direction of sprite.hiddenFacings ?? []) await exactLabel(god,`Layer order for ${direction}`).selectOption("hidden");
        }
      } else {
        await exactLabel(god,"Body family").fill(sprite.bodyFamily);
        await exactLabel(god,"Set up common frames").selectOption("cardinal-v1");
        await exactLabel(god,"Movement style").selectOption(sprite.locomotion);
        await god.getByText("Alignment and custom frame timing",{exact:true}).click();
        await exactLabel(god,"Alignment name").fill(sprite.alignment);
        await exactLabel(god,"Visual width").fill(String(sprite.visualWidth));
        await exactLabel(god,"Visual height").fill(String(sprite.visualHeight));
        if (sprite.kind === "complete" && sprite.creatureType) await exactLabel(god,"Creature type").fill(sprite.creatureType);
      }
      await exactLabel(god,"License creator").fill(asset.license.creator);
      await exactLabel(god,"License name").fill(asset.license.name);
      await god.getByText("Source and usage rights",{exact:true}).click();
      for (const field of ["copyright","url","source","credits","terms"] as const) await exactLabel(god,`License ${field}`).fill(asset.license[field]);
      await exactLabel(god,"Artwork acquisition").selectOption(asset.license.cost);
      for (const right of ["display","modify","recipients","export"] as const) await exactLabel(god,`License permits ${right}`).check();
      await button(god,"Validate and preview").click();
      await preview(name);
      await exactLabel(god,"Facing").selectOption("east");
      await button(god,"Play movement").click();
      await god.getByRole("img",{name:`Sprite preview: ${name}`,exact:true}).screenshot({path:path.join(evidence,"workshop",`${path.basename(asset.file.path,".png")}-preview.png`)});
      await publish();
      assigned.set(key,name);
      individualPngUploads.push(name);
    }
  }

  const saved = (page: Page) => page.getByText("Appearance saved.",{exact:true}).waitFor();
  await player.goto(characterUrl);
  await tab(player,"Equipment").click();
  await equipmentState(player,"Chain Shirt","inactive");
  await tab(player,"Appearance").click();
  await choose(player,assigned.get("body-foundations")!,"Change body type");
  await button(player,"Save appearance").click();
  await saved(player);
  await choose(player,"Owner-added body • masculine, broad","Change body type");
  for (const [key,category] of [["hairstyles","hair"],["facial-hair","facial-hair"],["coloration","coloration"],["clothing","clothing"]]) {
    await button(player,"Customize parts").click();
    await exactLabel(player,"Appearance category").selectOption(category);
    await exactLabel(player,"Uploaded artwork only").check();
    await button(player,assigned.get(key)!).click();
  }
  await button(player,"Save appearance").click();
  await saved(player);
  await player.reload();
  await tab(player,"Appearance").click();
  for (const key of ["hairstyles","facial-hair","coloration","clothing"]) await player.getByText(assigned.get(key)!,{exact:true}).waitFor();
  await waitForImage(player,"Owner-added body • masculine, broad");
  await exactLabel(player,"Facing").selectOption("south");
  await button(player,"Play movement").click();
  await player.screenshot({path:path.join(evidence,"workshop","existing-character-published-parts.png")});

  await god.goto(equipmentUrl);
  await choose(god,assigned.get("equipment")!,"Assign equipment artwork");
  await god.getByText("Equipment artwork saved.",{exact:true}).waitFor();
  await waitForImage(god,assigned.get("equipment")!);
  await god.screenshot({path:path.join(evidence,"workshop","equipment-assigned.png")});
  await tab(player,"Equipment").click();
  await waitForImage(player,"Saved character sprite");
  const item = await (await god.request.get(`${base}/api/appearances/library?search=${encodeURIComponent(assigned.get("equipment")!)}&source=uploaded`)).json();
  const heldShield = player.getByRole("img",{name:"Saved character sprite",exact:true}).locator(`img[src*="asset=${item.assets[0].ref.assetId}"]`);
  await heldShield.waitFor();
  await heldShield.evaluate((image: HTMLImageElement) => image.decode());
  await player.screenshot({path:path.join(evidence,"workshop","equipped-on-existing-character.png")});

  await god.goto(`${base}/heavens/creatures`);
  await god.getByRole("button",{name:/Workshop wolf/}).first().click();
  await button(god,"Appearance").click();
  await choose(god,assigned.get("creature")!);
  await button(god,"Add a form appearance").click();
  await god.getByLabel("Form appearance name").last().fill("Red fox disguise");
  await choose(god,assigned.get("alternate-form")!,"Change sprite");
  await button(god,"Save appearance").click();
  await saved(god);
  await exactLabel(god,"Preview appearance").selectOption({label:"Natural appearance"});
  await waitForImage(god,assigned.get("creature")!);
  await exactLabel(god,"Facing").selectOption("east");
  await button(god,"Play movement").click();
  await god.screenshot({path:path.join(evidence,"workshop","complete-creature-assigned.png")});
  await exactLabel(god,"Preview appearance").selectOption({label:"Red fox disguise"});
  await waitForImage(god,assigned.get("alternate-form")!);

  await god.goto(npcUrl);
  await choose(god,assigned.get("npc-preset")!,"Change sprite");
  await button(god,"Save appearance").click();
  await saved(god);
  await waitForImage(god,assigned.get("npc-preset")!);

  await button(god,"Create NPC").click();
  const createNpc = god.getByRole("dialog");
  await createNpc.getByLabel("Creature",{exact:true}).check();
  await createNpc.getByLabel("Detailed",{exact:true}).check();
  await createNpc.getByLabel("Find Source Master").fill("Workshop humanoid sentry");
  await createNpc.getByRole("combobox",{name:"Source Master",exact:true}).selectOption(String(creatureSourceId));
  await createNpc.getByLabel("NPC Name",{exact:true}).fill("Workshop watch captain");
  await createNpc.getByLabel("Role / Label",{exact:true}).fill("Guard the harbor");
  await createNpc.getByRole("button",{name:"Create Detailed NPC",exact:true}).click();
  await god.waitForURL(url => /^\/heavens\/npcs\/\d+$/.test(url.pathname));
  await choose(god,assigned.get("npc-preset")!);
  await button(god,"Save appearance").click();
  await saved(god);
  await button(god,"Inventory").click();
  await god.getByPlaceholder("Search Items",{exact:true}).fill("Workshop buckler");
  await god.locator(".creature-npc-skill-add select").selectOption({label:"Workshop buckler · equipment/general"});
  await button(god,"Add").click();
  await button(god,"Save Individual").click();
  await god.getByRole("status").filter({hasText:"Workshop watch captain was saved."}).waitFor();

  await button(god,"Add a form appearance").click();
  await exactLabel(god,"Form appearance name").fill("Harbor disguise draft");
  const appearance = exactLabel(god,"Preview appearance");
  await appearance.selectOption({label:"Natural appearance"});
  await button(god,"Current State").click();
  const npcShield = god.getByRole("img",{name:assigned.get("npc-preset")!,exact:true}).locator(`img[src*="asset=${item.assets[0].ref.assetId}"]`);
  await npcShield.waitFor({state:"hidden"});
  await button(god,"Increase Wielded Workshop buckler").click();
  await npcShield.waitFor();
  await npcShield.evaluate((image: HTMLImageElement) => image.decode());
  assert.equal(await appearance.locator("option").filter({hasText:"Harbor disguise draft"}).count(),1);
  await god.getByRole("img",{name:assigned.get("npc-preset")!,exact:true}).screenshot({path:path.join(evidence,"workshop","npc-equipped-sprite.png")});
  await button(god,"Decrease Wielded Workshop buckler").click();
  await npcShield.waitFor({state:"hidden"});
  assert.equal(await appearance.locator("option").filter({hasText:"Harbor disguise draft"}).count(),1);
  await writeFile(path.join(evidence,"workshop","publication-qualification.json"),JSON.stringify({
    publishedExamplePackages:published,
    individualPngUploads,
    characterArtworkSavedAndReopened:true, equipmentAssignedAndEquipped:true, creatureAssigned:true, alternateFormAssigned:true, npcAssigned:true,
    npcEquipmentUpdatedInPlace:true, npcUnsavedAppearancePreserved:true,
  },null,2)+"\n");
}

async function main() {
  await mkdir(evidence, { recursive: true });
  await withAtlasV2Database(async fixture => {
    const { pool } = fixture;
    const actors = [["spritegod", ["god", "player", "admin"]], ["spriteplayer", ["player"]], ["spriteguest", ["player"]], ["spritecatalogadmin", ["admin"]]] as const;
    for (const [id, roles] of actors) {
      await pool.query('insert into "user"(id,name,email,email_verified,username,display_username) values($1,$1,$2,true,$1,$1)', [id, `${id}@example.invalid`]);
      await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())", [`${id}-credential`, id, await hashPassword(password)]);
      for (const role of roles) await pool.query("insert into user_role(user_id,role) values($1,$2)", [id, role]);
    }
    const { rows:[campaign] } = await pool.query("insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id) values('Tidelight Workshop',180,20,100,10,100,100,'Credits','Assigned',3,'spritegod') returning id");
    await pool.query("insert into campaign_player(campaign_id,user_id) values($1,'spritegod'),($1,'spriteplayer')", [campaign.id]);
    await pool.query("insert into campaign_allowed_system(campaign_id,system) values($1,'Tier 1')",[campaign.id]);
    const { rows:[human, dragon] } = await pool.query("insert into races(name,size,base_magic,created_by_user_id) values('Workshop human','Medium',3,'spritegod'),('Workshop draconic','Large',3,'spritegod') returning id");
    await pool.query("update races set is_system_canon=true,canon_marked_by_user_id='spritegod',canon_marked_at=now() where id=$1",[human.id]);
    await pool.query("insert into race_forms(race_id,key,name,sort_order) values($1,'workshop-shape','Workshop alternate shape',0)",[human.id]);
    for (const [sortOrder, raceId] of [human.id, dragon.id].entries()) {
      await pool.query("insert into campaign_race(campaign_id,race_id,sort_order) values($1,$2,$3)", [campaign.id, raceId, sortOrder]);
      await pool.query("insert into campaign_allowed_race(campaign_id,race_id,sort_order) values($1,$2,$3)", [campaign.id, raceId, sortOrder]);
    }
    const { rows:[wolf] } = await pool.query("insert into creatures(canonical_id,canonical_name,creature_type,family,size,created_by_user_id) values('SPRITE-WOLF','Workshop wolf','Animal','Canine','Medium','spritegod') returning id");
    const { rows:[creatureSource] } = await pool.query("insert into creatures(canonical_id,canonical_name,creature_type,family,size,created_by_user_id) values('SPRITE-SENTRY','Workshop humanoid sentry','Humanoid','Human','Medium','spritegod') returning id");
    const { rows:[existing] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name) values($1,'spriteplayer','Fern Tester') returning id", [campaign.id]);
    await pool.query("insert into campaign_character_profile(character_id,race_id,age,sex,height_feet,height_inches,weight,fate_points,fame,experience,total_experience,quintessence,total_quintessence,credits_remaining,creation_completed_at) values($1,$2,28,'Female',5,9,145,3,7,123,456,12,34,100,now())", [existing.id, human.id]);
    for (const key of ["STR","DEX","CON","INT","WIS","CHR"]) await pool.query("insert into campaign_character_attribute(character_id,attribute_key,value) values($1,$2,30)",[existing.id,key]);
    const { rows:[npc] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name,is_npc,npc_build_mode) values($1,'spritegod','Market NPC',true,'simple') returning id", [campaign.id]);
    await pool.query("insert into campaign_character_profile(character_id,race_id) values($1,$2)", [npc.id,human.id]);
    const { rows:[newCharacter] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name) values($1,'spriteplayer','Workshop traveler') returning id", [campaign.id]);
    await pool.query("insert into campaign_character_profile(character_id,age,sex,height_feet,height_inches,weight,skin_color,eye_color,hair_color,deity,defining_marks,personality,goals,secrets,backstory,motivations,fate_points,credits_remaining) values($1,26,'Female',6,2,180,'Bronze','Gold','None','None','None','Inquisitive','Map the coast','None','Raised at the harbor','Discover new islands',3,100)", [newCharacter.id]);
    const { rows:[defaultTraveler, noSpriteTraveler] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name) values($1,'spriteplayer','Default workshop traveler'),($1,'spriteplayer','Workshop traveler without a sprite') returning id", [campaign.id]);
    for (const {id} of [defaultTraveler,noSpriteTraveler]) {
      await pool.query("insert into campaign_character_profile(character_id,age,sex,height_feet,height_inches,weight,fate_points,credits_remaining) values($1,25,'Female',5,8,140,3,100)",[id]);
    }
    for (const {id} of [newCharacter,defaultTraveler,noSpriteTraveler]) {
      for (const key of ["STR","DEX","CON","INT","WIS","CHR"]) await pool.query("insert into campaign_character_attribute(character_id,attribute_key,value) values($1,$2,30)",[id,key]);
    }
    const { rows:[navigation] } = await pool.query("insert into skill(name,classification,tier,primary_attribute) values('Workshop navigation','standard',1,'WIS') returning id");
    await pool.query("insert into campaign_character_skill_allocation(character_id,skill_id,points) values($1,$2,20)",[newCharacter.id,navigation.id]);
    const { rows:[trailsItem] } = await pool.query("insert into items(canonical_id,name,catalog_scope,equipment_group,record_type,family,category,price_basis,credits) values('SPRITE-COMPASS','Workshop Compass','equipment','general','Item','Travel','Travel','unit',0) returning id");
    await pool.query("insert into items(canonical_id,name,catalog_scope,record_type,family,category,price_basis,credits,created_by_user_id) values('ARTWORK-LEDGER','Workshop ledger','inventory','Item','Supplies','Books','unit',1,'spritegod')");
    await pool.query("insert into campaign_inventory_item(campaign_id,item_id) values($1,$2)",[campaign.id,trailsItem.id]);
    await pool.query("insert into campaign_character_item(character_id,item_id,quantity,unit_cost_credits) values($1,$2,1,0)",[existing.id,trailsItem.id]);
    const fixtureEquipment = [["ITEM-0033", "Chain Shirt", "armor"], ["ITEM-0077", "Hand Axe", "weapon"], ["ITEM-0104", "Longsword", "weapon"], ["ITEM-0165", "Steel Helmet", "armor"]];
    for (const [sortOrder, [key, name, group]] of fixtureEquipment.entries()) {
      const { rows: [entry] } = await pool.query(`
        insert into items(canonical_id,name,catalog_scope,equipment_group,record_type,family,category,price_basis,credits,is_system_canon,canon_marked_by_user_id,canon_marked_at)
        values($1,$2,'equipment',$3,'Item','Workshop','Workshop','unit',0,true,'spritegod',now()) returning id
      `, [key, name, group]);
      await pool.query("insert into campaign_inventory_item(campaign_id,item_id,sort_order) values($1,$2,$3)", [campaign.id, entry.id, sortOrder + 1]);
    }
    const { rows: [buckler] } = await pool.query(`
      insert into items(canonical_id,name,catalog_scope,equipment_group,record_type,family,category,price_basis,credits,created_by_user_id)
      values('SPRITE-BUCKLER','Workshop buckler','equipment','general','Item','Workshop','Workshop','unit',0,'spritegod') returning id
    `);
    await pool.query("insert into campaign_inventory_item(campaign_id,item_id,sort_order) values($1,$2,$3)", [campaign.id, buckler.id, fixtureEquipment.length + 1]);
    const { rows: [sentinel] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name) values($1,'spriteplayer','Workshop sentinel') returning id",[campaign.id]);
    await pool.query(`
      insert into campaign_character_profile(character_id,race_id,age,sex,height_feet,height_inches,weight,skin_color,eye_color,hair_color,deity,defining_marks,personality,goals,secrets,backstory,motivations,fate_points,credits_remaining)
      values($1,$2,32,'Male',6,1,190,'Umber','Brown','Black','None','None','Curious','Patrol','None','From the harbour','Guard the docks',3,100)
    `,[sentinel.id,human.id]);
    for (const key of ["STR","DEX","CON","INT","WIS","CHR"]) await pool.query("insert into campaign_character_attribute(character_id,attribute_key,value) values($1,$2,30)",[sentinel.id,key]);
    await pool.query("insert into campaign_character_skill_allocation(character_id,skill_id,points) values($1,$2,20)",[sentinel.id,navigation.id]);
    const { rows: [canonSnake] } = await pool.query(`
      insert into creatures(canonical_id,canonical_name,creature_type,family,size,is_system_canon,canon_marked_by_user_id,canon_marked_at)
      values('CR-RATTLESNAKE','Rattlesnake','Animal','Snake','Small',true,'spritegod',now()) returning id
    `);

    const mechanics = async () => (await pool.query("select to_jsonb(p) as profile, to_jsonb(c) as core, (select jsonb_agg(to_jsonb(i) order by i.item_id) from campaign_character_item i where i.character_id=c.id) equipment, (select jsonb_agg(to_jsonb(a) order by a.attribute_key) from campaign_character_attribute a where a.character_id=c.id) attributes from campaign_character c join campaign_character_profile p on p.character_id=c.id where c.id=$1",[existing.id])).rows;
    const before = await mechanics();
    const oldLedger = (await pool.query("select hash,created_at from drizzle.__drizzle_migrations order by created_at")).rows;
    assert.equal(oldLedger.length,188);
    await fixture.migrateCurrent();
    const ledger = (await pool.query("select hash,created_at from drizzle.__drizzle_migrations order by created_at")).rows;
    assert.equal(ledger.length,192);
    assert.deepEqual(ledger.slice(0,oldLedger.length),oldLedger);
    assert.deepEqual(await mechanics(),before);
    assert.equal((await pool.query("select count(*)::int n from sprite_appearance_target where item_id is not null")).rows[0].n,fixtureEquipment.length);
    assert.equal((await pool.query("select count(*)::int n from sprite_appearance_target where creature_id=$1",[canonSnake.id])).rows[0].n,1);

    await withAtlasV2Browser(fixture.root, fixture.databaseUrl, async (browser, base) => {
      const contexts: BrowserContext[] = [];
      async function signIn(username:string) {
        const context = await browser.newContext({
          viewport: mobile ? { width: 412, height: 915 } : { width: 1440, height: 1000 },
          hasTouch: mobile, isMobile: mobile, acceptDownloads: true,
        });
        contexts.push(context);
        const login = await context.request.post(`${base}/api/auth/sign-in/username`, { headers:{Origin:base}, data:{username,password} });
        assert.equal(login.status(),200,await login.text());
        return context;
      }
      const godContext = await signIn("spritegod"), playerContext = await signIn("spriteplayer"), adminContext = await signIn("spritecatalogadmin");
      const god = await godContext.newPage(), player = await playerContext.newPage(), admin = await adminContext.newPage();
      const godHeaders = { Origin:base, "X-World-Actor":"spritegod" };
      const creatureUrl = `${base}/api/appearances?kind=creature&id=${wolf.id}`;
      const nativeMeasurements: Record<string, number> = {};
      try {
        const raceBefore = (await pool.query("select to_jsonb(races) as record from races where id=$1",[human.id])).rows[0];
        const raceUrl = `${base}/api/appearances?kind=race&id=${human.id}`;
        const cannotEdit = await playerContext.request.post(raceUrl, { headers:{Origin:base,"X-World-Actor":"spriteplayer"},data:{ revision:0,document:null } });
        assert.equal(cannotEdit.status(),404);
        await admin.goto(`${base}/heavens/races`);
        await admin.getByRole("button",{ name:/Workshop human/ }).first().click();
        await button(admin,"Appearance").click();
        await admin.getByLabel("Body shape",{exact:true}).selectOption("humanoid");
        await choose(admin,"Feminine, athletic","Choose a default body");
        await choose(admin,"Rust travel coat • athletic","Choose default parts");
        await admin.getByText("Default form sprites",{exact:true}).click();
        await admin.getByLabel("Workshop alternate shape body shape",{exact:true}).fill("quadruped");
        await choose(admin,"Fox form","Choose form default");
        await button(admin,"Save appearance").click();
        await admin.getByText("Appearance saved.",{exact:true}).waitFor();
        await waitForImage(admin,"Default body preview");
        await admin.screenshot({path:path.join(evidence,"admin-race-starting-look.png")});

        const defaultTravelerUrl = `${base}/realms/characters/${defaultTraveler.id}`;
        await player.goto(defaultTravelerUrl);
        await tab(player,"Identity").click();
        await player.getByLabel("Race · Required",{exact:true}).selectOption(String(human.id));
        await tab(player,"Appearance").click();
        await player.getByText(/^Starting with the race’s default look/).waitFor();
        await waitForImage(player,"Feminine, athletic");
        assert.equal(await player.getByRole("img",{name:"Feminine, athletic",exact:true}).locator("img").count(),2);
        const appearanceUrl = (id:number) => `${base}/api/appearances?kind=character&id=${id}`;
        assert.equal((await (await playerContext.request.get(appearanceUrl(defaultTraveler.id))).json()).revision,0);
        await button(player,"Save Character").click();
        await player.getByText("Character draft saved.",{exact:true}).waitFor();
        const savedDefault = await (await playerContext.request.get(appearanceUrl(defaultTraveler.id))).json();
        assert.equal(savedDefault.document.primary.components.length,1);
        assert.equal(savedDefault.forms.find((form:{key:string})=>form.key==="workshop-shape").suggested.name,"Fox form");

        await choose(admin,"Masculine, broad","Change default body");
        await button(admin,"Save appearance").click();
        await admin.getByText("Appearance saved.",{exact:true}).waitFor();
        await player.goto(defaultTravelerUrl);
        await tab(player,"Appearance").click();
        await waitForImage(player,"Feminine, athletic");
        assert.deepEqual((await (await playerContext.request.get(appearanceUrl(defaultTraveler.id))).json()).document,savedDefault.document);
        assert.deepEqual((await pool.query("select to_jsonb(races) as record from races where id=$1",[human.id])).rows[0],raceBefore);

        await player.goto(`${base}/realms/characters/${noSpriteTraveler.id}`);
        await tab(player,"Identity").click();
        await player.getByLabel("Race · Required",{exact:true}).selectOption(String(human.id));
        await tab(player,"Appearance").click();
        await waitForImage(player,"Masculine, broad");
        await button(player,"Remove sprite from appearance").click();
        await button(player,"Save Character").click();
        await player.getByText("Character draft saved.",{exact:true}).waitFor();
        const cleared = await (await playerContext.request.get(appearanceUrl(noSpriteTraveler.id))).json();
        assert.equal(cleared.document.primary,null);

        await button(admin,"Clear default look").click();
        const clearForm = button(admin,"Clear form default");
        if (!await clearForm.isVisible()) await admin.getByText("Default form sprites",{exact:true}).click();
        await clearForm.click();
        const defaultShape = admin.getByLabel("Body shape",{exact:true});
        if (!await defaultShape.isVisible()) await admin.getByText(/^Body shape · /).click();
        await defaultShape.selectOption("stocky");
        await button(admin,"Save appearance").click();
        await admin.getByText("Appearance saved.",{exact:true}).waitFor();
        await admin.getByText("No default body selected",{exact:true}).waitFor();
        assert.equal((await (await adminContext.request.get(raceUrl)).json()).document.forms[0].defaultArtwork,null);
        await player.goto(defaultTravelerUrl);
        await tab(player,"Attributes").click();
        await waitForImage(player,"Saved character sprite");
        if (!await defaultShape.isVisible()) await admin.getByText(/^Body shape · /).click();
        await defaultShape.selectOption("humanoid");
        await button(admin,"Save appearance").click();
        await admin.getByText("Appearance saved.",{exact:true}).waitFor();

        const snakeBefore = (await pool.query("select to_jsonb(creatures) as record from creatures where id=$1",[canonSnake.id])).rows[0];
        await admin.goto(`${base}/heavens/creatures`);
        await admin.getByRole("button",{name:/Rattlesnake/}).first().click();
        await button(admin,"Appearance").click();
        await waitForImage(admin,"Rattlesnake");
        await button(admin,"Remove sprite from appearance").click();
        await button(admin,"Save appearance").click();
        await admin.getByText("Appearance saved.",{exact:true}).waitFor();
        await choose(admin,"Rattlesnake");
        await button(admin,"Save appearance").click();
        await admin.getByText("Appearance saved.",{exact:true}).waitFor();
        assert.deepEqual((await pool.query("select to_jsonb(creatures) as record from creatures where id=$1",[canonSnake.id])).rows[0],snakeBefore);

        const { rows:[chainShirt] } = await pool.query("select id,to_jsonb(items) as record from items where canonical_id='ITEM-0033'");
        const armor = officialParts.assets.find(asset => asset.file.path === "images/warden-armor.png")!;
        await admin.goto(`${base}/heavens/equipment?item=${chainShirt.id}&tab=appearance`);
        await button(admin,`Remove equipped sprite ${armor.name}`).click();
        await admin.getByText("Equipment artwork saved.",{exact:true}).waitFor();
        await choose(admin,armor.name,"Assign equipment artwork");
        await admin.getByText("Equipment artwork saved.",{exact:true}).waitFor();
        assert.deepEqual((await pool.query("select to_jsonb(items) as record from items where id=$1",[chainShirt.id])).rows[0].record,chainShirt.record);
        await admin.close();

        await god.goto(`${base}/heavens/races`);
        await god.getByRole("button", { name: /Workshop draconic/ }).first().click();
        await button(god,"Appearance").click();
        await god.getByLabel("Body shape", { exact:true }).selectOption("draconic");
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();

        await player.goto(`${base}/realms/characters/${existing.id}`);
        await tab(player,"Appearance").click();
        await choose(player,"Copper complexion","Choose a body type");
        await button(player,"Customize parts").click();
        await player.getByRole("button",{ name:"Blue road tunic",exact:true }).click();
        await button(player,"Customize parts").click();
        await player.getByRole("button",{ name:"Copper swept hair",exact:true }).click();
        await waitForImage(player,"Copper complexion");
        await button(player,"Save appearance").click();
        await player.getByText("Appearance saved.",{exact:true}).waitFor();
        await tab(player,"Attributes").click();
        await waitForImage(player,"Saved character sprite");
        const hitChart=player.locator(".character-hit-chart");
        const sheetSprite=hitChart.getByRole("img",{name:"Saved character sprite",exact:true});
        const spriteSize=await sheetSprite.boundingBox();
        const figureSize=await hitChart.locator("figure").boundingBox();
        assert.ok(spriteSize && figureSize && spriteSize.width>=208 && spriteSize.width<=figureSize.width);
        assert.ok(Math.abs((spriteSize.x+spriteSize.width/2)-(figureSize.x+figureSize.width/2))<2);
        await hitChart.screenshot({path:path.join(evidence,"character-sheet-sprite-fit.png")});
        await player.getByText("Show numbered hit-location diagram",{exact:true}).click();
        await player.getByRole("img",{name:"Humanoid hit-location body target",exact:true}).waitFor();
        await player.screenshot({ path:path.join(evidence,"existing-character-sprite.png") });
        await player.locator(".character-print-center__options > summary").click();
        await player.getByText(/^Ready:/).waitFor({timeout:90000});
        await player.emulateMedia({media:"print"});
        const paper = player.locator(".paper-character-sheet");
        const printedSprite=paper.getByRole("img",{name:"Saved character appearance",exact:true});
        const portrait=await printedSprite.evaluate(async (image:HTMLImageElement)=>{
          await image.decode();
          return {width:image.naturalWidth,height:image.naturalHeight,fit:getComputedStyle(image).objectFit};
        },undefined,{timeout:90000});
        assert.ok(portrait.width>0 && portrait.height>portrait.width && portrait.height<=128);
        assert.equal(portrait.fit,"contain");
        assert.match(await paper.innerText(), /Total XP/i);
        await player.pdf({path:path.join(evidence,"character-sprite-print.pdf"),preferCSSPageSize:true});
        await player.emulateMedia({media:"screen"});
        assert.deepEqual(await mechanics(),before);

        const newCharacterUrl = `${base}/realms/characters/${newCharacter.id}`;
        await player.goto(newCharacterUrl);
        await tab(player,"Identity").click();
        await player.getByLabel("Race · Required",{exact:true}).selectOption(String(dragon.id));
        await tab(player,"Appearance").click();
        const started = performance.now();
        await choose(player,"Bronze draconic wayfarer","Choose a body type");
        await waitForImage(player,"Bronze draconic wayfarer");
        nativeMeasurements.searchAndFirstDecodedPreviewMs = Math.round(performance.now() - started);
        await player.getByLabel("Facing").selectOption("west");
        const animatedLayer = player.getByRole("img",{name:"Bronze draconic wayfarer",exact:true}).locator("img");
        const idle = await animatedLayer.evaluate((element: HTMLImageElement) => element.style.left);
        await button(player,"Play movement").click();
        const animationStart = performance.now();
        await player.waitForFunction(value => {
          const image = document.querySelector<HTMLImageElement>('[aria-label="Bronze draconic wayfarer"] img');
          return image && image.style.left !== value;
        },idle);
        nativeMeasurements.firstMovementFrameMs = Math.round(performance.now()-animationStart);
        await button(player,"Pause movement").click();
        await button(player,"Add a form appearance").click();
        await player.getByLabel("Form appearance name").fill("Woodland form");
        await choose(player,"Wolf","Change sprite");
        await tab(player,"Identity").click();
        await tab(player,"Appearance").click();
        await waitForImage(player,"Bronze draconic wayfarer");
        await buyEquipment(player,["Workshop Compass","Chain Shirt"]);
        await button(player,"Save Character").click();
        await player.getByText("Character draft saved.",{exact:true}).waitFor({timeout:90000});
        await button(player,"Complete Character").click();
        await player.getByRole("alertdialog").getByRole("button",{name:"Complete Character",exact:true}).click();
        await player.getByText("Character creation is complete. The Player creation record is now permanently locked.",{exact:true}).waitFor();
        await player.goto(newCharacterUrl);
        await tab(player,"Appearance").click();
        await waitForImage(player,"Bronze draconic wayfarer");
        await player.getByLabel("Preview appearance",{exact:true}).selectOption({label:"Woodland form"});
        await waitForImage(player,"Wolf");
        const savedDraft = (await pool.query("select p.race_id,p.creation_completed_at,v.document from campaign_character_profile p join sprite_appearance_target t on t.character_id=p.character_id join sprite_appearance_version v on v.target_id=t.id and v.revision=t.revision where p.character_id=$1",[newCharacter.id])).rows[0];
        assert.equal(savedDraft.race_id,dragon.id);
        assert.ok(savedDraft.creation_completed_at);
        assert.equal(savedDraft.document.forms[0].name,"Woodland form");
        await player.screenshot({path:path.join(evidence,"character-form.png")});

        await player.getByLabel("Preview appearance",{exact:true}).selectOption("");
        await choose(player,"Draconic • feminine, athletic","Change body type");
        await button(player,"Save appearance").click();
        await player.getByText("Appearance saved.",{exact:true}).waitFor();
        await tab(player,"Equipment").click();
        await equipmentLayer(player,"draconic-woman-mail",false);
        await equipmentState(player,"Chain Shirt","worn");
        await equipmentLayer(player,"draconic-woman-mail",true);
        await player.screenshot({path:path.join(evidence,"moving-draconic-mail.png")});
        await equipmentState(player,"Chain Shirt","inactive");
        await equipmentLayer(player,"draconic-woman-mail",false);

        await god.goto(`${base}/heavens/equipment?item=${buckler.id}&tab=appearance`);
        await choose(god,"Painted field shield • broad","Assign equipment artwork");
        await god.getByText("Equipment artwork saved.",{exact:true}).waitFor();
        await god.reload();
        await waitForImage(god,"Painted field shield • broad");
        const sentinelUrl = `${base}/realms/characters/${sentinel.id}`;
        await player.goto(sentinelUrl);
        await tab(player,"Appearance").click();
        await choose(player,"Masculine, broad","Choose a body type");
        await button(player,"Customize parts").click();
        await button(player,"Copper topknot • broad").click();
        await button(player,"Customize parts").click();
        await button(player,"Moss trail jacket • broad").click();
        const chosen = ["Longsword","Hand Axe","Steel Helmet","Chain Shirt","Workshop buckler","Workshop Compass"];
        await buyEquipment(player,chosen);
        await button(player,"Save Character").click();
        await player.getByText("Character draft saved.",{exact:true}).waitFor({timeout:90000});
        await button(player,"Complete Character").click();
        await player.getByRole("alertdialog").getByRole("button",{name:"Complete Character",exact:true}).click();
        await player.getByText("Character creation is complete. The Player creation record is now permanently locked.",{exact:true}).waitFor();
        await player.goto(sentinelUrl);
        await tab(player,"Equipment").click();
        await waitForImage(player,"Saved character sprite");
        await equipmentLayer(player,"male-guard-sword",false);
        await equipmentLayer(player,"male-guard-copper-topknot",true);
        await player.screenshot({path:path.join(evidence,"equipment-carried.png")});
        await equipmentState(player,"Longsword","wielded");
        await equipmentLayer(player,"male-guard-sword",true);
        await equipmentState(player,"Steel Helmet","worn");
        await equipmentLayer(player,"male-guard-helmet",true);
        await equipmentLayer(player,"male-guard-copper-topknot",false);
        await equipmentState(player,"Chain Shirt","worn");
        await equipmentLayer(player,"male-guard-armor",true);
        await equipmentState(player,"Workshop buckler","wielded");
        await equipmentLayer(player,"male-guard-shield",true);
        await equipmentState(player,"Workshop Compass","equipped");
        await player.getByText("Equipped items without visible artwork (1)",{exact:true}).waitFor();
        for (const direction of ["south","west","east","north"]) {
          await player.getByLabel("Facing",{exact:true}).selectOption(direction);
          const main = player.getByRole("img",{name:"Saved character sprite",exact:true});
          await button(player,"Play movement").click();
          const idle = await main.locator("img").first().evaluate((image: HTMLImageElement)=>image.style.left);
          await player.waitForFunction(prior => document.querySelector<HTMLImageElement>('[aria-label="Saved character sprite"] img')?.style.left !== prior, idle);
          await player.screenshot({path:path.join(evidence,`equipment-walk-${direction}.png`)});
          await button(player,"Pause movement").click();
        }
        await equipmentState(player,"Longsword","inactive");
        await equipmentState(player,"Hand Axe","wielded");
        await equipmentLayer(player,"male-guard-sword",false);
        await equipmentLayer(player,"male-guard-axe",true);
        await player.reload();
        await tab(player,"Equipment").click();
        await equipmentLayer(player,"male-guard-axe",true);
        await equipmentState(player,"Hand Axe","inactive");
        await equipmentState(player,"Steel Helmet","inactive");
        await equipmentLayer(player,"male-guard-axe",false);
        await equipmentLayer(player,"male-guard-copper-topknot",true);

        const sourceShield = officialParts.assets.find(asset => asset.file.path === "images/male-guard-shield.png")!;
        const privateShield = { ...sourceShield, id:randomUUID(), name:"Workshop private shield" };
        const privateEdition = {
          ...officialParts,
          collection:{...officialParts.collection,id:randomUUID(),name:"Private movement proof"},
          assets:[privateShield],
        };
        const officialArchive = readArtworkZip(await readFile("public/sprites/serrian-directional-parts-v1.zip"));
        const privateArchive = path.resolve(evidence,"owned-private-shield.zip");
        await writeFile(privateArchive,writeArtworkZip(new Map([
          ["manifest.json",Buffer.from(JSON.stringify(privateEdition))],
          [privateShield.file.path,officialArchive.get(privateShield.file.path)!],
          [privateShield.render.path,officialArchive.get(privateShield.render.path)!],
        ])));
        await god.goto(`${base}/artwork`);
        await upload(god,privateArchive);
        await button(god,"Validate and preview").click();
        await button(god,"Import collection").click({timeout:90000});
        await god.getByText("Collection imported.",{exact:false}).waitFor();
        god.once("dialog",dialog=>{void dialog.accept();});
        await button(god,"Review rights for sharing").click();
        await god.getByText(/^Artwork rights reviewed\./).waitFor();
        const equipmentLibrary = await godContext.newPage();
        await equipmentLibrary.goto(`${base}/heavens/equipment?item=${buckler.id}&tab=appearance`);
        await choose(equipmentLibrary,privateShield.name,"Assign equipment artwork");
        await equipmentLibrary.getByText("Equipment artwork saved.",{exact:true}).waitFor();
        await equipmentLibrary.close();
        const shieldRequest = `${base}/api/artwork/image?collection=${privateEdition.collection.id}&collectionVersion=1&asset=${privateShield.id}&version=1`;
        const shieldOnCharacter = `${base}/api/appearances?kind=character&id=${sentinel.id}`;
        async function characterHasPrivateShield() {
          const response = await playerContext.request.get(shieldOnCharacter);
          assert.equal(response.status(),200);
          const character = await response.json() as { equipped: Array<{ artwork: Array<{ ref: { assetId: string } }> }> };
          return character.equipped.some(entry=>entry.artwork.some(asset=>asset.ref.assetId===privateShield.id));
        }
        assert.equal((await playerContext.request.get(shieldRequest)).status(),404);
        assert.equal(await characterHasPrivateShield(),false);
        await player.reload();
        await tab(player,"Equipment").click();
        await equipmentLayer(player,"male-guard-shield",false);
        await player.getByText("Equipped items without visible artwork (2)",{exact:true}).waitFor();
        await god.getByText("Share an exact version",{exact:true}).click();
        await god.getByLabel("Share with username").fill("spriteplayer");
        await god.getByLabel("Recipient access",{exact:true}).selectOption("use");
        await button(god,"Update recipient access").click();
        await god.getByText(/^Collection updated\./).waitFor();
        assert.equal(await characterHasPrivateShield(),true);
        assert.equal((await playerContext.request.get(shieldRequest)).status(),200);
        const guestContext = await signIn("spriteguest");
        assert.equal((await guestContext.request.get(shieldRequest)).status(),404);
        const privateExport = `${base}/api/artwork/collections?id=${privateEdition.collection.id}&version=1&export=1`;
        assert.equal((await playerContext.request.get(privateExport)).status(),403);
        await player.reload();
        await tab(player,"Equipment").click();
        const shieldLayer = player.getByRole("img",{name:"Saved character sprite",exact:true}).locator(`img[src*="asset=${privateShield.id}"]`);
        await shieldLayer.waitFor();
        await shieldLayer.evaluate((image:HTMLImageElement)=>image.decode());
        await player.screenshot({path:path.join(evidence,"equipped-private-art.png")});
        await god.getByLabel("Recipient access",{exact:true}).selectOption("revoked");
        await button(god,"Update recipient access").click();
        await god.getByText(/^Collection updated\./).waitFor();
        assert.equal(await characterHasPrivateShield(),false);
        assert.equal((await playerContext.request.get(shieldRequest)).status(),404);
        assert.equal((await pool.query("select state from campaign_character_item_equipment_state where character_id=$1 and item_id=$2",[sentinel.id,buckler.id])).rows[0].state,"wielded");

        await god.goto(`${base}/heavens/creatures`);
        await god.getByRole("button",{name:/Rattlesnake/}).first().click();
        await button(god,"Appearance").click();
        await waitForImage(god,"Rattlesnake");
        await god.getByLabel("Facing",{exact:true}).selectOption("east");
        await button(god,"Play movement").click();
        await god.screenshot({path:path.join(evidence,"canon-rattlesnake-appearance.png")});
        await god.getByRole("button",{ name:/Workshop wolf/ }).first().click();
        await button(god,"Appearance").click();
        await choose(god,"Grey wolf");
        await button(god,"Add a form appearance").click();
        await god.getByLabel("Form appearance name").fill("Iron carapace");
        await choose(god,"Tapestrix","Change sprite");
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();
        await god.getByLabel("Preview appearance",{exact:true}).selectOption({label:"Iron carapace"});
        await waitForImage(god,"Tapestrix");
        await god.screenshot({path:path.join(evidence,"creature-form.png")});
        const current = (await pool.query("select size, creature_type from creatures where id=$1", [wolf.id])).rows[0];
        assert.deepEqual(current, { size:"Medium", creature_type:"Animal" });

        await god.goto(`${base}/heavens/npcs?campaign=${campaign.id}&npc=${npc.id}`);
        await button(god,"Choose a sprite").waitFor({timeout:90000});
        await choose(god,"Station guard");
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();
        await waitForImage(god,"Station guard");
        await god.screenshot({path:path.join(evidence,"npc-preset.png")});
        await god.reload();
        await waitForImage(god,"Station guard");
        await choose(god,"Copper complexion","Change sprite");
        await button(god,"Customize parts").click();
        await button(god,"Blue road tunic").click();
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();
        assert.deepEqual((await pool.query("select name,campaign_id,is_npc,npc_build_mode from campaign_character where id=$1",[npc.id])).rows[0],{name:"Market NPC",campaign_id:campaign.id,is_npc:true,npc_build_mode:"simple"});

        await player.goto(`${base}/artwork`);
        await player.getByRole("heading",{name:"My artwork & tilesets",exact:true}).waitFor();
        const source=path.resolve("data/sprites/starter-v1/sheets/bronze-draconic-walk.png");
        await upload(player,source);
        await player.getByLabel("Collection name",{exact:true}).fill("Private draconic study");
        await player.getByLabel("Asset name",{exact:true}).fill("Private bronze study");
        await player.getByLabel("Body family",{exact:true}).fill("draconic");
        await player.getByLabel("Set up common frames",{exact:true}).selectOption("directions");
        await player.getByText("Source and usage rights",{exact:true}).click();
        for (const [field,value] of Object.entries({creator:"Owned qualification artist",copyright:"Owned fixture license",name:"Owned sprite permission",source:"Browser qualification source",credits:"Owned qualification artwork",terms:"The owned test accounts may display, assign, share and export this exact synthetic fixture."})) {
          await player.getByLabel(`License ${field}`,{exact:true}).fill(value);
        }
        await player.getByLabel("Artwork acquisition",{exact:true}).selectOption("no-cost");
        for (const right of ["display","modify","recipients","export"]) await player.getByLabel(`License permits ${right}`,{exact:true}).check();
        await player.getByLabel("I created all uploaded artwork",{exact:false}).check();
        await button(player,"Validate and preview").click();
        await waitForImage(player,"Sprite preview: Private bronze study");
        await player.getByLabel("Facing").selectOption("north");
        await button(player,"Play movement").click();
        await button(player,"Pause movement").click();
        await button(player,"Import collection").click();
        await player.getByText("Collection imported.",{exact:false}).waitFor();
        const stored = (await pool.query("select c.id, c.official, a.asset_id, a.asset_version from artwork_collection c join artwork_collection_asset a on a.collection_id=c.id where c.owner_id='spriteplayer'")).rows[0];
        assert.equal(stored.official,false);
        const collectionUrl = `${base}/api/artwork/collections?id=${stored.id}&version=1`;
        const exact = { collectionId:stored.id, collectionVersion:1, assetId:stored.asset_id, assetVersion:stored.asset_version };
        const savedImageParts = new URLSearchParams({collection:stored.id,collectionVersion:"1",asset:stored.asset_id,assetVersion:String(stored.asset_version)});
        const directImage = `${base}/api/artwork/image?${new URLSearchParams({collection:stored.id,collectionVersion:"1",asset:stored.asset_id,version:String(stored.asset_version)})}`;
        assert.equal((await guestContext.request.get(collectionUrl)).status(),404);
        assert.equal((await guestContext.request.get(directImage)).status(),404);
        assert.equal((await guestContext.request.get(`${base}/api/appearances?kind=character&id=${existing.id}`)).status(),404);
        const privateAssets = await guestContext.request.get(`${base}/api/appearances/library?search=Private%20bronze%20study`);
        assert.deepEqual((await privateAssets.json()).assets,[]);
        assert.equal((await guestContext.request.get(`${base}/api/appearances/library?${savedImageParts}`)).status(),404);
        const currentAppearance = await (await godContext.request.get(creatureUrl)).json();
        const candidate = { ...currentAppearance.document, primary:{kind:"complete",artwork:exact} };
        const beforeGrant = await godContext.request.post(creatureUrl,{headers:godHeaders,data:{revision:currentAppearance.revision, document:candidate}});
        assert.ok([403,404].includes(beforeGrant.status()),await beforeGrant.text());

        player.once("dialog",dialog=>{void dialog.accept();});
        await button(player,"Review rights for sharing").click();
        await player.getByText(/^Artwork rights reviewed\./).waitFor();
        await player.getByText("Share an exact version",{exact:true}).click();
        await player.getByLabel("Share with username").fill("spritegod");
        async function share(access: string) {
          await player.getByLabel("Recipient access",{exact:true}).selectOption(access);
          await button(player,"Update recipient access").click();
          await player.getByText(/^Collection updated\./).waitFor();
        }
        await share("view");
        assert.equal((await godContext.request.get(directImage)).status(),200);
        const viewOnly = await godContext.request.post(creatureUrl,{headers:godHeaders,data:{revision:currentAppearance.revision,document:candidate}});
        assert.ok([403,404].includes(viewOnly.status()),await viewOnly.text());
        await share("use");
        assert.equal((await godContext.request.get(`${collectionUrl}&export=1`)).status(),403);
        await god.goto(`${base}/heavens/creatures`);
        await god.getByRole("button",{name:/Workshop wolf/}).first().click();
        await button(god,"Appearance").click();
        await choose(god,"Private bronze study","Change sprite");
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();
        await waitForImage(god,"Private bronze study");
        const pinned = `${creatureUrl}&revision=${currentAppearance.revision + 1}&${savedImageParts}`;
        assert.equal((await godContext.request.get(pinned)).status(),200);
        assert.equal((await guestContext.request.get(pinned)).status(),404);
        await share("use-and-export");
        const download = await godContext.request.get(`${collectionUrl}&export=1`);
        assert.equal(download.status(),200);
        const exportedBytes = await download.body();
        const files = await readArtworkZip(exportedBytes);
        const exported = artworkPackage.parse(JSON.parse(files.get("manifest.json")!.toString("utf8")));
        assert.equal(exported.version,3);
        assert.equal(exported.assets[0].id,exact.assetId);
        await writeFile(path.join(evidence,"sprite-browser-authorized-export.zip"),exportedBytes);
        await share("revoked");
        assert.equal((await godContext.request.get(`${collectionUrl}&export=1`)).status(),404);
        assert.equal((await godContext.request.get(directImage)).status(),404);
        assert.equal((await godContext.request.get(pinned)).status(),200);
        await button(god,"Remove sprite from appearance").click();
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();
        assert.equal((await (await godContext.request.get(creatureUrl)).json()).document.primary,null);
        assert.equal((await godContext.request.get(pinned)).status(),200);

        await player.goto(`${base}/artwork`);
        await upload(player,path.resolve("public/sprites/sprite-workshop-example-v1.zip"));
        await button(player,"Validate and preview").click();
        await button(player,"Import collection").click({timeout:90000});
        await player.getByText("Collection imported.",{exact:false}).waitFor();
        nativeMeasurements.decodedSpriteNetworkBytes = await player.evaluate(() => (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter(entry => entry.name.includes("/api/artwork/image")).reduce((bytes,entry) => bytes + entry.transferSize,0));
        const memory = await player.evaluate(() => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0);
        if (memory) nativeMeasurements.browserUsedHeapBytes = memory;
        await qualifySpriteWorkshop({ god, player, base, characterUrl:sentinelUrl,
          equipmentUrl:`${base}/heavens/equipment?item=${buckler.id}&tab=appearance`,
          npcUrl:`${base}/heavens/npcs?campaign=${campaign.id}&npc=${npc.id}`,
          creatureSourceId:creatureSource.id,
        });
        await qualifyDirectArtwork({ god, player, base, characterUrl:sentinelUrl,
          equipmentUrl:`${base}/heavens/equipment?item=${buckler.id}&tab=appearance`,
          npcUrl:`${base}/heavens/npcs?campaign=${campaign.id}&npc=${npc.id}`,
        });
        const animatedEditions = [officialFigures, officialParts, officialWardrobe, compactWardrobe];
        const registered = [historicalSprites, ...animatedEditions].flatMap(edition => edition.assets.map(asset => ({
          asset_id: asset.id, version: asset.version, collection_id: edition.collection.id, collection_version: edition.collection.version,
          sha256: asset.render.sha256, bytes: asset.render.bytes,
        }))).sort((a,b) => a.asset_id.localeCompare(b.asset_id));
        const savedAssets = (await pool.query("select asset_id,version,collection_id,collection_version,sha256,bytes from sprite_bundled_asset order by asset_id,version")).rows;
        assert.deepEqual(savedAssets,registered);
        await writeFile(path.join(evidence,"browser-qualification.json"),JSON.stringify({ native:true, touchEmulated:mobile, retainedLedger:188, updatedLedger:192, historicalSpriteCount:historicalSprites.assets.length, animatedSpriteCount:registered.length-historicalSprites.assets.length, character:existing.id, npc:npc.id, creature:wolf.id, originalMechanicsRetained:true, equipmentStatesVerified:true, privateEquipmentAccessVerified:true, privateByDefault:true, adminCanonDefaultsVerified:true, raceDefaultPinnedOnCharacterSave:true, explicitBlankAppearanceRetained:true, nativeMeasurements },null,2)+"\n");
      } catch (error) {
        await player.screenshot({path:path.join(evidence,"browser-player-failure.png")}).catch(()=>{});
        await god.screenshot({path:path.join(evidence,"browser-god-failure.png")}).catch(()=>{});
        throw error;
      } finally { await Promise.all(contexts.map(context => context.close())); }
    }, { artworkWrites:true });
  }, 187);
}

void main().catch(error => { console.error(error); process.exitCode=1; });
