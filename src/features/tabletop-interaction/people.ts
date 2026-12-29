import "server-only";
import {sql} from "drizzle-orm";
import {bundledSpriteAssets,bundledSpriteImage} from "@/features/appearances/bundled-sprite-artwork";
import {creature} from "@/db/creature-schema";
import {assertCampaignCreature,campaignCreatureWhere} from "@/features/campaigns/campaign-creature-service";
import {ensure,notify,one,rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {writeLine} from "@/features/tabletop-session/conversation";
import {worldDirectory} from "@/features/tabletop-map/adoption";
import type {Pin} from "@/features/tabletop-map/model";
import type {Source} from "@/features/tabletop-map/source";
import {includes,type Audience,type Intent,type Scene,type Target,type Command} from "./model";
import {logEvent} from "./records";

const appearances=bundledSpriteAssets.filter(a=>a.frames.length===1&&a.slicing.columns===1&&a.slicing.rows===1)
  .map(a=>({id:a.id,name:a.name,url:bundledSpriteImage(a)}));
export function portrait(t:Target){
  return appearances.find(a=>a.id===t.person?.look)?.url;
}
type MapSource={pin:Pin;source:Source};
async function contacts(tx:Tx,{pin,source}:MapSource){
  const {world,map,revision,context}=pin.data;
  const meta=await one<{place:string|null}>(tx,sql`select snapshot->>'geography_id' place from world_pixel_map_version
    where map_id=${map} and revision=${revision}`);
  return (await worldDirectory(tx,world,source,meta.place,context)).contacts;
}
export async function people(tx:Tx,c:Context,field?:MapSource){
  const allowed=tx.select({id:creature.id}).from(creature).where(await campaignCreatureWhere(tx,c.campaign));
  const records=await rows<{id:number;name:string;role:string;prepared:boolean;script?:{contents:string;description:string;person:Target["person"]}}>(tx,sql`
    select n.id,n.name,n.npc_role_label role,exists(select 1 from campaign_session_roster r
      where r.character_id=n.id and r.session_id=${c.session}) prepared,
      (select p.details->'portrayal' from tabletop_preparation p where p.campaign_id=n.campaign_id and p.kind='note'
        and p.details->'portrayal'->'person'->>'npc'=n.id::text order by p.id desc limit 1) as script
    from campaign_character n left join campaign_creature_npc_profile p on p.character_id=n.id
    where n.campaign_id=${c.campaign} and n.is_npc and n.archived_at is null
      and (n.npc_kind<>'creature' or p.creature_id in ${allowed}) order by prepared desc,n.name,n.id`);
  const handouts=await rows<{id:number;title:string}>(tx,sql`select id,title from tabletop_preparation
    where campaign_id=${c.campaign} and session_id=${c.session} and kind='handout' and (scene_id is null or scene_id=${c.scene}) order by title`);
  return {records,contacts:field?await contacts(tx,field):[],looks:appearances.map(({id,name})=>({id,name})),handouts};
}
export async function validatePerson(tx:Tx,c:Context,t:Target,data:Scene,prior?:Target,field?:MapSource){
  const person=t.person;
  if(t.type!=="person"){ensure(!person);return;}
  ensure(person&&!(person.npc&&person.contact));
  if(prior){
    ensure(person.npc===prior.person?.npc&&person.contact===prior.person?.contact);
    t.saved=prior.saved;t.talks=prior.talks;
  }
  if(person.look)ensure(portrait(t));
  if(person.handout)await one(tx,sql`select 1 from tabletop_preparation where id=${person.handout} and campaign_id=${c.campaign}
    and session_id=${c.session} and (scene_id is null or scene_id=${c.scene}) and kind='handout'`);
  if(person.npc){
    ensure(!data.targets.some(o=>o.id!==t.id&&o.person?.npc===person.npc),"That NPC is already in this Scene. Select them to move or edit.");
    const npc=await one<{creature:number|null}>(tx,sql`select p.creature_id creature from campaign_character n
      left join campaign_creature_npc_profile p on p.character_id=n.id where n.id=${person.npc}
      and n.campaign_id=${c.campaign} and n.is_npc and n.archived_at is null for share of n`);
    if(npc.creature&&!prior)await assertCampaignCreature(tx,c.campaign,npc.creature);
  }
  if(person.contact&&!prior){
    ensure(field&&(await contacts(tx,field)).some(p=>p.id===person.contact),"Choose a current contact on this published map.");
  }
}
export async function keep(tx:Tx,c:Context,t:Target){
  ensure(t.person&&!t.saved&&!c.player&&c.session&&c.scene);
  const p=t.person;
  if(!p.npc){
    // Use the existing simple NPC editor's unassigned Race path. It can
    // establish an approved Race later. No attributes or starter money.
    await tx.execute(sql`insert into campaign_player(campaign_id,user_id,is_npc_controller)
      values(${c.campaign},${c.user},true) on conflict do nothing`);
    const {id}=await one<{id:number}>(tx,sql`insert into campaign_character(campaign_id,player_user_id,name,is_npc,npc_kind,npc_build_mode,npc_role_label)
      values(${c.campaign},${c.user},${t.name},true,'race','simple',${p.role}) returning id`);
    await tx.execute(sql`insert into campaign_character_profile(character_id,personality,backstory,secrets)
      values(${id},${t.description},${p.relationships},${t.notes})`);
    p.npc=id;p.contact=undefined;
  }
  const portrayal={occurrence:t.id,description:t.description,contents:t.contents,person:{...p,handout:undefined}};
  const body=[p.role,t.description,p.relationships,t.contents,t.notes].filter(Boolean).join("\n");
  const saved=await one<{id:number}>(tx,sql`insert into tabletop_preparation(campaign_id,actor,kind,title,body,details)
    values(${c.campaign},${c.user},'note',${"NPC · "+t.name},${body},${JSON.stringify({portrayal,characters:[p.npc]})}::jsonb) returning id`);
  t.saved=saved.id;t.version++;
  await logEvent(tx,c,"Saved NPC to Preparation",t.name+" · Campaign NPC #"+p.npc);
  await notify(tx,c,[],true);
}
async function line(tx:Tx,c:Context,t:Target,actor:Audience,body:string){
  await writeLine(tx,c,{character:t.person?.npc,kind:"npc",speaker:t.name,body},[actor]);
}
export async function talk(tx:Tx,c:Context,t:Target,actor:Audience,a:Intent){
  ensure(t.person);
  const talks=t.talks??=[];
  let state=talks.find(s=>includes([s.actor],actor));
  if(!state){
    ensure(!a.say&&a.answer===undefined);
    talks.push(state={actor,manual:false});
    await logEvent(tx,c,"Conversation",t.name+" · began speaking");
    if(t.contents){await line(tx,c,t,actor,t.contents);state.reply=t.contents;}
    return;
  }
  const response=a.answer===undefined?undefined:t.person.choices[a.answer];
  ensure(a.answer===undefined||response&&!state.manual);
  const body=response?.prompt||a.say;
  ensure(body,"Choose a reply or speak aloud.");
  const {name}=await one<{name:string}>(tx,sql`select name from campaign_character where id=${actor.id} and campaign_id=${c.campaign}`);
  await writeLine(tx,c,{character:actor.id,kind:"player",speaker:name,body},[actor],
    response?{character:t.person.npc,kind:"npc",speaker:t.name,body:response.answer}:undefined);
  state.last=body;
  if(response)state.reply=response.answer;
}
export async function reply(tx:Tx,c:Context,t:Target,a:Extract<Command,{op:"speak"}>,actor:Audience){
  const state=t.talks?.find(s=>includes([s.actor],actor));
  ensure(state&&t.person);
  state.manual=!a.returnToScript;
  if(a.say){
    await line(tx,c,t,actor,a.say);
    state.reply=a.say;
  }else await logEvent(tx,c,t.name,state.manual?"G.O.D. speaking aloud":"Prepared responses resumed",actor.id);
}
