import "server-only";
import {db} from "@/db";
import {and,eq,gt} from "drizzle-orm";
import {session as authSession} from "@/db/auth-schema";
import {authorize,ensure,roster,type Tx} from "@/features/tabletop-session/authority";
import {pauseState} from "@/features/tabletop-multiplayer/state";
import {index,requestScope,same} from "./model";
import {room,loadPin} from "./records";
import {terrain} from "./terrain";
import {readPublished,entrances} from "./source";
import {visual,boundedArea} from "./view";
import {safeImage} from "./media";

export type Scope={campaign:number;session:number;scene:number;player?:number;preview?:number;focus?:number};
export type ImageRequest={proof:string;resource:string;edge:number|null};
async function read(tx:Tx,user:string,login:string,input:Scope,image?:ImageRequest){
  const {preview,focus,...scope}=input;
  ensure(!scope.player||(!preview&&!focus));
  const c=await authorize(tx,{user,...scope},scope.player?"player":"owner");
  ensure(c.status==="active"&&c.sceneStatus==="active");
  const state=await room(tx,c);
  if(!state)return {kind:"mapless" as const};
  const party=(await roster(tx,c,scope.scene)).filter(p=>!p.npc);
  const viewer=scope.player??preview;
  const id=viewer??focus;
  const member=party.find(m=>m.id===id);
  ensure(!id||member);
  // Preview is computed under the selected Character's actual authorization.
  if(preview&&member)await authorize(tx,{...scope,user:member.owner,player:preview},"player");
  const positions=state.data.locations;
  const pos=id?positions[id]:undefined;
  ensure(!pos||member?.owner===pos.owner);
  const map=pos?.map??state.data.entry;
  const pin=await loadPin(tx,c.campaign,map);ensure(pin?.data.active);
  const source=await readPublished(tx,c.campaign,pin.data,image?.resource);
  const selection={map,pin:pin.revision};
  if(viewer&&!pos)return {kind:"waiting" as const,selection};
  const area=terrain(source,pin.data);
  const center=pos?{x:pos.x,y:pos.y}:pin.data.entry;
  ensure(area.cell(center).clear);
  const current=viewer?area.visible(center):boundedArea(center,area.width,area.height);
  const known=new Set(current);
  if(viewer&&pos)for(const code of pos.seen[map]??[])if(known.size<20000)known.add(code);
  const query=new URLSearchParams();
  for(const [k,v] of Object.entries(input))if(v!==undefined)query.set(k,String(v));
  const scopeKey=JSON.stringify([user,login,query.toString(),map,pin.revision]);
  const result=visual(source,known,current,scopeKey,query);
  if(image){
    ensure(result.digest===image.proof);
    const bytes=await safeImage(source,result,image.resource,image.edge);
    return {kind:"image" as const,bytes};
  }
  const tokens=party.flatMap(m=>{
    const p=positions[m.id];
    if(!p||p.map!==map||p.owner!==m.owner||!current.has(index(p,area.width)))return [];
    return [{id:m.id,name:m.name,x:p.x,y:p.y,facing:p.facing,mine:viewer===m.id}];
  });
  const doors:{id:string;label:string}[]=[];
  if(pos&&viewer){
    const links=await entrances(tx,pin.data.world,map);
    for(const e of pin.data.edges){
      if(same(e.from,pos)&&links.some(d=>d.id===e.id&&d.revision===e.revision)){
        const target=await loadPin(tx,c.campaign,e.destination);
        if(target?.data.active&&target.data.world===pin.data.world)doors.push({id:e.id,label:e.label});
      }
    }
  }
  const play=await pauseState(tx,scope.session);
  return {kind:"map" as const,selection,play,center,step:pos?.step,revision:viewer?undefined:state.revision,
    title:pin.data.label,atlasRevision:pin.data.revision,camera:viewer?pin.data.camera:"explore" as const,
    terrain:result.publicView,tokens,doors};
}
export type TableView=Exclude<Awaited<ReturnType<typeof read>>,{kind:"image"}>;

export async function mapRequest(user:string,login:string,params:URLSearchParams){
  const {proof,resource,edge,sampling,...raw}=Object.fromEntries(params);
  ensure(new Set(params.keys()).size===params.size);
  const scope=requestScope.parse(Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,Number(v)])));
  ensure(scope.session&&scope.scene);
  const input={...scope,session:scope.session,scene:scope.scene};
  if(proof!==undefined||resource!==undefined||edge!==undefined||sampling!==undefined)
    ensure(proof&&resource&&(!sampling||sampling==="nearest"||sampling==="smooth"));
  const media=resource?{proof,resource,edge:edge===undefined?null:Number(edge)}:undefined;
  async function load(tx:Tx){
    const [active]=await tx.select({id:authSession.id}).from(authSession)
      .where(and(eq(authSession.userId,user),eq(authSession.id,login),gt(authSession.expiresAt,new Date())));
    ensure(active);return read(tx,user,login,input,media);
  }
  const response=await db.transaction(load,{isolationLevel:"repeatable read",accessMode:"read only"});
  if(media){
    ensure(response.kind==="image");
    // A slow decode must not outlive a Session, role, pin or visibility change.
    await db.transaction(async tx=>{
      const [current]=await tx.select({id:authSession.id}).from(authSession)
        .where(and(eq(authSession.userId,user),eq(authSession.id,login),gt(authSession.expiresAt,new Date())));
      ensure(current);
      const fresh=await read(tx,user,login,input);ensure(fresh.kind==="map"&&fresh.terrain.revision===media.proof);
    },{isolationLevel:"repeatable read",accessMode:"read only"});
  }
  return response;
}
