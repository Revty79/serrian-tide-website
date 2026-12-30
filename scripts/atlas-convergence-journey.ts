import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type pg from "pg";
import type { Browser, BrowserContext, Page } from "playwright-core";

type Fixture = Awaited<ReturnType<typeof import("./fixtures/combat-screens-browser-fixture").screenFixture>>;
export type RestorationHarness = {
  stage: string; production: boolean; base: string; out: string; checkout: string; dist: string;
  pool: pg.Pool; browser: Browser; contexts: Map<string, BrowserContext>; fixture: Fixture; retained: Fixture;
  worldId: string; errors: string[]; complete: (name: string) => void;
  peerCharacterId?: number;
};
async function snapshot(pool: pg.Pool, tables: string[], campaignId?: number) {
  const result: Record<string, unknown> = {};
  for (const table of tables) { assert.match(table, /^[a-zA-Z0-9_]+$/); result[table] = (await pool.query(`SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) rows FROM "${table}" t${campaignId === undefined ? "" : " WHERE campaign_id=$1"}`, campaignId === undefined ? [] : [campaignId])).rows[0].rows; }
  return result;
}
async function hydrated(page: Page) { await page.waitForFunction(() => [...document.querySelectorAll("button")].some(button => Object.keys(button).some(key => key.startsWith("__reactProps$")))); }
async function noRetiredLinks(page: Page) {
  for (const href of await page.locator("a[href]").evaluateAll(links => links.map(link => link.getAttribute("href")!))) assert.doesNotMatch(href, /\/(?:heavens|realms)\/tabletop(?:[/?#]|$)|\/realms\/characters\/[^/]+\/encounter(?:[/?#]|$)/, `${page.url()}: ${href}`);
}
async function screenshot(page: Page, target: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  // Hiding carets mutates SSR control styles and can race selective hydration.
  await page.screenshot({ path: target, fullPage: true, caret: "initial" });
}

export async function preparationJourney(h: RestorationHarness) {
  const { base, fixture: f, retained, worldId, pool, contexts, out } = h;
  const god = contexts.get("god")!;
  const mapTables = (await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND (tablename='world' OR tablename LIKE 'world_%' OR tablename LIKE 'atlas_%') AND tablename NOT IN ('world_editor_lease','world_access_audit') ORDER BY tablename")).rows.map(r => String(r.tablename));
  const legacyTables = (await pool.query("SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='campaign_id' AND table_name LIKE 'campaign_session%' ORDER BY table_name")).rows.map(r => String(r.table_name));
  const mapsBefore = await snapshot(pool, mapTables), legacyBefore = await snapshot(pool, legacyTables, retained.campaignId);
  const page = await god.newPage(); page.on("pageerror", error => h.errors.push(error.message));
  page.on("console", message => { if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) h.errors.push(message.text()); });
  try {
    for (const suffix of ["?tab=atlas&terrainMap=missing&townMapCreate=missing&interiorFloor=missing", "/atlas/old/town?editMap=missing", "?tab=maps&atlasState=missing&atlasVersion=missing"]) {
      await page.goto(`${base}/worlds/${worldId}${suffix}`);
      await page.getByRole("region", { name: "Atlas V2 mapmaker", exact: true }).waitFor();
      assert.equal(await page.getByRole("application", { name: /terrain|map canvas/i }).count(), 0);
      await page.getByRole("navigation", { name: "World workspace", exact: true }).getByRole("button", { name: "Overview", exact: true }).click();
      await page.getByRole("region", { name: "Atlas V2 mapmaker", exact: true }).waitFor({state:"hidden"});
      await page.getByRole("navigation", { name: "World workspace", exact: true }).waitFor();
    }
    for (const tail of ["terrain", "terrain/transfers", "terrain/hierarchy", "town-maps", "building-floors", "underground", "crafts", "assets", "templates", "atlas-history", "history?historicalAtlas=malformed-old-client"]) {
      const response = await god.request.post(`${base}/api/worlds/${worldId}/${tail}`, { headers: { Origin: base }, data: { action: "retired-client-operation" } });
      assert.equal(response.status(), 410, `${tail}: ${await response.text()}`);
    }
    for (const action of ["place-new", "place", "remove"]) assert.equal((await god.request.post(`${base}/api/worlds/${worldId}/towns`, { headers: { Origin: base }, data: { action } })).status(), 410);
    assert.equal((await god.request.get(`${base}/api/worlds/${worldId}`)).status(), 200);
    assert.equal((await god.request.get(`${base}/api/worlds/${worldId}/terrain`)).status(), 200);
    h.complete("current Atlas V2 entry, nested/native bookmarks, stale authoring/historical/Town-placement refusals and retained World readers");

    const prepare = `${base}/convergence/god/prepare?campaign=${f.campaignId}`;
    await page.goto(base+"/convergence");
    await page.getByRole("heading",{name:"Convergence",exact:true}).waitFor();
    await screenshot(page,path.join(out,"01-entry.png"));
    await page.getByRole("link",{name:/I'm Here as G.O.D./}).click();
    await page.locator('select[name="campaign"]').selectOption(String(f.campaignId));
    await page.waitForURL(url=>url.searchParams.get("campaign")===String(f.campaignId));
    await page.getByRole("link",{name:/Prepare/}).first().click();
    await page.waitForURL(prepare);
    await page.getByRole("heading", { name: "Prepare", exact: true }).waitFor(); await hydrated(page);
    await noRetiredLinks(page);
    await page.getByRole("button", { name: "New Session", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("Mapless restoration Session");
    await page.getByLabel("Private G.O.D. Notes", { exact: true }).fill("Private preparation witness — never sent to Players.");
    await page.getByRole("button", { name: "Create Planned Session", exact: true }).click();
    await page.waitForURL(url => Number(url.searchParams.get("session")) > 0 && Number(url.searchParams.get("session")) !== f.sessionId);
    const sessionId = Number(new URL(page.url()).searchParams.get("session"));
    assert.equal((await pool.query("SELECT status FROM campaign_session WHERE id=$1", [sessionId])).rows[0].status, "planned");
    await page.getByRole("button", { name: "Start Session", exact: true }).waitFor();
    assert.equal(await page.getByRole("button",{name:"Confirm start",exact:true}).count(),0);
    assert.equal((await pool.query("SELECT status FROM campaign_session WHERE id=$1",[sessionId])).rows[0].status,"planned");
    await page.getByRole("button",{name:"Session Record",exact:true}).click();
    const record = page.locator(".tabletop-form-grid").getByLabel("Title",{exact:true});
    await record.fill("Keep my draft");
    let warned = false;
    page.once("dialog",async dialog=>{warned=true;await dialog.dismiss();});
    await page.getByRole("link",{name:"Exit to website"}).click();
    assert.equal(warned,true);
    await page.getByRole("button",{name:"Notes",exact:true}).click();
    await page.getByRole("button",{name:"Session Record",exact:true}).click();
    assert.equal(await record.inputValue(),"Keep my draft");
    await page.getByText("Live",{exact:true}).waitFor();
    // Confirm a real missed update with a separate signed-in window. A prefetch
    // or merely receiving headers cannot satisfy this check.
    const second=await h.browser.newContext({storageState:await god.storageState()});
    const note="Offline recovery witness";
    const marker=page.locator("summary").filter({hasText:note});
    assert.equal(await marker.count(),0);
    try{
      const remote=await second.newPage();
      remote.on("pageerror",error=>h.errors.push(error.message));
      await remote.goto(prepare+"&session="+sessionId+"&workspace=notes");
      await hydrated(remote);
      await remote.getByText("Add private note or secret",{exact:true}).click();
      await remote.getByLabel("Note title",{exact:true}).fill(note);
      await remote.getByLabel("Private text",{exact:true}).fill("Only the other window can write this during the outage.");
      await page.context().setOffline(true);
      await page.getByText("Reconnecting",{exact:true}).waitFor();
      await remote.getByRole("button",{name:"Save private note",exact:true}).click();
      await remote.getByText(note,{exact:true}).waitFor();
      assert.equal(await marker.count(),0);
    }finally{
      await second.close();
    }
    const refreshed=page.waitForResponse(response=>response.ok() && response.request().method()==="GET" &&
      response.url().includes("/convergence/god/prepare?") && response.headers()["content-type"]?.includes("text/x-component"));
    await page.context().setOffline(false);
    await refreshed;
    await page.getByText("Live",{exact:true}).waitFor();
    await marker.waitFor({state:"attached"});
    console.log("Observed the missed note in the original editor after reconnect.");
    assert.equal(await record.inputValue(),"Keep my draft");
    await record.fill("Mapless restoration Session · revised");
    await page.getByText("Unsaved Session",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Save Session",exact:true}).click();
    await page.getByText(/Session [0-9]+ was saved/).waitFor();
    assert.equal((await pool.query("SELECT title FROM campaign_session WHERE id=$1",[sessionId])).rows[0].title,"Mapless restoration Session · revised");
    await page.locator(".tabletop-editor").getByRole("heading",{name:"Mapless restoration Session · revised",exact:true}).waitFor();
    await screenshot(page,path.join(out,"03-session.png"));
    await page.getByRole("button", { name: /^Players/ }).click();
    const characterNames = (await pool.query("SELECT id,name,is_npc FROM campaign_character WHERE id=ANY($1::int[]) ORDER BY id", [[f.heroId, f.defenderId, ...(h.peerCharacterId ? [h.peerCharacterId] : [])]])).rows;
    assert.equal(characterNames.find(character => character.id === f.defenderId)?.is_npc, true);
    for (const character of characterNames) {
      const choice = page.locator(".tabletop-available-section article").filter({ hasText: character.name });
      await choice.getByRole("button", { name: "Add", exact: true }).click();
      await page.locator(".tabletop-roster-card").filter({ hasText: character.name }).waitFor();
    }
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_roster WHERE session_id=$1", [sessionId])).rows[0].n), characterNames.length);
    h.complete("G.O.D. creates a planned Session, saves private metadata and references existing Characters/NPCs without activation");

    async function createScene(title: string, memberId: number) {
      await page.getByRole("button", { name: /^Scenes/ }).click();
      await page.getByRole("button", { name: "New Scene", exact: true }).click();
      const editor = page.locator(".tabletop-scene-editor").filter({ has: page.getByLabel("Location / Setting", { exact: true }) });
      await editor.getByLabel("Title", { exact: true }).fill(title);
      await editor.getByLabel("Location / Setting", { exact: true }).fill("Descriptive mapless location");
      await editor.getByLabel("Description", { exact: true }).fill("A public description for the active Scene.");
      await editor.getByLabel("Private G.O.D. Notes", { exact: true }).fill("Unrevealed Scene witness.");
      await editor.getByRole("button", { name: "Create Planned Scene", exact: true }).click();
      await page.waitForURL(url => Number(url.searchParams.get("scene")) > 0 && url.searchParams.get("scene") !== String(sceneIds.at(-1) ?? ""));
      const id = Number(new URL(page.url()).searchParams.get("scene"));
      const member = characterNames.find(c => c.id === memberId)!;
      await page.locator(".tabletop-scene-available article").filter({ hasText: member.name }).getByRole("button", { name: "Add to Scene", exact: true }).click();
      await page.locator(".tabletop-scene-member").filter({ hasText: member.name }).first().waitFor();
      return id;
    }
    const sceneIds: number[] = [];
    sceneIds.push(await createScene("Market arrival", f.heroId));
    sceneIds.push(await createScene("NPC conversation", f.defenderId));
    if (h.peerCharacterId) {
      await page.locator(".tabletop-scene-available article").filter({hasText:"Second Voyager"}).getByRole("button",{name:"Add to Scene",exact:true}).click();
      await page.locator(".tabletop-scene-member").filter({hasText:"Second Voyager"}).first().waitFor();
    }
    for (const id of sceneIds) assert.equal((await pool.query("SELECT status FROM campaign_session_scene WHERE id=$1", [id])).rows[0].status, "planned");
    h.complete("two mapless Scenes, descriptive locations, private notes and separate Character/NPC membership are prepared without activation");

    // Only the Campaign catalog is a prerequisite. All preparation, placement
    // and visibility changes go through the same website controls as an owner.
    const shopId = (await pool.query("INSERT INTO shop(campaign_id,name,category,description,storefront_state,balance_credits,character_purchase_mode) VALUES($1,'Restoration Market','Goods','Mapless fixture storefront.','open',100,'immediate') RETURNING id",[f.campaignId])).rows[0].id;
    const itemId = (await pool.query("INSERT INTO items(canonical_id,name,catalog_scope,record_type,family,category,description,credits,price_basis) VALUES('RESTORATION-CHART','Restoration Chart','inventory','misc','Supplies','Travel','A map-independent catalog item.',7,'Each') RETURNING id")).rows[0].id;
    await pool.query("INSERT INTO campaign_inventory_item(campaign_id,item_id,sort_order) VALUES($1,$2,90)",[f.campaignId,itemId]);
    await pool.query("INSERT INTO shop_offering(shop_id,campaign_id,item_id,fulfillment_kind,enabled,unlimited_stock,sort_order) VALUES($1,$2,$3,'inventory-transfer',true,true,0)",[shopId,f.campaignId,itemId]);
    const store=prepare+"&session="+sessionId+"&scene="+sceneIds[0];
    await page.goto(store+"&workspace=maps");await hydrated(page);
    await page.locator(".tabletop-location-option-list article").filter({hasText:"Restoration Market"}).getByRole("button",{name:"Prepare",exact:true}).click();
    await page.getByText("Restoration Market is prepared for independent placement.",{exact:true}).waitFor();
    await page.goto(store+"&workspace=shops");await hydrated(page);
    await page.getByRole("combobox",{name:"Campaign Shop"}).selectOption(String(shopId));
    await page.getByRole("button",{name:"Add Shop to Scene",exact:true}).click();
    const placed=page.locator("article").filter({hasText:"Restoration Market"}).filter({has:page.getByRole("button",{name:"Reveal",exact:true})});
    await placed.getByText("Hidden",{exact:true}).waitFor();
    await placed.getByRole("button",{name:"Reveal",exact:true}).click();
    await page.getByText("Restoration Market is revealed.",{exact:true}).waitFor();
    assert.equal((await pool.query("SELECT * FROM campaign_session_scene_shop_visit WHERE session_id=$1",[sessionId])).rowCount,0);
    assert.equal((await pool.query("SELECT balance_credits FROM shop WHERE id=$1",[shopId])).rows[0].balance_credits,100);
    h.complete("Session Shop preparation, hidden placement and deliberate reveal through the UI, no visit or financial change");

    async function createEncounter(sceneId: number, title: string, kind: "social" | "combat", memberId: number) {
      await page.goto(`${prepare}&session=${sessionId}&scene=${sceneId}&workspace=encounters`);
      const library = page.getByRole("region", { name: "Encounter library", exact: true });
      await library.getByText("Prepare an Encounter", { exact: true }).click();
      const form = page.getByRole("form", { name: "New Encounter", exact: true });
      await form.getByLabel("New Encounter title", { exact: true }).fill(title);
      await form.getByRole("combobox").selectOption(kind);
      await form.getByLabel("New Encounter description", { exact: true }).fill("Prepared encounter description.");
      await form.getByLabel("New Encounter private notes", { exact: true }).fill("Prepared encounter private witness.");
      await form.getByRole("button", { name: "Create Planned Encounter", exact: true }).click();
      await page.waitForURL(url => Number(url.searchParams.get("encounter")) > 0);
      const id = Number(new URL(page.url()).searchParams.get("encounter"));
      await library.getByRole("combobox", { name: /^Scene member/ }).selectOption(String(memberId));
      await library.getByRole("button", { name: "Add to Encounter", exact: true }).click();
      const member = characterNames.find(c => c.id === memberId)!;
      await library.getByRole("article", { name: `Encounter participant: ${member.name}`, exact: true }).waitFor();
      return id;
    }
    const socialId = await createEncounter(sceneIds[0], "Market conversation", "social", f.heroId);
    const combatId = await createEncounter(sceneIds[1], "Prepared future combat", "combat", f.defenderId);
    await page.getByRole("heading", { name: "Combat — Coming Soon", exact: true }).waitFor();
    await page.getByText("Add Creatures", { exact: true }).click();
    await page.getByRole("combobox", { name: /^Creature/ }).selectOption(String(f.templateId));
    await page.getByLabel("Quantity", { exact: true }).fill("2");
    const spawnRequest = h.stage === "F" ? page.waitForRequest(request => !!request.headers()["next-action"] && !!request.postData()?.includes('"quantity":2')) : null;
    await page.getByRole("button", { name: "Add Creatures to Encounter", exact: true }).click();
    await page.getByText("2 Fixture Goblin added to this Encounter.", { exact: true }).waitFor();
    if (spawnRequest) {
      const request = await spawnRequest;
      const before = (await pool.query("SELECT to_jsonb(p) record FROM campaign_session_encounter_participant p WHERE encounter_id=$1 ORDER BY participant_id",[combatId])).rows;
      const replay = await god.request.post(request.url(),{headers:{Origin:base,"Next-Action":request.headers()["next-action"],"Content-Type":request.headers()["content-type"]},data:request.postData()!});
      assert.equal(replay.status(),200);assert.doesNotMatch(await replay.text(),/^\w+:E\{/m);
      assert.deepEqual((await pool.query("SELECT to_jsonb(p) record FROM campaign_session_encounter_participant p WHERE encounter_id=$1 ORDER BY participant_id",[combatId])).rows,before);
      h.complete("actual Creature-add request replays its durable identity without duplicate participants, snapshots or Initiative");
    }
    const creatures = (await pool.query("SELECT participant_id,character_id,local_state_json FROM campaign_session_encounter_participant WHERE encounter_id=$1 AND participant_kind='creature' ORDER BY participant_id", [combatId])).rows;
    assert.equal(creatures.length, 2);
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_encounter_initiative WHERE encounter_id=ANY($1::int[])", [[socialId, combatId]])).rows[0].n), 0);
    assert.deepEqual((await pool.query("SELECT encounter_type,status FROM campaign_session_encounter WHERE id=ANY($1::int[]) ORDER BY id", [[socialId, combatId]])).rows.map(r => [r.encounter_type, r.status]), [["social", "planned"], ["combat", "planned"]]);
    await page.reload();
    await page.getByLabel("Private G.O.D. encounter notes", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Private G.O.D. encounter notes", { exact: true }).inputValue(), "Prepared encounter private witness.");
    await noRetiredLinks(page);
    await screenshot(page, path.join(out, "prepare-encounter-desktop.png"));
    h.complete("social and combat preparation, existing NPC/Character references and Creature catalog quantity persist without Initiative");

    await page.goto(prepare+"&session="+f.sessionId); await hydrated(page);
    await page.getByRole("combobox",{name:"Session",exact:true}).selectOption(String(sessionId));
    await page.waitForURL(url=>Number(url.searchParams.get("session"))===sessionId);
    await page.getByRole("heading",{name:"Session overview"}).waitFor();
    await page.locator(".ct-preview").filter({hasText:"Private preparation witness — never sent to Players."}).waitFor();
    await screenshot(page,path.join(out,"02-overview.png"));
    for (const [actor, campaign] of [["outsider", f.campaignId], ["all", f.campaignId], ["god", retained.campaignId]] as const) {
      const response = await contexts.get(actor)!.request.get(`${base}/convergence/god/prepare?campaign=${campaign}`);
      assert.equal(response.status(), 404, `${actor}: ${response.status()}`);
      assert.ok(!(await response.text()).includes("Private preparation witness"));
    }
    for (const query of [`session=${retained.sessionId}`, `session=${sessionId}&scene=${retained.sceneId}`, `session=${sessionId}&scene=${sceneIds[0]}&encounter=${retained.encounterId}`]) assert.equal((await god.request.get(`${prepare}&${query}`)).status(), 404, query);
    for (const actor of ["admin", "player", "roleless", "admin-player"]) {
      const restricted = await contexts.get(actor)!.newPage();
      await restricted.goto(prepare); await restricted.getByRole("heading", { name: "G.O.D. access is not assigned", exact: true }).waitFor();
      assert.equal(await restricted.getByRole("button", { name: "New Session", exact: true }).count(), 0); await restricted.close();
    }
    const anonymous = await contexts.get("anonymous")!.newPage(); await anonymous.goto(prepare); await anonymous.waitForURL(url => url.pathname === "/login"); await anonymous.close();
    h.complete("roleless/Player/Admin-only/anonymous states, owner-only G.O.D. Campaigns and forged parent identities fail closed");
    assert.deepEqual(await snapshot(pool, mapTables), mapsBefore);
    assert.deepEqual(await snapshot(pool, legacyTables, retained.campaignId), legacyBefore);
    await writeFile(path.join(out, "preparation.json"), JSON.stringify({ sessionId, sceneIds, socialId, combatId, mapTables: mapTables.length, mapSha256: createHash("sha256").update(JSON.stringify(mapsBefore)).digest("hex"), legacySha256: createHash("sha256").update(JSON.stringify(legacyBefore)).digest("hex"), retainedCombatTables: legacyTables.length, retainedCombatRowsExact: true, mapRowsExact: true, creatures: creatures.map(r => ({ participantId: r.participant_id, runtimeParticipantKey: r.character_id })) }, null, 2));
    h.complete("all retained fixture map/association rows and active legacy combat hierarchy remain exact");
  } catch (error) {
    await screenshot(page, path.join(out, "failure.png")).catch(() => {});
    await writeFile(path.join(out, "failure.txt"), `${page.url()}\n${await page.locator("body").innerText().catch(() => "")}`);
    throw error;
  } finally { await page.close(); }
}


export async function activeJourney(h: RestorationHarness, resumeAfterChecks: boolean | "commerce" = false) {
  const {base, out, pool, fixture: f, contexts} = h;
  const saved = JSON.parse(await readFile(path.join(out, "preparation.json"), "utf8"));
  const {sessionId, sceneIds, socialId} = saved;
  const active = `${base}/convergence/god/run-active?campaign=${f.campaignId}&session=${sessionId}&scene=${sceneIds[0]}`;
  const play = `${base}/convergence/play?campaign=${f.campaignId}&character=${f.heroId}`;
  const god = await contexts.get("god")!.newPage(), player = await contexts.get("player")!.newPage();
  for (const page of [god,player]) {
    page.on("pageerror", error => h.errors.push(error.message));
    page.on("console", message => { if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) h.errors.push(message.text()); });
  }
  async function dialogTransition(button: string) {
    await god.getByRole("button", {name: button, exact: true}).click();
    const dialog = god.getByRole("dialog"); await dialog.waitFor();
    await dialog.getByRole("button", {name: button, exact: true}).click();
    await dialog.waitFor({state:"hidden"});
  }
  const persistent = (await pool.query("SELECT total_damage FROM campaign_character_active_health WHERE character_id=$1", [f.heroId])).rows;
  const profile = (await pool.query("SELECT experience,fame,quintessence,credits_remaining FROM campaign_character_profile WHERE character_id=$1", [f.heroId])).rows[0];
  try {
    if (!resumeAfterChecks) {
    await player.goto(play); await player.getByRole("heading", {name:"Rowan",exact:true}).waitFor(); await hydrated(player);
    await screenshot(player,path.join(out,"10-waiting.png"));
    assert.match(await player.locator("main").innerText(), /Waiting for an active Session/);
    assert.equal((await pool.query("SELECT status FROM campaign_session WHERE id=$1",[sessionId])).rows[0].status,"planned");
    assert.doesNotMatch(await player.content(),/Private preparation witness|Unrevealed Scene witness|Prepared encounter private witness/);
    if(h.stage==="F"&&process.env.SERRIAN_TABLETOP_PASS_EIGHT==="1"){
      await god.goto(active.replace("/run-active","/prepare")+"&workspace=maps");
      await hydrated(god);
      const prep=god.locator(".tt-hazards");
      await prep.locator("summary").first().click();
      await prep.getByText("Add a hazard",{exact:true}).click();
      await prep.getByLabel("Private source").fill("Wind from the pier");
      await prep.getByRole("combobox",{name:"Type",exact:true}).selectOption("Weather");
      await prep.getByLabel("Name after discovery").fill("Gust");
      await prep.getByLabel("What examination reveals").fill("A squall is coming");
      await prep.getByLabel("Rule or ruling").fill("Discuss shelter with the table");
      await prep.getByRole("button",{name:"Prepare hazard"}).click();
      await prep.locator("summary",{hasText:"Wind from the pier"}).waitFor();
      await screenshot(god,path.join(out,"10-prepared-weather.png"));
      h.complete("Mapless weather prepared privately on a planned Scene via Prepare Maps");
    }
    await god.goto(`${active}&workspace=scenes`); await god.getByRole("heading", {name:"Run Active",exact:true}).waitFor(); await hydrated(god);
    await dialogTransition("Start Session");
    await dialogTransition("Start Scene");
    if(h.stage==="F"&&process.env.SERRIAN_TABLETOP_PASS_EIGHT==="1"){
      const {executeCommand}=await import("../src/features/tabletop-session/service");
      const scope={campaign:f.campaignId,session:sessionId,scene:sceneIds[0],playRevision:0};
      const api=base+"/api/tabletop/atlas?campaign="+scope.campaign+"&session="+scope.session+"&scene="+scope.scene;
      const read=async()=> (await player.request.get(api+"&player="+f.heroId)).json();
      const before=await read();
      assert.equal(before.kind,"mapless");
      assert.doesNotMatch(JSON.stringify(before),/Wind from the pier|Gust|squall/);
      const source=(await (await god.request.get(api)).json()).activity.hazards.find((v:{name:string})=>v.name==="Wind from the pier");
      const trigger={...scope,request:crypto.randomUUID(),action:{kind:"hazard",order:{op:"manage",id:source.id,version:source.version,
        decision:"Trigger",reason:"The squall reaches the pier"}}};
      await assert.rejects(executeCommand(f.playerId,{...trigger,player:f.heroId}));
      await executeCommand(f.godId,trigger);
      await executeCommand(f.godId,trigger);
      const shown=await read();
      assert.equal(shown.activity.risks[0].name,"Gust");
      assert.doesNotMatch(JSON.stringify(shown),/Wind from the pier|squall/);
      assert.equal((await (await god.request.get(api)).json()).activity.hazards[0].hits,1);
      h.complete("Private mapless preparation through activation, manual trigger, exact replay and limited disclosure");
    }
    await god.goto(`${active}&workspace=encounters&encounter=${socialId}`);
    god.once("dialog", d=>d.accept());
    await god.getByRole("button",{name:"Start Noncombat Encounter",exact:true}).click();
    await god.getByRole("button",{name:"Complete Noncombat Encounter",exact:true}).waitFor();
    await player.goto(`${play}&tab=table`);
    await player.locator('[data-tool="table"]').getByRole("heading",{name:"Market arrival",exact:true}).waitFor();
    assert.match(await player.locator("main").innerText(), /A public description/);
    assert.doesNotMatch(await player.content(),/Private preparation witness|Unrevealed Scene witness|Prepared encounter private witness/);
    await noRetiredLinks(god); await noRetiredLinks(player);
    h.complete("explicit Session, Scene and social Encounter activation; assigned Player enters real noncombat state without private notes or automatic combat");

    await god.goto(`${active}&workspace=checks`);
    const compose = god.locator(".called-check-compose--check");
    await compose.getByLabel("Purpose",{exact:true}).fill("Restoration private perception");
    await compose.getByRole("combobox",{name:/^Visibility/}).selectOption("private");
    await compose.locator("fieldset label").filter({hasText:"Rowan"}).locator("input").check();
    await compose.getByRole("button",{name:"Issue Called Check",exact:true}).click();
    await god.getByText("Called Check issued with frozen per-recipient mechanics.",{exact:true}).waitFor();
    await player.goto(`${play}&tab=rolls`);
    const request = player.locator("article").filter({has:player.getByRole("heading",{name:"Restoration private perception",exact:true})});
    await request.waitFor({timeout:30000});
    await request.getByLabel("Percentile result",{exact:true}).fill("25");
    await request.getByRole("button",{name:"Record Physical Result",exact:true}).click();
    await player.getByText("Your Called Check Roll was recorded.",{exact:true}).waitFor();
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_roll WHERE session_id=$1 AND result_total=25",[sessionId])).rows[0].n),1);
    await compose.getByLabel("Purpose",{exact:true}).fill("UNREVEALED SECRET RESTORATION CHECK");
    await compose.getByRole("combobox",{name:/^Visibility/}).selectOption("god-only");
    await compose.getByRole("button",{name:"Issue Called Check",exact:true}).click();
    const secret = god.locator(".called-check-batch").filter({hasText:"UNREVEALED SECRET RESTORATION CHECK"});
    await secret.getByLabel("Percentile result",{exact:true}).fill("30");
    await secret.getByRole("button",{name:"Record Physical Result",exact:true}).click();
    await secret.getByText("RESOLVED",{exact:true}).waitFor();
    await player.reload(); assert.doesNotMatch(await player.content(),/UNREVEALED SECRET RESTORATION CHECK/);
    h.complete("live private Called Check delivery, original physical percentile mechanics, immutable ledger and secret G.O.D. result isolation");

    }
    if (h.peerCharacterId && !resumeAfterChecks) await (await import("./tabletop-workspace-journey")).tableJourney(h,god,player,active,play,sessionId);
    // Additional disposable catalog/location fixtures; the live UI performs the visit and commerce.
    const shopId = (await pool.query("SELECT id FROM shop WHERE campaign_id=$1 AND name='Restoration Market'",[f.campaignId])).rows[0]?.id;
    const itemId = (await pool.query("SELECT id FROM items WHERE canonical_id='RESTORATION-CHART'")).rows[0]?.id;
    if (resumeAfterChecks !== "commerce") {
    assert.ok(shopId && itemId);
    await god.goto(`${active}&workspace=shops`);
    if (!(await pool.query("SELECT id FROM campaign_session_scene_shop_visit WHERE session_id=$1 AND status='active'",[sessionId])).rows.length) {
    await god.locator(".tabletop-shop-entry-list article").filter({hasText:"Restoration Market"}).getByRole("button",{name:"Enter Shop",exact:true}).click();
    const entry = god.getByRole("dialog",{name:"Enter Restoration Market",exact:true});
    await entry.getByText("Rowan",{exact:true}).click();
    await entry.getByRole("button",{name:"Confirm Entry",exact:true}).click();
    await entry.waitFor({state:"hidden"});
    }
    await player.goto(`${play}&tab=shop`); await player.getByRole("heading",{name:"Restoration Market",exact:true}).waitFor();
    await player.getByRole("button",{name:"Buy",exact:true}).click();
    const buy = player.getByRole("dialog").filter({hasText:"Buy from Restoration Market"});
    await buy.getByLabel(/Restoration Chart/).fill("1");
    await buy.getByRole("button",{name:"Complete Purchase",exact:true}).click();
    await buy.waitFor({state:"hidden"});
    await player.getByText(/Receipt #.*purchase/).waitFor();
    assert.equal(Number((await pool.query("SELECT quantity FROM campaign_character_item WHERE character_id=$1 AND item_id=$2",[f.heroId,itemId])).rows[0].quantity),1);
    assert.equal(Number((await pool.query("SELECT credits_remaining FROM campaign_character_profile WHERE character_id=$1",[f.heroId])).rows[0].credits_remaining),Number(profile.credits_remaining)-7);
    h.complete("existing revealed mapless Shop visit, original immediate purchase policy, receipt, inventory and exact currency accounting");

    }
    const communication = `${base}/convergence/communication?campaign=${f.campaignId}&room=campaign-${f.campaignId}-general`;
    const godChat = await contexts.get("god")!.newPage(), playerChat = await contexts.get("player")!.newPage();
    try {
      await godChat.goto(communication); await playerChat.goto(communication);
      await godChat.getByRole("textbox",{name:/^Message/}).fill("Restoration Campaign message from GOD");
      await godChat.getByRole("button",{name:"Send",exact:true}).click();
      await playerChat.getByText("Restoration Campaign message from GOD",{exact:true}).waitFor({timeout:30000});
      await playerChat.getByRole("textbox",{name:/^Message/}).fill("Restoration Player reply");
      await playerChat.getByRole("button",{name:"Send",exact:true}).click();
      await godChat.getByText("Restoration Player reply",{exact:true}).waitFor({timeout:30000});
    } finally { await godChat.close(); await playerChat.close(); }
    h.complete("two authenticated actors exchange Campaign messages through the unchanged Convergence communication service");
    if (h.stage === "F") await (await import("./atlas-convergence-integration-journey")).activeIntegrationJourney(h,{god,player,sessionId,sceneIds,shopId,itemId,active,play});

    await god.goto(`${active}&workspace=encounters&encounter=${socialId}`);
    god.once("dialog",d=>d.accept()); await god.getByRole("button",{name:"Complete Noncombat Encounter",exact:true}).click();
    await god.getByText("Noncombat Encounter completed.",{exact:true}).waitFor();
    await god.goto(`${active}&workspace=scenes`);
    await dialogTransition("Complete Scene");
    // The second prepared Scene and combat remain unused preparation, as allowed by original closeout rules.
    await god.goto(`${active}&workspace=closeout`);
    await god.getByRole("button",{name:"Finalize Session",exact:true}).click();
    const finalize = god.getByRole("dialog");
    await finalize.getByLabel("Rowan XP",{exact:true}).fill("5");
    await finalize.getByLabel("Award note",{exact:true}).fill("Existing manual Session award; no combat formula.");
    await finalize.getByRole("button",{name:"Finalize Session",exact:true}).click(); await finalize.waitFor({state:"hidden"});
    await god.getByText("Session finalized. Awards recorded; existing history preserved.",{exact:true}).waitFor();
    assert.equal((await pool.query("SELECT status FROM campaign_session WHERE id=$1",[sessionId])).rows[0].status,"completed");
    assert.equal(Number((await pool.query("SELECT experience FROM campaign_character_profile WHERE character_id=$1",[f.heroId])).rows[0].experience),Number(profile.experience)+5);
    assert.deepEqual((await pool.query("SELECT total_damage FROM campaign_character_active_health WHERE character_id=$1",[f.heroId])).rows,persistent);
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_encounter_initiative WHERE encounter_id=ANY($1::int[])",[[socialId,saved.combatId]])).rows[0].n),0);
    await player.goto(`${play}&tab=history`);
    await player.getByText("Existing manual Session award; no combat formula.",{exact:true}).waitFor();
    await screenshot(god,path.join(out,"active-session-finalized.png")); await screenshot(player,path.join(out,"player-history.png"));
    await noRetiredLinks(god); await noRetiredLinks(player);
    h.complete("explicit noncombat Encounter/Scene closeout and Session finalization; exact manual XP, persistent health and unused combat preparation/history retained");
    if (h.peerCharacterId && !resumeAfterChecks) await (await import("./tabletop-workspace-journey")).themeJourney(h,sessionId);
    await writeFile(path.join(out,"active.json"),JSON.stringify({sessionId,sceneIds,socialId,shopId,itemId,completed:true},null,2));
  } catch(error) {
    await screenshot(god,path.join(out,"active-failure-god.png")).catch(()=>{}); await screenshot(player,path.join(out,"active-failure-player.png")).catch(()=>{});
    await writeFile(path.join(out,"active-failure.json"),JSON.stringify({error:String(error),god:god.url(),player:player.url(),godText:await god.locator("body").innerText().catch(()=>""),playerText:await player.locator("body").innerText().catch(()=>"")},null,2));
    throw error;
  } finally { await god.close(); await player.close(); }
}
