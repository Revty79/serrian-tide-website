import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type pg from "pg";
import type { Browser, BrowserContext, Page } from "playwright-core";

type Fixture = Awaited<ReturnType<typeof import("./fixtures/combat-screens-browser-fixture").screenFixture>>;
export type RestorationHarness = {
  stage: string; production: boolean; base: string; out: string; checkout: string; dist: string;
  pool: pg.Pool; browser: Browser; contexts: Map<string, BrowserContext>; fixture: Fixture; retained: Fixture;
  worldId: string; errors: string[]; complete: (name: string) => void;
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
      await page.getByRole("region", { name: "Atlas Coming Soon", exact: true }).waitFor();
      assert.equal(await page.getByRole("application", { name: /terrain|map canvas/i }).count(), 0);
      await page.getByRole("link", { name: "Back to World", exact: true }).first().click();
      await page.getByRole("navigation", { name: "World workspace", exact: true }).waitFor();
    }
    for (const tail of ["terrain", "terrain/transfers", "terrain/hierarchy", "town-maps", "building-floors", "underground", "crafts", "assets", "templates", "atlas-history", "history?historicalAtlas=malformed-old-client"]) {
      const response = await god.request.post(`${base}/api/worlds/${worldId}/${tail}`, { headers: { Origin: base }, data: { action: "retired-client-operation" } });
      assert.equal(response.status(), 410, `${tail}: ${await response.text()}`);
    }
    for (const action of ["place-new", "place", "remove"]) assert.equal((await god.request.post(`${base}/api/worlds/${worldId}/towns`, { headers: { Origin: base }, data: { action } })).status(), 410);
    assert.equal((await god.request.get(`${base}/api/worlds/${worldId}`)).status(), 200);
    assert.equal((await god.request.get(`${base}/api/worlds/${worldId}/terrain`)).status(), 200);
    h.complete("real Atlas placeholders, nested/native bookmarks, stale authoring/historical/Town-placement refusals and retained World readers");

    const prepare = `${base}/convergence/god/prepare?campaign=${f.campaignId}`;
    await page.goto(prepare); await page.getByRole("heading", { name: "Prepare", exact: true }).waitFor(); await hydrated(page);
    await noRetiredLinks(page);
    await page.getByRole("button", { name: "New Session", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("Mapless restoration Session");
    await page.getByLabel("Private G.O.D. Notes", { exact: true }).fill("Private preparation witness — never sent to Players.");
    await page.getByRole("button", { name: "Create Planned Session", exact: true }).click();
    await page.waitForURL(url => Number(url.searchParams.get("session")) > 0 && Number(url.searchParams.get("session")) !== f.sessionId);
    const sessionId = Number(new URL(page.url()).searchParams.get("session"));
    assert.equal((await pool.query("SELECT status FROM campaign_session WHERE id=$1", [sessionId])).rows[0].status, "planned");
    assert.equal(await page.getByRole("button", { name: "Start Session", exact: true }).count(), 0);
    await page.getByRole("button", { name: /^Roster & Prep/ }).click();
    const characterNames = (await pool.query("SELECT id,name,is_npc FROM campaign_character WHERE id=ANY($1::int[]) ORDER BY id", [[f.heroId, f.defenderId]])).rows;
    assert.equal(characterNames.find(character => character.id === f.defenderId)?.is_npc, true);
    for (const character of characterNames) {
      const choice = page.locator(".tabletop-available-section article").filter({ hasText: character.name });
      await choice.getByRole("button", { name: "Add", exact: true }).click();
      await page.locator(".tabletop-roster-card").filter({ hasText: character.name }).waitFor();
    }
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_roster WHERE session_id=$1", [sessionId])).rows[0].n), 2);
    h.complete("G.O.D. creates a planned Session, saves private metadata and references existing Characters/NPCs without activation");

    async function createScene(title: string, memberId: number) {
      await page.getByRole("button", { name: /^Scenes / }).click();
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
    for (const id of sceneIds) assert.equal((await pool.query("SELECT status FROM campaign_session_scene WHERE id=$1", [id])).rows[0].status, "planned");
    h.complete("two mapless Scenes, descriptive locations, private notes and separate Character/NPC membership are prepared without activation");

    async function createEncounter(sceneId: number, title: string, kind: "social" | "combat", memberId: number) {
      await page.goto(`${prepare}&session=${sessionId}&scene=${sceneId}&workspace=scenes`);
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
    await page.getByRole("button", { name: "Add Creatures to Encounter", exact: true }).click();
    await page.getByText("2 Fixture Goblin added to this Encounter.", { exact: true }).waitFor();
    const creatures = (await pool.query("SELECT participant_id,character_id,local_state_json FROM campaign_session_encounter_participant WHERE encounter_id=$1 AND participant_kind='creature' ORDER BY participant_id", [combatId])).rows;
    assert.equal(creatures.length, 2);
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_encounter_initiative WHERE encounter_id=ANY($1::int[])", [[socialId, combatId]])).rows[0].n), 0);
    assert.deepEqual((await pool.query("SELECT encounter_type,status FROM campaign_session_encounter WHERE id=ANY($1::int[]) ORDER BY id", [[socialId, combatId]])).rows.map(r => [r.encounter_type, r.status]), [["social", "planned"], ["combat", "planned"]]);
    await page.reload();
    await page.getByLabel("Private G.O.D. encounter notes", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Private G.O.D. encounter notes", { exact: true }).inputValue(), "Prepared encounter private witness.");
    await noRetiredLinks(page);
    await screenshot(page, path.join(out, "prepare-encounter-desktop.png"));
    h.complete("social and combat preparation, existing NPC/Character references, Creature catalog quantity and retry identity persist without Initiative");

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
    await writeFile(path.join(out, "preparation.json"), JSON.stringify({ sessionId, sceneIds, socialId, combatId, mapTables: mapTables.length, mapSha256: createHash("sha256").update(JSON.stringify(mapsBefore)).digest("hex"), retainedCombatTables: legacyTables.length, retainedCombatRowsExact: true, mapRowsExact: true, creatures: creatures.map(r => ({ participantId: r.participant_id, runtimeParticipantKey: r.character_id })) }, null, 2));
    h.complete("all retained fixture map/association rows and active legacy combat hierarchy remain exact");
  } catch (error) {
    await screenshot(page, path.join(out, "failure.png")).catch(() => {});
    await writeFile(path.join(out, "failure.txt"), `${page.url()}\n${await page.locator("body").innerText().catch(() => "")}`);
    throw error;
  } finally { await page.close(); }
}
