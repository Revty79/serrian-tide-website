"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import Image from "next/image";
import {namePositions} from "./labels";
import {MapCanvas} from "@/features/map-rendering/map-surface";
import type {MapCamera,MapRenderReader,MapSurface} from "@/features/map-rendering/model";
import {usePlanner,type Planner} from "@/features/tabletop-battle/planner";
import {BattlePanel} from "@/features/tabletop-battle/panel";
import {Visibility} from "@/features/tabletop-environment/controls";
import {Task} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {TableView} from "./read";
import type {MapChoice} from "./publication";
import type {SurfaceView} from "./view";
import {Placement,ruler,useTravel,type Board,type Member} from "./roaming";
import {index,type Point} from "./model";
import {InteractionPanel,interactionLabel} from "@/features/tabletop-interaction/controls";
import {MapSelection} from "./prepare";
import { SpriteLayer } from "./sprite-layer";
import "./board.css";

function asReader(v:SurfaceView):MapRenderReader{
  const lookup=new Map(v.layers.map(l=>[l.id,l.tiles]));
  return {...v,wrapEastWest:v.wrap,tileAt:(id,x,y)=>lookup.get(id)?.[y*v.width+x]??null};
}

function Field({data,scope,refresh,party,plan}:{plan:Planner;data:Board;scope:AtTable;refresh:()=>void;party?:Member[]}){
  const {terrain:v,center,activity}=data;
  const [opened,select]=useState("");
  const [location,setLocation]=useState<Point>();
  const choices=activity.manager?.targets.map(t=>({id:t.id,name:t.name,x:t.where?.x,y:t.where?.y,near:true,type:t.type,portrait:t.portrait}))??activity.markers;
  const nearby=choices.filter(t=>t.near);
  function open(id:string){setLocation(undefined);select(id);}
  const reader=useMemo(()=>asReader(v),[v]);
  const surface=useRef<MapSurface|null>(null);
  const fog=useRef<HTMLCanvasElement>(null);
  const [camera,update]=useState<MapCamera>({x:0,y:0,zoom:1});
  const [failed,error]=useState(false);
  const [loaded,ready]=useState(false);
  const travel=useTravel(data,scope,refresh,loaded&&!failed);
  const box=useRef<HTMLDivElement>(null);
  const [mode,tool]=useState<"walk"|"measure"|"place"|"add"|"fog">("walk");
  const [points,mark]=useState<Point[]>([]);
  const [target,hover]=useState<Point>(center);
  const [lines,grid]=useState<boolean>();
  const showGrid=lines??data.battle?.kind==="battle";
  const cell=camera.zoom*64;
  const labels=useMemo(()=>namePositions(data.tokens,cell),[data.tokens,cell]);
  const focus=useRef(center);
  const [noStage,fallback]=useState(false);
  function follow(p:Point){
    focus.current=p;
    surface.current?.center({x:p.x+.5,y:p.y+.5});
  }
  const {x,y}=center;
  useEffect(()=>{
    if(noStage&&(scope.player||data.camera==="follow"))follow({x,y});
  },[x,y,noStage,data.camera,scope.player]);
  function pick(p:Point){
    if(p.x<0||p.y<0||p.x>=v.width||p.y>=v.height||!v.known.includes(index(p,v.width)))return;
    if(plan.actor){plan.pick(p);return;}
    const marker=choices.find(t=>t.x===p.x&&t.y===p.y);
    if(mode==="add"){setLocation(p);select("add");tool("walk");}
    else if(mode==="walk"&&marker)open(marker.id);
    else if(mode==="walk")void travel.go(p);
    else if(mode==="place")mark([p]);
    else mark(points.length===1?[points[0],p]:[p]);
  }
  function home(map:MapSurface|null){
    if(!map)return;
    const {x,y}=center;
    map.fit(data.revision===undefined?{x0:x-5,y0:y-4,x1:x+6,y1:y+5}:{x0:x-9,y0:y-6,x1:x+10,y1:y+7});
    map.grid(showGrid);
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
      c.fillStyle=getComputedStyle(canvas).getPropertyValue("--st-page").trim();c.fillRect(0,0,w,h);
      const now=new Set(v.current),dim=new Set(data.dim);
      c.globalAlpha=.54;
      for(const i of v.known){
        const x=w/2+(i%v.width-camera.x)*cell,y=h/2+(Math.floor(i/v.width)-camera.y)*cell;
        const left=Math.round(x),top=Math.round(y),width=Math.round(x+cell)-left,height=Math.round(y+cell)-top;
        c.clearRect(left,top,width,height);
        if(!now.has(i)||dim.has(i)){c.globalAlpha=now.has(i)?.23:.54;c.fillRect(left,top,width,height);}
      }
    }
    const observer=new ResizeObserver(draw);observer.observe(canvas);draw();
    const colors=new MutationObserver(draw);
    for(let p:HTMLElement|null=canvas.parentElement;p;p=p.parentElement)
      colors.observe(p,{attributes:true,attributeFilter:["style","data-appearance-theme-scope"]});
    return ()=>{observer.disconnect();colors.disconnect();};
  },[camera,cell,v,data.dim]);
  return <><div className="tt-viewport" ref={box} tabIndex={0} aria-label="Exploration map" data-map-revision={data.atlasRevision}
    onKeyDownCapture={e=>{
      if((e.target as HTMLElement).closest(".tt-actions,.tt-placement"))return;
      if(plan.actor){
        const step:Record<string,[number,number]>={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
        if(e.key==="Escape")plan.cancel();
        if(step[e.key]){e.preventDefault();plan.nudge(...step[e.key]);}
        return;
      }
      if(e.key==="Escape"&&mode!=="walk"){tool("walk");mark([]);return;}
      if(e.key==="Escape"&&opened){open("");return;}
      if(mode==="walk"&&e.key.toLowerCase()==="e"&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
        e.preventDefault();open(nearby.length===1?nearby[0].id:"list");return;
      }
      if(mode==="walk")travel.key(e);
    }}
    onPointerDownCapture={e=>{if(e.target instanceof HTMLCanvasElement)box.current?.focus({preventScroll:true});}}>
    <MapCanvas reader={reader} label="Published Campaign map" onError={()=>error(true)}
      onPointer={e=>{
        if(failed||!loaded)return;
        if(e.phase==="move"&&mode==="measure"&&v.known.includes(index(e.point,v.width)))hover(e.point);
        if(e.phase==="up")pick(e.point);
      }}
      onReady={map=>{surface.current=map;ready(!!map);if(map){error(false);home(map);}}}
      onCamera={value=>{
        update(value);
        const p=focus.current;
        if(data.camera==="follow"&&(Math.abs(value.x-p.x-.5)>.025||Math.abs(value.y-p.y-.5)>.025))
          surface.current?.center({x:p.x+.5,y:p.y+.5});
      }}/>
    {!failed&&<><canvas aria-hidden className="tt-fog" ref={fog}/>
    {activity.warnings.map(p=><div key={"danger"+p.id} className="tt-marker" title={p.name} aria-label={"Danger · "+p.name}
      style={{left:`calc(50% + ${(p.x+.5-camera.x)*cell}px)`,top:`calc(50% + ${(p.y+.5-camera.y)*cell}px)`}}>!</div>)}
    {plan.path.map((p,i)=><div key={"route"+i} className="tt-marker" style={{left:`calc(50% + ${(p.x+.5-camera.x)*cell}px)`,
      top:`calc(50% + ${(p.y+.5-camera.y)*cell}px)`}}>{i+1}</div>)}
    {points.map((p,i)=><div key={i} className="tt-marker" style={{left:`calc(50% + ${(p.x+.5-camera.x)*cell}px)`,
      top:`calc(50% + ${(p.y+.5-camera.y)*cell}px)`}}>{i?"B":"A"}</div>)}
    {data.lastSeen.map((m,i)=><div key={"old"+i} className="tt-last"
      style={{left:`calc(50% + ${(m.x+.5-camera.x)*cell}px)`,top:`calc(50% + ${(m.y+.5-camera.y)*cell}px)`}}>
      {m.label} · last seen <time dateTime={m.observed}>{new Date(m.observed).toLocaleString()}</time></div>)}
    <SpriteLayer key={JSON.stringify([scope.campaign,scope.session,scope.scene,scope.player])}
      tokens={data.tokens} camera={camera} stopped={data.stopped}
      visible={v.personal} columns={v.width} wrap={v.wrap} follow={scope.player||data.camera==="follow"?follow:undefined}
      failed={()=>fallback(true)}/>
    {data.tokens.map((t,i)=><div className="tt-token" data-loading={!!t.sprite&&!noStage} data-actor={t.id} key={t.id} title={t.name} data-own={t.mine}
      style={{left:`calc(50% + ${(t.x+.5-camera.x)*cell}px)`,top:`calc(50% + ${(t.y+.5-camera.y)*cell}px)`,
      width:Math.min(108,cell*.95),height:Math.min(108,cell*.95)}}>
      <b>{t.name.slice(0,1)}</b><span style={{transform:`translate(${labels[i].left}px,${labels[i].top}px)`}}>{t.name}</span>
    </div>)}</>}
    {mode==="walk"&&choices.map(t=>t.x!==undefined&&t.y!==undefined&&
      <button type="button" className="tt-action-dot" key={t.id} aria-label={"Select "+t.name} title={t.name} data-near={t.near}
        style={{left:`calc(50% + ${(t.x+.7-camera.x)*cell}px)`,top:`calc(50% + ${(t.y+.25-camera.y)*cell}px)`}}
        onClick={()=>open(t.id)}>{t.portrait?<Image alt="" src={t.portrait} width={35} height={35} unoptimized/>:t.type==="person"?t.name.slice(0,1):t.near?"E":"·"}</button>)}
    <InteractionPanel activity={activity} scope={scope} party={party} selection={data.selection} step={data.step}
      disabled={travel.busy||data.play.paused} stopped={data.stopped} point={location??(opened==="add"||opened==="list"?center:undefined)}
      selected={opened} select={open} refresh={refresh}/>
    {mode==="place"&&party&&points[0]&&<Placement data={data} party={party} point={points[0]} scope={scope} refresh={refresh}
      done={()=>{mark([]);tool("walk");}}/>}
    {mode==="fog"&&party&&!plan.actor&&<Visibility data={data} scope={scope} points={points} refresh={refresh}
      close={()=>{tool("walk");mark([]);}}/>}
    <div className="tt-zoom">
      <button className="st-button" aria-label="Zoom in" onClick={()=>surface.current?.zoom(1.3)}>+</button>
      <button className="st-button" aria-label="Zoom out" onClick={()=>surface.current?.zoom(1/1.3)}>−</button>
      <button className="st-button" onClick={()=>home(surface.current)}>Center</button>
    </div>
  </div>
  <div className="tt-bar tt-roam">
    <button className="st-button" aria-pressed={showGrid} onClick={()=>{grid(!showGrid);surface.current?.grid(!showGrid);}}>Grid</button>
    <button className="st-button" aria-pressed={mode==="measure"} onClick={()=>{mark([]);tool(mode==="measure"?"walk":"measure");}}>Measure</button>
    {party&&data.environment&&<button className="st-button" aria-pressed={mode==="fog"} disabled={!!plan.actor}
      onClick={()=>{open("");mark([]);tool(mode==="fog"?"walk":"fog");}}>Visibility</button>}
    {data.dark&&<small>Dark surroundings</small>}
    {scope.player&&data.lights.map(l=><Task key={l.id} scope={scope} disabled={data.play.paused} after={refresh}
      submit={(l.on?"Extinguish ":"Activate ")+l.label} action={{kind:"environment",...data.selection,revision:0,
        order:{op:"toggle",id:l.id,version:l.version,on:!l.on}}}/>)}
    {data.sharing&&<small>Party terrain · personal sight for actions</small>}
    {party&&<button className="st-button" aria-pressed={mode==="place"} disabled={data.play.paused}
      onClick={()=>{mark([]);tool(mode==="place"?"walk":"place");}}>Place</button>}
    {party&&<button className="st-button" aria-pressed={mode==="add"} disabled={data.play.paused}
      onClick={()=>{open("");tool(mode==="add"?"walk":"add");}}>Quick Add</button>}
    {(party||scope.player)&&<button className="st-button" onClick={()=>open("list")} aria-live={activity.manager?"polite":undefined} aria-atomic="true">{interactionLabel(activity)}
      {!!activity.manager?.events.length&&<strong> · Movement on hold</strong>}</button>}
    {scope.player&&mode==="walk"&&data.doors.map(d=><button className="st-button is-primary" key={d.id}
      disabled={travel.busy||!travel.available} onClick={()=>void travel.go(center,d)}>Enter · {d.label}</button>)}
    {activity.resume&&travel.available&&!travel.busy&&<button className="st-button" onClick={()=>void travel.go(activity.resume!)}>Continue route</button>}
    {travel.busy&&<button className="st-button" onClick={travel.cancel}>Stop</button>}
    <small role="status">{mode==="measure"?(points.length?ruler(points,target,data):"Choose two known cell centers for distance, area and range."):
      mode==="fog"&&!plan.actor?"Select a square or opposite corners. Escape closes visibility.":mode==="add"?"Select a map cell to add an object or NPC.":mode==="place"?"Choose a destination cell.":plan.actor?"Choose a route on the map.":data.battle?.kind==="battle"?"Combat · use the Initiative tracker.":data.play.paused?"Paused · chat and tools remain available.":
      travel.busy?"Moving…":travel.message||(scope.player?data.aligned?"Click a visible cell or focus the map and use WASD / arrows.":"Ask your G.O.D. for placement on this grid.":"Inspect with the pointer or focus on a Character.")}</small>
  </div></>;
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
          if(old?.path===path&&value.kind==="map"&&old.value?.kind==="map"&&old.value.terrain.revision===value.terrain.revision
            &&old.value.center.x===value.center.x&&old.value.center.y===value.center.y)
            return {path,value:{...value,terrain:old.value.terrain}};
          return {path,value};
        });
      }catch{if(n===seq)set({path,value:null});}
    };
    function clear(){++seq;current?.abort();set({path,value:null});}
    function focus(){if(!document.hidden)void load();}
    let timer:number;
    async function tick(){
      if(!document.hidden)await load();
      if(!closed)timer=window.setTimeout(tick,2200);
    }
    let closed=false;
    window.addEventListener("pagehide",clear);
    window.addEventListener("tabletop-access",clear);
    window.addEventListener("tabletop-outfit",focus);
    window.addEventListener("focus",focus);window.addEventListener("pageshow",focus);window.addEventListener("offline",clear);
    document.addEventListener("visibilitychange",focus);
    void tick();
    return ()=>{closed=true;++seq;current?.abort();clearTimeout(timer);
      window.removeEventListener("pagehide",clear);window.removeEventListener("tabletop-access",clear);
      window.removeEventListener("tabletop-outfit",focus);
      window.removeEventListener("focus",focus);window.removeEventListener("pageshow",focus);window.removeEventListener("offline",clear);
      document.removeEventListener("visibilitychange",focus);};
  },[path,refresh]);
  return !path?null:result?.path===path?result.value:undefined;
}
export function SceneMap({scope,maps,party,back,look,change}:{look:string;change:(look:string)=>void;scope:AtTable;maps?:MapChoice[];party?:Member[];back:()=>void}){
  const [panel,open]=useState("");
  const [map,choose]=useState("");
  const [epoch,refresh]=useState(0);
  const preview=look.startsWith("p");
  const path=scope.session&&scope.scene?"/api/tabletop/atlas?"+new URLSearchParams({
    campaign:String(scope.campaign),session:String(scope.session),scene:String(scope.scene),
    ...scope.player?{player:String(scope.player)}:look?{[preview?"preview":"focus"]:look.slice(1)}:{}
  }).toString():"";
  const data=useBoard(path,epoch);
  const plan=usePlanner(path,data);
  const selected=maps?.find(m=>m.map===map);
  const again=()=>refresh(n=>n+1);
  return <div className="tt-map">
    <nav className="tt-bar" aria-label="Map controls">
      {data?.kind==="map"&&<><strong>{data.title}</strong><small>v{data.atlasRevision} · {data.terrain.width} × {data.terrain.height}</small>
        {data.play.paused&&data.battle?.kind!=="battle"&&<strong>Play paused</strong>}</>}
      {party&&<select className="st-control" aria-label="Map focus" value={look} onChange={e=>change(e.target.value)}>
        <option value="">G.O.D. · entrance</option>
        {party.filter(p=>!p.npc).map(p=><optgroup key={p.id} label={p.name}><option value={"g"+p.id}>Focus on {p.name}</option>
          <option value={"p"+p.id}>View as {p.name}</option></optgroup>)}
      </select>}
      {(data?.kind==="mapless"||data?.kind==="map")&&<BattlePanel plan={plan} key={look} scope={scope} data={data} refresh={again} preview={preview} follow={id=>change("g"+id)}/>}
      <button className="st-button" onClick={again}>Refresh map</button>
    </nav>
    {data?.kind==="map"?<Field plan={plan} key={JSON.stringify([path,data.selection.map,data.selection.pin])} data={data} scope={scope} refresh={again} party={preview?undefined:party}/>:<div className="ct-story">
      <h2>{data===undefined?"Checking the map…":data?.kind==="waiting"?"Waiting for entry":data?.kind==="mapless"&&data.battle?.kind==="battle"?"Mapless combat":data?.kind==="mapless"&&data.activity?"Playing without a map":"Map unavailable"}</h2>
      {data?.kind==="mapless"&&data.activity&&!preview&&<>
        <button className="st-button" onClick={()=>open("list")}>Scene interactions · {interactionLabel(data.activity)}</button>
        <InteractionPanel scope={scope} activity={data.activity} party={party} refresh={again} disabled={false} selected={panel} select={open}/>
      </>}
      {maps&&data?.kind==="mapless"&&data.battle?.kind!=="battle"&&data.battle?.kind!=="waiting"&&<Task scope={scope} submit="Open selected map" disabled={!selected} after={again}
        action={{kind:"atlas",operation:{op:"bind",map,pin:selected?.pin,expected:0}}}>
        <MapSelection maps={maps} value={map} onChange={choose}/>
      </Task>}
      {scope.player&&data?.kind==="waiting"&&<Task scope={scope} submit="Enter map" after={again} action={{kind:"atlas",operation:{op:"arrive",...data.selection}}}/>}
      {data?.kind==="mapless"&&data.battle?.kind==="battle"?<p>Use the Initiative tracker. The G.O.D. handles distance and position.</p>:
      data?.kind==="mapless"&&data.activity?<p>{scope.player||preview?"Explore through Scene interactions or follow the story in Narrative.":"Use Scene interactions here or choose an approved Campaign map."}</p>:
      <p>Check map access or return to Narrative to keep playing.</p>}
      <button className="st-button is-primary" onClick={back}>Return to Narrative</button></div>}
    {data?.kind==="map"&&<footer className="tt-bar"><small>{preview?"Player preview · ":null}{data.center.x}, {data.center.y} · {data.terrain.calibration?
      data.terrain.calibration.x+" × "+data.terrain.calibration.y+" "+data.terrain.calibration.unit+" per cell":"Uncalibrated map"}</small></footer>}
  </div>;
}

