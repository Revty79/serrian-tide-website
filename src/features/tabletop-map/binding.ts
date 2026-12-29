import "server-only";
import {sql} from "drizzle-orm";
import {notify,ensure,roster,rows,type Tx,type Context,type Member} from "@/features/tabletop-session/authority";
import {guardPlay} from "@/features/tabletop-multiplayer/state";
import {type Room,type Spot,type Pin,type Point,type Selection,type MapOperation,same,index} from "./model";
import {loadPin,room,store} from "./records";
import {readPublished} from "./source";
import {terrain,type Terrain} from "./terrain";
import {changePublication} from "./publication";

export async function playable(tx:Tx,c:Context){
  ensure(c.session&&c.scene&&c.status==="active"&&c.sceneStatus==="active","Choose an active Scene first.");
  await guardPlay(tx,c.session,{session:c.session,revision:c.playRevision??0});
  ensure(!(await rows(tx,sql`select 1 from campaign_session_encounter where session_id=${c.session}
    and scene_id=${c.scene} and status='active' limit 1`)).length,"Finish the existing encounter first.");
}
export function unoccupied(data:Room,map:string,p:Point,except?:number){
  return !Object.entries(data.locations).some(([key,s])=>Number(key)!==except&&s.map===map&&same(p,s));
}

export function remember(spot:Spot,area:Terrain){
  const known=new Set(spot.seen[spot.map]??[]);
  for(const k of area.visible(spot))known.add(k);
  spot.seen[spot.map]=[...known];
}
function add(area:Terrain,data:Room,pin:Pin,m:Member,at?:Point){
  // A second arrival uses the nearest reachable free square, never a
  // collision, shortcut across a wall or implicit teleport of an old token.
  const start=at??pin.data.entry;
  const queue=[start],visited=new Set<number>();
  for(let i=0;i<queue.length&&visited.size<1024;i++){
    const p=queue[i],key=index(p,area.width);
    if(!area.inside(p)||visited.has(key)||!area.cell(p).clear)continue;
    visited.add(key);
    if(unoccupied(data,pin.data.map,p,m.id)){
      const old=data.locations[m.id];
      const spot:Spot={x:p.x,y:p.y,owner:m.owner,step:(old?.step??0)+1,map:pin.data.map,facing:"south",
        seen:old?.owner===m.owner?old.seen:{}};
      remember(spot,area);data.locations[m.id]=spot;return;
    }
    if(!at)for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]])queue.push({x:area.wrap(p.x+x),y:p.y+y});
  }
  ensure(false,"No free entrance cell. Choose another location or continue without a map.");
}
export async function selected(tx:Tx,c:Context,choice:Selection){
  const pin=await loadPin(tx,c.campaign,choice.map);
  ensure(pin?.data.active&&pin.revision===choice.pin,"The approved map changed. Review the current publication.");
  const source=await readPublished(tx,c.campaign,pin.data);
  return {pin,source,area:terrain(source,pin.data)};
}
export async function bind(tx:Tx,c:Context,choice:Selection){
  ensure(c.session&&c.scene&&!c.player&&!(await room(tx,c)),"An existing map retains its occupants. Use placement to move them.");
  const {pin,area}=await selected(tx,c,choice);
  const data:Room={entry:choice.map,locations:{}};
  for(const m of await roster(tx,c,c.scene))if(!m.npc)add(area,data,pin,m);
  await store(tx,c,"scene",0,data);await notify(tx,c);
}
export async function changeBoard(tx:Tx,c:Context,op:MapOperation){
  if(op.op==="approve"||op.op==="withdraw")return changePublication(tx,c,op);
  await playable(tx,c);
  if(op.op==="bind"){
    ensure(op.expected===0);await bind(tx,c,op);return {message:"Scene opened on the published map."};
  }
  const saved=await room(tx,c);ensure(saved);
  const {revision,data}=saved;
  const {pin,area}=await selected(tx,c,op);
  const member=(await roster(tx,c,c.scene)).find(m=>!m.npc&&m.id===(op.op==="place"?op.character:c.player));
  ensure(member);
  if(op.op==="place"){
    ensure(!c.player&&revision===op.expected);
    add(area,data,pin,member,op.at);
  }else if(op.op==="arrive"){
    ensure(c.player&&op.map===data.entry&&!data.locations[c.player]);
    add(area,data,pin,member);
  }else ensure(false);
  await store(tx,c,"scene",revision,data);await notify(tx,c);
  return {message:"Position saved."};
}
