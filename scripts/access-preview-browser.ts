import assert from "node:assert/strict";
import type { Pool } from "pg";
import type { BrowserContext, Page } from "playwright-core";

// Run through the existing disposable Appearance harness with --access-preview.
// Only this private PG cluster gets a pending invitation. No account role changes.
export async function verifyAccessPreview(
  base: string,
  admin: Page,
  player: Page,
  visitor: BrowserContext,
  pool: Pool,
  accounts: { adminEmail: string; playerEmail: string },
) {
  const preview = base + "/access?dashboard=preview";
  const anonymous = await visitor.newPage();
  for (const path of [base + "/access", preview]) {
    await anonymous.goto(path);
    await anonymous.waitForURL(base + "/login");
  }

  async function compare(page: Page, expected: string[]) {
    const paths = () => page.locator("main a").evaluateAll(links =>
      links.map(link => link.getAttribute("href")).filter(path => path !== "/access").sort());
    await page.goto(base + "/access");
    const original = await paths();
    assert.deepEqual(original, ["/", "/profile", "/login", ...expected].sort());
    const titles = await page.locator("main a h3").allTextContents();
    await page.goto(preview);
    await page.locator("canvas[data-frame]").first().waitFor();
    assert.deepEqual(await paths(), original);
    assert.deepEqual(await page.locator("article a").evaluateAll(nodes => nodes.map(n => n.getAttribute("href"))), expected);
    assert.deepEqual((await page.locator("article h2").allTextContents()).sort(), titles.sort());
    assert.equal(await page.getByRole("button", { name: "Help with this page" }).count(), 1);
    assert.equal(await page.getByRole("button", { name: "Log Out" }).count(), 1);
    for (const title of titles) {
      const help = page.getByRole("button", { name: "Help with " + title, exact: true });
      await help.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("dialog", { name: title, exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "hidden" });
      assert.ok(await help.evaluate(node => node === document.activeElement));
    }
    await page.getByRole("button", { name: "Take a Tour" }).click();
    await page.getByRole("dialog").waitFor();
    const tour: string[] = [];
    while (tour.length < expected.length + 4) {
      tour.push(await page.locator("#guide-heading").innerText());
      await page.getByRole("button", { name: /^(Next|Finish)$/ }).click();
    }
    assert.deepEqual(tour.slice(2, -2), await page.locator("article h2").allTextContents());
    await page.getByRole("link", { name: "Exit preview" }).click();
    await page.waitForURL(base + "/access");
    assert.deepEqual(await paths(), original);
    assert.equal(await page.locator("canvas[data-scene]").count(), 0);
  }

  await compare(admin, ["/heavens", "/worlds", "/admin", "/commons", "/convergence"]);
  await compare(player, ["/realms", "/commons", "/convergence"]);
  for (const path of ["/admin", "/heavens", "/worlds"]) {
    await player.goto(base + path);
    await player.waitForURL(base + "/access");
  }
  await pool.query(`insert into world (id, owner_id, name)
    select 'preview-world', id, 'Silver Cove' from "user" where email = $1`, [accounts.adminEmail]);
  await pool.query(`insert into world_access_invitation
    (id, world_id, inviter_id, invitee_id, world_name, inviter_name, role, scopes, expires_at)
    select 'preview-invite', w.id, w.owner_id, u.id, w.name, 'Administrator', 'viewer', '["overview"]', now() + interval '1 day'
    from world w, "user" u where w.id = 'preview-world' and u.email = $1`, [accounts.playerEmail]);
  await compare(player, ["/realms", "/worlds", "/commons", "/convergence"]);
  await player.goto(preview);
  await player.locator('article a[href="/worlds"]').click();
  await player.getByText(/Silver Cove/).first().waitFor();
  await player.goto(preview);
  await player.getByRole("button", { name: "Log Out" }).click();
  await player.waitForURL(base + "/login");
  await player.goto(preview);
  await player.waitForURL(base + "/login");
  console.log("Access preview passed for signed-out, ordinary, invited and administrator sessions.");
}