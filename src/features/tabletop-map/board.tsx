"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {MapCanvas} from "@/features/map-rendering/map-surface";
import type {MapCamera,MapRenderReader,MapSurface} from "@/features/map-rendering/model";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {TableView} from "./read";
import type {MapChoice} from "./publication";
import type {SurfaceView} from "./view";
import {MapSelection} from "./prepare";
import "./board.css";

type Board=Extract<TableView,{kind:"map"}>;
type Member={id:number;name:string;npc:boolean};
function asReader(v:SurfaceView):MapRenderReader{
  const lookup=new Map(v.layers.map(l=>[l.id,l.tiles]));
  return {...v,wrapEastWest:v.wrap,tileAt:(id,x,y)=>lookup.get(id)?.[y*v.width+x]??null};
}

function Field({data}:{data:Board}){
  const {terrain:v,center}=data;
  const reader=useMemo(()=>asReader(v),[v]);
  const surface=useRef<MapSurface|null>(null);
  const fog=useRef<HTMLCanvasElement>(null);
  const [camera,update]=useState<MapCamera>({x:0,y:0,zoom:1});
  const [failed,error]=useState(false);
  const cell=camera.zoom*64;
  function home(map:MapSurface|null){
    if(!map)return;
    const {x,y}=center;
    map.fit({x0:x-9,y0:y-6,x1:x+10,y1:y+7});
    map.center({x:x+.5,y:y+.5});
  }
  useEffect(()=>{
    const canvas=fog.current;
    if(!canvas)return;
    function draw(){
      if(!canvas)return;
      const {clientWidth:w,clientHeight:h}=canvas;
      canvas.width=w;canvas.height=h;
      const c=canvas.getContext("2d");if(!c)return;
      c.fillStyle="rgba(0,0,0,.96)";c.fillRect(0,0,w,h);
      const now=new Set(v.current);
      c.fillStyle="rgba(0,0,0,.54)";
      for(const i of v.known){
        const x=w/2+(i%v.width-camera.x)*cell,y=h/2+(Math.floor(i/v.width)-camera.y)*cell;
        const left=Math.round(x),top=Math.round(y),width=Math.round(x+cell)-left,height=Math.round(y+cell)-top;
        c.clearRect(left,top,width,height);
        if(!now.has(i))c.fillRect(left,top,width,height);
      }
    }
    const observer=new ResizeObserver(draw);observer.observe(canvas);draw();
    return ()=>observer.disconnect();
  },[camera,cell,v]);
  return <div className="tt-viewport" aria-label="Exploration map" data-map-revision={data.atlasRevision}>
    <MapCanvas reader={reader} label="Published Campaign map" onError={()=>error(true)}
      onReady={map=>{surface.current=map;if(map){error(false);home(map);}}}
      onCamera={value=>{
        update(value);
        if(data.camera==="follow"&&(Math.abs(value.x-center.x-.5)>.025||Math.abs(value.y-center.y-.5)>.025))
          surface.current?.center({x:center.x+.5,y:center.y+.5});
      }}/>
    {!failed&&<><canvas aria-hidden className="tt-fog" ref={fog}/>
    {data.tokens.map(t=><div className="tt-token" key={t.id} title={t.name} data-own={t.mine}
      style={{left:`calc(50% + ${(t.x+.5-camera.x)*cell}px)`,top:`calc(50% + ${(t.y+.5-camera.y)*cell}px)`,
      width:Math.min(108,cell*.95),height:Math.min(108,cell*.95)}}>
      <b>{t.name.slice(0,1)}</b><span>{t.name}</span>
    </div>)}</>}
    <div className="tt-zoom">
      <button className="st-button" aria-label="Zoom in" onClick={()=>surface.current?.zoom(1.3)}>+</button>
      <button className="st-button" aria-label="Zoom out" onClick={()=>surface.current?.zoom(1/1.3)}>−</button>
      <button className="st-button" onClick={()=>home(surface.current)}>Center</button>
    </div>
  </div>;
}

