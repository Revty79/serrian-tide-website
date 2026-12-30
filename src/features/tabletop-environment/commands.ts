import "server-only";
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
  const party=(await roster(tx,c,c.scene)).filter(m=>!m.npc);
  const here=party.filter(m=>saved.data.locations[m.id]?.map===cmd.map&&saved.data.locations[m.id].owner===m.owner);
  ensure(here.length||saved.data.entry===cmd.map);
  const {order}=cmd;
  ensure(!c.player);
  ensure(cmd.revision===state.revision,"Visibility changed. Review the current map settings.");
  const who=order.character?here.find(m=>m.id===order.character):undefined;
  ensure(!order.character||who,"Choose someone on this map.");
  const own=who&&(personal(state,who)??{owner:who.owner});
  if(who&&own)state.personal[who.id]=own;
  let description:string;
  if(order.op==="inherit"){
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
  await save(tx,c,revision,data);
  await observe(tx,c,saved.data,data,current,party);
  await logEvent(tx,c,description,who?.name??"This Scene");
  return {message:description+" · "+(who?.name??"This Scene")};
}
