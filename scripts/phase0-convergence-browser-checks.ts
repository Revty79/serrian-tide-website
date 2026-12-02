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
}
