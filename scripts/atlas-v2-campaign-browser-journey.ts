import assert from "node:assert/strict";
import { hashPassword } from "better-auth/crypto";
import {writeFile} from "node:fs/promises";
import type pg from "pg";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";

export async function campaignContinuityBrowserJourney(fixture: { pool: pg.Pool; root: string; databaseUrl: string }, sourceId: string) {
  const { pool } = fixture, password = "Atlas-V2-Owned-Fixture-Only!", actorId = "god-b", username="atlasgodb";
  await pool.query("update \"user\" set email_verified=true,username=$2,display_username=$2 where id=$1", [actorId,username]);
  await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())", ["atlas-browser-credential", actorId, await hashPassword(password)]);
  const groups: string[] = [];
  await withAtlasV2Browser(fixture.root, fixture.databaseUrl, async (browser, base) => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 1000 } });
    try {
      const login = await context.request.post(`${base}/api/auth/sign-in/username`, { headers: { Origin: base }, data: { username, password } });
      assert.equal(login.status(), 200, `Synthetic browser account login failed: ${await login.text()}`);
      const page = await context.newPage(), errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`${base}/heavens/campaigns/new`);
      await page.locator('input[name="name"]').fill("Atlas browser campaign");
      await page.locator('[name="overview"]').fill("Synthetic independent World acceptance fixture");
      for (const [name, value] of Object.entries({ attributePoints: "150", skillPoints: "100", maxStartingSkill: "50", pointsToUnlockNextTier: "25", maxPointsInSkill: "100", startingCreditAmount: "0", assignedFatePoints: "0" })) await page.locator(`[name="${name}"]`).fill(value);
      const source = page.getByLabel("Source World", { exact: true });
      const choicesResponse=await context.request.get(`${base}/api/worlds/source-releases`),choices=await choicesResponse.json();
      await writeFile("artifacts/atlas-v2/pass-1c-browser-source-diagnostic.json",JSON.stringify({status:choicesResponse.status(),sourceId,choices,selects:await page.locator("select").evaluateAll(nodes=>nodes.map(n=>({name:n.getAttribute("name"),html:n.outerHTML})))},null,2));
      await source.locator(`option[value="${sourceId}"]`).waitFor({ state: "attached" });
      await source.selectOption(sourceId);
      assert.equal(await page.getByRole("button", { name: "Create Campaign", exact: true }).isDisabled(), true);
      await page.getByLabel("Continuity name", { exact: true }).fill("Browser Continuity");
      await page.getByLabel("Continuity classification", { exact: true }).selectOption("alternate-timeline");
      await page.getByLabel("Historical starting canonical World year (optional)").fill("130");
      await page.getByLabel("Divergence canonical World year (optional)").fill("125");
      await page.getByLabel("Divergence event or explanation (optional)").fill("An explicitly independent synthetic development");
      await page.getByRole("button", { name: "Review inheritance", exact: true }).click();
      await page.getByRole("heading", { name: /Review Synthetic Source/ }).waitFor();
      assert.equal((await page.locator("body").innerText()).includes("CREATOR-PRIVATE-"), false);
      await page.getByLabel("I reviewed this independent continuity and its pinned source baseline.").check();
      await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(button=>button.textContent?.trim()==="Create Campaign"&&!button.disabled));
      assert.equal(await page.getByRole("button", { name: "Create Campaign", exact: true }).isEnabled(), true);
      await page.getByRole("button", { name: "Create Campaign", exact: true }).click();
      await page.waitForURL(url => url.pathname === "/heavens" && url.searchParams.has("campaign"), { timeout: 120000 });
      const rows = (await pool.query("select c.id,x.world_id,x.classification,ctx.starting_year from campaign c join world_campaign_context ctx on ctx.campaign_id=c.id join world_campaign_continuity x on x.context_id=ctx.id where c.name='Atlas browser campaign' and c.created_by_user_id=$1", [actorId])).rows;
      assert.equal(rows.length, 1); assert.equal(rows[0].classification, "alternate-timeline"); assert.equal(Number(rows[0].starting_year), 130); assert.notEqual(rows[0].world_id, sourceId);
      groups.push("real Heavens Campaign Builder: licensed source choice, disabled-until-reviewed creation, alternate classification, dates and atomic initialization");
      await page.goto(`${base}/heavens/campaigns?campaign=${rows[0].id}`);
      await page.getByRole("link", { name: "Browser Continuity", exact: true }).waitFor();
      await page.getByRole("link", { name: "Browser Continuity", exact: true }).click();
      await page.waitForURL(`${base}/worlds/${rows[0].world_id}`);
      await page.getByRole("heading", { name: "Browser Continuity", exact: true }).waitFor();
      assert.equal((await page.locator("body").innerText()).includes("CREATOR-PRIVATE-"), false);
      groups.push("Heavens settings opens the independent Worlds workspace using the existing authoring interface without original-World editing");
      const forged = await context.request.post(`${base}/api/worlds/continuities`, { headers: { Origin: base, "X-World-Actor": "creator" }, data: { action: "preview", campaignId: rows[0].id, config: {} } });
      assert.equal(forged.status(), 409);
      assert.equal(errors.length, 0, errors.join("\n"));
      groups.push("server-rendered account binding refuses a stale other-account request; browser has no uncaught application errors");
    } finally { await context.close(); }
  });
  return groups;
}
