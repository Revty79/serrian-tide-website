import "server-only";
import {sql} from "drizzle-orm";
import {campaignSession,campaignSessionScene,campaignSessionEncounter} from "@/db/tabletop-operations-schema";
import {normalizeSessionMetadata} from "@/features/tabletop-operations/session-foundation";
import {normalizeSceneMetadata} from "@/features/tabletop-operations/scene-foundation";
import {normalizeEncounterMetadata} from "@/features/tabletop-operations/encounter-foundation";
import {prepareShopInTransaction} from "@/features/tabletop-operations/location-placement-service";
import {opening} from "@/features/tabletop-session/launch";
import {saveMaterial} from "@/features/tabletop-session/materials";
import {command} from "@/features/tabletop-session/commands";
import {ensure,one,rows,type Tx,type Context} from "@/features/tabletop-session/authority";
import {definitions,publication,signature,type Pictures} from "./sources";
import {issues,type Draft} from "./model";

export type Source={id:string;revision:number;document:Draft;pictures:Pictures};
export async function review(tx:Tx,c:Context,source:Source){
  const {id,revision,document:d}=source;
  const {blockers,warnings}=issues(d);
  const {name}=await one<{name:string}>(tx,sql`select name from campaign where id=${c.campaign}`);
  const previous=await rows<{session:number;title:string;revision:number}>(tx,sql`select i.session_id as session,s.title,i.revision
    from tabletop_adventure_instance i join campaign_session s on s.id=i.session_id
    where i.campaign_id=${c.campaign} and i.adventure=${id} order by i.playthrough`);
  if(previous.length)warnings.push("This Campaign already has this adventure. A new playthrough has separate preparation.");
  else if((await rows(tx,sql`select 1 from campaign_session where campaign_id=${c.campaign} and lower(title)=lower(${d.title}) limit 1`)).length)
    warnings.push("A Session with this title already exists. Your plans will remain separate.");
  const deps:string[]=[],pins:Record<string,number>={};
  const cards=d.scenes.flatMap(s=>s.cards);
  const available=cards.some(x=>x.creature||x.item)?await definitions(tx,c):null;
  for(const s of d.scenes){
    if(s.map){
      const version=await publication(tx,c,s.map);
      if(!version)blockers.push(s.title+" needs "+s.map.label+" v"+s.map.revision+". Check Maps or choose another published version.");
      else {pins[s.id]=version;deps.push(s.title+" → "+s.map.label+" v"+s.map.revision)}
    }
    for(const card of s.cards){
      const allowed=card.creature?available?.creatures.find(x=>x.id===card.creature):available?.items.find(x=>x.id===card.item);
      if(allowed)deps.push(card.title+" → "+allowed.name+" × "+card.quantity);
      else if(card.item||card.creature)blockers.push(card.title+" needs an available "+(card.item?"Campaign item.":"Campaign Creature."));
    }
  }
  const changes=d.scenes.map(s=>({title:s.title,opening:s.id===d.start,encounters:s.encounters.map(e=>e.title),
    materials:s.cards.map(x=>x.title+" · "+x.kind)}));
  const {n}=await one<{n:number}>(tx,sql`select coalesce(max(playthrough),0)+1 as n from tabletop_adventure_instance
    where campaign_id=${c.campaign} and adventure=${id}`);
  // Candidate identities belong only to the destination, never to the draft.
  const shops=cards.filter(p=>p.kind==="shop").map(p=>({id:p.id,title:p.title}));
  const roles=d.cast.map(p=>({id:p.id,title:p.name}));
  const localShops=shops.length?await rows<{id:number;name:string}>(tx,sql`select id,name from shop where campaign_id=${c.campaign} and archived_at is null order by name,id`):[];
  const localPeople=roles.length?await rows<{id:number;name:string}>(tx,sql`select id,name from campaign_character where campaign_id=${c.campaign} and is_npc and archived_at is null order by name,id`):[];
  const preview={shops,roles,localShops,localPeople,name,previous,changes,warnings,blockers,deps,pins,playthrough:n};
  return {...preview,stamp:signature([c.user,c.campaign,id,revision,preview])};
}
export async function apply(tx:Tx,c:Context,source:Source,input:{request:string;stamp:string;again:boolean;links?:Record<string,number>}){
  const {id,revision,document:d,pictures}=source;
  const links=input.links??{};
  const stamp=signature([input.stamp,Object.entries(links).sort()]);
  const [receipt]=await rows<{session:number;stamp:string}>(tx,sql`select session_id as session,manifest->>'stamp' as stamp
    from tabletop_adventure_instance where request=${input.request} and campaign_id=${c.campaign} and adventure=${id} and revision=${revision}`);
  if(receipt){ensure(receipt.stamp===stamp);return receipt.session}
  const result=await review(tx,c,source);
  ensure(result.stamp===input.stamp&&!result.blockers.length&&(!result.previous.length||input.again),"Preparation or access changed. Review the Campaign again.");
  const {n}=await one<{n:number}>(tx,sql`select coalesce(max(sequence_number),0)+1 as n from campaign_session where campaign_id=${c.campaign}`);
  const [planned]=await tx.insert(campaignSession).values({campaignId:c.campaign,...normalizeSessionMetadata({
    title:d.title,sequenceNumber:n,plannedFor:null,godNotes:[d.introduction,d.notes,d.objectives,d.endings].filter(Boolean).join("\n\n")})}).returning();
  const session=planned.id,scope={...c,session,status:"planned" as const};
  const matches:Record<string,string>={};
  const prepared=new Set<number>();
  for(const [key,value] of Object.entries(links)){
    const shop=result.shops.some(p=>p.id===key);
    ensure(shop||result.roles.some(p=>p.id===key));
    const choice=(shop?result.localShops:result.localPeople).find(x=>x.id===value);
    ensure(choice,"Choose an available local shop or NPC.");
    matches[key]=choice.name;
    if(shop&&!prepared.has(value)){
      await prepareShopInTransaction(tx,session,value,c.user);
      prepared.add(value);
    }
  }
  const scenes:Record<string,number>={},encounters:Record<string,number>={},people:Record<string,string>={};
  for(const person of d.cast)people[person.id]=crypto.randomUUID();
  for(const [index,s] of d.scenes.entries()){
    const [created]=await tx.insert(campaignSessionScene).values({campaignId:c.campaign,sessionId:session,...normalizeSceneMetadata({
      title:s.title,description:s.description,locationLabel:s.location,godNotes:s.notes,sequenceNumber:index+1})}).returning();
    const scene=scenes[s.id]=created.id;
    for(const [i,e] of s.encounters.entries()){
      const [enc]=await tx.insert(campaignSessionEncounter).values({campaignId:c.campaign,sessionId:session,sceneId:scene,...normalizeEncounterMetadata({
        title:e.title,encounterType:e.type,description:e.description,godNotes:e.notes,sequenceNumber:i+1})}).returning();
      encounters[e.id]=enc.id;
    }
    const ctx={...scope,scene,sceneStatus:"planned" as const};
    for(const card of s.cards){
      const {title,body,instructions,item,creature,quantity,credits,experience,fame,quintessence,kind}=card;
      const material=command.parse({kind:"material",type:["check","shop"].includes(kind)?"note":kind,
        title,body,instructions,creature,item,quantity,credits,experience,fame,quintessence,encounter:card.encounter?encounters[card.encounter]:undefined});
      ensure(material.kind==="material");
      await saveMaterial(tx,ctx,material,card.image?pictures[card.image]:undefined);
    }
  }
  ensure(d.start&&scenes[d.start]);
  await opening(tx,scope,{kind:"opening",revision:0,opening:scenes[d.start]});
  const manifest={scenes,encounters,people,pins:result.pins,dependencies:result.deps,stamp,links,matches};
  await tx.execute(sql`insert into tabletop_adventure_instance(request,campaign_id,session_id,adventure,revision,playthrough,manifest,facts)
    values(${input.request},${c.campaign},${session},${id},${revision},${result.playthrough},${JSON.stringify(manifest)}::jsonb,${JSON.stringify(d.facts)}::jsonb)`);
  return session;
}
