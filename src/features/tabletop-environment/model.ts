import {z} from "zod";
import {point,selection,type Point} from "@/features/tabletop-map/model";
import type {Audience} from "@/features/tabletop-interaction/model";

const id=z.int().positive().max(2147483647);
const target={character:id.optional()};
const mode=z.enum(["automatic","manual"]);
export const bounds=z.strictObject({from:point,to:point});
const settings=z.strictObject({op:z.literal("fog"),mode,share:z.boolean(),markers:z.boolean(),...target});
const zone=z.strictObject({op:z.literal("area"),...bounds.shape,...target,
  action:z.enum(["show","hide","clear"])});
const forget=z.strictObject({op:z.literal("inherit"),character:id});
export const environment=z.strictObject({kind:z.literal("environment"),...selection.shape,
  revision:z.int().nonnegative(),order:z.discriminatedUnion("op",[settings,zone,forget])});
export type EnvironmentAction=z.infer<typeof environment>;
export type Rule=Point&{end:Point;show:boolean};
export type Fog={mode:"automatic"|"manual";share:boolean;markers:boolean};
export type Personal={owner:string;fog?:Fog;areas?:Rule[]};
export type Conditions={revision:number;fog:Fog;areas:Rule[];personal:Record<number,Personal>};
export type Observer=Audience;
export const initial=():Conditions=>({revision:0,fog:{mode:"automatic",share:false,markers:false},areas:[],personal:{}});
export function personal(state:Conditions,who:Observer){
  const record=state.personal[who.id];
  return record?.owner===who.owner?record:undefined;
}
export function preferences(state:Conditions,who:Observer){
  return personal(state,who)?.fog??state.fog;
}
export function updateRules(previous:Rule[],command:Extract<EnvironmentAction["order"],{op:"area"}>){
  const {from,to,action}=command;
  const x=Math.min(from.x,to.x),y=Math.min(from.y,to.y);
  const end={x:Math.max(from.x,to.x),y:Math.max(from.y,to.y)};
  // Clear only the chosen region, preserving the rest of earlier overrides.
  const result=previous.flatMap(r=>{
    if(r.end.x<x||r.end.y<y||r.x>end.x||r.y>end.y)return [r];
    const parts:Rule[]=[];
    if(y>r.y)parts.push({...r,end:{...r.end,y:y-1}});
    if(end.y<r.end.y)parts.push({...r,y:end.y+1});
    const middle={...r,y:Math.max(y,r.y),end:{...r.end,y:Math.min(end.y,r.end.y)}};
    if(x>r.x)parts.push({...middle,end:{...middle.end,x:x-1}});
    if(end.x<r.end.x)parts.push({...middle,x:end.x+1});
    return parts;
  });
  if(action!=="clear")result.push({x,y,end,show:action==="show"});
  return result;
}
