import "server-only";
import {createHash} from "node:crypto";
import {and,asc,eq,isNull,sql} from "drizzle-orm";
import {catalogVisibilityPredicate} from "@/features/catalog-visibility/catalog-query";
import {campaignInventoryItem} from "@/db/realm-schema";
import {item} from "@/db/item-schema";
import {listCreatureCatalogInTransaction} from "@/features/tabletop-operations/creature-spawn-service";
import {authorize,ensure,rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {readPublished} from "@/features/tabletop-map/source";
import {loadPin} from "@/features/tabletop-map/records";
import {type Publication} from "@/features/tabletop-map/model";
import {empty,newCard,newScene,type Card,type Draft,type Encounter,type MapRef} from "./model";

export const signature=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
export type Pictures=Record<string,string>;
export async function definitions(tx:Tx,c:Context){
  const items=await tx.select({id:item.id,name:item.name}).from(item).innerJoin(campaignInventoryItem,eq(campaignInventoryItem.itemId,item.id))
    .where(and(eq(campaignInventoryItem.campaignId,c.campaign),isNull(item.archivedAt),catalogVisibilityPredicate(item,c.user,"canon-and-mine"))).orderBy(asc(item.name));
  const creatures=(await listCreatureCatalogInTransaction(tx,c.user,c.campaign)).map(({id,name})=>({id,name}));
  return {items,creatures};
}
export async function catalog(tx:Tx,c:Context){
  const {items,creatures}=await definitions(tx,c);
  const pins=await rows<{data:Publication}>(tx,sql`select details as data from tabletop_map_state
    where campaign_id=${c.campaign} and session_id is null and subject like 'publication:%' and details->>'active'='true' order by id`);
  const maps:MapRef[]=[];
  for(const {data} of pins){
    const {map,world,revision,label}=data;
    try{await readPublished(tx,c.campaign,data);maps.push({map,world,revision,label})}catch{ /* A withdrawn grant offers no map. */ }
  }
  return {items,creatures,maps};
}

export async function publication(tx:Tx,c:Context,ref:MapRef){
  const pin=await loadPin(tx,c.campaign,ref.map);
  if(!pin||pin.data.world!==ref.world||pin.data.revision!==ref.revision||!pin.data.active)return;
  try{await readPublished(tx,c.campaign,pin.data);return pin.revision}catch{return}
}

export type PickSource={key:string;kind:"Scene"|"Encounter"|"Cast"|"Shop"|"Check"|"Material"|"Map";
  title:string;body:string;scene?:number;encounter?:number;notes?:string;location?:string;
  type?:Encounter["type"];card?:Card;map?:MapRef;reference?:string};


// Each projection below names its fields. Never select a Character snapshot, audience,
// running encounter, check request, shop offering, roll, transaction, or chat record.
export async function sources(tx:Tx,c:Context){
  const entries:PickSource[]=[],pictures:Pictures={};
  const include=(p:PickSource)=>entries.push(p);
  const {campaign,session}=c;
  for(const p of await rows<{id:number;name:string}>(tx,sql`select id,name from campaign_character
    where campaign_id=${campaign} and is_npc and archived_at is null order by id`))
    include({kind:"Cast",key:"person"+p.id,title:p.name,body:"Name only. Creates a new role for this story."});
  for(const p of await rows<{id:number;name:string;category:string;description:string}>(tx,sql`select id,name,category,description from shop
    where campaign_id=${campaign} and archived_at is null order by id`))
    include({kind:"Shop",key:"shop"+p.id,title:p.name,body:p.category+" · "+p.description});
  if(session){
    await authorize(tx,{user:c.user,campaign,session},"owner");
    const scenes=await rows<{scene:number;title:string;location:string;body:string;notes:string;map?:string}>(tx,sql`
      select s.id scene,s.title,s.location_label as location,s.description as body,
      case when s.status='planned' then s.god_notes else '' end notes,m.details->>'entry' as map
      from campaign_session_scene s left join tabletop_map_state m on m.session_id=s.session_id and m.subject='scene:'||s.id
      where s.session_id=${session} order by s.sequence_number,s.id`);
    for(const {map,...s} of scenes){
      include({...s,key:"scene"+s.scene,kind:"Scene"});
      if(map){
        const pin=await loadPin(tx,campaign,map);
        if(pin?.data.active){
          const {world,revision,label}=pin.data;
          const ref={world,map,revision,label};
          if(await publication(tx,c,ref))include({kind:"Map",key:"map"+s.scene,title:label,body:"Published version "+revision,map:ref,scene:s.scene});
        }
      }
    }
    for(const e of await rows<Pick<PickSource,"title"|"body"|"scene"|"notes"|"type"|"encounter">>(tx,sql`
      select title,description as body,scene_id scene,case when status='planned' then god_notes else '' end notes,
      encounter_type as type,id as encounter from campaign_session_encounter where session_id=${session} and status='planned' order by scene_id,sequence_number,id`))
      include({...e,key:"encounter"+e.encounter,kind:"Encounter"});
    for(const r of await rows<{id:number;title:string;body:string;scene?:number}>(tx,sql`select b.id,b.scene_id scene,b.purpose title,
      concat_ws(' · ',b.source_kind::text,coalesce(b.attribute_key,s.name),b.instructions) as body
      from campaign_session_called_check_batch b left join skill s on s.id=b.endpoint_skill_id
      where b.session_id=${session} and b.issued_by_user_id=${c.user} order by b.id`))
      include({kind:"Check",key:"check"+r.id,title:r.title,body:r.body,scene:r.scene??undefined});
  }
﻿  const materials=await rows<{id:number;title:string;body:string;instructions:string;scene:number|null;
    kind:Card["kind"];art:string|null;creature:number|null;item:number|null;quantity:number;encounter:number|null;
    credits:number;experience:number;fame:number;quintessence:number}>(tx,sql`
    select id,title,body,instructions,scene_id scene,kind,artwork art,(details->>'creature')::int creature,
    (details->>'item')::int item,coalesce((details->>'quantity')::int,1) quantity,(details->>'encounter')::int encounter,
    coalesce((details->>'credits')::int,0) credits,coalesce((details->>'experience')::int,0) experience,
    coalesce((details->>'fame')::int,0) fame,coalesce((details->>'quintessence')::int,0) quintessence
    from tabletop_preparation where campaign_id=${campaign} and (session_id is null or session_id=${session??null})
    and actor=${c.user} and kind in ('handout','reward','group','reinforcement','note')
    and (kind<>'note' or jsonb_array_length(coalesce(details->'characters','[]'::jsonb))=0) order by id`);
  const allowed=materials.some(p=>p.creature||p.item)?await definitions(tx,c):undefined;
  for(const p of materials){
    const reference=p.creature?allowed?.creatures.find(x=>x.id===p.creature)?.name:allowed?.items.find(x=>x.id===p.item)?.name;
    if((p.creature||p.item)&&!reference)continue;
    if((p.kind==="group"||p.kind==="reinforcement")&&!p.creature)continue;
    const {quantity,credits,experience,fame,quintessence,body,instructions,kind,title}=p;
    const image=p.art?signature(p.art):undefined;
    if(p.art&&image)pictures[image]=p.art;
    const card={id:"",title,kind,body,instructions,image,creature:p.creature??undefined,item:p.item??undefined,quantity,credits,experience,fame,quintessence};
    include({kind:"Material",key:"material"+p.id,scene:p.scene??undefined,title,body,card,reference,encounter:p.encounter??undefined});
  }

  return {entries,pictures};
}
export function extract(title:string,entries:PickSource[]):Draft{
  const d=empty(title),scenes=new Map<number,ReturnType<typeof newScene>>(),encounters=new Map<number,string>();
  for(const p of entries)if(p.kind==="Scene"){
    const s={...newScene(p.title),description:p.body,location:p.location??"",notes:p.notes??""};
    d.scenes.push(s);scenes.set(p.scene!,s);
  }
  function destination(p:PickSource){
    const s=p.scene?scenes.get(p.scene):d.scenes[0];
    ensure(s,"Select the parent Scene too. Unassigned materials go in the first selected Scene.");
    return s;
  }
  for(const p of entries)if(p.kind==="Encounter"){
    const id=crypto.randomUUID();encounters.set(p.encounter!,id);
    destination(p).encounters.push({id,title:p.title,type:p.type!,description:p.body,notes:p.notes??""});
  }
  for(const p of entries){
    if(p.kind==="Cast")d.cast.push({id:crypto.randomUUID(),name:p.title,role:""});
    if(p.map)destination(p).map=p.map;
    if(p.card){
      const encounter=p.encounter?encounters.get(p.encounter):undefined;
      ensure(!p.encounter||encounter,"Select the linked Encounter as well.");
      destination(p).cards.push({...p.card,id:crypto.randomUUID(),encounter});
    }
    if(p.kind==="Shop"||p.kind==="Check")destination(p).cards.push({...newCard(p.kind==="Shop"?"shop":"check",p.title),body:p.body});
  }
  d.start=d.scenes[0]?.id;
  return d;
}