export function Nearby({scope,party,showMap}:{scope:AtTable;party?:Member[];showMap:()=>void}){
  const [panel,open]=useState("");
  const [epoch,refresh]=useState(0);
  const path=panel&&scope.session&&scope.scene?"/api/tabletop/atlas?"+new URLSearchParams({
    campaign:String(scope.campaign),session:String(scope.session),scene:String(scope.scene),
    ...scope.player?{player:String(scope.player)}:{}
  }).toString():"";
  const data=useBoard(path,epoch);
  if(!scope.session||!scope.scene)return null;
  return <>
    <button className="st-button tt-nearby" onClick={()=>open(panel?"":"list")}>{scope.player?"Talk or trade":"NPCs and interactions"}</button>
    {panel&&(data?.kind==="mapless"||data?.kind==="map")&&data.activity?
      <InteractionPanel activity={data.activity} scope={scope} party={party} disabled={data.kind==="map"&&data.play.paused}
        refresh={()=>refresh(n=>n+1)} selected={panel} select={open}
        selection={data.kind==="map"?data.selection:undefined} step={data.kind==="map"?data.step:undefined}
        stopped={data.kind==="map"?data.stopped:undefined} point={data.kind==="map"&&(panel==="add"||panel==="list")?data.center:undefined}/>:
      panel&&<div className="tt-actions"><p>{data===undefined?"Checking nearby…":"Choose an active Scene or enter the map first."}</p>
        <button className="st-button" onClick={showMap}>View map</button>
        <button className="st-button" onClick={()=>open("")}>Close panel</button></div>}
  </>;
}
