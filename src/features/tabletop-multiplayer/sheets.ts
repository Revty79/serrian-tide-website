import "server-only";
import {createHash} from "node:crypto";
import {sql} from "drizzle-orm";
import {readActiveHealthInTransaction} from "@/features/active-state/active-health-service";
import {readActiveManaInTransaction} from "@/features/active-state/active-mana-service";
import {ensure, notify, roster, rows, type Context, type Member, type Tx} from "@/features/tabletop-session/authority";
import type {Operation} from "@/features/tabletop-session/commands";
import {append, latest} from "./state";
import {sheetParts, type Decision, type Part} from "./model";

// Existing audience log. Numeric subjects are roll receipts. Sheet decisions
// contain consent only, never a saved copy of the Character or private notes.
const subject=(id:number)=>"sheet:"+id;
async function permission(tx:Tx,c:Context){
  const entry=await latest(tx,c.session!,"audience","sheet-policy");
  const active=entry?.details.enabled===true && (await rows(tx,sql`
    select 1 from campaign c join user_role r on r.user_id=c.created_by_user_id and r.role='god'
    where c.id=${c.campaign} and c.created_by_user_id=${entry.actor}`)).length===1;
  return {enabled:active,policy:entry?.revision??0};
}

async function eligible(tx:Tx,c:Context,people:Member[]){
  const list=await rows<{id:number;since:string}>(tx,sql`
    select h.id, p.created_at::text as since from campaign_character h
    join campaign_player p on p.campaign_id=h.campaign_id and p.user_id=h.player_user_id
    where h.campaign_id=${c.campaign} and not h.is_npc and h.archived_at is null and not p.is_npc_controller`);
  const membership=new Map(list.map(p=>[p.id,p.since]));
  const current=people.filter(p=>!p.npc && membership.has(p.id)).map(({id,owner,name})=>({id,owner,name,since:membership.get(id)!}));
  return {current,review:createHash("sha256").update(JSON.stringify(current)).digest("hex")};
}

export async function shareSheet(tx:Tx,c:Context,op:Extract<Operation,{kind:"sheetPolicy"|"sheetAccess"}>){
  ensure(c.session&&c.status==="active");
  if(op.kind==="sheetPolicy"){
    ensure(!c.player);
    await append(tx,c,"audience","sheet-policy",op.revision,{people:[],enabled:op.enabled});
    await notify(tx,{campaign:c.campaign,session:c.session});
    return {message:op.enabled?"Players can choose what to share. Earlier choices stay private.":"Sheet sharing is off. Previous access has ended."};
  }
  ensure(c.player);
  const {enabled,policy}=await permission(tx,c);
  const {current,review}=await eligible(tx,c,await roster(tx,c));
  const self=current.find(m=>m.id===c.player && m.owner===c.user);
  ensure(self);
  const people=current.filter(p=>op.characters.includes(p.id)&&p.id!==c.player).map(({id,owner,since})=>({id,owner,since}));
  ensure(people.length===op.characters.length);
  if(people.length){
    ensure(enabled&&op.policy===policy&&op.review===review,"The table changed. Review who may see your sheet.");
    ensure(op.parts.length,"Choose which details to share.");
  }
  await append(tx,c,"audience",subject(c.player),op.revision,{people,policy,since:self.since,parts:people.length?op.parts:[]});
  await notify(tx,{campaign:c.campaign,session:c.session});
  return {message:people.length?"The selected Players can read those sections until you withdraw access or the Session ends.":"Your sheet is private."};
}

// Return only explicitly selected, read-only gameplay facts. Do not embed a
// Character aggregate, an unfiltered resource snapshot or a media permission.
async function project(tx:Tx,id:number,parts:Part[]){
  const sections:{title:string;lines:string[]}[]=[];
  for(const key of sheetParts){
    if(!parts.includes(key))continue;
    let lines:string[];
    if(key==="Health and Mana"){
      const hp=await readActiveHealthInTransaction(tx,id,"race");
      const mana=await readActiveManaInTransaction(tx,id);
      lines=[...hp.view.tracks.map(t=>t.name+" · "+(t.remainingHp??"—")+" / "+(t.maximumHp??"—")+" HP · "+t.damage+" damage"),
        ...mana.pools.map(m=>m.system+" · "+m.currentMana+" / "+m.maximumMana+" Mana")];
    }else{
      const query={
        "Attributes":sql`select attribute_key||' · '||value as line from campaign_character_attribute where character_id=${id}`,
        "Skills":sql`select s.name||' · '||a.points||' points' as line from campaign_character_skill_allocation a
            join skill s on s.id=a.skill_id where a.character_id=${id} and (a.points>0 or a.special_ability_granted)`,
        "Inventory and equipment":sql`select i.name||' × '||h.quantity||' · '||coalesce(e.state,'inactive') as line
            from campaign_character_item h join items i on i.id=h.item_id
            left join campaign_character_item_equipment_state e on e.character_id=h.character_id and e.item_id=h.item_id
            where h.character_id=${id} and h.quantity>0
          union all select i.name||' × 1 · '||h.equipment_state from campaign_character_item_instance h
            join items i on i.id=h.item_id where h.character_id=${id}`,
        "Spells and abilities":sql`select name as line from campaign_character_spell_document where character_id=${id} and in_spellbook
          union all select a.name from character_derived_ability h join derived_ability a on a.id=h.derived_ability_id
          where h.character_id=${id} and h.revoked_at is null`,
      }[key];
      lines=(await rows<{line:string}>(tx,sql`${query} order by line`)).map(r=>r.line);
    }
    sections.push({title:key,lines});
  }
  return sections;
}

export async function sharedSheets(tx:Tx,c:Context,people:Member[]){
  const rule=await permission(tx,c);
  const base={...rule,review:"",revision:0,selected:[] as number[],parts:[] as Part[],
    received:[] as {name:string;id:number;sections:Awaited<ReturnType<typeof project>>}[]};
  if(!rule.enabled||!c.player)return base;
  const {current,review}=await eligible(tx,c,people);
  const self=current.find(m=>m.id===c.player&&m.owner===c.user);
  ensure(self);
  base.review=review;
  const decisions=await rows<Decision<"audience">>(tx,sql`
    select distinct on (subject) actor,revision,subject,details from tabletop_live_decision
    where campaign_id=${c.campaign} and session_id=${c.session} and kind='audience' and subject like 'sheet:%'
    order by subject,revision desc`);
  for(const d of decisions){
    const mine=d.subject===subject(self.id);
    if(mine)base.revision=d.revision;
    const owner=current.find(p=>subject(p.id)===d.subject && p.owner===d.actor && p.since===d.details.since);
    if(!owner||rule.policy!==d.details.policy||!d.details.parts?.length)continue;
    const allowed=current.filter(p=>d.details.people.some(m=>p.id===m.id && p.owner===m.owner && p.since===m.since));
    if(mine){
      base.selected=allowed.map(p=>p.id);
      base.parts=d.details.parts;
    }else if(allowed.includes(self)){
      base.received.push({name:owner.name,id:owner.id,sections:await project(tx,owner.id,d.details.parts)});
    }
  }
  return base;
}
