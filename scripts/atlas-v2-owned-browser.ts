import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHash,randomUUID } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, type Browser } from "playwright-core";
import { atlasFreePort } from "./atlas-v2-disposable-fixture";

/** Runs this main checkout's current inputs in an owned temporary runtime.
 * Never loads owner environment files, uses their .next, or restarts a service. */
export async function withAtlasV2Browser(root: string, databaseUrl: string, run: (browser: Browser, base: string, serverMemory:()=>Promise<{bytes:number;scope:string}>) => Promise<void>, options:{artworkWrites?:boolean;artworkReadObjects?:string[];softwareRendering?:boolean;authSecret?:string}={}) {
  assert.ok(new URL(databaseUrl).hostname === "127.0.0.1" && new URL(databaseUrl).pathname === "/serrian_atlas_v2_dev");
  const image=process.env.SERRIAN_ATLAS_V2_TEST_IMAGE;
  let checkout:string;
  if(image){
    assert.equal(process.platform,"linux");assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.RUNNER_ENVIRONMENT,"github-hosted");
    const commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();assert.equal(image,`serriantide:${commit}`);
    assert.equal(execFileSync("docker",["image","inspect","--format",'{{index .Config.Labels "org.opencontainers.image.revision"}}',image],{encoding:"utf8"}).trim(),commit);
    checkout=await realpath(process.cwd());
  }else{
    const cached = JSON.parse(await readFile("artifacts/atlas-convergence-restoration/runtime-cache.json", "utf8"));
    assert.equal(cached.packageLockSha256, createHash("sha256").update(await readFile("package-lock.json")).digest("hex"));
    checkout = await realpath(cached.checkout);
    assert.ok(path.basename(checkout) === "runtime" && ["serrian-atlas-convergence-", "serrian-atlas-v2-"].some(prefix => checkout.startsWith(path.join(tmpdir(), prefix))));
  }
  for (const file of [".env", ".env.local", ".env.development", ".env.development.local"]) assert.equal(existsSync(path.join(checkout, file)), false, "Refuse runtime with an inherited environment file");
  assert.ok(existsSync(path.join(checkout, "node_modules/next/dist/bin/next")));
  const inputs = [...new Set(execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "src", "data", "public", "scripts", "drizzle", "ops", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "tsconfig.website.json", "postcss.config.mjs"], { encoding: "utf8", windowsHide: true }).split("\0").filter(Boolean))].sort();
  const digest = createHash("sha256");
  for (const file of inputs) { const target = path.resolve(checkout, file); assert.ok(target.startsWith(checkout + path.sep)); const bytes = await readFile(file); digest.update(file + "\0").update(bytes); if(!image){await mkdir(path.dirname(target), { recursive: true }); await copyFile(file, target);} }
  if(!image)await copyFile("next-env.d.ts", path.join(checkout, "next-env.d.ts"));
  const port = await atlasFreePort(), base = `http://127.0.0.1:${port}`, dist = ".next-atlas-v2-development";
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "development", DATABASE_URL: databaseUrl, BETTER_AUTH_URL: base, BETTER_AUTH_SECRET: options.authSecret ?? "atlas-v2-owned-session-secret-not-an-owner-credential", BETTER_AUTH_TRUSTED_ORIGINS: base, SERRIAN_TEST_NEXT_DIST_DIR: dist, NEXT_TELEMETRY_DISABLED: "1", SERRIAN_TERRAIN_ROOT: path.join(root, "terrain"), SERRIAN_RASTER_ROOT: path.join(root, "raster"), SERRIAN_ASSET_ROOT: path.join(root, "assets") };
  delete env.NODE_TEST_CONTEXT;
  const fonts = path.resolve("artifacts/regions-s42-build-error/cached-font-responses.cjs");
  if (existsSync(fonts)) env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES = fonts;
  const log = createWriteStream("artifacts/atlas-v2/pass-1c-browser-runtime.log", { flags: "a" });
  let server: ChildProcess | undefined, browser: Browser | undefined;
  const container=`serrian-atlas-v2-${randomUUID()}`;
  await writeFile("artifacts/atlas-v2/last-owned-browser.json", JSON.stringify({ checkout, root, port, base, dist:image?".next":dist,production:!!image,image, sourceSha256: digest.digest("hex") }, null, 2));
  try {
    if(image){
      const args=["run","--rm","--name",container,"--label",`serrian.atlas-v2-owned=${container}`,"--network","host","--read-only","--tmpfs","/tmp:rw,noexec,nosuid,size=128m"];
      const variables:Record<string,string>={DATABASE_URL:databaseUrl,BETTER_AUTH_URL:base,BETTER_AUTH_SECRET:env.BETTER_AUTH_SECRET!,BETTER_AUTH_TRUSTED_ORIGINS:base,NODE_ENV:"production",NEXT_TELEMETRY_DISABLED:"1"};
      assert.ok(path.resolve(root).startsWith(path.join(tmpdir(),"serrian-atlas-v2-")),"Only the owned fixture may receive writable artwork storage");
      for(const[kind,variable]of [["terrain","SERRIAN_TERRAIN_ROOT"],["assets","SERRIAN_ASSET_ROOT"],["raster","SERRIAN_RASTER_ROOT"]]){
        const directory=path.join(root,kind);await mkdir(directory,{recursive:true});
        const writable=kind==="assets"&&options.artworkWrites;
        if(writable)execFileSync("docker",["run","--rm","--network","none","--read-only","--user","0","--mount",`type=bind,src=${directory},dst=/owned-assets`,image,"node","-e","const f=require('node:fs');if(f.readdirSync('/owned-assets').length)throw Error('Expected empty owned artwork root');f.chownSync('/owned-assets',1000,1000);f.chmodSync('/owned-assets',0o700)"],{stdio:"pipe"});
        if(kind==="assets"&&options.artworkReadObjects?.length){
          assert.ok(!writable&&options.artworkReadObjects.length<=8&&options.artworkReadObjects.every(hash=>/^[a-f0-9]{64}$/.test(hash)));
          const transfer=`const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
            const root='/owned-assets', hashes=process.argv.slice(1), directories=new Set([root,root+'/objects']);
            const files=hashes.map(hash=>{const dir=root+'/objects/'+hash.slice(0,2);directories.add(dir);return [dir+'/'+hash,hash];});
            for(const dir of directories){assert.equal(fs.realpathSync(dir),dir);assert.ok(fs.lstatSync(dir).isDirectory());}
            for(const [file,hash] of files){assert.equal(fs.realpathSync(file),file);assert.ok(fs.lstatSync(file).isFile());assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash);}
            for(const dir of directories)fs.chownSync(dir,1000,1000);
            for(const [file]of files)fs.chownSync(file,1000,1000);`;
          execFileSync("docker",["run","--rm","--network","none","--read-only","--user","0","--mount",`type=bind,src=${directory},dst=/owned-assets`,image,"node","-e",transfer,...options.artworkReadObjects],{stdio:"pipe"});
        }
        args.push("--mount",`type=bind,src=${directory},dst=/owned/${kind}${writable?"":",readonly"}`);variables[variable]=`/owned/${kind}`;
      }
      for(const[key,value]of Object.entries(variables))args.push("--env",`${key}=${value}`);
      args.push(image,"node","node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port));
      server=spawn("docker",args,{cwd:checkout,windowsHide:true,stdio:["ignore","pipe","pipe"]});
    }else server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: checkout, env, windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
    server.stdout!.pipe(log, { end: false }); server.stderr!.pipe(log, { end: false });
    const deadline = Date.now() + 180000; let ready = false;
    while (Date.now() < deadline) { if (server.exitCode !== null) throw Error("Owned Next runtime stopped; inspect pass-1c-browser-runtime.log"); try { ready = (await fetch(`${base}/login`, { signal: AbortSignal.timeout(4000) })).ok; } catch { /* Startup only. */ } if (ready) break; await new Promise(resolve => setTimeout(resolve, 500)); }
    assert.ok(ready, "Owned runtime startup deadline exceeded");
    const executablePath=process.env.SERRIAN_TEST_CHROME??(process.platform==="win32"?"C:/Program Files/Google/Chrome/Application/chrome.exe":undefined);
    browser = await chromium.launch({...(executablePath?{executablePath}:{}),headless: true,...(options.softwareRendering?{args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}:{}) });
    await run(browser, base, async()=>{
      if(image){const bytes=Number(execFileSync("docker",["exec",container,"node","-e","process.stdout.write(require('node:fs').readFileSync('/sys/fs/cgroup/memory.current','utf8').trim())"],{windowsHide:true,encoding:"utf8"}).trim());assert.ok(Number.isSafeInteger(bytes)&&bytes>0);return{bytes,scope:"owned production container cgroup current"};}
      if(process.platform==="win32"){
        const raw=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",`$atlasPid=(Get-NetTCPConnection -LocalPort ${port} -State Listen | Select-Object -First 1).OwningProcess; $atlasProcess=Get-CimInstance Win32_Process -Filter "ProcessId=$atlasPid"; [pscustomobject]@{command=$atlasProcess.CommandLine;bytes=(Get-Process -Id $atlasPid).WorkingSet64}|ConvertTo-Json -Compress`],{windowsHide:true,encoding:"utf8"});
        const result=JSON.parse(raw);assert.ok(String(result.command).toLowerCase().includes(checkout.toLowerCase()),"Refuse measuring an unrelated listener");assert.ok(Number.isSafeInteger(result.bytes)&&result.bytes>0);return{bytes:result.bytes,scope:"owned Next.js development listener RSS"};
      }
      const status=await readFile(`/proc/${server!.pid}/status`,"utf8"),match=status.match(/^VmRSS:\s+(\d+) kB$/m);assert.ok(match);return{bytes:Number(match[1])*1024,scope:"owned development runtime launcher RSS"};
    });
  } finally {
    await browser?.close();
    if(image&&server?.pid&&server.exitCode===null){
      assert.equal(execFileSync("docker",["inspect","--format",'{{index .Config.Labels "serrian.atlas-v2-owned"}}',container],{encoding:"utf8"}).trim(),container);
      execFileSync("docker",["rm","--force",container],{stdio:"ignore"});
    }else if (server?.pid && server.exitCode === null) {
      if (process.platform === "win32") {
        const state=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",`Get-CimInstance Win32_Process -Filter 'ProcessId=${server.pid}' | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress`],{windowsHide:true,encoding:"utf8"}).trim();
        if(state){const process=JSON.parse(state);assert.equal(process.ProcessId,server.pid);assert.ok(process.CommandLine.includes("node_modules/next/dist/bin/next")&&new RegExp(`--port[\\s\"]+${port}(?:\\s|\"|$)`).test(process.CommandLine),"Refuse stopping a reused or unrelated process");try{execFileSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });}catch(error){const remaining=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",`Get-CimInstance Win32_Process -Filter 'ProcessId=${server.pid}' | Select-Object ProcessId | ConvertTo-Json -Compress`],{windowsHide:true,encoding:"utf8"}).trim();if(remaining)throw error;/* Proven exited parent; the owned port must still close below. */}}
      }
      else process.kill(-server.pid, "SIGTERM");
    }
    log.end();
    const stopDeadline = Date.now() + 15000;
    let stopped = false;
    while (Date.now() < stopDeadline) { try { await fetch(`${base}/login`, { signal: AbortSignal.timeout(500) }); } catch { stopped = true; break; } await new Promise(resolve => setTimeout(resolve, 200)); }
    assert.ok(stopped, "Owned runtime port is still serving after cleanup");
  }
}
