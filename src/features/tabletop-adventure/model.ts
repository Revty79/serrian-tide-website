import { z } from "zod";
import { ENCOUNTER_TYPES } from "@/features/tabletop-operations/encounter-foundation";

export const id=z.number().int().positive().max(2147483647);
const key=z.uuid(), line=z.string().trim().min(1).max(150), text=z.string().max(12000);
const number=id.or(z.literal(0));
const asset=z.strictObject({map:key,world:key,revision:id,label:z.string().max(500)});
export const fact=z.strictObject({id:key,name:z.string().trim().min(1).max(80),value:z.union([z.boolean(),z.number().finite().safe(),z.string().max(500)])});
export const facts=z.array(fact).max(150);
const person=z.strictObject({id:key,name:line,role:text});
const encounter=z.strictObject({id:key,title:line,type:z.enum(ENCOUNTER_TYPES),description:text,notes:text});
export const kinds=["handout","check","shop","group","reward","reinforcement","note"] as const;
const card=z.strictObject({
  id:key,kind:z.enum(kinds),title:line,body:text,instructions:z.string().max(4000),
  creature:id.optional(),item:id.optional(),quantity:id.max(100),encounter:key.optional(),
  credits:number,experience:number,fame:number,quintessence:number,
  image:z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
const scene=z.strictObject({
  id:key,title:line,chapter:z.string().max(120),optional:z.boolean(),location:z.string().max(500),
  description:text,notes:text,routes:z.array(key).max(150),people:z.array(key).max(150),
  map:asset.optional(),encounters:z.array(encounter).max(80),cards:z.array(card).max(150),
});
export const documentSchema=z.strictObject({
  format:z.literal(1),title:line,introduction:text,description:text,notes:text,players:text,objectives:text,endings:text,
  start:key.optional(),cast:z.array(person).max(150),scenes:z.array(scene).max(150),facts,
}).superRefine((d,ctx)=>{
  const problem=(message:string)=>ctx.addIssue({code:"custom",message});
  const all=[...d.scenes,...d.cast,...d.facts,...d.scenes.flatMap(s=>[...s.encounters,...s.cards])];
  if(new Set(all.map(x=>x.id)).size!==all.length)problem("Each entry needs a separate identity.");
  if(new Set(d.facts.map(x=>x.name.toLowerCase())).size!==d.facts.length)problem("Give each fact a different name.");
  const ids=new Set(d.scenes.map(s=>s.id));
  if(d.start&&!ids.has(d.start))problem("Choose a starting Scene again.");
  for(const s of d.scenes){
    if(s.routes.some(x=>!ids.has(x))||s.people.some(x=>!d.cast.some(p=>p.id===x))||
       [s.routes,s.people].some(list=>new Set(list).size!==list.length))problem("Review this Scene’s routes and cast.");
    for(const c of s.cards){
      if(c.encounter&&!s.encounters.some(e=>e.id===c.encounter))problem("Choose an Encounter in the same Scene.");
      if(c.image&&c.kind!=="handout"||c.item&&c.kind!=="reward"||c.creature&&c.kind!=="group"&&c.kind!=="reinforcement")
        problem("Review the attachments for this entry.");
    }
  }
  if(JSON.stringify(d).length>600000)problem("Split this large adventure into smaller drafts.");
});
export type Draft=z.infer<typeof documentSchema>;
export type Scene=Draft["scenes"][number];
export type Card=Scene["cards"][number];
export type Fact=Draft["facts"][number];
export type MapRef=NonNullable<Scene["map"]>;
export type Encounter=Scene["encounters"][number];

// Random values are available on local HTTP as well as secure origins.
export function newKey(){
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  return Array.from(bytes,(b,i)=>([4,6,8,10].includes(i)?"-":"")+b.toString(16).padStart(2,"0")).join("");
}
export const empty=(title:string):Draft=>({format:1,title,introduction:"",description:"",notes:"",players:"",objectives:"",endings:"",scenes:[],facts:[],cast:[]});
export const newScene=(title:string):Scene=>({id:newKey(),title,location:"",description:"",notes:"",chapter:"",optional:false,people:[],routes:[],encounters:[],cards:[]});
export const newCard=(kind:Card["kind"],title:string):Card=>({id:newKey(),kind,title,body:"",instructions:"",quantity:1,credits:0,experience:0,fame:0,quintessence:0});

export function duplicate(source:Draft,title:string):Draft {
  const d=structuredClone(source),ids=new Map<string,string>();
  const copy=(k:string)=>{if(!ids.has(k))ids.set(k,newKey());return ids.get(k)!};
  d.title=title;
  if(d.start)d.start=copy(d.start);
  for(const x of [...d.cast,...d.facts])x.id=copy(x.id);
  for(const s of d.scenes){
    s.id=copy(s.id);s.routes=s.routes.map(copy);s.people=s.people.map(copy);
    for(const e of s.encounters)e.id=copy(e.id);
    for(const c of s.cards){c.id=copy(c.id);if(c.encounter)c.encounter=copy(c.encounter)}
  }
  return d;
}

// This is the entire public contract. A draft has no revealed Scenes, people or handouts.
export const playerPreview=(d:Draft)=>({description:d.description,players:d.players});
export function issues(d:Draft){
  const blockers:string[]=[],warnings:string[]=[];
  if(!d.start)blockers.push("Choose a starting Scene.");
  if(!d.description)warnings.push("There is no player introduction yet.");
  if(d.scenes.length&&!d.scenes.some(s=>s.map))warnings.push("Mapless adventure. You can still play.");
  for(const s of d.scenes)for(const c of s.cards){
    if((c.kind==="group"||c.kind==="reinforcement")&&!c.creature)blockers.push(c.title+" needs an available Creature.");
    if(c.kind==="reinforcement"&&!c.encounter)blockers.push(c.title+" needs an Encounter.");
    if(c.kind==="handout"&&!c.body.trim()&&!c.image)blockers.push(c.title+" needs a message or picture.");
    if(c.kind==="reward"&&!(c.item||c.body.trim()||c.credits||c.experience||c.fame||c.quintessence))blockers.push(c.title+" needs a proposed reward.");
  }
  return {blockers,warnings};
}
