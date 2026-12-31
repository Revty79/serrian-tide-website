// Compare Pixi backends on the same stage. The WebGL variant exists only in
// this in-memory benchmark build. No extra GPU context on the website.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";

// A preference is not proof of which adapter a hybrid computer chose.
// Record the observed renderer string for both runs.
const preference=process.env.PIXI_LOW_POWER==="1"?["--enable-gpu","--force-low-power-gpu","--use-angle=d3d11"]:[];
const browser=await chromium.launch({args:["--enable-precise-memory-info",...preference],executablePath:process.env.CHROMIUM_PATH||undefined});
try {
  for(const backend of ["Canvas","WebGL"]){
    const code=await build({stdin:{resolveDir:process.cwd(),contents:`
      import {createScene} from "./src/features/tabletop-map/sprite-stage";
      window.createScene=createScene;
    `},bundle:true,minify:true,write:false,platform:"browser",
    plugins:[{name:"compare",setup(b){
      if(backend==="WebGL")b.onLoad({filter:/sprite-stage\.ts$/},async f=>({
        loader:"ts",contents:(await readFile(f.path,"utf8")).replaceAll("CanvasRenderer","WebGLRenderer")
      }));
    }}]});
    const bytes=code.outputFiles[0].contents;
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];
    let requests=0;
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("http://localhost/**",r=>{
      if(r.request().url().endsWith("/"))return r.fulfill({contentType:"text/html",body:'<main><canvas style="width:1200px;height:720px"></canvas></main>'});
      requests++;
      return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="192" height="64"><rect width="192" height="64" fill="#aa44ee"/></svg>'});
    });
    await page.goto("http://localhost/");
    await page.addScriptTag({content:code.outputFiles[0].text});
    const stats=await page.evaluate(async()=>{
      const canvas=document.querySelector("canvas");
      const box=canvas.parentElement;
      const results=[];
      const gl=document.createElement("canvas").getContext("webgl");
      const debug=gl?.getExtension("WEBGL_debug_renderer_info");
      const gpu=debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      const start=performance.now();
      const scene=await window.createScene(canvas);
      const init=performance.now()-start;
      const visible=Array.from({length:32*32},(_,i)=>1024*(496+Math.floor(i/32))+496+i%32);
      for(let id=0;id<20;id++)box.appendChild(document.createElement("div")).dataset.actor=id;
      for(const n of [1,4,12,20]){
        const times=[];
        const memory=()=>performance.memory?.usedJSHeapSize;
        const before=memory(),at=performance.now();
        let prior=[],serial=0;
        let last=at;
        while(performance.now()-at<3500){
          const t=performance.now()-at;
          const flip=Math.floor(t/230)%2;
          const tokens=Array.from({length:n},(_,id)=>{
            const x=507+2*(id%5)+flip,y=509+2*Math.floor(id/5);
            const path=prior[id]?.x===x?prior[id].path:[...(prior[id]?.path??[]).slice(-4),{x,y,stamp:String(++serial)}];
            return {id,x,y,sprite:"/pose/"+id,path,facing:"south"};
          });
          prior=tokens;
          scene.sync({camera:{x:512+Math.sin(t/400),y:512,zoom:[.65,1,1.25][Math.floor(t/1200)]},tokens,columns:1024,visible,stopped:false});
          await new Promise(requestAnimationFrame);
          const now=performance.now();
          if(t>300)times.push(now-last);
          last=now;
        }
        times.sort((a,b)=>a-b);
        results.push({n,painted:document.querySelectorAll("[data-painted]").length,ms50:times[Math.floor(times.length*.5)],ms95:times[Math.floor(times.length*.95)],fps:times.length*1000/times.reduce((a,b)=>a+b,0),before,after:memory()});
      }
      scene.destroy();
      return {gpu,init,results,retained:document.querySelectorAll("[data-painted]").length};
    });
    console.log(JSON.stringify({backend,bytes:bytes.length,gzip:gzipSync(bytes).length,requests,...stats,errors}));
    assert.equal(stats.retained,0);
    for(const r of stats.results)assert.equal(r.painted,r.n);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {await browser.close();}