function useBoard(path:string,refresh:number){
  const [result,set]=useState<{path:string;value:TableView|null}>();
  useEffect(()=>{
    if(!path)return;
    let seq=0;
    let current:AbortController|undefined;
    const load=async()=>{
      const n=++seq;
      current?.abort();current=new AbortController();
      try{
        const r=await fetch(path,{signal:current.signal,cache:"no-store"});
        if(!r.ok)throw Error();
        const value:TableView=await r.json();
        if(n===seq)set(old=>{
          if(old?.path===path&&value.kind==="map"&&old.value?.kind==="map"&&old.value.terrain.revision===value.terrain.revision)
            return {path,value:{...value,terrain:old.value.terrain}};
          return {path,value};
        });
      }catch{if(n===seq)set({path,value:null});}
    };
    function clear(){++seq;current?.abort();set({path,value:null});}
    function focus(){if(!document.hidden)void load();}
    const interval=setInterval(focus,8000);
    window.addEventListener("focus",focus);window.addEventListener("pageshow",focus);window.addEventListener("offline",clear);
    document.addEventListener("visibilitychange",focus);
    void load();
    return ()=>{++seq;current?.abort();clearInterval(interval);
      window.removeEventListener("focus",focus);window.removeEventListener("pageshow",focus);window.removeEventListener("offline",clear);
      document.removeEventListener("visibilitychange",focus);};
  },[path,refresh]);
  return !path?null:result?.path===path?result.value:undefined;
}
export function SceneMap({scope,maps,party,back}:{scope:AtTable;maps?:MapChoice[];party?:Member[];back:()=>void}){
  const [look,change]=useState(""),[map,choose]=useState("");
  const [epoch,refresh]=useState(0);
  const preview=look.startsWith("p");
  const path=scope.session&&scope.scene?"/api/tabletop/atlas?"+new URLSearchParams({
    campaign:String(scope.campaign),session:String(scope.session),scene:String(scope.scene),
    ...scope.player?{player:String(scope.player)}:look?{[preview?"preview":"focus"]:look.slice(1)}:{}
  }).toString():"";
  const data=useBoard(path,epoch);
  const selected=maps?.find(m=>m.map===map);
  const again=()=>refresh(n=>n+1);
  return <div className="tt-map">
    <nav className="tt-bar" aria-label="Map controls">
      {data?.kind==="map"&&<><strong>{data.title}</strong><small>v{data.atlasRevision} · {data.terrain.width} × {data.terrain.height}</small>
        {data.play.paused&&<strong>Play paused</strong>}</>}
      {party&&<select className="st-control" aria-label="Map focus" value={look} onChange={e=>change(e.target.value)}>
        <option value="">G.O.D. · entrance</option>
        {party.filter(p=>!p.npc).map(p=><optgroup key={p.id} label={p.name}><option value={"g"+p.id}>Focus on {p.name}</option>
          <option value={"p"+p.id}>View as {p.name}</option></optgroup>)}
      </select>}
      <button className="st-button" onClick={again}>Refresh map</button>
    </nav>
    {data?.kind==="map"?<Field key={look+data.selection.map+":"+data.selection.pin} data={data}/>:<div className="ct-story">
      <h2>{data===undefined?"Checking the map…":data?.kind==="waiting"?"Waiting for entry":"Map unavailable"}</h2>
      {maps&&data?.kind==="mapless"&&<Task scope={scope} submit="Open selected map" disabled={!selected} after={again}
        action={{kind:"atlas",operation:{op:"bind",map,pin:selected?.pin,expected:0}}}>
        <MapSelection maps={maps} value={map} onChange={choose}/>
      </Task>}
      {scope.player&&data?.kind==="waiting"&&<Task scope={scope} submit="Enter map" after={again} action={{kind:"atlas",operation:{op:"arrive",...data.selection}}}/>}
      <p>Use an approved Campaign map or keep playing without a map. Check access with your G.O.D.</p>
      <button className="st-button is-primary" onClick={back}>Return to Narrative</button></div>}
    {data?.kind==="map"&&<footer className="tt-bar"><small>{preview?"Player preview · ":null}{data.center.x}, {data.center.y} · {data.terrain.calibration?
      data.terrain.calibration.x+" × "+data.terrain.calibration.y+" "+data.terrain.calibration.unit+" per cell":"Uncalibrated map"}</small></footer>}
  </div>;
}
