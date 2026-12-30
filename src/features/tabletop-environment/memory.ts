import "server-only";
import {createHash} from "node:crypto";
import {sql} from "drizzle-orm";
import {mapReader} from "@/features/map-rendering/map-document";
import type {MapTile} from "@/features/map-rendering/model";
import {ordinaryMapGeography} from "@/features/worlds/pixel-map-geography";
import {rows,ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {canSee,type Scene} from "@/features/tabletop-interaction/model";
import {coordinates,index,type Point,type Pin,type Room} from "@/features/tabletop-map/model";
import type {Source} from "@/features/tabletop-map/source";
import type {Terrain} from "@/features/tabletop-map/terrain";
import type {Observer} from "./model";
import {illumination} from "./light";
import {conditions,perspective} from "./sight";

const key=(data:unknown)=>createHash("sha256").update(JSON.stringify(data)).digest("hex");
type Frame={layers:[string,number,MapTile][];planes:string};
type Mark=Point&{observed:string;label:string};
export type Memory={frames:Frame[];cells:Record<number,number>;last:Record<string,Mark>};
const blank=():Memory=>({frames:[],cells:{},last:{}});
export function planes(source:Source){
  const doc=source.document;
  return key((doc.images??[]).map(p=>[p,doc.artwork.find(a=>a.id===p.artwork)?.version]));
}
function subject(who:Observer,pin:Pin,source:Source){
  const d=source.document,p=pin.data;
  return "publication:memory:"+p.map+":"+who.id+":"+key([who.owner,p.approval,p.world,p.context,d.width,d.height,
    d.wrapEastWest,d.family,d.calibration,d.grid?.shape,d.grid?.spacing,d.grid?.x,d.grid?.y,d.level,d.parent]);
}

export async function recall(tx:Tx,c:Context,who:Observer,pin:Pin,source:Source){
  const [row]=await rows<{details:Memory}>(tx,sql`select details from tabletop_map_state where campaign_id=${c.campaign}
    and session_id is null and subject=${subject(who,pin,source)}`);
  return row?.details;
}

export function drawing({artwork,frame,turn,mirrorX,mirrorY}:MapTile):MapTile{
  return {artwork,frame,turn,mirrorX,mirrorY};
}
export function capture(source:Source){
  const doc=ordinaryMapGeography(source.document,source.hidden,true);
  const reader=mapReader(doc,source.bodies,String(source.model.revision),()=>"/");
  const layers=doc.layers.filter(l=>l.visible&&l.opacity>0);
  const versions=new Map(doc.artwork.map(a=>[a.id,a.version]));
  const images=planes(source),cache=new Map<number,Frame>();
  return (k:number)=>{
    const prior=cache.get(k);if(prior)return prior;
    const {x,y}=coordinates(k,doc.width);
    const frame:Frame={layers:[],planes:images};
    for(const l of layers){
      const tile=reader.tileAt(l.id,x,y);
      if(tile)frame.layers.push([l.id,versions.get(tile.artwork)??0,drawing(tile)]);
    }
    cache.set(k,frame);
    return frame;
  };
}

export function rememberTiles(data:Memory,shown:Set<number>,snapshot:ReturnType<typeof capture>){
  const byFrame=new Map<string,number>();
  const frames:Frame[]=[];
  const cells:Record<number,number>={};
  function add(k:number,frame:Frame){
    const value=JSON.stringify([frame.planes,frame.layers.map(([id,v,tile])=>[id,v,drawing(tile)])]);
    let n=byFrame.get(value);
    if(n===undefined){
      n=frames.push(frame)-1;
      byFrame.set(value,n);
    }
    cells[k]=n;
  }
  for(const [id,n] of Object.entries(data.cells))if(!shown.has(+id))add(+id,data.frames[n]);
  for(const k of shown)add(k,snapshot(k));
  return {frames,cells,last:data.last};
}

export type Field={pin:Pin;area:Terrain;source:Source};
export async function observe(tx:Tx,c:Context,board:Room,s:Scene,field:Field,party:Observer[]){
  const {area,source,pin}=field;
  const map=pin.data.map;
  const state=conditions(s,map);
  const light=illumination(area,state,board,map);
  const snapshot=capture(source);
  const observed=new Date().toISOString();
  for(const who of party){
    const origin=board.locations[who.id];
    if(!origin||origin.owner!==who.owner||origin.map!==map)continue;
    const {direct,shown,settings}=perspective(area,board,who,party,state,light);
    const id=subject(who,pin,source);
    const [prior]=await rows<{details:Memory}>(tx,sql`select details from tabletop_map_state where campaign_id=${c.campaign}
      and session_id is null and subject=${id} for update`);
    const data=rememberTiles(prior?.details??blank(),shown,snapshot);
    if(!settings.markers)data.last={};
    else{
      for(const [key,m] of Object.entries(data.last))if(direct.has(index(m,area.width)))delete data.last[key];
      for(const t of s.targets){
        const p=t.where;
        if(t.type!=="person"||p?.map!==map||!canSee(t,who)||!direct.has(index(p,area.width)))continue;
        data.last[t.id]={x:p.x,y:p.y,label:t.name,observed};
      }
    }
    const body=JSON.stringify(data);
    ensure(Buffer.byteLength(body)<=4*1024*1024,"Exploration memory is full. Review this map with the G.O.D.");
    // A scene's transaction already holds the Campaign write lock.
    await tx.execute(sql`insert into tabletop_map_state(campaign_id,actor,session_id,subject,revision,details)
      values(${c.campaign},${c.user},null,${id},1,${body}::jsonb)
      on conflict (campaign_id,subject) do update set details=excluded.details,actor=excluded.actor,
        revision=tabletop_map_state.revision+1 where tabletop_map_state.details is distinct from excluded.details`);
  }
}
