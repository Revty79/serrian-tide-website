import {index,same,type Spot} from "@/features/tabletop-map/model";
import type {Terrain} from "@/features/tabletop-map/terrain";
import {clearStep} from "@/features/tabletop-map/travel";
import {cells,closable,holds,canSee,includes,type Audience,type Target,type Action,type Scene} from "./model";

export function doors(scene:Scene,map:string,width:number){
  const state=new Map<number,boolean>();
  for(const t of scene.targets)if(t.type==="door"&&t.where?.map===map)
    for(const p of cells(t))state.set(index(p,width),t.open&&!t.locked);
  return state;
}
export function reaches(t:Target,actor:Audience,pos?:Spot,area?:Terrain,sight?:Set<number>){
  if(!canSee(t,actor))return false;
  if(!t.where)return !area&&!pos;
  if(!pos||!area||pos.owner!==actor.owner||pos.map!==t.where.map)return false;
  const visible=sight??area.visible(pos);
  return cells(t).some(p=>{
    if(!visible.has(index(p,area.width))||!area.inside(p))return false;
    if(t.type==="entrance")return same(pos,p);
    if(t.type!=="door"&&area.cell(p).barrier)return false;
    return same(pos,p)||clearStep(pos,p,area.width,area.wrap(-1)!==-1,q=>same(p,q)||area.cell(q).clear);
  });
}
export function verbs(t:Target,hasKey:boolean):Action[]{
  const result:Action[]=["Examine"];
  if(t.key&&hasKey&&!t.open)result.push(t.locked?"Unlock":"Lock");
  if(t.locked)return result;
  if(closable(t))result.push(t.open?"Close":"Open");
  if(t.type==="entrance")result.push("Enter");
  if(["book","letter","sign"].includes(t.type))result.push("Read");
  if(["furniture","search","chest","container"].includes(t.type))result.push("Search");
  if(t.type==="object")result.push("Use");
  if(["lever","switch"].includes(t.type))result.push(t.open?"Deactivate":"Activate");
  if(t.type==="person")result.push("Talk");
  if(t.merchant)result.push("Trade");
  if(holds(t)&&(!closable(t)||t.open)){
    if(t.deposit)result.push("Place");
    if(t.take&&t.lots.length)result.push("Take");
  }
  return result;
}
export function playerTarget(t:Target,actor:Audience,near:boolean,hasKey:boolean){
  const inspect=near&&includes(t.inspected,actor);
  const open=near&&!t.locked&&(!closable(t)||t.open);
  // Construct a new allowlist. No notes, key identity, publication or audience.
  return {id:t.id,version:t.version,name:t.name,type:t.type,near,x:t.where?.x,y:t.where?.y,
    state:t.locked?"Locked":closable(t)?t.open?"Open":"Closed":["switch","lever"].includes(t.type)?t.open?"On":"Off":"",
    actions:near?verbs(t,hasKey):[],description:inspect?t.description:undefined,
    contents:open&&includes(t.learned,actor)?t.contents:undefined,lots:open&&t.take?t.lots.map(({id,label,quantity})=>({id,label,quantity})):[]};
}

/** A published crossing without a custom object still respects Session control. */
export function defaultEntrance(pin:import("@/features/tabletop-map/model").Pin,edge:import("@/features/tabletop-map/model").Edge):Target{
  return {id:edge.id,type:"entrance",version:pin.revision,edge:edge.id,where:{map:pin.data.map,pin:pin.revision,...edge.from},
    name:edge.label,description:"",contents:"",notes:"",visibility:"public",control:"default",width:1,height:1,locked:false,
    open:false,take:false,deposit:false,automatic:false,readers:[],inspected:[],learned:[],lots:[]};
}
