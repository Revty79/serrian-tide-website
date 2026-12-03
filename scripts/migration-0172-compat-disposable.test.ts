import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { mkdir } from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { once } from "node:events";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { atlasFreePort, atlasMigrationFolder, withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { checkContinuityUnitSchema } from "../ops/migration-0172-check.mjs";
import { migrationHashes } from "./environment/migration-hashes";

async function main() {
  const tag = "0172_world_continuity_unit_updates", published = (await readFile(`drizzle/${tag}.sql`, "utf8")).replaceAll("\r\n", "\n");
  assert.equal(createHash("sha256").update(published).digest("hex"), "56b78b1389735f0fb07633b6d048266537898a6a2421e17103ae15bc37c2043c");
  const mixed = published.slice(0, -1) + "\r\n", mixedHash = createHash("sha256").update(mixed).digest("hex");
  assert.equal(mixedHash, "704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0");
  await withAtlasV2Database(async ({ pool, root, databaseUrl }) => {
    await pool.query('insert into "user"(id,name,email,username)values(\'compat-owner\',\'Retained owner\',\'compat@example.invalid\',\'compat-owner\')');
    const users = (await pool.query('select to_jsonb(u) data from "user" u order by id')).rows;
    const folder = await atlasMigrationFolder(root, 172);
    await writeFile(path.join(folder, tag + ".sql"), mixed);
    await migrate(drizzle(pool), { migrationsFolder: folder });
    const ledger = (await pool.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id")).rows;
    assert.equal(ledger.length, 173); assert.equal(ledger[172].hash, mixedHash);
    assert.deepEqual((await pool.query('select to_jsonb(u) data from "user" u order by id')).rows, users);
    const inspect = async () => { const client = await pool.connect(); try { await client.query("begin isolation level repeatable read read only"); return await checkContinuityUnitSchema(client, published); } finally { await client.query("rollback"); client.release(); } };
    const valid = await inspect();
    for (const [fault, repair] of [
      ["alter table world_continuity_unit disable trigger world_continuity_unit_identity", "alter table world_continuity_unit enable trigger world_continuity_unit_identity"],
      ["alter table world_continuity_unit alter column source_hash drop not null", "alter table world_continuity_unit alter column source_hash set not null"],
      ["drop index world_continuity_unit_release", "create index world_continuity_unit_release on world_continuity_unit(context_id,release_id)"],
      ["alter table world_continuity_unit drop constraint world_continuity_unit_source_hash", "alter table world_continuity_unit add constraint world_continuity_unit_source_hash check(source_hash ~ '^[a-f0-9]{64}$')"],
    ]) { await pool.query(fault); await assert.rejects(inspect); await pool.query(repair); await inspect(); }
    const originalBody = /CREATE FUNCTION world_continuity_unit_guard\(\) RETURNS trigger LANGUAGE plpgsql AS \$\$([\s\S]*?)\$\$;/.exec(published)![1];
    await pool.query("create or replace function world_continuity_unit_guard() returns trigger language plpgsql as $$BEGIN RETURN NEW; END$$");
    await assert.rejects(inspect); await pool.query(`create or replace function world_continuity_unit_guard() returns trigger language plpgsql as $$${originalBody}$$`); await inspect();
    assert.deepEqual((await pool.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id")).rows, ledger, "Diagnostics never alter the ledger");
    assert(migrationHashes(Buffer.from(published), tag).includes(ledger[172].hash));
    assert(!migrationHashes(Buffer.from(published + "\n-- changed SQL\n"), tag).includes(ledger[172].hash));
    let actualApplicationHealth = false;
    if (process.argv.includes("--application")) {
      // Preserve the actual historical mixed ledger while applying only later
      // migrations required by the exact application under test.
      await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
      assert.deepEqual((await pool.query("select hash,created_at::text from drizzle.__drizzle_migrations order by id limit 173")).rows, ledger);
      assert.equal(process.env.GITHUB_ACTIONS, "true"); assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
      const application = process.env.SERRIAN_INFRA_TEST_RELEASE!; assert.equal(application, "/app");
      const port = await atlasFreePort(), log = createWriteStream(path.join(root, "mixed-signed-application.log"));
      for (const variable of ["SERRIAN_TERRAIN_ROOT", "SERRIAN_ASSET_ROOT", "SERRIAN_RASTER_ROOT"]) await mkdir(process.env[variable]!, { recursive: true, mode: 0o700 });
      let child: ChildProcess | undefined;
      try {
        child = spawn(process.execPath, ["ops/website-start.mjs"], { cwd: application, detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "production", DATABASE_URL: databaseUrl, PORT: String(port), SERRIAN_WEBSITE_LISTEN: "127.0.0.1", BETTER_AUTH_URL: "http://localhost:3003", BETTER_AUTH_TRUSTED_ORIGINS: "http://127.0.0.1:3003", BETTER_AUTH_SECRET: "owned-mixed-0172-application-only-secret-value" } });
        child.stdout!.pipe(log, { end: false }); child.stderr!.pipe(log, { end: false });
        const deadline = Date.now() + 90000;
        while (Date.now() < deadline) { assert.equal(child.exitCode, null, "Exact application startup refused the mixed ledger; retain owned log"); try { const response = await fetch(`http://127.0.0.1:${port}/login`, { signal: AbortSignal.timeout(3000) }); if (response.ok && response.headers.get("x-powered-by") === "Next.js" && (await response.text()).includes("<html")) { actualApplicationHealth = true; break; } } catch { /* bounded owned startup */ } await new Promise(resolve => setTimeout(resolve, 300)); }
        assert(actualApplicationHealth, "Actual application startup did not become healthy");
      } finally { if (child?.pid && child.exitCode === null) { process.kill(-child.pid, "SIGTERM"); await once(child, "exit"); } log.end(); }
    }
    console.log(JSON.stringify({ passed: true, actualMixedMigration: true, populatedUserExact: true, ledgerUnchangedByReadOnlyDiagnostics: true, valid, negativeSchemaCases: 5, actualApplicationHealth, productionAccess: false }));
  });
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
