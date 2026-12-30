"use client";
import {useState} from "react";
import {movementInjuryTiming} from "@/features/tabletop-operations/combat-injury-timing";
import {measurePath} from "@/features/tabletop-operations/tactical-path";
import {line} from "@/features/tabletop-map/travel";
import {index,type Point} from "@/features/tabletop-map/model";
import type {TableView} from "@/features/tabletop-map/read";

type Draft={key:string;actor:number;path:Point[]};
export function usePlanner(scope:string,data?:TableView|null){
  const [draft,set]=useState<Draft>();
  const map=data?.kind==="map"?data:undefined;
  const b=map?.battle?.kind==="battle"?map.battle:undefined;
  const key=scope+"/"+b?.token;
  const active=draft?.key===key?draft:undefined;
  const who=b?.participants.find(p=>p.id===active?.actor&&p.options.some(o=>o.source==="move"));
  const path=active&&who?active.path:[];
  const origin=who?.at;
  const end=path.at(-1)??origin;
  const v=map?.terrain;
  function start(actor:number){set({key,actor,path:[]});}
  function cancel(){set(undefined);}
  function pick(p:Point){
    if(!end||!active||!v||!who)return;
    const leg=line(end,p,v.width,v.wrap);
    if(leg.length&&path.length+leg.length<=128)set({...active,path:[...path,...leg]});
  }
  function nudge(dx:number,dy:number){
    if(!end||!v)return;
    const x=end.x+dx;
    pick({x:v.wrap?(x+v.width)%v.width:x,y:end.y+dy});
  }
  function undo(){if(active)set({...active,path:path.slice(0,-1)});}
  function preview(){
    if(!v||!map||!who?.detail||!b?.feet||!origin||!path.length)return;
    const visible=new Set(v.personal);
    const blocked=new Set<number>();
    for(const t of map.tokens)if(t.id!==who.id)blocked.add(index(t,v.width));
    for(const p of b.participants)if(p.id!==who.id&&p.at&&p.state!=="Away"&&p.state!=="Arriving"){
      for(let i=0;i<p.width;i++)for(let j=0;j<p.height;j++)blocked.add(index({x:p.at.x+i,y:p.at.y+j},v.width));
    }
    try{
      const limbs=b.injuries[who.id]??[];
      const route=measurePath({width:v.width,height:v.height,wrap:v.wrap,feet:b.feet,footprint:{width:who.width,height:who.height},
        obstacles:[],clearCell(x,y){return visible.has(y*v.width+x)&&!blocked.has(y*v.width+x);}},
        [origin,...path],who.detail.speed,limbs);
      return {...route,injury:movementInjuryTiming(route.feet/who.detail.speed,limbs).explanation};
    }catch{return;}
  }
  return {actor:who?.id,path,start,cancel,pick,nudge,undo,preview:preview(),end};
}
export type Planner=ReturnType<typeof usePlanner>;
