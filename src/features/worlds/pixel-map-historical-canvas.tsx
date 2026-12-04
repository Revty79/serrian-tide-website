"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {MapCanvas} from "@/features/map-rendering/map-surface";
import {mapReader,type MapChunk,type MapDocument} from "@/features/map-rendering/map-document";
import {MapBodyCache,missingAreaWindows} from "@/features/map-rendering/map-body-cache";
import type {MapChunkOverview} from "@/features/map-rendering/map-overview";
import type {MapSurface} from "@/features/map-rendering/model";
import {worldApi} from "./client-api";
import {worldRequestActor} from "./world-editor-credentials";

/** Uses the same renderer and exact pinned historical windows. No historical
 * interaction can submit an editor command or alter the live map. */
export function PixelMapHistoricalCanvas({worldId,mapId,actorId,suffix,preview,current=false}:{worldId:string;mapId:string;actorId:string;suffix:string;preview:{revision:number;document:MapDocument;bodies:Record<string,MapChunk>;overviews?:Record<string,MapChunkOverview>;windowed?:boolean};current?:boolean}){
 const [bodies,setBodies]=useState(preview.bodies),[error,setError]=useState("");
 const surface=useRef<MapSurface|null>(null),cache=useRef(new MapBodyCache()),loading=useRef(false);
 const reader=useMemo(()=>mapReader(preview.document,bodies,`history-${preview.revision}-${Object.keys(bodies).join(",")}`,(id,version)=>`/api/worlds/${worldId}/pixel-artwork?id=${id}&version=${version}&mapId=${mapId}${current?"":`&revision=${preview.revision}`}&${suffix}`,preview.overviews,!!preview.windowed),[preview,bodies,worldId,mapId,suffix,current]);
 useEffect(()=>{
  let active=true;const controller=new AbortController(),api=`/api/worlds/${worldId}/pixel-maps`;
  async function load(){
   if(!active||loading.current||!preview.windowed||!surface.current||surface.current.stats().overview)return;
   const {camera}=surface.current.stats(),canvas=surface.current.canvas(),halfX=canvas.clientWidth/(128*camera.zoom),halfY=canvas.clientHeight/(128*camera.zoom);
   const windows=missingAreaWindows(preview.document,bodies,{x0:camera.x-halfX,y0:camera.y-halfY,x1:camera.x+halfX,y1:camera.y+halfY});if(!windows.length)return;
   loading.current=true;
   try{
    await cache.current.add(bodies);
    for(const window of windows){
     if(worldRequestActor(api)!==actorId)throw Error("The account changed. Close this historical preview.");
     const q=new URLSearchParams({...Object.fromEntries(Object.entries(window).map(([key,value])=>[key,String(value)])),window:"1",id:mapId,revision:String(preview.revision)});
     const data=await worldApi<{revision:number;chunks:Record<string,string>;bodies:Record<string,MapChunk>}>(`${api}?${suffix}&${q}`,"GET",undefined,controller.signal);
     if(worldRequestActor(api)!==actorId||data.revision!==preview.revision||Object.entries(data.chunks).some(([key,hash])=>preview.document.chunks[key]!==hash))throw Error("This response differs from the original historical scope.");
     await cache.current.add(data.bodies,new Set(Object.values(data.chunks)));
    }
    if(active)setBodies(cache.current.snapshot(preview.document.chunks));
   }catch(error){if(active&&!controller.signal.aborted)setError((error as Error).message);}finally{loading.current=false;}
  }
  const timer=window.setInterval(()=>void load(),250);return()=>{active=false;clearInterval(timer);controller.abort();};
 },[preview,bodies,worldId,mapId,actorId,suffix]);
 return <>{error&&<p role="alert">{error}</p>}<MapCanvas reader={reader} label={`Historical map revision ${preview.revision}`} onReady={value=>{surface.current=value;}} onError={error=>setError(error.message)}/></>;
}
