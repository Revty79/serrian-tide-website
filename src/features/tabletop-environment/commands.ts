import "server-only";
import {detect} from "./detection";
import {randomUUID} from "node:crypto";
import {current as encounter} from "@/features/tabletop-battle/records";
import {ensure,roster,type Tx,type Context} from "@/features/tabletop-session/authority";
import {guardPlay} from "@/features/tabletop-multiplayer/state";
import {interactions,logEvent,save} from "@/features/tabletop-interaction/records";
import {selected} from "@/features/tabletop-map/binding";
import {room} from "@/features/tabletop-map/records";
import {observe} from "./memory";
import {conditions} from "./sight";
import {updateRules,personal,type EnvironmentAction,type Rule} from "./model";

function areaSize(rules:Rule[]){
  return rules.reduce((sum,r)=>sum+(r.end.x-r.x+1)*(r.end.y-r.y+1),0);
}

export async function changeEnvironment(tx:Tx,c:Context,cmd:EnvironmentAction){
  ensure(c.scene&&c.session&&c.status==="active"&&c.sceneStatus==="active");
  await guardPlay(tx,c.session,{session:c.session,revision:c.playRevision??0});
  const saved=await room(tx,c);
  ensure(saved);
  const {data,revision}=await interactions(tx,c);
  const state=conditions(data,cmd.map);
  const current=await selected(tx,c,cmd,data);
  const cast=await roster(tx,c,c.scene);
  const party=cast.filter(m=>!m.npc);
  const here=party.filter(m=>saved.data.locations[m.id]?.map===cmd.map&&saved.data.locations[m.id].owner===m.owner);
  ensure(here.length||saved.data.entry===cmd.map);
  const {order}=cmd;
  const battle=(await encounter(tx,c))?.data;
  if(battle&&!battle.reconciled){
    ensure(!c.player&&battle.scene===c.scene&&!battle.paused&&!battle.sealed.length&&!battle.responding&&!battle.conflict&&!battle.rulings?.length,
      "Finish the current decisions and resume play before changing the environment.");
  }
  ensure(!c.player||order.op==="toggle");
  ensure(c.player||cmd.revision===state.revision,"Visibility changed. Review the current map settings.");
  const character="character" in order?order.character:undefined;
  const who=character?here.find(m=>m.id===character):undefined;
  const senses=order.op==="senses"||order.op==="ordinary";
  ensure(!character||who||senses,"Choose someone on this map.");
  const own=who&&(personal(state,who)??{owner:who.owner});
  if(who&&own&&!senses)state.personal[who.id]=own;
  let description:string;
  if(order.op==="ambient"){
    state.dark=order.dark;
    description=state.dark?"Set ambient darkness":"Restored ambient light";
  }else if(order.op==="senses"||order.op==="ordinary"){
    const m=who??cast.find(m=>m.npc&&m.id===character);
    ensure(m,"Choose someone in this Scene.");
    if(order.op==="ordinary"){
      if(state.senses)delete state.senses[m.id];
      description="Restored map sight for "+m.name;
    }else{
      ensure(order.night<=order.range,"Dark sight must be within the overall sight range.");
      (state.senses??={})[m.id]={owner:m.npc?"":m.owner,range:order.range,night:order.night,reason:order.reason};
      description="Set sight for "+m.name;
    }
  }else if(order.op==="lamp"){
    const {source,label,range,at,on,reason}=order;
    const lamps=state.lamps??=[];
    const old=lamps.find(l=>l.id===order.id);
    ensure(!order.id||old);
    ensure(old||lamps.length<16,"Remove a source first. This map supports 16 light or darkness sources.");
    const carrier=here.find(m=>m.id===order.carrier);
    ensure(order.carrier?carrier&&!at:at&&current.area.inside(at)&&!current.area.cell(at).opaque,
      "Choose a carrier or a clear location.");
    state.lamps=[...lamps.filter(l=>l!==old),{id:old?.id??randomUUID(),version:(old?.version??0)+1,source,label,range,
      at,carrier:carrier?{id:carrier.id,owner:carrier.owner}:undefined,on,reason}];
    description=(old?"Updated ":"Added ")+label;
  }else if(order.op==="unlight"){
    const lamps=state.lamps??[];
    ensure(lamps.some(l=>l.id===order.id));
    state.lamps=lamps.filter(l=>l.id!==order.id);
    description="Removed source";
  }else if(order.op==="toggle"){
    const lamp=state.lamps?.find(l=>l.id===order.id);
    ensure(lamp&&(!c.player||lamp.carrier?.id===c.player&&lamp.carrier.owner===c.user&&here.some(m=>m.id===c.player)));
    ensure(lamp.version===order.version&&lamp.on!==order.on,"The source changed. Check its current state.");
    lamp.on=order.on;lamp.version++;
    description=(lamp.on?"Activated ":"Extinguished ")+lamp.label;
  }else if(order.op==="inherit"){
    delete state.personal[order.character];
    description="Restored Scene visibility";
  }else if(order.op==="fog"){
    const {mode,share,markers}=order;
    (own??state).fog={mode,share,markers};
    description=(mode==="manual"?"Manual":"Automatic")+" fog · "+(share?"share terrain":"individual view");
  }else{
    ensure(current.area.inside(order.from)&&current.area.inside(order.to),"Both corners must be inside this map.");
    const target=own??state;
    const next=updateRules(target.areas??[],order);
    ensure(next.length<=128&&areaSize(next)<=7500,"Choose a smaller area or clear earlier selections.");
    target.areas=next;
    description=({show:"Revealed",hide:"Concealed",clear:"Cleared override for"})[order.action]+" selected area";
  }
  state.revision++;
  (data.environment??={})[cmd.map]=state;
  if(!battle||battle.reconciled)await detect(tx,c,data,{field:current,party,room:saved.data});
  await save(tx,c,revision,data);
  await observe(tx,c,saved.data,data,current,party);
  await logEvent(tx,c,description,who?.name??"This Scene");
  return {message:description+" · "+(who?.name??"This Scene")};
}
