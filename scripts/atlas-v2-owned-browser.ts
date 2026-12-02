import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, type Browser } from "playwright-core";
import { atlasFreePort } from "./atlas-v2-disposable-fixture";

/** Runs this main checkout's current inputs in an owned temporary runtime.
 * Never loads owner environment files, uses their .next, or restarts a service. */
export async function withAtlasV2Browser(root: string, databaseUrl: string, run: (browser: Browser, base: string) => Promise<void>) {
  assert.ok(new URL(databaseUrl).hostname === "127.0.0.1" && new URL(databaseUrl).pathname === "/serrian_atlas_v2_dev");
  const cached = JSON.parse(await readFile("artifacts/atlas-convergence-restoration/runtime-cache.json", "utf8"));
  assert.equal(cached.packageLockSha256, createHash("sha256").update(await readFile("package-lock.json")).digest("hex"));
  const checkout = await realpath(cached.checkout);
  assert.ok(path.basename(checkout) === "runtime" && ["serrian-atlas-convergence-", "serrian-atlas-v2-"].some(prefix => checkout.startsWith(path.join(tmpdir(), prefix))));
  for (const file of [".env", ".env.local", ".env.development", ".env.development.local"]) assert.equal(existsSync(path.join(checkout, file)), false, "Refuse runtime with an inherited environment file");
  assert.ok(existsSync(path.join(checkout, "node_modules/next/dist/bin/next")));
  const inputs = [...new Set(execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "src", "data", "public", "scripts", "drizzle", "ops", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "tsconfig.website.json", "postcss.config.mjs"], { encoding: "utf8", windowsHide: true }).split("\0").filter(Boolean))].sort();
  const digest = createHash("sha256");
  for (const file of inputs) { const target = path.resolve(checkout, file); assert.ok(target.startsWith(checkout + path.sep)); const bytes = await readFile(file); digest.update(file + "\0").update(bytes); await mkdir(path.dirname(target), { recursive: true }); await copyFile(file, target); }
  await copyFile("next-env.d.ts", path.join(checkout, "next-env.d.ts"));
  const port = await atlasFreePort(), base = `http://127.0.0.1:${port}`, dist = ".next-atlas-v2-development";
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "development", DATABASE_URL: databaseUrl, BETTER_AUTH_URL: base, BETTER_AUTH_SECRET: "atlas-v2-owned-session-secret-not-an-owner-credential", BETTER_AUTH_TRUSTED_ORIGINS: base, SERRIAN_TEST_NEXT_DIST_DIR: dist, NEXT_TELEMETRY_DISABLED: "1", SERRIAN_TERRAIN_ROOT: path.join(root, "terrain"), SERRIAN_RASTER_ROOT: path.join(root, "raster"), SERRIAN_ASSET_ROOT: path.join(root, "assets") };
  delete env.NODE_TEST_CONTEXT;
  const fonts = path.resolve("artifacts/regions-s42-build-error/cached-font-responses.cjs");
  if (existsSync(fonts)) env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES = fonts;
  const log = createWriteStream("artifacts/atlas-v2/pass-1c-browser-runtime.log", { flags: "a" });
  let server: ChildProcess | undefined, browser: Browser | undefined;
  await writeFile("artifacts/atlas-v2/last-owned-browser.json", JSON.stringify({ checkout, root, port, base, dist, sourceSha256: digest.digest("hex") }, null, 2));
  try {
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: checkout, env, windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
    server.stdout!.pipe(log, { end: false }); server.stderr!.pipe(log, { end: false });
    const deadline = Date.now() + 180000; let ready = false;
    while (Date.now() < deadline) { if (server.exitCode !== null) throw Error("Owned Next runtime stopped; inspect pass-1c-browser-runtime.log"); try { ready = (await fetch(`${base}/login`, { signal: AbortSignal.timeout(4000) })).ok; } catch { /* Startup only. */ } if (ready) break; await new Promise(resolve => setTimeout(resolve, 500)); }
    assert.ok(ready, "Owned runtime startup deadline exceeded");
    browser = await chromium.launch({ executablePath: process.env.SERRIAN_TEST_CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
    await run(browser, base);
  } finally {
    await browser?.close();
    if (server?.pid && server.exitCode === null) {
      if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      else process.kill(-server.pid, "SIGTERM");
    }
    log.end();
    const stopDeadline = Date.now() + 15000;
    let stopped = false;
    while (Date.now() < stopDeadline) { try { await fetch(`${base}/login`, { signal: AbortSignal.timeout(500) }); } catch { stopped = true; break; } await new Promise(resolve => setTimeout(resolve, 200)); }
    assert.ok(stopped, "Owned runtime port is still serving after cleanup");
  }
}
