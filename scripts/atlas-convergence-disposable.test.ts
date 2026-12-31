/** Owned loopback fixtures only. Never reads .env.local, restores a backup, or accesses owner services. */
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { chromium, type APIResponse, type Browser, type BrowserContext } from "playwright-core";
import { activeJourney, preparationJourney, type RestorationHarness } from "./atlas-convergence-journey";
import { retirementJourney } from "./atlas-convergence-retirement-journey";
import { integrationJourney } from "./atlas-convergence-integration-journey";

const stage = process.env.SERRIAN_RESTORATION_PASS ?? "C";
const pass4=process.env.SERRIAN_TABLETOP_PASS_FOUR==="1";
const sessionOnly=["S","IMPROVOPT","REOPENOPT"].includes(stage);
const pass6=process.env.SERRIAN_TABLETOP_PASS_SIX==="1";
const pass8=pass6&&process.env.SERRIAN_TABLETOP_PASS_EIGHT==="1";
const scenes=["ASSIST","QUEST","TRAP","VEIL","CLUE","LIGHT","FOG"];
const fights=[...scenes,"PACK","BATTLE","TACTIC","STRIKE","SWING","FIRE","LOAD","SPELL","CIRCLE","TACTICCIRCLE","RULINGS","EXPOSURE","POWER","DELAY","CAST","AUTO","ADJUST","AWARD","BURST","ABANDON","CROSS","ARMOR","CLAIM","PACE","MASK","SENTRY"];
const battle=pass8&&fights.some(name=>stage===name||stage===name+"OPT");
const living=pass6&&["DOOR","PEOPLE","MARKET","TOWN","TOWNOPT","TOWNLIVE","TOWNLIVEOPT"].includes(stage);
const mapped=living||pass6&&["MERCHANT","MERCHANTOPT","A","B","WALK","WALKOPT","BIGOPT","CROWDOPT","O","MAP194","CAMP","LINK","WORLDOPT","CREATURE","CRELOPT"].includes(stage);
const multi=pass4 && (battle||mapped||["M","N","Q","R"].includes(stage));
assert.ok(multi || ["C", "D", "E", "F"].includes(stage) || (sessionOnly && process.env.SERRIAN_TABLETOP_PASS_THREE==="1"));
const production = (sessionOnly && stage.endsWith("OPT")) || (battle&&stage.endsWith("OPT")) || stage === "F" || (living && process.env.SERRIAN_RESTORATION_REUSE_PRODUCTION==="1") || ["MERCHANTOPT","N","Q","O","WALKOPT","BIGOPT","CROWDOPT","WORLDOPT","CRELOPT","TOWNOPT","TOWNLIVEOPT"].includes(stage);
const reuseProduction = production && process.env.SERRIAN_RESTORATION_REUSE_PRODUCTION === "1";
// Keep the rebuild baseline separate from the historical restoration evidence
// and the runtime used by the independent Atlas V2 browser fixtures.
const rebuild = process.env.SERRIAN_TABLETOP_REBUILD_AUDIT === "1";
const pass3 = process.env.SERRIAN_TABLETOP_PASS_THREE==="1";
const evidence = path.resolve(pass8?"artifacts/phase0-convergence/tabletop-p8":living||process.env.SERRIAN_TABLETOP_PASS_SEVEN==="1"?"artifacts/phase0-convergence/tabletop-p7":pass6 ? "artifacts/phase0-convergence/tabletop-p6" : pass4 ? "artifacts/phase0-convergence/tabletop-p4" : pass3 ? "artifacts/phase0-convergence/tabletop-p3" : rebuild ? "artifacts/phase0-convergence/tabletop-p2" : "artifacts/atlas-convergence-restoration");
const out = path.join(evidence, stage);
const password = "Restoration-Owned-Fixture-Only!";
async function freePort() {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
  const address = listener.address(); assert.ok(address && typeof address === "object");
  await new Promise<void>(resolve => listener.close(() => resolve()));
  assert.ok(![3000, 3001, 5432, 5433].includes(address.port)); return address.port;
}
async function main() {
  if (rebuild && existsSync(out)) {
    assert.equal(path.dirname(out),evidence);
    await rename(out,path.join(evidence,stage+"-"+Date.now()));
  }
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), "serrian-atlas-convergence-")), data = path.join(root, "postgres");
  const dbPort = await freePort(), appPort = await freePort(); assert.notEqual(dbPort, appPort);
  const base = `http://127.0.0.1:${appPort}`, databaseUrl = `postgresql://postgres@127.0.0.1:${dbPort}/serrian_combat_completion_dev`;
  const pgBin = process.env.SERRIAN_TEST_POSTGRES_BIN ?? "C:/Program Files/PostgreSQL/18/bin";
  const executable = (name: string) => path.join(pgBin, `${name}${process.platform === "win32" ? ".exe" : ""}`);
  const cacheFile = path.join(evidence, "runtime-cache.json");
  let checkout = path.join(root, "runtime");
  try {
    const previous = JSON.parse(await readFile(cacheFile, "utf8"));
    if (previous.packageLockSha256 === createHash("sha256").update(await readFile("package-lock.json")).digest("hex")) checkout = previous.checkout;
  } catch { /* First owned runtime; never reuse owner .next or environment. */ }
  assert.ok(path.resolve(checkout).startsWith(path.resolve(tmpdir(), "serrian-atlas-convergence-")) && path.basename(checkout) === "runtime");
  await mkdir(checkout, { recursive: true });
  for(const name of [".env",".env.local",".env.development",".env.development.local",".env.production",".env.production.local"])assert.ok(!existsSync(path.join(checkout,name)),"Refuse inherited application environment");
  const inputs = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "src", "data", "public", "scripts", "drizzle", "ops", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "tsconfig.website.json", "postcss.config.mjs"], { encoding: "utf8", windowsHide: true }).split("\0").filter(Boolean).sort();
  // Bound filesystem work in both passes and retain the exact sorted byte
  // stream. A failed read must settle every in-flight write before refusal.
  async function hashInputs(copy:(file:string)=>Promise<Buffer>){
    const hash=createHash("sha256");
    for(let i=0;i<inputs.length;i+=8){
      const batch=inputs.slice(i,i+8);
      const results=await Promise.allSettled(batch.map(copy));
      for(const [j,result] of results.entries()){
        if(result.status==="rejected")throw result.reason;
        hash.update(batch[j]+"\0").update(result.value);
      }
    }
    return hash.digest("hex");
  }
  const sourceSha256=await hashInputs(async file=>{
    const bytes = await readFile(file), target = path.resolve(checkout, file);
    assert.ok(target.startsWith(checkout + path.sep));
    // Observer-only repairs may reuse a tested production build. All source,
    // assets, data, migrations, operator code, package and build configuration
    // inputs must remain exact. Next's own generated type inclusions are omitted.
    if (reuseProduction && !file.startsWith("scripts/") && file !== "tsconfig.json") assert.deepEqual(await readFile(target),bytes,`Changed production input: ${file}`);
    if (reuseProduction && file === "tsconfig.json") {
      const prior=JSON.parse(await readFile(target,"utf8")), current=JSON.parse(bytes.toString("utf8"));
      prior.include=prior.include.filter((entry:string)=>!entry.startsWith(".next-restoration-"));
      assert.deepEqual(prior,current,"Changed production TypeScript configuration");
    }
    await mkdir(path.dirname(target), { recursive: true }); // Write the captured bytes, so old checkout modification times do not
    // make the disposable files appear abandoned to temporary-file cleanup.
    await writeFile(target,bytes);
    return bytes;
  });
  await copyFile("next-env.d.ts", path.join(checkout, "next-env.d.ts"));
  const dist = production ? (rebuild ? ".next" : ".next-restoration-production") : ".next-restoration-development";
  await writeFile(path.join(out, "owned-environment.json"), JSON.stringify({ root, data, dbPort, appPort, base, checkout, dist, sourceSha256 }, null, 2));
  const environment: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: production ? "production" : "development", DATABASE_URL: databaseUrl, BETTER_AUTH_URL: base, BETTER_AUTH_SECRET: "restoration-owned-session-secret-not-an-owner-credential", BETTER_AUTH_TRUSTED_ORIGINS: base, SERRIAN_TEST_NEXT_DIST_DIR: dist, NEXT_TELEMETRY_DISABLED: "1", SERRIAN_TERRAIN_ROOT: path.join(root, "terrain"), SERRIAN_RASTER_ROOT: path.join(root, "raster"), SERRIAN_ASSET_ROOT: path.join(root, "assets") };
  delete environment.NODE_TEST_CONTEXT; delete environment.SERRIAN_BUILD_SEQUENTIAL_CHECKS;
  const fontMock = path.resolve("artifacts/regions-s42-build-error/cached-font-responses.cjs");
  if (pass4) delete environment.NEXT_FONT_GOOGLE_MOCKED_RESPONSES;
  else if (!environment.NEXT_FONT_GOOGLE_MOCKED_RESPONSES && existsSync(fontMock)) environment.NEXT_FONT_GOOGLE_MOCKED_RESPONSES = fontMock;
  const log = createWriteStream(path.join(out, "runtime.log"), { flags: "a" });
  const execute = (args: string[]) => new Promise<void>((resolve, reject) => { const child = spawn(process.execPath, args, { cwd: checkout, env: environment, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); child.stdout!.pipe(log, { end: false }); child.stderr!.pipe(log, { end: false }); child.once("error", reject); child.once("exit", code => code === 0 ? resolve() : reject(Error(`Owned command failed (${code}): ${args.join(" ")}; see runtime.log`))); });
  let started = false, pool: pg.Pool | undefined, appPool: pg.Pool | undefined, browser: Browser | undefined, server: ChildProcess | undefined;
  const groups: string[] = [], errors: string[] = [];
  const transport:{at:number;kind:string;path?:string;method?:string;message?:string}[]=[];
  try {
    execFileSync(executable("initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C"], { windowsHide: true, stdio: "pipe" });
    execFileSync(executable("pg_ctl"), ["-D", data, "-l", path.join(root, "postgres.log"), "-o", `-h 127.0.0.1 -p ${dbPort}`, "-w", "start"], { windowsHide: true, stdio: "ignore" }); started = true;
    const admin = new pg.Pool({ connectionString: `postgresql://postgres@127.0.0.1:${dbPort}/postgres` }); try { await admin.query("CREATE DATABASE serrian_combat_completion_dev"); } finally { await admin.end(); }
    pool = new pg.Pool({ connectionString: databaseUrl });
    let migrationsFolder="drizzle";
    if(pass6&&stage==="MAP194"){
      const journal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8"));
      assert.equal(journal.entries[194].tag,"0194_tabletop_map_state");
      journal.entries=journal.entries.slice(0,194);
      migrationsFolder=path.join(root,"through-0193");
      await mkdir(path.join(migrationsFolder,"meta"),{recursive:true});
      await writeFile(path.join(migrationsFolder,"meta","_journal.json"),JSON.stringify(journal));
      for(const {tag} of journal.entries)await copyFile("drizzle/"+tag+".sql",path.join(migrationsFolder,tag+".sql"));
    }
    await migrate(drizzle(pool),{migrationsFolder});
    Object.assign(process.env, environment, { SERRIAN_DISPOSABLE_COMBAT_SCREENS: "true" });
    const app = await import("../src/db"); appPool = app.pool;
    const { screenFixture } = await import("./fixtures/combat-screens-browser-fixture");
    const fixture = await app.db.transaction(tx => screenFixture(tx, "restoration-main"));
    const retained = await app.db.transaction(tx => screenFixture(tx, "restoration-retained-open"));
    await pool.query("UPDATE campaign_character_profile SET credits_remaining=100 WHERE character_id=$1", [fixture.heroId]);
    if (rebuild) await pool.query("UPDATE campaign SET name='The Shattered Coast' WHERE id=$1",[fixture.campaignId]);
    // Synthetic completed history is fixture setup, not an executed combat outcome.
    await pool.query("UPDATE campaign_session SET status='completed',completed_at=now() WHERE id=$1", [fixture.sessionId]);
    await pool.query("UPDATE campaign_session_scene SET status='completed',completed_at=now() WHERE session_id=$1", [fixture.sessionId]);
    await pool.query("UPDATE campaign_session_encounter SET status='completed',completed_at=now() WHERE session_id=$1", [fixture.sessionId]);
    await pool.query("UPDATE campaign_session_encounter_initiative SET status='closed',closed_at=now() WHERE encounter_id=$1", [fixture.encounterId]);
    const hashed = await hashPassword(password);
    const actors = new Map<string, string>([["god", fixture.godId], ["player", fixture.playerId], ["all", retained.godId]]);
    for (const [name, roles] of [["admin", ["admin"]], ["outsider", ["god"]], ["roleless", []], ["god-player", ["god", "player"]], ["admin-player", ["admin", "player"]], ["admin-god", ["admin", "god"]]] as const) {
      const id = `restoration-${name}`; actors.set(name, id);
      await pool.query('INSERT INTO "user"(id,name,email,email_verified,username,display_username) VALUES($1,$1,$2,true,$1,$1)', [id, `${id}@example.invalid`]);
      await pool.query("INSERT INTO account(id,issuer,account_id,provider_id,user_id,password,updated_at) VALUES($1,'local:credential',$2,'credential',$2,$3,now())", [`${id}-credential`, id, hashed]);
      for (const role of roles) await pool.query("INSERT INTO user_role(user_id,role) VALUES($1,$2)", [id, role]);
    }
    await pool.query("INSERT INTO user_role(user_id,role) VALUES($1,'admin'),($1,'player') ON CONFLICT DO NOTHING", [retained.godId]);
    for (const id of [...actors.values(), retained.playerId]) await pool.query("UPDATE account SET password=$1 WHERE user_id=$2 AND provider_id='credential'", [hashed, id]);
    let peerCharacterId: number | undefined;
    if (stage === "F" || rebuild) {
      await pool.query("INSERT INTO campaign_player(campaign_id,user_id) VALUES($1,'restoration-admin-player')",[fixture.campaignId]);
      peerCharacterId = (await pool.query("INSERT INTO campaign_character(campaign_id,player_user_id,name) VALUES($1,'restoration-admin-player','Second Voyager') RETURNING id",[fixture.campaignId])).rows[0].id;
      await pool.query("INSERT INTO campaign_character_profile(character_id,race_id,hp_multiplier_steps,base_magic_steps,credits_remaining) SELECT $1,race_id,hp_multiplier_steps,base_magic_steps,100 FROM campaign_character_profile WHERE character_id=$2",[peerCharacterId,fixture.heroId]);
      await pool.query("INSERT INTO campaign_character_attribute(character_id,attribute_key,value) SELECT $1,attribute_key,value FROM campaign_character_attribute WHERE character_id=$2",[peerCharacterId,fixture.heroId]);
      await pool.query("INSERT INTO campaign_character_active_health(character_id,total_damage) VALUES($1,0)",[peerCharacterId]);
      for (const [visibility,label] of [["table","Synthetic retained attack roll"],["god-only","HIDDEN HISTORICAL COMBAT RESULT"]]) await pool.query("INSERT INTO campaign_session_roll(campaign_id,session_id,scene_id,encounter_id,roller_character_id,recorded_by_user_id,method,visibility,purpose_kind,label,result_total) VALUES($1,$2,$3,$4,$5,$6,'entered',$7,'attack',$8,60)",[fixture.campaignId,fixture.sessionId,fixture.sceneId,fixture.encounterId,fixture.heroId,fixture.godId,visibility,label]);
    }
    const table=multi?await (await import("./tabletop-multiplayer-journey")).seedTable(pool,fixture,peerCharacterId!,actors,hashed,stage.startsWith("MERCHANT")?2:stage.startsWith("TOWN")?4:stage.startsWith("CLAIM")?"split":stage==="Q"||stage==="BIGOPT"||stage==="CROWDOPT"):null;
    const chat = await import("../src/features/chat/chat-service");
    for (const entry of [fixture, retained]) { const record = (await pool.query("SELECT name FROM campaign WHERE id=$1", [entry.campaignId])).rows[0]; await app.db.transaction(tx => chat.synchronizeCampaignGeneralChatRoomInTransaction(tx, { campaignId: entry.campaignId, campaignName: record.name })); }
    const worlds = await import("../src/features/worlds/world-service"), terrain = await import("../src/features/worlds/terrain-service");
    const worldId = await worlds.createWorld(fixture.godId, { name: "Preserved fixture World" });
    await worlds.getWorld(fixture.godId, worldId);
    await terrain.changeTerrain(fixture.godId, worldId, { action: "create", requestId: randomUUID(), name: "Retained synthetic map", initial: "land", settings: { gridWidth: 64, gridHeight: 64, widthKm: 1, heightKm: 1 } });
    await writeFile(path.join(out, "environment.json"), JSON.stringify({ root, data, dbPort, appPort, base, checkout, dist, fixture, retained, worldId, sourceSha256 }, null, 2));
    if (!existsSync(path.join(checkout, "node_modules/next/dist/bin/next"))) { const npm = process.env.npm_execpath ?? path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"); await execute([npm, "ci", "--offline", "--include=dev", "--no-audit"]); }
    await writeFile(cacheFile, JSON.stringify({ checkout, packageLockSha256: createHash("sha256").update(await readFile(path.join(checkout,"package-lock.json"))).digest("hex") }));
    const verified=await hashInputs(file=>readFile(path.resolve(checkout,file)));
    assert.equal(verified,sourceSha256,"Owned source changed during setup");
    if (production && !reuseProduction) {
      if (rebuild) {
        // Exercise the three required production phases from ops/build-website.mjs
        // in our owned checkout. There is no release identity for a test build.
        environment.SERRIAN_BUILD_SEQUENTIAL_CHECKS = "1";
        environment.SERRIAN_BUILD_CPUS = "1";
        environment.NODE_OPTIONS = "--max-old-space-size=3328";
        await execute(["node_modules/next/dist/bin/next", "build"]);
        await execute(["node_modules/next/dist/bin/next", "typegen"]);
        await execute(["ops/typecheck-website.mjs", "--project", "tsconfig.website.json", "--noEmit", "--incremental", "false"]);
        delete environment.SERRIAN_BUILD_SEQUENTIAL_CHECKS;
        delete environment.SERRIAN_BUILD_CPUS;
        delete environment.NODE_OPTIONS;
      } else await execute(["node_modules/next/dist/bin/next", "build"]);
    }
    if (reuseProduction) assert.ok((await readFile(path.join(checkout,dist,"BUILD_ID"),"utf8")).trim(),"Missing verified production build");
    const boot=async()=>{
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", production ? "start" : "dev", "--hostname", "127.0.0.1", "--port", String(appPort)], { cwd: checkout, env: environment, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); server.stdout!.pipe(log, { end: false }); server.stderr!.pipe(log, { end: false });
    if(pass4)server.stderr!.on("data",data=>{
      for(const match of String(data).matchAll(/destination stream closed early/g))transport.push({at:Date.now(),kind:match[0]});
    });
    const deadline = Date.now() + 180_000;
    while (true) { assert.equal(server.exitCode, null); try { if ((await fetch(`${base}/login`)).ok) break; } catch { /* Owned startup. */ } assert.ok(Date.now() < deadline, "Owned app must start"); await new Promise(resolve => setTimeout(resolve, 250)); }
    };
    await boot();
    const replaceOwnedServer=async()=>{
      assert.ok(server?.pid && server.exitCode===null);
      const stopped=new Promise<void>(resolve=>server!.once("exit",()=>resolve()));
      if (process.platform==="win32")execFileSync("taskkill",["/pid",String(server.pid),"/t","/f"],{windowsHide:true,stdio:"ignore"});
      else server.kill("SIGTERM");
      await stopped;
      await boot();
    };
    browser = await chromium.launch({ executablePath: process.env.SERRIAN_TEST_CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
    const contexts = new Map<string, BrowserContext>();
    for (const [name, id] of actors) { if(stage.startsWith("MERCHANT")&&!["god","player","outsider"].includes(name))continue; if(["CREATURE","CRELOPT"].includes(stage)&&!["god","player"].includes(name))continue; if(multi && !["god","player","admin-player","outsider"].includes(name) && !name.startsWith("extra-"))continue; if(sessionOnly && !["god","player","admin-player","god-player"].includes(name))continue; const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); context.on("page",page=>page.on("pageerror",error=>{
      errors.push(error.message);
      transport.push({at:Date.now(),kind:"pageerror",path:new URL(page.url()).pathname,message:error.stack??error.message});
    })); const signIn = (): Promise<APIResponse> => context.request.post(`${base}/api/auth/sign-in/email`, { headers: { Origin: base }, data: { email: `${id}@example.invalid`, password } }); let result = await signIn(); for (let retries = 0; result.status() === 429 && retries < 5; retries++) { const seconds = Number(result.headers()["retry-after"] ?? 10); assert.ok(seconds >= 0 && seconds <= 60); await new Promise(resolve => setTimeout(resolve, seconds * 1000 + 100)); result = await signIn(); } assert.equal(result.status(), 200, await result.text()); contexts.set(name, context); }
    contexts.set("anonymous", await browser.newContext());
    if(pass4)for(const context of contexts.values())context.on("requestfailed",request=>{
      if(!request.url().startsWith(base+"/"))return;
      transport.push({at:Date.now(),kind:request.headers().rsc==="1"?"component":request.resourceType(),
        path:new URL(request.url()).pathname,method:request.method(),message:request.failure()?.errorText});
    });
    const complete = (name: string) => { groups.push(name); console.log(`PASS ${name}`); };
    const harness: RestorationHarness = { stage, production, base, out, checkout, dist, pool, browser, contexts, fixture, retained, worldId, errors, complete, peerCharacterId };
    if(table&&stage.startsWith("MERCHANT"))await (await import("./tabletop-adventure-journey")).adventureJourney(harness);
    else if(table&&battle&&scenes.some(stageName=>stage.startsWith(stageName)))await (await import("./tabletop-environment-journey")).environmentJourney(harness,table,replaceOwnedServer);
    else if(table&&battle)await (await import("./tabletop-battle-journey")).battleJourney(harness,table,replaceOwnedServer);
    else if(table&&["CREATURE","CRELOPT"].includes(stage))await (await import("./tabletop-creature-journey")).creatureJourney(harness,table,replaceOwnedServer);
    else if(table&&mapped)await (await import("./tabletop-map-journey")).mapJourney(harness,table,replaceOwnedServer);
    else if(table && stage==="Q") {
      const running=server as ReturnType<typeof spawn>|undefined;
      assert.ok(running?.pid);
      await (await import("./tabletop-scale")).measureTables(harness,table,running.pid);
    } else if(table)await (await import("./tabletop-multiplayer-journey")).multiJourney(harness,table,replaceOwnedServer);
    else {
    if(!sessionOnly)await preparationJourney(harness);
    if (stage !== "C" && !sessionOnly) await activeJourney(harness);
    if (stage === "E" || stage === "F") await retirementJourney(harness);
    if (stage === "F") await integrationJourney(harness);
    if(pass3)await (await import("./tabletop-session-journey")).sessionJourney(harness,replaceOwnedServer);
    }
    if(stage==="WALKOPT"){
      const size=await (await import("./tabletop-compatibility")).compatibility(pool,out);
      harness.complete("Read-only catalog and repeatable contents of "+size+" public tables");
    }
    assert.deepEqual(errors, []);
    await writeFile(path.join(out, "results.json"), JSON.stringify({ passed: true, stage, production, reuseProduction, buildId: production ? (await readFile(path.join(checkout,dist,"BUILD_ID"),"utf8")).trim() : null, sourceSha256, groups, errors, migrations: Number((await pool.query("SELECT count(*) n FROM drizzle.__drizzle_migrations")).rows[0].n), newMigrations: stage==="MAP194"?2:pass6?5:pass4?3:pass3?2:0, sharedDatabaseAccess: false, ownerServiceRestarted: false, physicalDeviceAcceptance: false }, null, 2));
    console.log(`PASS ${stage}: ${groups.length} groups; ${production ? "production" : "DEV StrictMode"}; ${sourceSha256}`);
  } catch(error) {
    await writeFile(path.join(out,"interrupted-results.json"),JSON.stringify({passed:false,stage,production,sourceSha256,groups,errors,error:String(error)},null,2));
    throw error;
  } finally {
    if (browser) await browser.close();
    if (server?.pid && server.exitCode === null) { if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" }); else server.kill("SIGTERM"); }
    if(pass4)await writeFile(path.join(out,"transport.json"),JSON.stringify(transport,null,2));
    log.end(); if (appPool) await appPool.end(); if (pool) await pool.end();
    if (started) execFileSync(executable("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], { windowsHide: true, stdio: "ignore" });
    for (const port of [appPort, dbPort]) { const listener = createServer(); await new Promise<void>((resolve, reject) => { listener.once("error", reject); listener.listen(port, "127.0.0.1", resolve); }); await new Promise<void>(resolve => listener.close(() => resolve())); }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
