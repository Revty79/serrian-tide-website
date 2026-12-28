/** Real Phaser browser benchmark on owned loopback files. No .env/database/server. */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir, cpus, totalmem } from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import type {} from "./atlas-v2-renderer-entry";

async function main() {
const unified=process.argv.includes("--unified");
const output = path.resolve(unified?"artifacts/atlas-v2/unified/benchmark-"+Date.now():"artifacts/atlas-v2/pass-2a-renderer"); await mkdir(output, { recursive: true });
const root = await mkdtemp(path.join(tmpdir(), "serrian-atlas-v2-renderer-"));
await build({ entryPoints: ["scripts/atlas-v2-renderer-entry.ts"], bundle: true, splitting: true, format: "esm", outdir: root, platform: "browser", logLevel: "warning", sourcemap: false });
const server = createServer(async (request, response) => {
  try {
    const name = new URL(request.url!, "http://127.0.0.1").pathname;
    if(unified&&name==="/plane"){
     const edge=Number(new URL(request.url!,"http://127.0.0.1").searchParams.get("edge"));
     assert.ok([128,256,512,768,1024,1536,2048,3072,4096].includes(edge));
     response.setHeader("Content-Type","image/png");
     response.end(await sharp({create:{width:edge,height:edge/2,channels:4,background:"#6699ccbd"}}).png().toBuffer());return;
    }
    if (name === "/") { response.setHeader("Content-Type", "text/html"); response.end('<!doctype html><html><meta charset="utf-8"><title>Owned Atlas renderer benchmark</title><style>html,body{margin:0;background:#191b18;color:#eadfbf;font:16px system-ui}header{height:48px;padding:0 16px;display:flex;align-items:center}#map{width:100vw;height:calc(100vh - 100px)}canvas{display:block}#outside{height:800px}</style><header>Serrian Tide · owned Phaser foundation comparison</header><div id="map"></div><p>Outside-canvas scrolling witness</p><div id="outside"></div><script type="module" src="/atlas-v2-renderer-entry.js"></script></html>'); return; }
    assert(/^\/[a-zA-Z0-9_.-]+\.js$/.test(name) || /^\/atlas-v2\/starter\/v1\/tiles-(32|64|128)\.png$/.test(name));
    if (new URL(request.url!, "http://127.0.0.1").searchParams.get("delay") === "250") await new Promise(resolve => setTimeout(resolve, 250));
    const file = name.endsWith(".png") ? path.resolve("public" + name) : path.join(root, name.slice(1));
    response.setHeader("Content-Type", name.endsWith(".png") ? "image/png" : "text/javascript"); response.end(await readFile(file));
  } catch { response.writeHead(404); response.end(); }
});
await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
const address = server.address(); assert(address && typeof address !== "string");
const browser = await chromium.launch({ headless: true, ...(process.env.SERRIAN_TEST_CHROME ? { executablePath: process.env.SERRIAN_TEST_CHROME } : process.platform === "win32" ? { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" } : {}) });
const result: Record<string, unknown> = { version: 1, host: { platform: process.platform, cpu: cpus()[0]?.model, processors: cpus().length, memoryBytes: totalmem() }, fixture: "identical deterministic artwork, tile layout and object placement at each resolution", limits: { physicalDeviceAcceptance: false, productionEditor: false }, cases: [] };
const pageErrors: string[] = [];
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage(); page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto(`http://127.0.0.1:${address.port}`); await page.waitForFunction(() => window.atlasRendererTest);
  result.browser = await page.evaluate(() => window.atlasRendererTest.hardware());
  if(unified){
   const cases=[];
   for(const backend of ["auto","canvas"] as const)for(const [width,height,edge,count] of [[128,64,0,0],[256,128,0,0],[512,256,0,0],[1024,512,4096,1],[512,1024,0,0],[256,256,0,0],[357,149,0,0],[40,40,0,0],[128,128,0,0],[512,512,0,0],[2048,1024,0,0],[4096,2048,0,0],[512,512,1024,1],[2048,1024,2048,2],[4096,2048,4096,1],[2048,1024,4096,8]]){
    const open=(n=0)=>page.evaluate(o=>window.atlasRendererTest.unified(o.width,o.height,o.edge,o.count,o.backend,o.n),{width,height,edge,count,backend,n});
    const load=await open();
    const repeated=[];
    if(count===8)for(let i=1;i<=4;i++)repeated.push(await open(i));
    await page.evaluate(()=>{const t=window.atlasRendererTest;t.zoom(4);t.zoom(.5);t.zoom(2);});
    await page.waitForTimeout(300);
    await page.locator("canvas").focus();await page.keyboard.down("ArrowRight");
    const pan=await page.evaluate(()=>window.atlasRendererTest.frames(1200));await page.keyboard.up("ArrowRight");
    const stats=await page.evaluate(()=>window.atlasRendererTest.stats());
    const heap=await page.evaluate(()=>(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize);
    for(const sample of [load.stats,...repeated.map(item=>item.stats),stats])assert.ok(sample.estimatedTextureBytes<=64*1024**2);
    assert.deepEqual(await page.evaluate(()=>window.atlasRendererTest.dispose()),{canvases:0,errors:[]});
    cases.push({width,height,edge,count,backend,load,pan,stats,heap,repeated});
    console.log(width,height,edge,count,stats.backend,Math.round(load.ms),Math.round(pan.fps),pan.p95Ms,stats.estimatedTextureBytes);
   }
   assert.deepEqual(pageErrors,[]);
   await writeFile(path.join(output,"unified.json"),JSON.stringify({...result,fixture:"bounded synthetic spans and same-origin PNG working images",cases},null,2));
   console.log(output);await context.close();return;
  }
  if(process.argv.includes("--drafts-only")){result.deviceDrafts=await page.evaluate(()=>window.atlasRendererTest.deviceDrafts());assert.equal((result.deviceDrafts as {passed:boolean}).passed,true);assert.deepEqual(pageErrors,[]);await context.close();console.log(JSON.stringify(result.deviceDrafts));return;}
  for (const backend of ["auto", "canvas"] as const) {
    await page.evaluate(backend => window.atlasRendererTest.mountCoast(backend), backend);
    await page.waitForFunction(() => {
      const stats = window.atlasRendererTest.stats();
      return stats.overview && stats.estimatedTextureBytes > (1024 * 512 + 256 * 256) * 4;
    });
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const snapshot = await page.locator("canvas").screenshot({ path: path.join(output, `continent-inlet-${backend}.png`) });
    const { data, info } = await sharp(snapshot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const color = (dx: number) => {
      const i = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2) + dx) * info.channels;
      return [...data.subarray(i, i + 3)];
    };
    const close = (sample: number[], expected: number[]) => expected.every((channel, i) => Math.abs(channel - sample[i]) <= 5);
    assert.ok(close(color(0), [60,117,142]), `${backend} preserves the open four-pixel inlet: ${color(0)}`);
    assert.ok(close(color(-8), [119,137,84]) && close(color(8), [119,137,84]), `${backend} retains both banks`);
    const stats = await page.evaluate(() => window.atlasRendererTest.stats());
    assert.ok(stats.overview && stats.activeChunks === 0 && stats.estimatedTextureBytes <= 64 * 1024 * 1024);
    await page.evaluate(() => window.atlasRendererTest.center(.7, 9600));
    await page.waitForTimeout(250);
    const seam = await page.locator("canvas").screenshot();
    const row = await sharp(seam).extract({ left: Math.floor(info.width / 2) - 3, top: Math.floor(info.height / 2), width: 7, height: 1 })
      .removeAlpha().raw().toBuffer();
    for (let i = 0; i < row.length; i += 3) assert.ok(close([...row.subarray(i, i + 3)], [60,117,142]), `${backend} keeps an even ocean across the wrap seam`);
    assert.deepEqual(await page.evaluate(() => window.atlasRendererTest.dispose()), { canvases: 0, errors: [] });
  }
  if (process.argv.includes("--cartographic-only")) { await context.close(); console.log("Cartographic coastline passed in WebGL and Canvas"); return; }
  for (const size of (process.argv.includes("--lifecycle-only") ? [] : [64, 256, 1024])) for (const pixels of [32, 64, 128] as const) {
    const load = await page.evaluate(({ size, pixels }) => window.atlasRendererTest.mount(size, pixels), { size, pixels });
    const overviewFrames = await page.evaluate(() => window.atlasRendererTest.frames(1200));
    await page.screenshot({ path: path.join(output, `map-${size}-art-${pixels}-fit.png`) });
    await page.evaluate(({ size }) => { window.atlasRendererTest.center(size / 2, size / 2); window.atlasRendererTest.zoom(1 / window.atlasRendererTest.stats().camera.zoom); window.atlasRendererTest.grid(true); }, { size });
    await page.waitForTimeout(150);
    const detailFrames = await page.evaluate(() => window.atlasRendererTest.frames(1200));
    await page.screenshot({ path: path.join(output, `map-${size}-art-${pixels}-detail.png`) });
    const beforePan = await page.evaluate(() => window.atlasRendererTest.stats());
    await page.locator("canvas").focus(); await page.keyboard.down("ArrowRight");
    const panFrames = await page.evaluate(() => window.atlasRendererTest.frames(1200)); await page.keyboard.up("ArrowRight");
    const afterPan = await page.evaluate(() => window.atlasRendererTest.stats());
    assert(afterPan.camera.x > beforePan.camera.x, "Keyboard must pan the focused map");
    assert(afterPan.activeChunks <= 48); assert(afterPan.estimatedTextureBytes <= 64 * 1024 * 1024);
    const cdp = await context.newCDPSession(page); const heap = await cdp.send("Runtime.getHeapUsage"); await cdp.detach();
    (result.cases as unknown[]).push({ size, pixels, load, overviewFrames, detailFrames, panFrames, detail: afterPan, heap });
    console.log(JSON.stringify({ size, pixels, loadMs: Math.round(load.milliseconds), backend: load.stats.backend, detailP95: detailFrames.p95Ms, panP95: panFrames.p95Ms, activeChunks: afterPan.activeChunks }));
    assert.deepEqual(await page.evaluate(() => window.atlasRendererTest.dispose()), { canvases: 0, errors: [] });
  }
  // Actual Canvas fallback (Phaser 4's deprecated backend), not an assumed API.
  result.canvasFallback = await page.evaluate(() => window.atlasRendererTest.mount(64, 64, "canvas"));
  assert.equal((result.canvasFallback as { stats: { backend: string } }).stats.backend, "Canvas");
  await page.screenshot({ path: path.join(output, "canvas-fallback.png") });
  await page.evaluate(() => window.atlasRendererTest.dispose());
  // Repeated mount/unmount, cancellation, focused input and responsive dimensions.
  const cleanup: unknown[] = [];
  for (let i = 0; i < 12; i++) { await page.evaluate(() => window.atlasRendererTest.mount(64, 64)); cleanup.push(await page.evaluate(() => window.atlasRendererTest.dispose())); assert.equal(await page.evaluate(() => window.atlasRendererTest.abortMount()), 0); }
  assert(cleanup.every(item => (item as { canvases: number }).canvases === 0)); result.cleanup = cleanup;
  assert.equal(await page.evaluate(() => window.atlasRendererTest.abortLoading()), 0);
  result.strictMode = await page.evaluate(() => window.atlasRendererTest.strictMode());
  assert.deepEqual(result.strictMode, { mounted: 1, remaining: 0, failures: [] });
  result.loadingFailure=await page.evaluate(()=>window.atlasRendererTest.failedCanvas());assert.deepEqual(result.loadingFailure,{actionable:true,remaining:0});
  const denseLoad = await page.evaluate(() => window.atlasRendererTest.mount(1024, 64, "auto", 8));
  await page.evaluate(() => { window.atlasRendererTest.zoom(1 / window.atlasRendererTest.stats().camera.zoom); window.atlasRendererTest.center(512, 512); });
  const denseFrames = await page.evaluate(() => window.atlasRendererTest.frames(1200));
  const denseStats = await page.evaluate(() => window.atlasRendererTest.stats());
  assert(denseStats.activeChunks <= 48); assert.equal(denseStats.overview, false);
  assert.equal(await page.evaluate(() => {
    window.atlasRendererTest.fit();
    return window.atlasRendererTest.stats().overview;
  }), true, "A fitted overview suppresses detail immediately, before the next animation frame");
  result.denseEightLayers = { load: denseLoad, frames: denseFrames, stats: denseStats };
  await page.evaluate(() => window.atlasRendererTest.dispose());
  await page.evaluate(() => window.atlasRendererTest.mount(64, 64));
  await page.evaluate(() => window.atlasRendererTest.layerOrder(true)); const visibleEmpty = await page.screenshot();
  await page.evaluate(() => window.atlasRendererTest.layerOrder(false)); const hiddenEmpty = await page.screenshot();
  assert(visibleEmpty.equals(hiddenEmpty), "Hiding an empty layer must preserve object/tile ordering");
  result.layerVisibilityOrder = true;
  const noSelection=await page.screenshot();await page.evaluate(()=>window.atlasRendererTest.highlight([1430,1431,1494,1495]));await page.waitForTimeout(40);assert(!noSelection.equals(await page.screenshot()),"Visible selection must be drawn");await page.evaluate(()=>window.atlasRendererTest.highlight(null));await page.waitForTimeout(40);assert(noSelection.equals(await page.screenshot()),"Clearing selection must restore the original drawing");result.selectionOverlay=true;
  result.bounds = await page.evaluate(() => window.atlasRendererTest.limits());
  assert.equal((result.bounds as { activeTiles: number }).activeTiles, 0);
  result.concurrentReplacement = await page.evaluate(() => window.atlasRendererTest.concurrentReplacement());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100); assert.equal(await page.locator("canvas").evaluate(canvas => (canvas as HTMLCanvasElement).width), 390);
  const touch = await context.newCDPSession(page);
  const beforeTouch = await page.evaluate(() => window.atlasRendererTest.stats().camera.zoom);
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 120, y: 220, id: 1 }, { x: 220, y: 220, id: 2 }] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 115, y: 230, id: 1 }, { x: 225, y: 230, id: 2 }] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 90, y: 230, id: 1 }, { x: 250, y: 230, id: 2 }] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert((await page.evaluate(() => window.atlasRendererTest.stats().camera.zoom)) > beforeTouch);
  await page.screenshot({ path: path.join(output, "touch-responsive-390.png") }); await touch.detach();
  // A wheel over the map is consumed; outside the map it scrolls the document.
  await page.mouse.move(200, 200); await page.mouse.wheel(0, 300); await page.waitForTimeout(100); assert.equal(await page.evaluate(() => scrollY), 0);
  await page.mouse.move(200, 820); await page.mouse.wheel(0, 300); await page.waitForTimeout(200); assert((await page.evaluate(() => scrollY)) > 0);
  result.input = { keyboard: true, pinch: "CDP native touch events; not a physical-device claim", resize390: true, wheelScope: true };
  await page.evaluate(() => window.atlasRendererTest.dispose());
  assert.deepEqual(pageErrors, []); result.pageErrors = pageErrors;
  await context.close();
} finally {
  await writeFile(path.join(output, process.argv.includes("--drafts-only") ? "device-draft-results.json" : process.argv.includes("--lifecycle-only") ? "lifecycle-results.json" : "results.json"), JSON.stringify(result, null, 2));
  await browser.close(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
