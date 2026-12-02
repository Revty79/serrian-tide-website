import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type pg from "pg";
import type { Browser, BrowserContext } from "playwright-core";

export type PhaseZeroFixture = {
  stage: string; base: string; browser: Browser; contexts: Map<string, BrowserContext>;
  pool: pg.Pool; fixture: { campaignId: number; heroId: number; encounterId: number };
  worldId: string; out: string; complete: (name: string) => void;
};

export async function runPhaseZeroBrowserChecks(f: PhaseZeroFixture) {
  const player = f.contexts.get("player")!;
  const page = await player.newPage();
  const history = (await f.pool.query("select id,room_id,content,created_at,status from chat_message order by id")).rows;
  const direct = (await f.pool.query("select slug from chat_room where scope='direct' order by id limit 1")).rows[0].slug as string;
  for (const route of [`/chat?room=${direct}`, `/crossroads?room=${direct}`]) {
    await page.goto(f.base + route);
    await page.waitForURL((url) => url.pathname === "/commons" && url.searchParams.get("room") === direct);
  await page.getByRole("heading", { name: "The Commons", exact: true }).first().waitFor();
    await page.getByText("Retirement preserved private message", { exact: true }).waitFor();
  }
  await page.goto(f.base + "/commons?room=crossroads");
  await page.getByRole("heading", { name: "The Commons", exact: true }).first().waitFor();
  assert.ok(!(await page.locator("body").innerText()).includes("The Crossroads"));
  const message = `Commons route check ${randomUUID()}`;
  await page.getByRole("textbox", { name: /^Message / }).fill(message);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.getByText(message, { exact: true }).waitFor();
  await page.reload();
  await page.getByText(message, { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: path.join(f.out, "commons-phone.png"), fullPage: true });
  for (const row of history) {
    assert.deepEqual((await f.pool.query("select id,room_id,content,created_at,status from chat_message where id=$1", [row.id])).rows[0], row);
  }
  await page.close();
  f.complete("Commons identity, canonical URLs, old conversation bookmarks, sending/history and preserved original messages");
  if (f.stage !== "0.2") await convergenceChecks(f);
  if (f.stage === "0.4" || f.stage === "0.5") {
    const { communicationChecks } = await import("./phase0-communication-checks");
    await communicationChecks(f);
  }
  if (f.stage === "0.5") {
    const { integrationChecks } = await import("./phase0-integration-checks");
    await integrationChecks(f);
  }
}

async function convergenceChecks(f: PhaseZeroFixture) {
  const roleRows = (await f.pool.query("select user_id,role from user_role order by user_id,role")).rows;
  const anonymous = await f.contexts.get("anonymous")!.newPage();
  for (const route of ["/convergence/play", "/convergence/god", "/convergence/god/prepare", "/convergence/god/run-active"]) {
    await anonymous.goto(f.base + route);
    await anonymous.waitForURL("**/login");
  }
  await anonymous.close();
  for (const [id, context] of f.contexts) {
    const page = await context.newPage();
    await page.goto(f.base + "/convergence");
    if (id === "anonymous") { await page.waitForURL("**/login"); await page.close(); continue; }
    await page.getByRole("heading", { name: "Convergence", exact: true }).waitFor();
    assert.equal(await page.getByRole("link", { name: /I'm Here to Play/ }).count(), 1);
    assert.equal(await page.getByRole("link", { name: /I'm Here as G.O.D./ }).count(), 1);
    await page.goto(f.base + "/access");
    assert.equal(await page.locator('a[href="/convergence"]').count(), 1);
    if (id === "no-role") {
      await page.goto(f.base + "/convergence/god");
      await page.getByRole("heading", { name: "G.O.D. access is not assigned", exact: true }).waitFor();
      await page.goto(f.base + "/convergence/play");
      await page.getByRole("heading", { name: "Player access is not assigned", exact: true }).waitFor();
    }
    if (id === "god" || id === "admin-player") {
      await page.goto(f.base + (id === "god" ? "/convergence/god" : "/convergence/play"));
      await page.getByText("No eligible Campaigns are currently available.", { exact: true }).waitFor();
    }
    await page.close();
  }
  const player = await f.contexts.get("player")!.newPage();
  await player.goto(f.base + "/convergence/play");
  await player.getByRole("combobox", { name: "Campaign", exact: true }).selectOption(String(f.fixture.campaignId));
  await player.waitForURL((url) => url.searchParams.get("campaign") === String(f.fixture.campaignId));
  await player.getByRole("combobox", { name: "Character", exact: true }).selectOption(String(f.fixture.heroId));
  await player.waitForURL((url) => url.searchParams.get("character") === String(f.fixture.heroId));
  await player.locator("strong").filter({ hasText: /^Rowan$/ }).waitFor();
  await player.getByRole("heading", { name: "Player gameplay is not available yet", exact: true }).waitFor();
  await player.setViewportSize({ width: 390, height: 844 });
  assert.ok(await player.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await player.screenshot({ path: path.join(f.out, "convergence-player-phone.png"), fullPage: true });
  for (const route of ["/convergence/play?campaign=999999", `/convergence/play?campaign=${f.fixture.campaignId}&character=999999`]) {
    assert.equal((await f.contexts.get("player")!.request.get(f.base + route)).status(), 404);
  }
  const god = await f.contexts.get("all")!.newPage();
  for (const workspace of ["prepare", "run-active"]) {
    await god.goto(`${f.base}/convergence/god/${workspace}?campaign=${f.fixture.campaignId}`);
    await god.getByRole("heading", { name: workspace === "prepare" ? "Prepare" : "Run Active", exact: true, level: 1 }).waitFor();
    assert.ok(await god.getByRole("combobox", { name: "Campaign", exact: true }).inputValue());
  }
  await god.screenshot({ path: path.join(f.out, "convergence-run-active-desktop.png"), fullPage: true });
  assert.equal((await f.contexts.get("god")!.request.get(`${f.base}/convergence/god/prepare?campaign=${f.fixture.campaignId}`)).status(), 404);
  await player.goto(f.base + "/convergence/god");
  await player.getByRole("heading", { name: "G.O.D. access is not assigned", exact: true }).waitFor();
  assert.deepEqual((await f.pool.query("select user_id,role from user_role order by user_id,role")).rows, roleRows);
  await player.close(); await god.close();
  f.complete("universal authenticated Convergence, exact campaign/Character selection, GOD foundations, unauthorized IDs and unchanged roles");
}
