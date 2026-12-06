import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import type { BrowserContext, Page } from "playwright-core";
import { artworkPackage } from "../src/features/map-rendering/artwork-package";
import { readArtworkZip } from "../src/features/worlds/artwork-zip";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";

const evidence = "artifacts/sprite-appearances";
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
  assert.equal(await chooser.count(), 0);
}

async function upload(page: Page, file: string) {
  const picked = page.waitForEvent("filechooser");
  await button(page, "Browse files").click();
  await (await picked).setFiles(file);
}

async function main() {
  await mkdir(evidence, { recursive: true });
  await withAtlasV2Database(async fixture => {
    const { pool } = fixture;
    const actors = [["spritegod", ["god", "player", "admin"]], ["spriteplayer", ["player"]], ["spriteguest", ["player"]]] as const;
    for (const [id, roles] of actors) {
      await pool.query('insert into "user"(id,name,email,email_verified,username,display_username) values($1,$1,$2,true,$1,$1)', [id, `${id}@example.invalid`]);
      await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())", [`${id}-credential`, id, await hashPassword(password)]);
      for (const role of roles) await pool.query("insert into user_role(user_id,role) values($1,$2)", [id, role]);
    }
    const { rows:[campaign] } = await pool.query("insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id) values('Tidelight Workshop',180,20,100,10,100,100,'Credits','Assigned',3,'spritegod') returning id");
    await pool.query("insert into campaign_player(campaign_id,user_id) values($1,'spritegod'),($1,'spriteplayer')", [campaign.id]);
    await pool.query("insert into campaign_allowed_system(campaign_id,system) values($1,'Tier 1')",[campaign.id]);
    const { rows:[human, dragon] } = await pool.query("insert into races(name,size,base_magic,created_by_user_id) values('Workshop human','Medium',3,'spritegod'),('Workshop draconic','Large',3,'spritegod') returning id");
    for (const [sortOrder, raceId] of [human.id, dragon.id].entries()) {
      await pool.query("insert into campaign_race(campaign_id,race_id,sort_order) values($1,$2,$3)", [campaign.id, raceId, sortOrder]);
      await pool.query("insert into campaign_allowed_race(campaign_id,race_id,sort_order) values($1,$2,$3)", [campaign.id, raceId, sortOrder]);
    }
    const { rows:[wolf] } = await pool.query("insert into creatures(canonical_id,canonical_name,creature_type,family,size,created_by_user_id) values('SPRITE-WOLF','Workshop wolf','Animal','Canine','Medium','spritegod') returning id");
    const { rows:[existing] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name) values($1,'spriteplayer','Fern Tester') returning id", [campaign.id]);
    await pool.query("insert into campaign_character_profile(character_id,race_id,age,sex,height_feet,height_inches,weight,fate_points,fame,experience,total_experience,quintessence,total_quintessence,credits_remaining,creation_completed_at) values($1,$2,28,'Female',5,9,145,3,7,123,456,12,34,100,now())", [existing.id, human.id]);
    for (const key of ["STR","DEX","CON","INT","WIS","CHR"]) await pool.query("insert into campaign_character_attribute(character_id,attribute_key,value) values($1,$2,30)",[existing.id,key]);
    const { rows:[npc] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name,is_npc,npc_build_mode) values($1,'spritegod','Market NPC',true,'simple') returning id", [campaign.id]);
    await pool.query("insert into campaign_character_profile(character_id,race_id) values($1,$2)", [npc.id,human.id]);
    const { rows:[newCharacter] } = await pool.query("insert into campaign_character(campaign_id,player_user_id,name) values($1,'spriteplayer','Workshop traveler') returning id", [campaign.id]);
    await pool.query("insert into campaign_character_profile(character_id,age,sex,height_feet,height_inches,weight,skin_color,eye_color,hair_color,deity,defining_marks,personality,goals,secrets,backstory,motivations,fate_points,credits_remaining) values($1,26,'Female',6,2,180,'Bronze','Gold','None','None','None','Inquisitive','Map the coast','None','Raised at the harbor','Discover new islands',3,100)", [newCharacter.id]);
    for (const key of ["STR","DEX","CON","INT","WIS","CHR"]) await pool.query("insert into campaign_character_attribute(character_id,attribute_key,value) values($1,$2,30)",[newCharacter.id,key]);
    const { rows:[navigation] } = await pool.query("insert into skill(name,classification,tier,primary_attribute) values('Workshop navigation','standard',1,'WIS') returning id");
    await pool.query("insert into campaign_character_skill_allocation(character_id,skill_id,points) values($1,$2,20)",[newCharacter.id,navigation.id]);
    const { rows:[trailsItem] } = await pool.query("insert into items(canonical_id,name,catalog_scope,equipment_group,record_type,family,category,price_basis,credits) values('SPRITE-COMPASS','Workshop Compass','equipment','general','Item','Travel','Travel','unit',0) returning id");
    await pool.query("insert into campaign_inventory_item(campaign_id,item_id) values($1,$2)",[campaign.id,trailsItem.id]);
    await pool.query("insert into campaign_character_item(character_id,item_id,quantity,unit_cost_credits) values($1,$2,1,0)",[existing.id,trailsItem.id]);

    const mechanics = async () => (await pool.query("select to_jsonb(p) as profile, to_jsonb(c) as core, (select jsonb_agg(to_jsonb(i) order by i.item_id) from campaign_character_item i where i.character_id=c.id) equipment, (select jsonb_agg(to_jsonb(a) order by a.attribute_key) from campaign_character_attribute a where a.character_id=c.id) attributes from campaign_character c join campaign_character_profile p on p.character_id=c.id where c.id=$1",[existing.id])).rows;
    const before = await mechanics();
    const oldLedger = (await pool.query("select hash,created_at from drizzle.__drizzle_migrations order by created_at")).rows;
    assert.equal(oldLedger.length,188);
    await fixture.migrateCurrent();
    const ledger = (await pool.query("select hash,created_at from drizzle.__drizzle_migrations order by created_at")).rows;
    assert.equal(ledger.length,190);
    assert.deepEqual(ledger.slice(0,-2),oldLedger);
    assert.deepEqual(await mechanics(),before);

    await withAtlasV2Browser(fixture.root, fixture.databaseUrl, async (browser, base) => {
      const contexts: BrowserContext[] = [];
      for (const [username] of actors) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
        const login = await context.request.post(`${base}/api/auth/sign-in/username`, { headers:{Origin:base}, data:{username,password} });
        assert.equal(login.status(),200,await login.text());
        contexts.push(context);
      }
      const [godContext, playerContext, guestContext] = contexts;
      const god = await godContext.newPage(), player = await playerContext.newPage();
      const godHeaders = { Origin:base, "X-World-Actor":"spritegod" };
      const creatureUrl = `${base}/api/appearances?kind=creature&id=${wolf.id}`;
      const nativeMeasurements: Record<string, number> = {};
      try {
        await god.goto(`${base}/heavens/races`);
        for (const [name, family] of [["Workshop human","humanoid"],["Workshop draconic","draconic"]]) {
          await god.getByRole("button", { name: new RegExp(name) }).first().click();
          await button(god,"Appearance").click();
          await god.getByLabel("Body family", { exact:true }).fill(family);
          await button(god,"Save appearance").click();
          await god.getByText("Appearance saved.",{exact:true}).waitFor();
        }

        await player.goto(`${base}/realms/characters/${existing.id}`);
        await tab(player,"Appearance").click();
        await choose(player,"Copper complexion");
        await button(player,"Customize parts").click();
        await player.getByRole("button",{ name:"Blue road tunic",exact:true }).click();
        await button(player,"Customize parts").click();
        await player.getByRole("button",{ name:"Copper swept hair",exact:true }).click();
        await waitForImage(player,"Copper complexion");
        await button(player,"Save appearance").click();
        await player.getByText("Appearance saved.",{exact:true}).waitFor();
        await tab(player,"Attributes").click();
        await waitForImage(player,"Saved character sprite");
        await player.getByText("Show numbered hit-location diagram",{exact:true}).click();
        await player.getByRole("img",{name:"Humanoid hit-location body target",exact:true}).waitFor();
        await player.screenshot({ path:path.join(evidence,"existing-character-sprite.png") });
        await player.locator(".character-print-center__options > summary").click();
        await player.getByText(/^Ready:/).waitFor({timeout:90000});
        await player.emulateMedia({media:"print"});
        const paper = player.locator(".paper-character-sheet");
        await paper.getByRole("img",{name:"Saved character appearance",exact:true}).waitFor({timeout:90000});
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
        await choose(player,"Bronze draconic wayfarer");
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
        await tab(player,"Equipment").click();
        await button(player,"Buy One").click();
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

        await god.goto(`${base}/heavens/creatures`);
        await god.getByRole("button",{ name:/Workshop wolf/ }).first().click();
        await button(god,"Appearance").click();
        await choose(god,"Wolf");
        await button(god,"Add a form appearance").click();
        await god.getByLabel("Form appearance name").fill("Iron carapace");
        await choose(god,"Compasscarab","Change sprite");
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();
        await god.getByLabel("Preview appearance",{exact:true}).selectOption({label:"Iron carapace"});
        await waitForImage(god,"Compasscarab");
        await god.screenshot({path:path.join(evidence,"creature-form.png")});
        const current = (await pool.query("select size, creature_type from creatures where id=$1", [wolf.id])).rows[0];
        assert.deepEqual(current, { size:"Medium", creature_type:"Animal" });

        await god.goto(`${base}/heavens/npcs?campaign=${campaign.id}&npc=${npc.id}`);
        await button(god,"Choose a sprite").waitFor({timeout:90000});
        await choose(god,"Market merchant");
        await button(god,"Save appearance").click();
        await god.getByText("Appearance saved.",{exact:true}).waitFor();
        await waitForImage(god,"Market merchant");
        await god.screenshot({path:path.join(evidence,"npc-preset.png")});
        await god.reload();
        await waitForImage(god,"Market merchant");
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
        await button(god,"Clear this sprite").click();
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
        const qualifiedManifest = JSON.parse(await readFile("data/sprites/starter-v1/manifest.json","utf8"));
        assert.equal((await pool.query("select count(*)::int n from sprite_bundled_asset")).rows[0].n,qualifiedManifest.assets.length);
        await writeFile(path.join(evidence,"browser-qualification.json"),JSON.stringify({ native:true, retainedLedger:188, updatedLedger:190, spriteCount:qualifiedManifest.assets.length, character:existing.id, npc:npc.id, creature:wolf.id, originalMechanicsRetained:true, privateByDefault:true, nativeMeasurements },null,2)+"\n");
      } catch (error) {
        await player.screenshot({path:path.join(evidence,"browser-player-failure.png")}).catch(()=>{});
        await god.screenshot({path:path.join(evidence,"browser-god-failure.png")}).catch(()=>{});
        throw error;
      } finally { await Promise.all(contexts.map(context => context.close())); }
    }, { artworkWrites:true });
  }, 187);
}

void main().catch(error => { console.error(error); process.exitCode=1; });
