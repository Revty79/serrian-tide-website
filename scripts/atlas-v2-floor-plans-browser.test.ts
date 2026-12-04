import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import type { Page } from "playwright-core";
import sharp from "sharp";
import { emptyMap, type MapDocument } from "../src/features/map-rendering/map-document";
import { floorPlanPointer } from "../src/features/map-rendering/map-construction";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";

const evidence = "artifacts/atlas-v2-major-pass-4";
const actor = "floor-plan-owner";
const username = "floorplanfixture";
const password = "Owned-Floor-Plan-Browser-Only!";

async function ready(page: Page) {
  await page.waitForFunction(() => document.querySelector('[aria-label^="Map canvas:"]')?.getAttribute("aria-busy") === "false");
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function clickCell(page: Page, x: number, y: number) {
  const canvas = page.getByRole("region", { name: /^Map canvas:/ }).locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  await ready(page);
  const position = await canvas.evaluate((element, point) => {
    const bounds = element.getBoundingClientRect();
    const camera = JSON.parse(element.closest("[data-map-camera]")!.getAttribute("data-map-camera")!) as { x: number; y: number; zoom: number };
    return { x: bounds.width / 2 + (point.x + .5 - camera.x) * 64 * camera.zoom, y: bounds.height / 2 + (point.y + .5 - camera.y) * 64 * camera.zoom };
  }, { x, y });
  await canvas.click({ position });
  await ready(page);
}

async function chooseTile(page: Page, name: string) {
  await page.getByLabel("Find tiles", { exact: true }).fill(name);
  await page.getByRole("button", { name, exact: true }).click();
}

async function createMap(page: Page, name: string, family: string, background?: string) {
  await page.getByText("Create a map", { exact: true }).click();
  await page.getByLabel("New map name", { exact: true }).fill(name);
  await page.getByLabel("Map family", { exact: true }).selectOption(family);
  await page.getByLabel("Width in cells", { exact: true }).fill("64");
  await page.getByLabel("Height in cells", { exact: true }).fill("48");
  if (background) await page.getByLabel("Starting terrain", { exact: true }).selectOption(background);
  await page.getByRole("button", { name: "Create map", exact: true }).click();
  await page.getByRole("region", { name: `Map canvas: ${name}`, exact: true }).waitFor();
  await page.locator("strong[role=status]").filter({ hasText: /^Saved.*revision 1$/ }).waitFor();
  await ready(page);
  return page.getByLabel("Open map", { exact: true }).inputValue();
}

async function saveMap(page: Page, revision = 2) {
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.locator("strong[role=status]").filter({ hasText: new RegExp(`^Saved.*revision ${revision}$`) }).waitFor();
  await ready(page);
}

async function overviewTerrainColors(page: Page) {
  const canvasImage = await page.getByRole("region", { name: "Map canvas: Lake and woodland", exact: true }).locator("canvas").screenshot();
  const { data } = await sharp(canvasImage).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const colors = new Map([[0x778954, 0], [0x5e99a3, 0], [0x284a68, 0]]);
  for (let i = 0; i < data.length; i += 4) {
    const color = data[i] * 65536 + data[i + 1] * 256 + data[i + 2];
    if (colors.has(color)) colors.set(color, colors.get(color)! + 1);
  }
  return colors;
}

async function main() {
  await mkdir(evidence, { recursive: true });
  const results: string[] = [];
  await withAtlasV2Database(async fixture => {
    const { pool } = fixture;
    await pool.query('insert into "user"(id,name,email,username,display_username,email_verified) values($1,$1,$2,$3,$3,true)', [actor, "floor-plan@example.invalid", username]);
    await pool.query("insert into user_role(user_id,role) values($1,'god'),($1,'player')", [actor]);
    await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values('floor-plan-password','local:credential',$1,'credential',$1,$2,now())", [actor, await hashPassword(password)]);
    const maps = await import("../src/features/worlds/pixel-map-service");
    const { createWorld } = await import("../src/features/worlds/world-service");
    const worldId = await createWorld(actor, { name: "Owned detailed environment qualification" });
    const mapId = randomUUID(), layer = randomUUID();
    const seedDocument = emptyMap(layer, "interior", 64, 48);
    const create = { action: "create", requestId: randomUUID(), mapId, name: "Preserved existing interior", description: "", geographyId: null, protected: false, document: seedDocument, bodies: {} };
    await maps.changePixelMap(actor, worldId, create);
    const room = floorPlanPointer({ document: seedDocument, bodies: {} }, "room", layer, { x: 3, y: 4 }, { x: 12, y: 11 }, { artwork: "starter", frame: 15 }, 1).draft.document;
    room.geography![0].floorPlan!.refereeNotes = "Private referee room witness";
    const save = { ...create, action: "save", requestId: randomUUID(), revision: 1, document: room };
    const ledger = (await pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;
    const history = (await pool.query("select * from world_pixel_map_version where map_id=$1", [mapId])).rows;
    assert.equal(ledger.length, 180);
    assert.equal((await maps.listPixelMaps(actor, worldId)).floorPlans, false);
    await assert.rejects(maps.changePixelMap(actor, worldId, save), /Floor plans require/);
    await fixture.migrateCurrent();
    const migrated = (await pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;
    assert.equal(migrated.length, 182);
    assert.deepEqual(migrated.slice(0, 180), ledger);
    assert.deepEqual((await pool.query("select * from world_pixel_map_version where map_id=$1", [mapId])).rows, history);
    const invalid = structuredClone(room);
    invalid.geography![0].floorPlan!.role = "wall";
    await assert.rejects(pool.query("update world_pixel_map set document=$2,revision=2 where id=$1", [mapId, invalid]), /Invalid floor plan geometry/);
    const saved = await maps.changePixelMap(actor, worldId, save);
    assert.deepEqual(await maps.changePixelMap(actor, worldId, save), saved);
    assert.deepEqual((await maps.getPixelMap(actor, worldId, mapId)).document, room);
    assert.equal((await maps.getPixelMap(actor, worldId, mapId, undefined, true)).document.geography![0].floorPlan!.refereeNotes, undefined);
    await assert.rejects(maps.getPixelMap(actor, worldId, mapId, 2, true), /map is unavailable/);
    await pool.query("delete from user_role where user_id=$1 and role='god'", [actor]);
    const collaboratorView = (await maps.getPixelMap(actor, worldId, mapId)).document;
    assert.equal(collaboratorView.geography![0].floorPlan!.refereeNotes, undefined);
    await assert.rejects(maps.changePixelMap(actor, worldId, { ...save, requestId: randomUUID(), revision: 2 }), /G.O.D. permission/);
    collaboratorView.geography![0].name = "Shared room label";
    await maps.changePixelMap(actor, worldId, { ...save, requestId: randomUUID(), revision: 2, document: collaboratorView });
    await pool.query("insert into user_role(user_id,role) values($1,'god')", [actor]);
    assert.equal((await maps.getPixelMap(actor, worldId, mapId)).document.geography![0].floorPlan!.refereeNotes, "Private referee room witness");
    assert.deepEqual((await maps.getPixelMap(actor, worldId, mapId, 2)).document, room);
    results.push("Additive 180-to-182 migration preserves existing history and refuses invalid floor geometry. Ordinary and non-G.O.D. reads exclude notes, while a permitted public-name edit preserves the protected notes and prior revision.");

    await withAtlasV2Browser(fixture.root, fixture.databaseUrl, async (browser, base) => {
      const context = await browser.newContext({ viewport: { width: 1680, height: 1050 } });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => { if (/two children with the same key/i.test(message.text())) errors.push(message.text()); });
      try {
        const login = await context.request.post(`${base}/api/auth/sign-in/username`, { headers: { Origin: base }, data: { username, password } });
        assert.equal(login.status(), 200);
        await page.goto(`${base}/worlds/${worldId}?tab=atlas`);
        await page.getByText("You are editing", { exact: true }).waitFor();
        const overviewId = await createMap(page, "Lake and woodland", "world", "0");
        await page.getByRole("button", { name: "Full Screen", exact: true }).click();
        await ready(page);
        assert.equal(await page.getByLabel("Grid", { exact: true }).isChecked(), false);
        await page.getByRole("button", { name: "Add layer", exact: true }).click();
        const activeLayer = page.getByLabel("Active layer", { exact: true });
        assert.equal(await activeLayer.locator("option:checked").innerText(), "Layer 2");
        await page.getByText("Rename or manage layer", { exact: true }).click();
        await page.getByLabel("Layer name", { exact: true }).fill("Lakes and woodland");
        await page.getByRole("button", { name: "Rename layer", exact: true }).click();
        await page.getByRole("button", { name: "Hide layer", exact: true }).click();
        await page.getByText("Show this layer to draw on it.", { exact: true }).waitFor();
        await page.getByRole("button", { name: "Show layer", exact: true }).click();
        await chooseTile(page, "Shallow water");
        await page.getByRole("button", { name: "Draw terrain", exact: true }).click();
        for (const [x, y] of [[23, 17], [29, 13], [39, 15], [45, 23], [40, 30], [31, 33], [24, 27]]) await clickCell(page, x, y);
        await page.getByRole("button", { name: "Finish outline", exact: true }).click();
        assert.equal(await page.getByLabel("Round terrain corners", { exact: true }).isChecked(), true);
        await chooseTile(page, "Deep water");
        await page.getByRole("button", { name: "Draw terrain", exact: true }).click();
        for (const [x, y] of [[28, 19], [33, 16], [39, 18], [41, 23], [36, 28], [29, 26]]) await clickCell(page, x, y);
        await page.getByRole("button", { name: "Finish outline", exact: true }).click();
        await page.getByRole("button", { name: "brush", exact: true }).click();
        await chooseTile(page, "Pine");
        assert.equal(await page.getByRole("button", { name: "object", exact: true }).getAttribute("aria-pressed"), "true");
        for (const [x, y] of [[21, 16], [24, 13], [26, 10], [20, 11]]) await clickCell(page, x, y);
        await saveMap(page);
        const overview = (await pool.query("select document from world_pixel_map where id=$1", [overviewId])).rows[0].document as MapDocument;
        assert.equal(overview.layers[0].background?.frame, 0);
        assert.equal(overview.layers[1].name, "Lakes and woodland");
        assert.equal(overview.geography?.[0].kind, "terrain");
        assert.equal(overview.geography[0].smooth, true);
        assert.equal(overview.geography?.length, 2);
        assert.equal(overview.objects.length, 4);
        assert.deepEqual(overview.chunks, {});
        const grid = page.getByLabel("Grid", { exact: true });
        await grid.check();
        await ready(page);
        await grid.uncheck();
        await ready(page);
        assert.ok([...(await overviewTerrainColors(page)).values()].every(count => count > 1000), "The actual overview must show continuous grass, shallow water and deep water fills.");
        const activeControl = await activeLayer.boundingBox();
        const paletteControl = await page.getByLabel("Find tiles", { exact: true }).boundingBox();
        assert.ok(activeControl && paletteControl && activeControl.y < paletteControl.y && activeControl.y < 450, "Layer controls stay above the independently scrolling palette.");
        await page.screenshot({ path: `${evidence}/world-overview-layer-tools.png` });
        await page.getByRole("button", { name: "Exit Full Screen", exact: true }).click();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("button", { name: "Full Screen", exact: true }).click();
        const panels = page.getByRole("button", { name: "Artwork and layers", exact: true });
        assert.equal(await panels.getAttribute("aria-expanded"), "false");
        const browseTools = page.getByRole("button", { name: "Browse tools", exact: true });
        await browseTools.focus();
        await browseTools.press("Enter");
        assert.equal(await browseTools.getAttribute("aria-expanded"), "true");
        await page.getByRole("button", { name: "Draw marker", exact: true }).click();
        assert.equal(await page.getByRole("button", { name: "Draw marker", exact: true }).getAttribute("aria-pressed"), "true");
        await browseTools.click();
        await panels.click();
        await page.getByRole("button", { name: "Add layer", exact: true }).waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
        await page.screenshot({ path: `${evidence}/world-overview-phone-layers.png` });
        await panels.click();
        await page.getByRole("button", { name: "Exit Full Screen", exact: true }).click();
        await page.setViewportSize({ width: 1680, height: 1050 });
        await page.reload();
        await ready(page);
        assert.equal(await page.getByLabel("Grid", { exact: true }).isChecked(), false);
        await activeLayer.selectOption({ label: "Lakes and woodland" });
        await page.getByRole("button", { name: "Move layer down", exact: true }).click();
        await page.getByText("Layer 2 of 2 from the top", { exact: true }).waitFor();
        await ready(page);
        assert.equal((await overviewTerrainColors(page)).get(0x284a68), 0);
        assert.equal(await page.getByRole("button", { name: "Move layer down", exact: true }).isDisabled(), true);
        await page.getByRole("button", { name: "Move layer up", exact: true }).click();
        await page.getByText("Layer 1 of 2 from the top", { exact: true }).waitFor();
        await ready(page);
        assert.ok((await overviewTerrainColors(page)).get(0x284a68)! > 1000);
        await page.getByRole("button", { name: "Move layer down", exact: true }).click();
        await saveMap(page, 3);
        await page.reload();
        await ready(page);
        assert.deepEqual(await activeLayer.locator("option").allTextContents(), ["Ground", "Lakes and woodland"]);
        const ordered = (await pool.query("select document from world_pixel_map where id=$1", [overviewId])).rows[0].document as MapDocument;
        assert.deepEqual(ordered.layers.map(layer => layer.name), ["Lakes and woodland", "Ground"]);
        assert.deepEqual(ordered.geography, overview.geography);
        assert.deepEqual(ordered.objects, overview.objects);

        const interiorId = await createMap(page, "Furnished reading room", "interior");
        await page.getByRole("button", { name: "Full Screen", exact: true }).click();
        await ready(page);
        assert.equal(await page.getByLabel("Grid", { exact: true }).isChecked(), true);
        await chooseTile(page, "Wood floor");
        await page.getByRole("button", { name: "Draw room", exact: true }).click();
        await clickCell(page, 18, 12);
        await page.getByText(/Room draft retained/).waitFor();
        await clickCell(page, 38, 30);
        await page.getByLabel("Feature name", { exact: true }).fill("Reading room");
        await page.getByLabel("Floor-plan description", { exact: true }).fill("Reading and study room with a low partition.");
        await chooseTile(page, "Stone wall east–west");
        await page.getByRole("button", { name: "Draw wall", exact: true }).click();
        await clickCell(page, 18, 12);
        await clickCell(page, 38, 12);
        await page.getByRole("button", { name: "Finish path", exact: true }).click();
        await chooseTile(page, "Closed door");
        await page.getByRole("button", { name: "Place door", exact: true }).click();
        await clickCell(page, 28, 12);
        await chooseTile(page, "Table");
        await page.getByRole("button", { name: "object", exact: true }).click();
        await clickCell(page, 27, 19);
        await chooseTile(page, "Chair");
        await clickCell(page, 27, 20);
        await saveMap(page);
        const interior = (await pool.query("select document from world_pixel_map where id=$1", [interiorId])).rows[0].document as MapDocument;
        assert.deepEqual(interior.geography?.map(feature => feature.floorPlan?.role), ["room", "wall", "door"]);
        assert.equal(interior.geography?.[0].name, "Reading room");
        assert.equal(interior.objects.length, 2);
        assert.deepEqual(interior.chunks, {});
        await page.screenshot({ path: `${evidence}/furnished-floor-plan.png` });
        await page.getByRole("button", { name: "Exit Full Screen", exact: true }).click();
        await page.reload();
        await ready(page);
        assert.equal(await page.getByLabel("Open map", { exact: true }).inputValue(), interiorId);
        await page.getByLabel("Geographic feature", { exact: true }).selectOption(interior.geography![0].id);
        assert.equal(await page.getByLabel("Feature name", { exact: true }).inputValue(), "Reading room");

        await page.getByRole("button", { name: "Set up levels", exact: true }).click();
        await saveMap(page, 3);
        await page.getByRole("list", { name: "Structure levels", exact: true }).getByText("0 · Furnished reading room", { exact: true }).waitFor();
        await page.getByText("Add a level", { exact: true }).click();
        await page.getByLabel("New level name", { exact: true }).fill("Basement archive");
        await page.getByLabel("New level order", { exact: true }).fill("-1");
        await page.getByLabel("New level width", { exact: true }).fill("40");
        await page.getByLabel("New level height", { exact: true }).fill("32");
        await page.getByRole("button", { name: "Create level", exact: true }).click();
        await page.getByRole("region", { name: "Map canvas: Basement archive", exact: true }).waitFor();
        await ready(page);
        const basementId = await page.getByLabel("Open map", { exact: true }).inputValue();
        assert.notEqual(basementId, interiorId);
        const basement = (await pool.query("select document from world_pixel_map where id=$1", [basementId])).rows[0].document as MapDocument;
        assert.deepEqual([basement.width, basement.height], [40, 32]);
        assert.deepEqual(basement.level, { rootId: interiorId, order: -1, reference: { x: 0, y: 0 } });
        assert.equal(basement.parent?.mapId, interiorId);
        assert.deepEqual(basement.objects, []);
        await page.getByRole("button", { name: "Open level Furnished reading room", exact: true }).click();
        await page.getByRole("region", { name: "Map canvas: Furnished reading room", exact: true }).waitFor();
        await ready(page);
        await page.getByRole("button", { name: "Show outline of Basement archive", exact: true }).click();
        await page.getByRole("button", { name: "Hide previous level outline", exact: true }).waitFor();
        await page.locator("strong[role=status]").filter({ hasText: /^Saved.*revision 3$/ }).waitFor();
        await page.screenshot({ path: `${evidence}/floors-basement-alignment.png`, fullPage: true });
        await page.getByRole("button", { name: "Hide previous level outline", exact: true }).click();
        await page.getByText("Add a level", { exact: true }).click();
        await page.getByLabel("New level name", { exact: true }).fill("Upper reading room");
        await page.getByLabel("New level order", { exact: true }).fill("1");
        await page.getByLabel("Copy this level's layout and artwork", { exact: true }).check();
        await page.getByRole("button", { name: "Create level", exact: true }).click();
        await page.getByRole("region", { name: "Map canvas: Upper reading room", exact: true }).waitFor();
        await ready(page);
        const upperId = await page.getByLabel("Open map", { exact: true }).inputValue();
        const upper = (await pool.query("select document from world_pixel_map where id=$1", [upperId])).rows[0].document as MapDocument;
        assert.equal(upper.level?.order, 1);
        assert.equal(upper.level?.rootId, interiorId);
        assert.deepEqual(upper.geography, interior.geography);
        assert.deepEqual(upper.objects, interior.objects);
        assert.notEqual(upperId, basementId);
        assert.deepEqual(errors, []);
        results.push("Native world overview opens grid-free, exposes layer naming and ordering beside the map, and keeps vegetation over continuous ground. Actual pixels follow both up and down actions. The saved and reopened lower layer retains all original artwork.");
        results.push("Native furnished interior retains room, wall, door and furniture identities after database save and browser reload.");
        results.push("Native three-level structure uses signed order, independent basement dimensions, navigable floors, an optional read-only alignment outline, and separate copies of the furnished layout.");
      } catch (error) {
        await page.screenshot({ path: `${evidence}/floor-plans-native-failure.png` });
        throw error;
      } finally {
        await context.close();
      }
    });
  }, 179);
  await writeFile(`${evidence}/floor-plans-browser-results.json`, JSON.stringify({ passed: true, results }, null, 2));
  console.log(JSON.stringify({ passed: true, results }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
