/** Owned, random loopback PostgreSQL only. Never loads .env.local or owner data. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

export async function atlasFreePort() {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
  const address = listener.address(); assert.ok(address && typeof address === "object");
  await new Promise<void>(resolve => listener.close(() => resolve()));
  assert.ok(![3000, 3001, 5432, 5433].includes(address.port)); return address.port;
}
export async function atlasMigrationFolder(root: string, last: number) {
  const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
  journal.entries = journal.entries.filter((e: { idx: number }) => e.idx <= last);
  const folder = path.join(root, `migrations-through-${last}`); await mkdir(path.join(folder, "meta"), { recursive: true });
  await writeFile(path.join(folder, "meta/_journal.json"), JSON.stringify(journal));
  for (const e of journal.entries) await copyFile(`drizzle/${e.tag}.sql`, path.join(folder, `${e.tag}.sql`));
  return folder;
}
export async function withAtlasV2Database(run: (fixture: { pool: pg.Pool; root: string; port: number; databaseUrl: string; migrateCurrent: () => Promise<void>; quiesce:()=>Promise<void> }) => Promise<void>, baseline = 167, options: { productionLocale?: boolean } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "serrian-atlas-v2-")), data = path.join(root, "postgres"), port = await atlasFreePort();
  assert.ok(path.resolve(data).startsWith(path.resolve(tmpdir()) + path.sep));
  const bin = process.env.SERRIAN_TEST_POSTGRES_BIN ?? (process.platform === "win32" ? "C:/Program Files/PostgreSQL/18/bin" : "");
  const executable = (name: string) => bin ? path.join(bin, `${name}${process.platform === "win32" ? ".exe" : ""}`) : name;
  const databaseUrl = `postgresql://postgres@127.0.0.1:${port}/serrian_atlas_v2_dev`;
  let started = false, pool: pg.Pool | undefined,poolsClosed=false;
  async function quiesce(){if(pool&&!poolsClosed){poolsClosed=true;const application=await import("../src/db");await application.pool.end();await pool.end();}}
  await mkdir("artifacts/atlas-v2", { recursive: true });
  await writeFile("artifacts/atlas-v2/last-owned-database.json", JSON.stringify({ root, data, port, databaseUrl, baseline }, null, 2));
  const previousUrl = process.env.DATABASE_URL;
  const storageVariables={SERRIAN_TERRAIN_ROOT:"terrain",SERRIAN_RASTER_ROOT:"raster",SERRIAN_ASSET_ROOT:"assets"};
  const previousStorage=Object.fromEntries(Object.keys(storageVariables).map(key=>[key,process.env[key]]));
  try {
    const postgresEnv={...process.env};
    if(options.productionLocale){
      assert.equal(process.platform,"linux","Production locale rehearsal requires the reviewed Linux runtime");
      const locales=path.join(root,"locales");await mkdir(locales);execFileSync("localedef",["--no-archive","--inputfile","en_US","--charmap","UTF-8",path.join(locales,"en_US.UTF-8")],{windowsHide:true,stdio:"pipe"});postgresEnv.LOCPATH=locales;
    }
    execFileSync(executable("initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C"], { env:postgresEnv, windowsHide: true, stdio: "pipe" });
    // Hosted PG packages default to a postgres-owned /var/run socket path.
    // This cluster uses its own private temporary socket directory and TCP port.
    if(process.platform!=="win32")assert.match(root,/^[a-zA-Z0-9_./-]+$/);
    const sockets=process.platform==="win32"?"":` -k ${root}`;
    execFileSync(executable("pg_ctl"), ["-D", data, "-l", path.join(root, "postgres.log"), "-o", `-h 127.0.0.1 -p ${port}${sockets}`, "-w", "start"], { env:postgresEnv, windowsHide: true, stdio: "ignore" }); started = true;
    const admin = new pg.Pool({ connectionString: `postgresql://postgres@127.0.0.1:${port}/postgres` });
    try { await admin.query(options.productionLocale?"create database serrian_atlas_v2_dev with template template0 encoding 'UTF8' locale_provider libc lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'":"create database serrian_atlas_v2_dev"); } finally { await admin.end(); }
    pool = new pg.Pool({ connectionString: databaseUrl });
    if(options.productionLocale)assert.deepEqual((await pool.query("select datlocprovider provider,datcollate collate,datctype ctype,datlocale locale,datcollversion version from pg_database where datname=current_database()")).rows[0],{provider:"c",collate:"en_US.UTF-8",ctype:"en_US.UTF-8",locale:null,version:"2.39"});
    await migrate(drizzle(pool), { migrationsFolder: await atlasMigrationFolder(root, baseline) });
    process.env.DATABASE_URL = databaseUrl;
    for(const[key,directory]of Object.entries(storageVariables))process.env[key]=path.join(root,directory);
    await run({ pool, root, port, databaseUrl, quiesce, migrateCurrent: async () => { await migrate(drizzle(pool!), { migrationsFolder: "drizzle" }); } });
  } catch (error) {
    if(!started)console.error((await readFile(path.join(root,"postgres.log"),"utf8").catch(()=>"No owned PostgreSQL startup log.")).slice(-12000));
    await writeFile(path.join(root, "failure.txt"), error instanceof Error ? error.stack ?? error.message : String(error));
    throw error;
  } finally {
    // Services import the one process-owned pool only after DATABASE_URL is set.
    await quiesce();
    if (previousUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previousUrl;
    for(const[key,value]of Object.entries(previousStorage))if(value===undefined)delete process.env[key];else process.env[key]=value;
    if (started) {
      const pid = (await readFile(path.join(data, "postmaster.pid"), "utf8")).trimEnd().split(/\r?\n/);
      assert.equal(path.resolve(pid[1]), path.resolve(data), "Owned data mismatch; refuse stopping another service");
      assert.equal(Number(pid[3]), port, "Owned port mismatch; refuse stopping another service");
      execFileSync(executable("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], { windowsHide: true, stdio: "ignore" });
      const listener = createServer(); await new Promise<void>((resolve, reject) => { listener.once("error", reject); listener.listen(port, "127.0.0.1", () => listener.close(() => resolve())); });
    }
  }
}
