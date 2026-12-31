import "server-only";
import {viewBattle,type BattleView} from "@/features/tabletop-battle/read";
import {journey} from "./motion-path";
import {interactions,access} from "@/features/tabletop-interaction/records";
import {recall} from "@/features/tabletop-environment/memory";
import {conditions,perspective,restriction,veiled} from "@/features/tabletop-environment/sight";
import {personal} from "@/features/tabletop-environment/model";
import {activity,type Activity} from "@/features/tabletop-interaction/projection";
import {canSee,cells} from "@/features/tabletop-interaction/model";
import {doors as runtimeDoors,defaultEntrance} from "@/features/tabletop-interaction/access";
import {costume,renderPose} from "./costume";
import {db} from "@/db";
import {and,eq,gt} from "drizzle-orm";
import {session as authSession} from "@/db/auth-schema";
import {authorize,ensure,roster,type Tx} from "@/features/tabletop-session/authority";
import {pauseState} from "@/features/tabletop-multiplayer/state";
import {index,requestScope,same} from "./model";
import {room,loadPin,mapsReady} from "./records";
import {aligned,combatLocked} from "./binding";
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
  if(!await mapsReady(tx))return {kind:"mapless" as const,battle:undefined as BattleView,activity:undefined as Activity|undefined};
  const state=await room(tx,c);
  const {data:runtime}=await interactions(tx,c);
  const cast=await roster(tx,c,scope.scene);
  const party=cast.filter(p=>!p.npc);
  const viewer=scope.player??preview;
  const id=viewer??focus;
  const member=party.find(m=>m.id===id);
  ensure(!id||member);
  // Preview is computed under the selected Character's actual authorization.
  if(preview&&member)await authorize(tx,{...scope,user:member.owner,player:preview},"player");
  const who=viewer&&member?{id:viewer,owner:member.owner}:undefined;
  const battleScope=who?{...c,user:who.owner,player:who.id}:c;
  const fighting=new Set<number>();
  // Once combat begins, only its filtered projection may represent these
  // people. Suppress their old exploration markers, including private actors.
  const explore=()=>who&&fighting.size?{...runtime,targets:runtime.targets.filter(t=>
    !fighting.has(t.person?.npc??t.saved??0))}:runtime;
  if(!state)return {kind:"mapless" as const,battle:await viewBattle(tx,battleScope,viewer,undefined,fighting),activity:await activity(tx,c,explore(),who)};
  const positions=state.data.locations;
  const pos=id?positions[id]:undefined;
  ensure(!pos||member?.owner===pos.owner);
  const map=pos?.map??state.data.entry;
  const pin=await loadPin(tx,c.campaign,map);ensure(pin?.data.active);
  const source=await readPublished(tx,c.campaign,pin.data,image?.resource);
  const selection={map,pin:pin.revision};
  if(viewer&&!pos)return {kind:"waiting" as const,selection};
  const area=terrain(source,pin.data,runtimeDoors(runtime,map,source.document.width));
  const center=pos?{x:pos.x,y:pos.y}:pin.data.entry;
  ensure(area.cell(center).clear);
  const stateOfMap=conditions(runtime,map);
  const sight=who?perspective(area,state.data,who,party,stateOfMap):undefined;
  const current=sight?.direct??boundedArea(center,area.width,area.height);
  const display=sight?.shown??current;
  const known=new Set(display);
  const memory=who?await recall(tx,c,who,pin,source):undefined;
  const own=who&&personal(stateOfMap,who);
  const covered=(k:number)=>{
    const p={x:k%area.width,y:Math.floor(k/area.width)};
    return who&&veiled(stateOfMap,who,p)||(restriction(own?.areas??[],p)??restriction(stateOfMap.areas,p))===false;
  };
  if(who&&pos)for(const k of Object.keys(memory?.cells??{}).map(Number))
    if(known.size<20000&&!covered(k))known.add(k);
  const query=new URLSearchParams();
  for(const [k,v] of Object.entries(input))if(v!==undefined)query.set(k,String(v));
  const scopeKey=JSON.stringify([user,login,query.toString(),map,pin.revision]);
  const concealed=new Set<number>();
  if(who)for(const t of runtime.targets)if(t.where?.map===map&&!canSee(t,who))
    for(const p of cells(t))concealed.add(index(p,area.width));
  const result=visual(source,known,display,scopeKey,query,concealed,memory,current);
  if(image)ensure(result.digest===image.proof);
  if(image&&!image.resource.startsWith("pose-")){
    const bytes=await safeImage(source,result,image.resource,image.edge);
    return {kind:"image" as const,bytes};
  }
  const visible=party.filter(m=>{
    const p=positions[m.id];
    return p&&p.map===map&&p.owner===m.owner&&current.has(index(p,area.width));
  });
  if(image){
    const actor=visible.find(m=>image.resource.startsWith("pose-"+m.id+"-"));
    ensure(actor&&image.edge===null);
    const pose=await costume(tx,actor.id,positions[actor.id],scopeKey);
    ensure(pose&&image.resource==="pose-"+actor.id+"-"+pose.key);
    return {kind:"pose" as const,pose,id:actor.id};
  }
  const tokens:import("./sprite-token").TableToken[]=[];
  for(const m of visible){
    const p=positions[m.id];
    const pose=await costume(tx,m.id,p,scopeKey);
    const sprite=pose?"/api/tabletop/atlas?"+query+"&proof="+result.digest+"&resource=pose-"+m.id+"-"+pose.key:undefined;
    tokens.push({id:m.id,name:m.name,x:p.x,y:p.y,facing:p.facing,mine:viewer===m.id,sprite,
      path:journey(p,m.id,scopeKey,pin.revision,area.width,!!source.document.wrapEastWest,who,current,at=>area.cell(at).clear),
      denied:pose===false||undefined,art:pose?{key:pose.key,identity:pose.identity,bundled:pose.bundled,sheet:pose.sheet}:undefined});
  }
  const battle=await viewBattle(tx,battleScope,viewer,{map,width:area.width,visible:current},fighting);
  const readable=explore();
  const lastSeen=who&&sight?.settings.markers&&memory?Object.entries(memory.last).flatMap(([id,m])=>{
    const k=index(m,area.width);
    if(current.has(k)||!known.has(k))return [];
    const t=readable.targets.find(t=>t.id===id);
    // This is only a dated observation. Never consult the live coordinates
    // to remove a marker when someone moves in unseen territory.
    if(!t||!canSee(t,who))return [];
    return [m];
  }):[];
  const doors:{id:string;label:string;targetPin:number}[]=[];
  if(pos&&viewer){
    const control=await access(tx,c);
    const links=await entrances(tx,pin.data.world,map);
    for(const e of pin.data.edges){
      if(runtime.targets.some(t=>t.where?.map===map&&t.edge===e.id))continue;
      if(same(e.from,pos)&&links.some(d=>d.id===e.id&&d.revision===e.revision)){
        const target=await loadPin(tx,c.campaign,e.destination);
        if(target?.data.active&&target.data.world===pin.data.world){
          try{
            await readPublished(tx,c.campaign,target.data);
            if(control.mode==="review")runtime.targets.push(defaultEntrance(pin,e));
            else doors.push({id:e.id,label:e.label,targetPin:target.revision});
          }catch{ /* No destination information when a required right or file is missing. */ }
        }
      }
    }
  }
  const pause=await pauseState(tx,scope.session,viewer);
  const play={...pause,paused:pause.paused||await combatLocked(tx,scope.session)};
  if(battle?.kind==="battle")for(const person of battle.participants){
    if(!person.at||person.player||person.state==="Away"||person.state==="Arriving"||!current.has(index(person.at,area.width)))continue;
    tokens.push({id:person.id,name:person.name,...person.at,mine:false,sprite:undefined,facing:"south"});
  }
  return {kind:"map" as const,battle,selection,play,center,aligned:aligned(source.document),step:pos?.step,revision:viewer?undefined:state.revision,
    title:pin.data.label,atlasRevision:pin.data.revision,camera:viewer?pin.data.camera:"explore" as const,
    terrain:result.publicView,tokens,doors,lastSeen,
    dim:sight?.dim??[],dark:!!stateOfMap.dark,lights:who?(stateOfMap.lamps??[])
      .filter(l=>l.carrier?.id===who.id&&l.carrier.owner===who.owner)
      .map(({id,version,label,on})=>({id,version,label,on})):[],
    stopped:pause.paused||battle?.kind==="battle"&&battle.paused,sharing:sight?.settings.share,
    environment:who?undefined:{range:pin.data.sight,npcs:cast.filter(m=>m.npc).map(({id,name})=>({id,name})),state:{...stateOfMap,personal:Object.fromEntries(party.flatMap(m=>{
      const settings=personal(stateOfMap,m);
      return settings?[[m.id,settings] as const]:[];
    }))},party:party.filter(m=>positions[m.id]?.owner===m.owner&&positions[m.id].map===map).map(({id,name})=>({id,name}))},
    activity:await activity(tx,c,readable,who,{source,pin,area,current,pos})};
}
export type TableView=Exclude<Awaited<ReturnType<typeof read>>,{kind:"image"|"pose"}>;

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
    ensure(response.kind==="image"||response.kind==="pose");
    const bytes=response.kind==="image"?response.bytes:await renderPose(response.pose);
    // A slow decode must not outlive a Session, role, pin or visibility change.
    await db.transaction(async tx=>{
      const [current]=await tx.select({id:authSession.id}).from(authSession)
        .where(and(eq(authSession.userId,user),eq(authSession.id,login),gt(authSession.expiresAt,new Date())));
      ensure(current);
      if(response.kind==="pose"){
        // Reauthorize the exact actor and composition, including the fresh
        // personal sight proof. No need to load every other outfit again.
        const fresh=await read(tx,user,login,input,media);
        ensure(fresh.kind==="pose"&&fresh.id===response.id&&fresh.pose.key===response.pose.key);
      }else{
        const fresh=await read(tx,user,login,input);
        ensure(fresh.kind==="map"&&fresh.terrain.revision===media.proof);
      }
    },{isolationLevel:"repeatable read",accessMode:"read only"});
    return {kind:"image" as const,bytes};
  }
  ensure(response.kind!=="pose");
  return response;
}
