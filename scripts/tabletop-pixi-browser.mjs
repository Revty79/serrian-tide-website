// Run with node scripts/tabletop-pixi-browser.mjs and a Playwright Chromium installation.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const bundle = await build({ stdin: { resolveDir: process.cwd(), loader: "tsx", contents: `
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { SpriteLayer } from "./src/features/tabletop-map/sprite-layer";
  const root=createRoot(document.querySelector("main"));
  let previous, serial=0;
  window.show=(x,pose,stopped=false,count=1)=>{
    const tokens=Array.from({length:count},(_,id)=>({id,x,y:id,facing:"south",sprite:pose?"/pose/"+pose:undefined,
      path:previous?.[id]?.x===x?previous[id].path:[...(previous?.[id]?.path??[]).slice(-3),{x,y:id,stamp:String(++serial)}]}));
    previous=tokens;
    flushSync(()=>root.render(<><SpriteLayer tokens={tokens} visible={Array.from({length:120},(_,i)=>i)}
      columns={10} camera={{x:2.5,y:.5,zoom:1}} stopped={stopped}/>
      {tokens.map(t=><div className="tt-token" data-actor={t.id} key={t.id}><b>A</b></div>)}</>));
  };
`}, jsx:"automatic", bundle:true, write:false, platform:"browser", define:{"process.env.NODE_ENV":'"production"'} });
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("http://localhost/**", async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==="/")return route.fulfill({contentType:"text/html",body:'<main style="position:relative;width:320px;height:160px"></main>'});
    if(path.endsWith("slow"))await new Promise(resolve=>setTimeout(resolve,500));
    if(path.endsWith("deny"))return route.fulfill({status:403});
    const idle=path.endsWith("blue")?"blue":"red";
    await route.fulfill({contentType:"image/svg+xml",body:
      '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="16">'+[idle,"lime","yellow"].map((color,i)=>
      '<rect x="'+16*i+'" width="16" height="16" fill="'+color+'"/>').join("")+'</svg>'});
  });
  await page.goto("http://localhost/");
  await page.addStyleTag({path:"src/features/tabletop-map/board.css"});
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.evaluate(()=>{
    window.color=()=>{
      const pixels=document.querySelector("canvas").getContext("2d").getImageData(0,0,320,160).data;
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+3])return pixels.slice(i,i+3).join(",");
      return "";
    };
    window.show(1,"red");
  });
  page.setDefaultTimeout(4500);
  try { await page.waitForFunction(()=>document.querySelector("[data-painted]")); }
  catch(e){console.error(errors);throw e;}
  const color=()=>page.evaluate(()=>window.color());
  assert.equal(await color(),"255,0,0");
  await page.evaluate(()=>window.show(2,"slow"));
  assert.equal(await color(),"0,255,0");
  await page.waitForFunction(()=>window.color()==="255,255,0");
  assert.equal(await page.locator("b").isVisible(),false);
  await page.evaluate(()=>window.show(2,"blue"));
  await page.waitForFunction(()=>window.color()==="0,0,255");
  await page.waitForTimeout(550);
  assert.equal(await color(),"0,0,255");
  if (process.env.PIXI_SOAK) {
    const samples=await page.evaluate(async ()=>{
      let samples=0, flips=0;
      const start=performance.now();
      while (performance.now()-start<30000) {
        if (performance.now()-start >= flips*320) {
          flips++;
          window.show(flips%2?1:2,flips%2?"slow":"blue");
        }
        await new Promise(requestAnimationFrame);
        const label=document.querySelector("b");
        if(getComputedStyle(label).visibility!=="hidden"||!window.color()) throw new Error("Missing sprite");
        samples++;
      }
      return {samples,flips};
    });
    console.log("30s visible movement",samples);
    assert.ok(samples.flips>60);
    await page.evaluate(()=>window.show(2,"blue",true));
    await page.waitForFunction(()=>window.color()==="0,0,255");
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.evaluate(()=>window.show(3,"blue"));
  assert.equal(await color(),"0,0,255");
  await page.evaluate(()=>window.show(3,"slow"));
  await page.evaluate(()=>window.show(3,null,false,0));
  assert.equal(await color(),"");
  await page.waitForTimeout(550);
  assert.equal(await color(),"");
  await page.evaluate(()=>window.show(2,"red",false,12));
  await page.waitForFunction(()=>document.querySelectorAll("[data-painted]").length===12);
  await page.evaluate(()=>window.show(2,"deny"));
  await page.waitForFunction(()=>!document.querySelector("[data-painted]"));
  assert.equal(await color(),"");
  assert.equal(await page.locator("b").isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log("PASS: idle, both stride frames, delayed turn, latest pose, reduced motion, removal, 12 actors, denial");
} finally {await browser.close();}
