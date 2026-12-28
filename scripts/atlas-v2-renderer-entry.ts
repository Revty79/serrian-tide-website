import { createMapSurface } from "../src/features/map-rendering/phaser-surface";
import type { MapSurface } from "../src/features/map-rendering/model";
import { rendererFixture } from "./atlas-v2-renderer-fixture";
import { createElement, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MapCanvas } from "../src/features/map-rendering/map-surface";

let surface: MapSurface | undefined;
const errors: string[] = [];
const parent = document.querySelector<HTMLElement>("#map")!;
const fixture = {
  async deviceDrafts(){return(await import("./atlas-v2-map-device-browser-entry")).deviceDraftContracts();},
  highlight(cells:readonly number[]|null){surface!.highlight(cells);},
  async mount(size: number, pixels: 32 | 64 | 128, backend: "auto" | "canvas" = "auto", layers = 3) {
    await surface?.dispose(); surface = undefined;
    const start = performance.now();
    surface = await createMapSurface(parent, rendererFixture(size, pixels, "fixture-1", layers), { backend, onError: error => errors.push(error.message) });
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return { milliseconds: performance.now() - start, stats: surface.stats() };
  },
  async unified(width:number,height:number,edge:number,count:number,backend:"auto"|"canvas",n=0){
   const source={width:edge,height:edge/2};
   const base=rendererFixture(Math.min(width,128),64,"unified-"+n,count===8?8:3);
   const data={...base,width,height,cartographic:width>=1024,
    images:Array.from({length:count},(_,i)=>({
     version:1 as const,id:"plane"+i,name:"Image",protected:false,locked:true,visible:true,
     url:"/plane?i="+i+"&pass="+n,artwork:"picture"+i,at:i,source,
     detail:edge as 1024|2048|4096,x:i*3,y:i*2,width,height,angle:i*5,
     opacity:i?.3:1,flipX:false,flipY:false,sampling:"smooth" as const,
    })),
    *overviewSpans(layer:string){
     if(layer==="ground")for(let y=0;y<height;y+=16)yield{x:0,y,width:Math.ceil(width/8),height:1,tile:{artwork:"starter",frame:1}};
    }};
   const start=performance.now();
   if(!n){await surface?.dispose();surface=await createMapSurface(parent,data,{backend,onError:error=>errors.push(error.message)});}
   else await surface!.replace(data);
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return {ms:performance.now()-start,stats:surface!.stats()};
  },
  async mountCoast(backend: "auto" | "canvas") {
    await surface?.dispose();
    const base = rendererFixture(64, 64);
    const corners = [[8000,2048],[16393,2048],[16393,10000],[16401,10000],[16401,2048],[24576,2048],[24000,14200],[8100,14400]];
    surface = await createMapSurface(parent, {
      ...base, width: 32768, height: 16384, wrapEastWest: true, cartographic: true,
      artwork: base.artwork.map(art => ({ ...art, version: 1 })),
      layers: [{ id: "ground", visible: true, opacity: 1, background: { artwork: "starter", frame: 4 } }],
      objects: [],
      geography: [{ id: "coast", layer: "ground", kind: "terrain", visible: true, protected: false,
        name: "Narrow inlet", classification: "", geographyId: null, minZoom: .00001, maxZoom: 8,
        points: corners.map(([x,y]) => ({ x, y })), tile: { artwork: "starter", frame: 0 } }],
      *overviewSpans() {},
    }, { backend, onError: error => errors.push(error.message) });
    surface.center({ x: 16397, y: 9600 });
    surface.zoom(.5 / 64 / surface.stats().camera.zoom);
  },
  stats: () => surface!.stats(),
  zoom: (factor: number) => surface!.zoom(factor),
  center: (x: number, y: number) => surface!.center({ x, y }),
  fit: () => surface!.fit(),
  grid: (visible: boolean) => surface!.grid(visible),
  async replace(size: number, pixels: 32 | 64 | 128) { const start = performance.now(); await surface!.replace(rendererFixture(size, pixels, "fixture-2")); return performance.now() - start; },
  async frames(milliseconds: number) {
    const times: number[] = [], start = performance.now(); let previous = start;
    await new Promise<void>(resolve => { const frame = (time: number) => { times.push(time - previous); previous = time; if (time - start >= milliseconds) resolve(); else requestAnimationFrame(frame); }; requestAnimationFrame(frame); });
    times.shift(); times.sort((a, b) => a - b);
    return { samples: times.length, medianMs: times[Math.floor(times.length * 0.5)], p95Ms: times[Math.floor(times.length * 0.95)], maxMs: times.at(-1), fps: times.length / (times.reduce((a, b) => a + b, 0) / 1000) };
  },
  async dispose() { await surface?.dispose(); surface = undefined; await new Promise(resolve => requestAnimationFrame(resolve)); return { canvases: parent.querySelectorAll("canvas").length, errors }; },
  async abortMount() {
    const controller = new AbortController();
    const pending = createMapSurface(parent, rendererFixture(256, 64), { signal: controller.signal });
    controller.abort();
    try { await pending; throw Error("Aborted mount unexpectedly succeeded"); } catch (error) { if (!(error instanceof DOMException) || error.name !== "AbortError") throw error; }
    await new Promise(resolve => requestAnimationFrame(resolve));
    return parent.querySelectorAll("canvas").length;
  },
  async abortLoading() {
    const controller = new AbortController(), reader = rendererFixture(256, 64);
    const pending = createMapSurface(parent, { ...reader, artwork: reader.artwork.map(art => ({ ...art, url: art.url + "?delay=250" })) }, { signal: controller.signal });
    await new Promise(resolve => setTimeout(resolve, 100)); controller.abort();
    try { await pending; throw Error("Loading cancellation unexpectedly succeeded"); } catch (error) { if (!(error instanceof DOMException) || error.name !== "AbortError") throw error; }
    return parent.querySelectorAll("canvas").length;
  },
  async strictMode() {
    const target = document.createElement("div"); target.style.height = "400px"; parent.appendChild(target);
    const root = createRoot(target), failures: string[] = [];
    await new Promise<void>((resolve, reject) => {
      root.render(createElement(StrictMode, null, createElement(MapCanvas, { reader: rendererFixture(64, 64), onReady: created => { if (created) resolve(); }, onError: error => { failures.push(error.message); reject(error); } })));
    });
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    if(target.querySelector('[role="region"]')?.getAttribute("aria-busy")!=="false"||target.textContent?.includes("Loading map"))throw Error("Canvas loading state did not acknowledge the ready surface");
    const mounted = parent.querySelectorAll("canvas").length;
    root.unmount(); await new Promise(resolve => setTimeout(resolve, 100)); target.remove();
    return { mounted, remaining: parent.querySelectorAll("canvas").length, failures };
  },
  async failedCanvas(){
    const target=document.createElement("div");target.style.height="400px";parent.appendChild(target);const root=createRoot(target),base=rendererFixture(64,64),reader={...base,artwork:base.artwork.map(a=>({...a,url:"/atlas-v2/starter/v1/absent.png"}))};
    try{await new Promise<void>((resolve,reject)=>{root.render(createElement(MapCanvas,{reader,onReady:created=>{if(created)reject(Error("Unavailable artwork unexpectedly mounted"));},onError:()=>resolve()}));});await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));if(!target.querySelector('[role="alert"]')?.textContent?.includes("Reload this page")||target.querySelector('[role="region"]')?.getAttribute("aria-busy")!=="false")throw Error("Failed canvas must expose a supported retry instruction");
      // A newly authorized reader must leave retry usable after a failed mount.
      const restored=new Promise<void>((resolve,reject)=>{
        root.render(createElement(MapCanvas,{reader:base,onReady:created=>{if(created)resolve();},onError:reject}));
      });
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      const retry=target.querySelector<HTMLButtonElement>('[role="alert"] button');
      if(!retry||retry.textContent!=="Retry map images"||retry.disabled)throw Error("Reader change removed the retry action");
      retry.click();
      await restored;
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      if(target.querySelector('[role="alert"]')||target.querySelectorAll("canvas").length!==1||target.querySelector('[role="region"]')?.getAttribute("aria-busy")!=="false")throw Error("Retry must mount one working canvas");
    }
    finally{root.unmount();await new Promise(resolve=>setTimeout(resolve,100));target.remove();}
    if(parent.querySelectorAll("canvas").length!==0)throw Error("Failed canvas leaked a renderer");return {actionable:true,remaining:0};
  },
  async concurrentReplacement() { await Promise.all([64, 128, 32, 64].map(pixels => surface!.replace(rendererFixture(256, pixels as 32 | 64 | 128, `replace-${pixels}`)))); return surface!.stats(); },
  async layerOrder(emptyVisible: boolean) {
    const base = rendererFixture(64, 64), reader = { ...base, revision: `order-${emptyVisible}`,
      layers: [{ id: "ground", visible: true, opacity: 1 }, { id: "empty", visible: emptyVisible, opacity: 1 }, { id: "objects", visible: true, opacity: 1 }, { id: "cover", visible: true, opacity: 1 }],
      tileAt(layer: string, x: number, y: number) { return layer === "cover" ? { artwork: "starter", frame: 3 } : layer === "empty" ? null : base.tileAt(layer, x, y); },
    };
    await surface!.replace(reader); surface!.center({ x: 24, y: 24 }); surface!.zoom(1 / surface!.stats().camera.zoom);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  },
  async limits() {
    for (const size of [0, 32769]) { try { await surface!.replace(rendererFixture(size, 64)); throw Error("Invalid map dimensions accepted"); } catch (error) { if (!(error instanceof Error) || error.message !== "Map exceeds the renderer resource bounds") throw error; } }
    surface!.center({ x: -1000, y: -1000 });
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const outside = surface!.stats(); surface!.fit(); return outside;
  },
  hardware() {
    const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    const result = { userAgent: navigator.userAgent, logicalProcessors: navigator.hardwareConcurrency, gpu: gl && ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unavailable", maxTextureSize: gl?.getParameter(gl.MAX_TEXTURE_SIZE), viewport: { width: innerWidth, height: innerHeight, pixelRatio: devicePixelRatio } };
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); return result;
  },
};
declare global { interface Window { atlasRendererTest: typeof fixture } }
window.atlasRendererTest = fixture;
