/** Pass 0.1 production regression. Own cluster, runtime copy and private files; never loads .env.local. */
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { chromium, type APIResponse, type Browser, type BrowserContext, type Page } from "playwright-core";

const stage = process.env.SERRIAN_PHASE0_PASS ?? "0.2";
assert.match(stage, /^0\.[2-5]$/);
const out = path.resolve("artifacts/phase0-convergence", stage);
const password = "Tabletop-Retirement-Disposable-Only!";
const actors = [
  ["admin", ["admin"]], ["god", ["god"]], ["player", ["player"]],
  ["admin-god", ["admin", "god"]], ["admin-player", ["admin", "player"]],
  ["god-player", ["god", "player"]], ["all", ["admin", "god", "player"]], ["no-role", []],
] as const;
const forbiddenLink = /\/(?:heavens|realms)\/tabletop(?:[/?#]|$)|\/realms\/characters\/[^/]+\/encounter(?:[/?#]|$)/;

async function freePort() {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
  const address = listener.address();
  assert.ok(address && typeof address === "object");
  await new Promise<void>((resolve) => listener.close(() => resolve()));
  assert.ok(![3000, 5432, 5433].includes(address.port));
  return address.port;
}

async function noRetiredLinks(page: Page) {
  for (const href of await page.locator("a[href]").evaluateAll((links) => links.map((link) => link.getAttribute("href")!))) {
    assert.doesNotMatch(href, forbiddenLink, `${page.url()}: ${href}`);
  }
}

async function main() {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), "serrian-phase0-"));
  const data = path.join(root, "postgres");
  const dbPort = await freePort(), appPort = await freePort();
  assert.notEqual(dbPort, appPort);
  const base = `http://127.0.0.1:${appPort}`;
  const databaseUrl = `postgresql://postgres@127.0.0.1:${dbPort}/serrian_combat_completion_dev`;
  const pgBin = process.env.SERRIAN_TEST_POSTGRES_BIN ?? "C:/Program Files/PostgreSQL/18/bin";
  const executable = (name: string) => path.join(pgBin, `${name}${process.platform === "win32" ? ".exe" : ""}`);
  // A retry may reuse this test's own installed dependencies and exact application build.
  let previous: { checkout?: string } = {};
  try { previous = JSON.parse(await readFile(path.join(out, "environment.json"), "utf8")); } catch {
    // Later passes reuse only the prior pass's owned dependencies/cache, with a fresh database/storage root.
    if (stage !== "0.2") try {
      previous = JSON.parse(await readFile(path.resolve("artifacts/phase0-convergence", `0.${Number(stage.slice(2)) - 1}`, "environment.json"), "utf8"));
    } catch { /* First owned runtime. */ }
  }
  const checkout = previous.checkout ?? path.join(root, "runtime"), dist = ".next-retirement";
  assert.ok(path.resolve(checkout).startsWith(path.resolve(tmpdir(), "serrian-phase0-") ) && path.basename(checkout) === "runtime", "Reuse only this suite's owned temporary runtime");
  await mkdir(checkout, { recursive: true });
  const inventory = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "src", "data", "public", "scripts", "drizzle", "ops", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "tsconfig.website.json", "postcss.config.mjs"], { encoding: "utf8", windowsHide: true }).split("\0").filter(Boolean);
  const files = inventory.filter((file) => ["src/", "data/", "public/", "scripts/", "drizzle/", "ops/"].some((prefix) => file.startsWith(prefix))
    || ["package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "tsconfig.website.json", "postcss.config.mjs"].includes(file));
  const sourceHash = createHash("sha256");
  let reuseBuild = existsSync(path.join(checkout, dist, "BUILD_ID"));
  for (const file of files.sort()) {
    const target = path.resolve(checkout, file);
    assert.ok(target.startsWith(checkout + path.sep));
    await mkdir(path.dirname(target), { recursive: true });
    const bytes = await readFile(file);
    const applicationInput = !file.startsWith("scripts/") && !file.startsWith("drizzle/");
    if (applicationInput) {
      sourceHash.update(file + "\0").update(bytes);
      if (reuseBuild) try {
        const built = await readFile(target);
        if (file === "tsconfig.json") {
          const generated = JSON.parse(built.toString("utf8"));
          generated.include = generated.include.filter((entry: string) => !entry.startsWith(`${dist}/`));
          if (JSON.stringify(generated) !== JSON.stringify(JSON.parse(bytes.toString("utf8")))) reuseBuild = false;
        } else if (!bytes.equals(built)) reuseBuild = false;
      } catch { reuseBuild = false; }
    }
    await copyFile(file, target);
  }
  await copyFile("next-env.d.ts", path.join(checkout, "next-env.d.ts"));
  for (const name of [".env", ".env.local", ".env.production", ".env.production.local"]) assert.equal(existsSync(path.join(checkout, name)), false);
  const sourceSha256 = sourceHash.digest("hex");
  try {
    const receipt = JSON.parse(await readFile(path.join(checkout, ".phase0-build-receipt.json"), "utf8"));
    const existingBuild = (await readFile(path.join(checkout, dist, "BUILD_ID"), "utf8")).trim();
    if (receipt.sourceSha256 !== sourceSha256 || receipt.buildId !== existingBuild) reuseBuild = false;
  } catch { reuseBuild = false; }
  const environment: NodeJS.ProcessEnv = {
    ...process.env, NODE_ENV: "production", DATABASE_URL: databaseUrl, BETTER_AUTH_URL: base,
    BETTER_AUTH_SECRET: "retirement-owned-production-test-only-secret",
    SERRIAN_TEST_NEXT_DIST_DIR: dist, NEXT_TELEMETRY_DISABLED: "1",
    SERRIAN_TERRAIN_ROOT: path.join(root, "terrain"), SERRIAN_RASTER_ROOT: path.join(root, "raster"), SERRIAN_ASSET_ROOT: path.join(root, "assets"),
  };
  delete environment.NODE_TEST_CONTEXT;
  const fontMock = path.resolve("artifacts/regions-s42-build-error/cached-font-responses.cjs");
  if (!environment.NEXT_FONT_GOOGLE_MOCKED_RESPONSES && existsSync(fontMock)) environment.NEXT_FONT_GOOGLE_MOCKED_RESPONSES = fontMock;
  const log = createWriteStream(path.join(out, "production.log"), { flags: "a" });
  log.write(`\nRetirement production attempt ${new Date().toISOString()}\n`);
  const execute = (args: string[], cwd = checkout, overrides: Partial<NodeJS.ProcessEnv> = {}) => new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd, env: { ...environment, ...overrides }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout!.pipe(log, { end: false }); child.stderr!.pipe(log, { end: false });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Command failed (${code}): ${args.join(" ")}; see production.log`)));
  });
  const groups: string[] = [], errors: string[] = [];
  const complete = (name: string) => { groups.push(name); console.log(`PASS ${name}`); };
  let started = false, pool: pg.Pool | undefined, appPool: pg.Pool | undefined, browser: Browser | undefined, server: ChildProcess | undefined;
  try {
    execFileSync(executable("initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C"], { windowsHide: true, stdio: "pipe" });
    execFileSync(executable("pg_ctl"), ["-D", data, "-l", path.join(root, "postgres.log"), "-o", `-h 127.0.0.1 -p ${dbPort}`, "-w", "start"], { windowsHide: true, stdio: "ignore" });
    started = true;
    const admin = new pg.Pool({ connectionString: `postgresql://postgres@127.0.0.1:${dbPort}/postgres` });
    try { await admin.query("create database serrian_combat_completion_dev"); } finally { await admin.end(); }
    pool = new pg.Pool({ connectionString: databaseUrl });
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    Object.assign(process.env, environment);
    const application = await import("../src/db");
    appPool = application.pool;
    process.env.SERRIAN_DISPOSABLE_COMBAT_SCREENS = "true";
    const { screenFixture } = await import("./fixtures/combat-screens-browser-fixture");
    const fixture = await application.db.transaction((tx) => screenFixture(tx, "retirement"));
    const hashed = await hashPassword(password);
    const ownerId = "retirement-all", playerId = "retirement-player";
    for (const [id, roles] of actors) {
      const userId = `retirement-${id}`;
      await pool.query('insert into "user" (id,name,email,email_verified,username,display_username) values ($1,$1,$2,true,$1,$1)', [userId, `${userId}@example.invalid`]);
      await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())", [`${userId}-credential`, userId, hashed]);
      for (const role of roles) await pool.query("insert into user_role(user_id,role) values($1,$2)", [userId, role]);
    }
    await pool.query("update campaign set created_by_user_id=$1 where id=$2", [ownerId, fixture.campaignId]);
    await pool.query("insert into campaign_player(campaign_id,user_id) values($1,$2)", [fixture.campaignId, playerId]);
    await pool.query("update campaign_character set player_user_id=$1 where id=$2", [playerId, fixture.heroId]);
    const worlds = await import("../src/features/worlds/world-service");
    const terrain = await import("../src/features/worlds/terrain-service");
    const worldId = await worlds.createWorld(ownerId, { name: "Retirement preserved World" });
    const map = await terrain.changeTerrain(ownerId, worldId, { action: "create", requestId: randomUUID(), name: "Retirement preserved terrain", initial: "land", settings: { gridWidth: 64, gridHeight: 64, widthKm: 100, heightKm: 100 } });
    const chat = await import("../src/features/chat/chat-service");
    const directory = await chat.listAccessibleChatRooms(ownerId);
    assert.ok(directory.globalRooms.length);
    const globalSlug = directory.globalRooms[0].slug;
    const direct = await chat.getOrCreateDirectConversation(ownerId, playerId);
    await chat.postChatMessage(ownerId, { roomSlug: globalSlug, content: "Retirement preserved global message", clientRequestId: randomUUID() });
    await chat.postChatMessage(playerId, { roomSlug: direct.slug, content: "Retirement preserved private message", clientRequestId: randomUUID() });
    await writeFile(path.join(out, "environment.json"), JSON.stringify({ root, data, dbPort, appPort, base, databaseUrl, checkout, dist, fixture, worldId, map }, null, 2));
    complete("owned current migration replay and populated gameplay/World/chat fixtures");

    const npm = process.env.npm_execpath ?? path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js");
    if (!existsSync(path.join(checkout, "node_modules/next/dist/bin/next"))) await execute([npm, "ci", "--offline", "--include=dev", "--no-audit"]);
    if (!reuseBuild) await execute(["node_modules/next/dist/bin/next", "build"]);
    const buildId = (await readFile(path.join(checkout, dist, "BUILD_ID"), "utf8")).trim();
    await writeFile(path.join(checkout, ".phase0-build-receipt.json"), JSON.stringify({ sourceSha256, buildId }));
    complete("isolated production build with normal TypeScript validation");
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], { cwd: checkout, env: environment, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    server.stdout!.pipe(log, { end: false }); server.stderr!.pipe(log, { end: false });
    const deadline = Date.now() + 90_000;
    while (true) {
      assert.equal(server.exitCode, null);
      try { if ((await fetch(`${base}/login`)).ok) break; } catch { /* Starting. */ }
      assert.ok(Date.now() < deadline, "Owned production server must start");
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    browser = await chromium.launch({ executablePath: process.env.SERRIAN_TEST_CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
    const contexts = new Map<string, BrowserContext>();
    for (const [id] of actors) {
      const context: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const signIn = (): Promise<APIResponse> => context.request.post(`${base}/api/auth/sign-in/email`, { headers: { Origin: base }, data: { email: `retirement-${id}@example.invalid`, password } });
      let response: APIResponse = await signIn();
      for (let retries = 0; response.status() === 429 && retries < 5; retries++) {
        const seconds = Number(response.headers()["retry-after"] ?? 10);
        assert.ok(Number.isFinite(seconds) && seconds >= 0 && seconds <= 60);
        console.log(`Observed normal sign-in rate limit for ${id}; respecting Retry-After ${seconds}s`);
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 100));
        response = await signIn();
      }
      assert.equal(response.status(), 200, await response.text());
      contexts.set(id, context);
    }
    contexts.set("anonymous", await browser.newContext());
    const tables = (await pool.query("select tablename from pg_tables where schemaname='public' and tablename not in ('user','account','session','verification','user_role') order by tablename")).rows.map((row) => row.tablename as string);
    const snapshot = async () => {
      const rows: Record<string, unknown> = {};
      for (const table of tables) {
        assert.match(table, /^[a-zA-Z0-9_]+$/);
        rows[table] = (await pool!.query(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) rows from "${table}" t`)).rows[0].rows;
      }
      return rows;
    };
    const before = await snapshot();
    const routeVariants = [
      "/heavens/tabletop", `/heavens/tabletop?campaign=${fixture.campaignId}&session=${fixture.sessionId}&scene=${fixture.sceneId}&workspace=scenes&encounter=${fixture.encounterId}`,
      `/heavens/tabletop?combat=${fixture.encounterId}`, "/heavens/tabletop?workspace=checks", "/heavens/tabletop?workspace=requests&combat=bad&combat=1",
      "/heavens/%74abletop?combat=1", "/heavens/tabletop/?combat=1",
      "/realms/tabletop", `/realms/tabletop?character=${fixture.heroId}`, `/realms/tabletop?character=${fixture.heroId}&combat=${fixture.encounterId}`,
      `/realms/tabletop?character=${fixture.heroId}&tab=rolls&request=check-1#player-request-check-1`, "/realms/tabletop?character=-1&tab=shop&request=high-low-1",
      "/realms/tabletop?character=1&character=2&combat=bad", "/realms/%74abletop", "/realms/tabletop/",
      `/realms/characters/${fixture.heroId}/encounter`, `/realms/characters/${fixture.heroId}/encounter?combat=${fixture.encounterId}&tab=table`, "/realms/characters/invalid/encounter", "/realms/characters/-1/encounter",
    ];
    const routeResults: Array<{ actor: string; route: string; method: string; status: number }> = [];
    for (const [actor, context] of contexts) {
      for (const route of routeVariants) {
        const response = await context.request.get(`${base}${route}`, { maxRedirects: 0 });
        const text = await response.text();
        const redirect = response.headers().location;
        assert.ok((route.includes("%") && response.status() === 404) || (response.status() === 307 && redirect === "/access") || (response.status() === 308 && redirect?.replace(base, "").startsWith(route.split("?")[0].replace(/\/$/, "")))
          || (response.status() === 200 && /(?:NEXT_REDIRECT|http-equiv="refresh")[\s\S]*\/access/.test(text)), `${actor}: ${route}: ${response.status()} ${redirect}`);
        assert.doesNotMatch(text, /Build 10 Encounter|Build 10 Session|Choose your Character|PLAYER TABLETOP|TABLETOP OPERATIONS/);
        routeResults.push({ actor, route, method: "GET", status: response.status() });
      }
      for (const route of ["/heavens/tabletop?combat=1", "/realms/tabletop?character=1&combat=1", `/realms/characters/${fixture.heroId}/encounter`]) {
        for (const mode of ["HEAD", "RSC"] as const) {
          let response = await context.request.fetch(`${base}${route}`, { method: mode === "HEAD" ? "HEAD" : "GET", headers: mode === "RSC" ? { RSC: "1" } : {}, maxRedirects: 0 });
          const location = response.headers().location;
          if (mode === "RSC" && location && new URL(location, base).pathname === new URL(route, base).pathname && new URL(location, base).searchParams.has("_rsc")) {
            routeResults.push({ actor, route, method: "RSC canonicalization", status: response.status() });
            response = await context.request.get(new URL(location, base).href, { headers: { RSC: "1" }, maxRedirects: 0 });
          }
          const text = mode === "HEAD" ? "" : await response.text();
          assert.ok(response.headers().location === "/access" || (mode === "RSC" && /NEXT_REDIRECT[\s\S]*\/access/.test(text)), `${actor}: ${mode}: ${route}`);
          assert.doesNotMatch(text, /Build 10 Encounter|PlayerTabletopWorkspace|TabletopWorkspace/);
          routeResults.push({ actor, route, method: mode, status: response.status() });
        }
      }
      const page = await context.newPage();
      await page.goto(`${base}/heavens/tabletop?combat=${fixture.encounterId}`);
      await page.waitForURL(actor === "anonymous" ? "**/login" : "**/access");
      await noRetiredLinks(page);
      await page.close();
    }
    assert.deepEqual(await snapshot(), before, "Retired requests must preserve every non-auth public row, including populated histories and messages");
    await writeFile(path.join(out, "route-results.json"), JSON.stringify(routeResults, null, 2));
    complete(`${routeResults.length} direct/query/encoded/bookmark/HEAD/RSC checks across all roles and anonymous; ${tables.length} tables unchanged`);
    for (const route of ["/tabletop", "/tabletop/source-use-actions", "/heavens/tabletop/legacy-page", "/realms/tabletop/legacy-page", "/heavens/tabletop/combat/1"]) {
      assert.equal((await contexts.get("all")!.request.get(`${base}${route}`)).status(), 404, `No alternative mounted route: ${route}`);
    }
    complete("no alternate page at archived component, action-only or invented combat paths");

    for (const [id, roles] of actors) {
      const context = contexts.get(id)!;
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(`${id}: ${error.message}`));
      const pages = ["/access", "/profile", ...(roles.some((role) => role === "admin") ? ["/admin", "/admin/users", "/admin/content"] : []),
        ...(roles.some((role) => role === "god" || role === "admin") ? ["/heavens", "/heavens/campaigns", "/worlds"] : []),
        ...(roles.some((role) => role === "player") ? ["/realms"] : []), ...(roles.length ? ["/commons"] : [])];
      for (const route of pages) {
        const response = await page.goto(`${base}${route}`);
        assert.equal(response?.status(), 200, `${id}: ${route}`);
        await noRetiredLinks(page);
        assert.doesNotMatch(await page.locator("body").innerText(), /Application error|Internal Server Error/);
      }
      if (roles.length) {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`${base}${roles.some((role) => role === "player") ? "/realms" : roles.some((role) => role === "god") ? "/heavens" : "/admin"}`);
        await page.getByText("Navigate", { exact: true }).click();
        await noRetiredLinks(page);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.screenshot({ path: path.join(out, `${id}-mobile.png`), fullPage: true });
      }
      await page.close();
    }
    complete("desktop/mobile navigation, Pathways, profile, Admin, Heavens, Realms, Worlds and Crossroads for every role combination");
    const touch = await browser.newContext({ storageState: await contexts.get("all")!.storageState(), viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const touchPage = await touch.newPage();
    await touchPage.goto(`${base}/realms`);
    await touchPage.getByText("Navigate", { exact: true }).tap();
    await noRetiredLinks(touchPage);
    await touchPage.getByRole("navigation", { name: "The Realms mobile navigation", exact: true }).getByRole("link", { name: "The Commons", exact: true }).tap();
    await touchPage.waitForURL("**/commons");
    await noRetiredLinks(touchPage);
    await touchPage.screenshot({ path: path.join(out, "crossroads-touch.png"), fullPage: true });
    await touch.close();
    complete("native-touch-emulated mobile menu and Crossroads navigation");
    const owner = contexts.get("all")!, player = contexts.get("player")!;
    const page = await player.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${base}/realms`);
    await page.getByRole("combobox", { name: "Campaign", exact: true }).selectOption(String(fixture.campaignId));
    await page.getByRole("combobox", { name: "Character", exact: true }).selectOption(String(fixture.heroId));
    await noRetiredLinks(page);
    assert.equal(await page.getByRole("link", { name: "CHARACTER SHEET", exact: false }).count(), 1);
    await page.goto(`${base}/realms/characters/${fixture.heroId}`);
    await writeFile(path.join(out, "character-route-observation.json"), JSON.stringify({ url: page.url(), body: await page.locator("body").innerText() }, null, 2));
    assert.equal(new URL(page.url()).pathname, `/realms/characters/${fixture.heroId}`, "The complete browser fixture must open its Character editor");
    await page.getByRole("heading", { name: "Rowan", exact: true }).waitFor();
    await noRetiredLinks(page);
    await page.screenshot({ path: path.join(out, "player-character-desktop.png"), fullPage: true });
    const editor = await owner.newPage();
    await editor.goto(`${base}/heavens?campaign=${fixture.campaignId}`);
    await noRetiredLinks(editor);
    await editor.goto(`${base}/worlds/${worldId}`);
    await editor.getByRole("heading", { name: "Retirement preserved World", exact: true }).first().waitFor();
    await noRetiredLinks(editor);
    await editor.goto(`${base}/worlds/${worldId}?tab=atlas&terrainMap=${map.id}`);
    await editor.getByLabel("Terrain map canvas", { exact: true }).waitFor();
    await noRetiredLinks(editor);
    await editor.screenshot({ path: path.join(out, "atlas-desktop.png"), fullPage: true });
    await editor.close(); await page.close();
    complete("populated campaign selection, Character editor and saved World/Atlas runtime");

    for (const [context, slug, text] of [[owner, globalSlug, "Retirement preserved global message"], [player, direct.slug, "Retirement preserved private message"]] as const) {
      const conversation = await context.newPage();
      await conversation.goto(`${base}/commons?room=${slug}`);
      await conversation.getByText(text, { exact: true }).waitFor();
      await noRetiredLinks(conversation);
      await conversation.close();
    }
    const outsider = contexts.get("god")!;
    assert.ok(!(await chat.listAccessibleChatRooms("retirement-god")).directConversations.some(({ slug }) => slug === direct.slug));
    const unauthorized = await outsider.request.get(`${base}/api/tabletop/live?mode=player&characterId=${fixture.heroId}`);
    assert.equal(unauthorized.status(), 403);
    await assert.rejects(chat.loadChatHistory("retirement-god", { roomSlug: direct.slug }));
    complete("global and private message history, direct-message privacy and preserved shared live API authorization");

    const { runPhaseZeroBrowserChecks } = await import("./phase0-convergence-browser-checks");
    await runPhaseZeroBrowserChecks({ stage, base, browser, contexts, pool, fixture, worldId, out, complete });

    // Existing service suites use rollback fixtures and this explicitly supplied owned URL.
    await execute(["--conditions=react-server", "--import", "tsx", "--test", "scripts/tabletop-operations-db.test.ts", "scripts/tabletop-roll-runtime-db.test.ts", "scripts/chat-service-db.test.ts"], process.cwd());
    complete("existing Tabletop operations, Rolls and chat database integration suites");
    // The older Build 8 suite still attempts legacy authored commitments that are intentionally closed.
    // Its separately retained failures must not reopen that path. Exercise current declaration services.
    await execute(["--conditions=react-server", "--import", "tsx", "--test", "scripts/combat-screens-service-db.test.ts", "scripts/combat-completion-checkpoints-db.test.ts", "scripts/combat-completion-damage-db.test.ts", "scripts/combat-completion-effects-db.test.ts"], process.cwd(), { NODE_ENV: "test", SERRIAN_DISPOSABLE_COMBAT_COMPLETION: "true" });
    complete("current combat screen, declaration checkpoint, damage and effect database integration suites");
    assert.deepEqual(errors, []);
    const currentHash = createHash("sha256");
    const currentFiles = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "src", "data", "public", "ops", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "tsconfig.website.json", "postcss.config.mjs"], { encoding: "utf8", windowsHide: true }).split("\0").filter(Boolean).sort();
    for (const file of currentFiles) currentHash.update(file + "\0").update(await readFile(file));
    assert.equal(currentHash.digest("hex"), sourceSha256, "Application inputs must remain exact through the completed run");
    const result = { passed: true, groups, errors, sourceSha256, sourceFiles: files.length, buildId, routeChecks: routeResults.length, preservedTables: tables.length,
      nonAuthRowsUnchangedDuringRetirement: true, newMigrations: 0, ownerDatabaseAccess: false, ownerServicesRestarted: false, productionDeployment: false,
      browser: browser.version(), reusedExactApplicationBuild: reuseBuild, mobile: "390px browser emulation; no physical-device acceptance", fontResponses: environment.NEXT_FONT_GOOGLE_MOCKED_RESPONSES ? "cached original Geist responses" : "normal download" };
    await writeFile(path.join(out, "results.json"), JSON.stringify(result, null, 2) + "\n");
    console.log(JSON.stringify(result));
  } catch (error) {
    await writeFile(path.join(out, `failure-${Date.now()}.json`), JSON.stringify({ passed: false, groups, message: String(error) }, null, 2));
    throw error;
  } finally {
    if (browser) await browser.close();
    if (server?.pid && server.exitCode === null) {
      if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
      else server.kill("SIGTERM");
    }
    await appPool?.end(); await pool?.end();
    if (started) execFileSync(executable("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], { windowsHide: true, stdio: "ignore" });
    log.end();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
