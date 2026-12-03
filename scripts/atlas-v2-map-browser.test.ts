import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";

async function main() {
 const groups: string[] = [];
 await withAtlasV2Database(async fixture => {
  await fixture.migrateCurrent(); const actor = "map-browser-owner", username = "atlasmapowner", password = "Atlas-Map-Owned-Only-Fixture!";
  await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)', [actor, "map-browser@example.invalid", username]);
  await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')", [actor]);
  await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('map-browser-credential','local:credential',$1,'credential',$1,$2,now())", [actor, await hashPassword(password)]);
  const worlds = await import("../src/features/worlds/world-service"), worldId = await worlds.createWorld(actor, { name: "Owned map browser World" });
  await withAtlasV2Browser(fixture.root, fixture.databaseUrl, async (browser, base) => {
   const context = await browser.newContext({ viewport: { width: 1680, height: 1100 } });
   try {
    const login = await context.request.post(`${base}/api/auth/sign-in/username`, { headers: { Origin: base }, data: { username, password } }); assert.equal(login.status(), 200);
    const page = await context.newPage(), errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${base}/worlds/${worldId}?tab=atlas`); try { await page.getByRole("heading", { name: "Atlas · Owned map browser World", exact: true }).waitFor(); } catch(error) { await page.screenshot({path:"artifacts/atlas-v2/pass-2c-initial-failure.png",fullPage:true});await writeFile("artifacts/atlas-v2/pass-2c-initial-failure.json",JSON.stringify({url:page.url(),body:await page.locator("body").innerText(),errors},null,2));throw error;}
    await page.getByText("You are editing", {exact:true}).waitFor(); await page.getByText("Create a map", { exact: true }).click(); await page.getByLabel("New map name", { exact: true }).fill("Browser village"); await page.getByLabel("Map family", { exact: true }).selectOption("tactical"); await page.getByRole("button", { name: "Create map", exact: true }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Create map", exact: true }).click(); await page.locator("canvas").waitFor(); await page.getByRole("status").filter({ hasText: "Saved · revision 1" }).waitFor();
    const mapId = (await fixture.pool.query("select id from world_pixel_map where world_id=$1", [worldId])).rows[0].id;
    // Owner regression: choosing a tool must not scroll the canvas out of view.
    for(const viewport of [{width:1680,height:1100},{width:390,height:844}]){
      await page.setViewportSize(viewport);await page.locator("canvas").scrollIntoViewIfNeeded();
      const y=await page.evaluate(()=>window.scrollY);
      await page.getByRole("button",{name:"object",exact:true}).click();
      const c=await page.locator("canvas").boundingBox(),t=await page.getByRole("region",{name:"Canvas editing toolbar",exact:true}).boundingBox();
      await page.screenshot({path:`artifacts/atlas-v2/canvas-tools-${viewport.width}.png`});
      await writeFile(`artifacts/atlas-v2/canvas-tools-${viewport.width}.json`,JSON.stringify({viewport,canvas:c,toolbar:t,scrollBefore:y,scrollAfter:await page.evaluate(()=>window.scrollY)},null,2));
      assert.ok(c&&t);assert.ok(t.y>=0&&t.y+t.height<=viewport.height,"Tool bar remains in the viewport");assert.ok(c.y+c.height>t.y+t.height&&c.y<viewport.height,"Canvas remains visible beside tool selection");assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-y)<3,"Choosing a tool must not require a vertical page round trip");
    }
    await page.setViewportSize({width:1680,height:1100});await page.getByRole("button",{name:"brush",exact:true}).click();
    await page.getByRole("button", { name: "Grass", exact: true }).click(); const canvas = page.locator("canvas"); await canvas.scrollIntoViewIfNeeded(); const box = await canvas.boundingBox(); assert.ok(box);
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6, { steps: 8 }); await page.mouse.up();
    await page.getByRole("button", { name: "Save map", exact: true }).waitFor({ state: "visible" }); await page.getByRole("button", { name: "Save map", exact: true }).click(); await page.getByRole("status").filter({ hasText: "Saved · revision 2" }).waitFor();
    const painted = (await fixture.pool.query("select document from world_pixel_map where id=$1", [mapId])).rows[0].document; assert.ok(Object.keys(painted.chunks).length > 0); assert.deepEqual(painted.calibration, { unit: "ft", x: 3, y: 3 });
    await page.getByLabel("Find tiles",{exact:true}).fill("Cottage");await page.getByRole("button", { name: "Cottage", exact: true }).click();await page.getByLabel("Find tiles",{exact:true}).fill(""); await page.getByRole("button", { name: "object", exact: true }).click(); await page.getByLabel("Object width", { exact: true }).fill("3"); await page.getByLabel("Object height", { exact: true }).fill("3"); await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
    await page.getByRole("button", { name: "rotate", exact: true }).click(); await page.getByRole("button", { name: "mirrorX", exact: true }).click(); await page.getByRole("button", { name: "Save map", exact: true }).click(); await page.getByRole("status").filter({ hasText: "Saved · revision 3" }).waitFor();
    const object = (await fixture.pool.query("select document->'objects'->0 object from world_pixel_map where id=$1", [mapId])).rows[0].object; assert.equal(object.width, 3); assert.equal(object.turn, 1); assert.equal(object.mirrorX, true);
    await page.screenshot({ path: "artifacts/atlas-v2/pass-2c-map-editor.png", fullPage: true });
    await page.reload(); await page.locator("canvas").waitFor(); await page.getByRole("status").filter({ hasText: "Saved · revision 3" }).waitFor(); assert.equal(await page.getByRole("combobox", { name: "Open map", exact: true }).inputValue(), mapId);
    if(process.argv.includes("--advanced"))groups.push(...await(await import("./atlas-v2-map-advanced-browser")).advancedMapBrowser(page,fixture.pool,worldId,mapId));
    const forbidden = await context.request.post(`${base}/api/worlds/${worldId}/terrain`, { headers: { Origin: base }, data: {} }); assert.equal(forbidden.status(), 410);
    const forged = await context.request.post(`${base}/api/worlds/${worldId}/pixel-maps`, { headers: { Origin: "https://forged.invalid" }, data: {} }); assert.equal(forged.status(), 403);
    assert.deepEqual(errors, []); groups.push("actual owned Next.js/React/Phaser: authenticated World editing control, create tactical map, interpolated stroke, explicit save, multi-cell object rotate/mirror, real database readback and normal reopen"); groups.push("new map endpoint retains CSRF; old terrain mutation stays retired");
   } finally { await context.close(); }
  });
 }, 172);
 await writeFile("artifacts/atlas-v2/pass-2c-browser-results.json", JSON.stringify({ passed: true, groups }, null, 2)); console.log(JSON.stringify({ passed: true, groups }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
