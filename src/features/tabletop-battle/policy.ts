import {z} from "zod";

export const functions={
  flow:"Advance Initiative",round:"Next Round",actors:"NPC decisions",route:"NPC movement",target:"Choose targets",
  path:"Check movement",attack:"Resolve attacks",defense:"Resolve defenses",response:"Use reaction preferences",
  damage:"Damage",armor:"Armor and protection",magic:"Spell effects",conditions:"Conditions",
  forced:"Forced movement",environment:"Environment",rewards:"Prepare rewards",loot:"Review available loot"
} as const;
export type FunctionKey=keyof typeof functions;
export const keys=Object.keys(functions) as FunctionKey[];
export const levels=["manual","assisted","automatic"] as const;
export type Level=typeof levels[number];
export const level=z.enum(levels);
export const settings=z.strictObject({preset:level,overrides:z.partialRecord(z.enum(keys),level)});
export type Settings=z.infer<typeof settings>;
export type Overrides=Settings["overrides"];
export const initial:Settings={preset:"assisted",overrides:{round:"manual",path:"automatic"}};
export type Reaction="ask"|"decline"|"dodge";
export type Behavior="ask"|"hold"|"pass"|"strike"|"approach";
export type Routine={behavior:Behavior;reaction:Reaction;foes:number[];overrides:Overrides;manual:boolean};
export type Standing={owner:string;ordinary:"ask"|"hold"|"pass";reaction:Reaction};
export type Control={settings:Settings;actors:Record<number,Routine>;standing:Record<number,Standing>};

export function effective(settings:Settings,keys:FunctionKey[],actor?:Routine):Level{
  if(actor?.manual)return "manual";
  const required=keys.map(k=>actor?.overrides[k]??settings.overrides[k]??settings.preset);
  if(!required.length||required.includes("manual"))return "manual";
  return required.includes("assisted")?"assisted":"automatic";
}
export const blank=():Control=>({settings:initial,actors:{},standing:{}});
