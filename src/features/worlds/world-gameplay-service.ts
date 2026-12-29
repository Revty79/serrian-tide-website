import { campaignCreatureWhere } from "@/features/campaigns/campaign-creature-service";
import "server-only";
import {randomUUID} from "node:crypto";
import {and,eq,sql} from "drizzle-orm";
import {z} from "zod";
import {db} from "@/db";
import {worldCampaignContinuity,worldContinuityOperation,worldContinuityPreview} from "@/db/world-continuity-schema";
import {worldGameplayMapping} from "@/db/world-gameplay-schema";
import {townNpcAssociation,townShopMembership} from "@/db/town-schema";
import {shopStaffAssignment} from "@/db/shop-schema";
import {lockWorldForWrite,authorizeWorldRead,finishWorldContentWrite,type WorldTransaction} from "./world-access-service";
import {lockContinuityCampaign} from "./world-continuity-service";
import {gameplayApplySchema,gameplayConfigSchema,type GameplayCandidate,type GameplayConfig,type GameplayFamily,type GameplayPreview} from "./world-gameplay";
import {gameplayDefinitions} from "./world-gameplay-definitions";
import {worldContentHash} from "./world-continuity-codec";
import {WorldError,worldUnavailable} from "./world-errors";
import {checkWorldUsageDependencies} from "./world-usage-dependencies";
import {createNpcDefinitionInTransaction,createOfferingDefinitionInTransaction,createPlaceDefinitionInTransaction,createShopDefinitionInTransaction,createTownDefinitionInTransaction} from "@/features/campaigns/definition-constructor-service";
import {normalizeTownCoreValues,normalizeTownPlaceValues} from "@/features/towns/town-builder";
import {normalizeShopStaffValues,type ShopCoreValues,type ShopOfferingValues} from "@/features/shops/shop-builder";
import {creature} from "@/db/creature-schema";
import {catalogVisibilityPredicate} from "@/features/catalog-visibility/catalog-query";
import {assertNewCatalogReferences} from "@/features/catalog-visibility/catalog-access";
import {assertCampaignRaceGrantsInTransaction} from "@/features/campaigns/campaign-skill-access-service";
import {currentWorldUsageActor} from "./world-usage-service";

async function gameplayContext(tx:WorldTransaction,userId:string,worldId:string,write=false){
 if(!(await tx.execute<{ready:boolean}>(sql`select to_regclass('public.world_gameplay_mapping') is not null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='town_shop_membership' and column_name='place_id') ready`)).rows[0].ready)throw new WorldError("Gameplay materialization requires migrations 0170 and 0171. Existing definitions and gameplay remain retained.",503);
 const [row]=(await tx.execute<{contextId:string;campaignId:number;revision:number;releaseId:string;removed:boolean}>(sql`select x.context_id "contextId",c.campaign_id "campaignId",x.revision,x.release_id "releaseId",c.removed_at is not null removed from world_campaign_continuity x join world_campaign_context c on c.id=x.context_id where x.world_id=${worldId}`)).rows;
 if(!row)throw worldUnavailable();await lockContinuityCampaign(tx,userId,row.campaignId,write);
 if(row.removed)throw new WorldError("Restore this Campaign association before materializing new gameplay records. Existing records remain usable through their established lifecycle.",409);
 if(write)await lockWorldForWrite(tx,userId,worldId,"owner");else{const access=await authorizeWorldRead(userId,worldId,false,"owner",tx);if(access.permission.role!=="owner")throw worldUnavailable();}
 const [fresh]=await tx.select().from(worldCampaignContinuity).where(eq(worldCampaignContinuity.contextId,row.contextId));return{...row,revision:fresh.revision};
}
export async function gameplayCandidates(userId:string,worldId:string,input:unknown){
 const q=z.object({family:z.enum(["town","place","shop","offering","npc"]),search:z.string().max(160).default(""),offset:z.number().int().min(0).max(20000).default(0)}).strict().parse(input);
 return db.transaction(async tx=>{const context=await gameplayContext(tx,userId,worldId);const rows=await gameplayDefinitions(tx,worldId,context.contextId,q.family,q);return{revision:context.revision,campaignId:context.campaignId,candidates:rows.slice(0,50),hasMore:rows.length>50};});
}
export async function gameplayNpcChoices(userId:string,worldId:string,input:unknown){
 const q=z.object({kind:z.enum(["race","creature","existing"]),search:z.string().max(160).default(""),offset:z.number().int().min(0).max(100000).default(0)}).strict().parse(input);
 return db.transaction(async tx=>{const context=await gameplayContext(tx,userId,worldId),pattern=q.search.replace(/[\\%_]/g,"\\$&")+"%";
 const root=q.kind==="race"?sql`select r.id,r.name from campaign_race c join races r on r.id=c.race_id where c.campaign_id=${context.campaignId} and r.archived_at is null`:q.kind==="existing"?sql`select id,name from campaign_character where campaign_id=${context.campaignId} and is_npc and archived_at is null`:sql`select ${creature.id} id,${creature.canonicalName} name from ${creature} where ${await campaignCreatureWhere(tx,context.campaignId)} and ${catalogVisibilityPredicate(creature,userId,"canon-and-mine")}`;
 const rows=(await tx.execute<{id:number;name:string}>(sql`select * from (${root}) choices where name ilike ${pattern} escape chr(92) order by name,id limit 51 offset ${q.offset}`)).rows;return{kind:q.kind,choices:rows.slice(0,50),hasMore:rows.length>50};});
}
type Context=Awaited<ReturnType<typeof gameplayContext>>;
type Mapping=typeof worldGameplayMapping.$inferSelect;
const runtimeId=(m:Mapping)=>m.townId??m.placeId??m.shopId??m.offeringId??m.npcId;
const key=(family:string,id:string)=>`${family}:${id}`;
type Location={shop_id:string;town_id:string;place_id:string|null;note:string;id:string;revision:number;shop_name:string;town_name:string;place_name:string|null};
type Contact={id:string;geography_id:string;individual_id:string;role:string;note:string;primary_contact:boolean;town_id:string|null;is_shop:boolean};
async function gameplayPlan(tx:WorldTransaction,userId:string,worldId:string,context:Context,config:GameplayConfig){
 if(config.revision!==context.revision)throw new WorldError("The Campaign World changed. Retain your choices and review its current definitions before materializing gameplay.",409);
 const mappings=await tx.select().from(worldGameplayMapping).where(eq(worldGameplayMapping.contextId,context.contextId)).limit(20001);if(mappings.length>20000)throw new WorldError("This continuity exceeds 20,000 retained gameplay mappings.",413);
 const mapped=new Map(mappings.map(m=>[key(m.family,m.definitionId),runtimeId(m)!])),selected:GameplayCandidate[]=[];
 for(const family of ["town","place","shop","offering","npc"] as const){const ids=family==="town"?config.towns.map(r=>r.id):family==="place"?config.places.map(r=>r.id):family==="shop"?config.shops:family==="offering"?config.offerings:config.npcs.map(r=>r.id);if(!ids.length)continue;const rows=await gameplayDefinitions(tx,worldId,context.contextId,family,{ids});if(rows.length!==ids.length)throw worldUnavailable();selected.push(...rows);}
 if(!selected.length)throw new WorldError("Choose at least one definition to review.",400);
 const chosen=new Set(selected.map(r=>key(r.family,r.id))),issues:string[]=[],catalogVersions:unknown[]=[],requiredTargets=new Map<string,{family:GameplayFamily;runtimeId:number}>();
 const existingNpcChoices=new Map<string,{id:number;name:string}>();
 function requireTarget(family:GameplayFamily,id:string,label:string){const target=mapped.get(key(family,id));if(target)requiredTargets.set(key(family,id),{family,runtimeId:target});else if(!chosen.has(key(family,id)))issues.push(`${label} requires its ${family} definition to be selected or already materialized.`);}
 for(const r of selected){try{
  if(r.family==="town")normalizeTownCoreValues({campaignId:context.campaignId,name:String(r.body.name),category:String(r.body.category),overview:String(r.body.description),locationNotes:String(r.body.location_notes),godNotes:String(r.body.god_notes),...config.towns.find(v=>v.id===r.id)});
  if(r.family==="place"){requireTarget("town",String(r.body.town_id),r.name);normalizeTownPlaceValues({campaignId:context.campaignId,townId:1,name:r.name,category:String(r.body.category),description:String(r.body.description),locationNotes:String(r.body.location_notes),godNotes:String(r.body.god_notes),...config.places.find(v=>v.id===r.id)});}
  if(r.family==="offering"){
   requireTarget("shop",String(r.body.shop_id),r.name);
   const [eligible]=(await tx.execute<{id:number}>(sql`select i.id from campaign_inventory_item c join items i on i.id=c.item_id where c.campaign_id=${context.campaignId} and i.id=${Number(r.body.item_id)} and i.archived_at is null and i.catalog_scope in ('equipment','inventory')`)).rows;if(!eligible&&!r.runtimeId)issues.push(`${r.name}: assign this active Item through the existing Campaign catalog before adding its Shop offering.`);
   if(!r.runtimeId){const pin=(await tx.execute<{version:string}>(sql`select b.payload->>'sourceVersion' version from world_continuity_record m join world_source_blob b on b.hash=m.source_hash where m.context_id=${context.contextId} and m.table_name='@catalog_item' and b.payload->>'id'=${String(r.body.item_id)} limit 1`)).rows[0];const dependencies=await checkWorldUsageDependencies(tx,userId,context.campaignId,[{kind:"item",id:Number(r.body.item_id),...(pin?{expectedVersion:pin.version}:{})}]);catalogVersions.push(...dependencies);if(dependencies.some(d=>d.problem))issues.push(`${r.name}: its pinned Item dependency is unavailable, restricted or changed. Review a compatible source version before materializing it.`);}
  }
  if(r.family==="npc"&&!r.runtimeId){const command=config.npcs.find(n=>n.id===r.id)!;
   if(command.existingNpcId){
    const [npc]=(await tx.execute<{id:number;name:string}>(sql`select id,name from campaign_character where id=${command.existingNpcId} and campaign_id=${context.campaignId} and is_npc and archived_at is null`)).rows;
    if(npc)existingNpcChoices.set(r.id,npc);
    else issues.push(`${r.name}: choose an active existing NPC from this Campaign.`);
   }
   else{const input=command.create!,dependency=await checkWorldUsageDependencies(tx,userId,context.campaignId,[{kind:input.origin,id:input.sourceId}]);catalogVersions.push(...dependency);if(dependency.some(d=>d.problem))issues.push(`${r.name}: the selected mechanical origin is unavailable or restricted.`);
    if(input.origin==="race"){if(!(await tx.execute(sql`select c.race_id from campaign_race c join races r on r.id=c.race_id where c.campaign_id=${context.campaignId} and c.race_id=${input.sourceId} and r.archived_at is null`)).rows.length)issues.push(`${r.name}: assign an active Race to the Campaign before NPC creation.`);try{await assertCampaignRaceGrantsInTransaction(tx,context.campaignId,input.sourceId);}catch{issues.push(`${r.name}: this Race has unavailable required Campaign catalog grants. Review them through the existing Campaign catalog.`);}}
    else{try{await assertNewCatalogReferences(tx,await currentWorldUsageActor(tx,userId),"creature",[input.sourceId]);if(!(await tx.execute(sql`select ${creature.id} from ${creature} where ${creature.id}=${input.sourceId} and ${await campaignCreatureWhere(tx,context.campaignId)}`)).rows.length)issues.push(`${r.name}: choose an active Creature origin.`);}catch{issues.push(`${r.name}: this Creature origin is not available for new NPC construction under the existing catalog policy.`);}}
   }
  }
 }catch(e){issues.push(`${r.name}: ${e instanceof Error?e.message:"This representation needs review."} Keep the complete World definition and provide an explicit gameplay representation.`);}}
 const locations=config.attachLocations&&config.shops.length?(await tx.execute<Location>(sql`select l.id,l.shop_id,l.town_id,l.place_id,l.note,l.revision,sg.name shop_name,tg.name town_name,pg.name place_name from world_shop_location l join world_geography sg on sg.id=l.shop_id join world_geography tg on tg.id=l.town_id left join world_geography pg on pg.id=l.place_id where l.world_id=${worldId} and l.shop_id=any(${sql.param(config.shops)}::text[]) and l.removed_at is null order by l.id`)).rows:[];
 for(const l of locations){requireTarget("shop",l.shop_id,"Shop entrance");requireTarget("town",l.town_id,"Shop entrance");if(l.place_id)requireTarget("place",l.place_id,"Shop entrance");const shopId=mapped.get(key("shop",l.shop_id)),townId=mapped.get(key("town",l.town_id));if(shopId&&townId){const [old]=(await tx.execute<{place_id:number|null}>(sql`select place_id from town_shop_membership where shop_id=${shopId} and town_id=${townId}`)).rows;const expected=l.place_id?mapped.get(key("place",l.place_id)):null;if(old&&old.place_id!==expected)issues.push("An existing gameplay entrance has a different Place. Retain that relationship and review it separately, or leave location attachment unselected.");}}
 const contacts=config.attachLocations&&config.npcs.length?(await tx.execute<Contact>(sql`select p.id,p.geography_id,coalesce(p.individual_id,r.lore_id) individual_id,p.role,p.note,p.primary_contact,coalesce(t.town_id,case when s.geography_id is not null then g.id end) town_id,(b.geography_id is not null) is_shop from world_place_person p join world_geography g on g.id=p.geography_id left join world_town_resident r on r.id=p.resident_id left join world_town_place t on t.geography_id=g.id left join world_settlement_profile s on s.geography_id=g.id left join world_shop b on b.geography_id=g.id where p.world_id=${worldId} and coalesce(p.individual_id,r.lore_id)=any(${sql.param(config.npcs.map(n=>n.id))}::text[]) and g.archived_at is null order by p.id`)).rows:[];
 for(const c of contacts){requireTarget("npc",c.individual_id,"Individual location");if(c.town_id)requireTarget("town",c.town_id,"Individual location");else if(c.is_shop){requireTarget("shop",c.geography_id,"Individual Shop role");const shopId=mapped.get(key("shop",c.geography_id));if(c.primary_contact&&shopId){const [primary]=(await tx.execute<{npc_character_id:number}>(sql`select npc_character_id from shop_staff_assignment where shop_id=${shopId} and is_primary_contact`)).rows;if(primary&&primary.npc_character_id!==mapped.get(key("npc",c.individual_id)))issues.push("An existing Shop primary contact would conflict with this World role. Keep current gameplay staffing and review that role separately, or leave location attachment unselected.");}}else issues.push("An Individual's location has no existing Town/Shop gameplay representation. Keep its World relationship or review without attaching locations.");}
 const townRoles=new Map<string,string>();for(const c of contacts.filter(c=>!!c.town_id)){const id=`${c.town_id}:${c.individual_id}`,value=worldContentHash({role:c.role,note:c.note});if(townRoles.has(id)&&townRoles.get(id)!==value)issues.push("Multiple World roles for one Individual in one Town require an explicit existing-runtime representation. Retain the World relationships or leave location attachment unselected.");townRoles.set(id,value);}
 for(const family of ["town","shop","place","npc"]as const){const ids=[...requiredTargets.values()].filter(r=>r.family===family).map(r=>r.runtimeId);if(!ids.length)continue;const table={town:"town",shop:"shop",place:"town_place",npc:"campaign_character"}[family];const active=(await tx.execute<{id:number}>(sql`select id from ${sql.identifier(table)} where campaign_id=${context.campaignId} and id=any(${sql.param(ids)}::integer[]) and archived_at is null`)).rows;if(active.length!==new Set(ids).size)issues.push(`Restore the required existing ${family} records before attaching new gameplay relationships.`);}
 const fingerprint=worldContentHash({config,catalogVersions,selected:selected.map(r=>({family:r.family,id:r.id,hash:r.hash,runtimeId:r.runtimeId})),locations,contacts,mappings:mappings.map(m=>({family:m.family,id:m.definitionId,runtimeId:runtimeId(m)})).sort((a,b)=>key(a.family,a.id).localeCompare(key(b.family,b.id)))});
 const items=selected.map(r=>{
  const existingNpc=r.family==="npc"?existingNpcChoices.get(r.id):undefined;
  return {id:r.id,family:r.family,name:r.name,runtimeId:r.runtimeId,...(existingNpc?{existingNpc}:{})};
 });
 const result:Omit<GameplayPreview,"id">={revision:context.revision,fingerprint,items,issues:[...new Set(issues)],entrances:locations.map(l=>`${l.shop_name} → ${l.town_name}${l.place_name?` / ${l.place_name}`:""}`),newShopFunds:selected.filter(r=>r.family==="shop"&&!r.runtimeId).map(r=>({name:r.name,balanceCredits:Number((r.body.definition as ShopCoreValues).balanceCredits)})),newStock:selected.filter(r=>r.family==="offering"&&!r.runtimeId).map(r=>({name:r.name,quantity:(r.body.definition as ShopOfferingValues).limitedQuantity,unlimited:(r.body.definition as ShopOfferingValues).unlimitedStock}))};
 return{...result,selected,mapped,locations,contacts};
}
export async function previewWorldGameplay(userId:string,worldId:string,input:unknown){
 const config=gameplayConfigSchema.parse(input);return db.transaction(async tx=>{const context=await gameplayContext(tx,userId,worldId);const count=(await tx.execute<{n:number}>(sql`select count(*)::int n from world_continuity_preview where actor_id=${userId} and created_at>clock_timestamp()-interval '1 hour'`)).rows[0].n;if(count>=100)throw new WorldError("At most 100 continuity previews can be recorded per hour.",429);const plan=await gameplayPlan(tx,userId,worldId,context,config),{selected:_,mapped:__,locations:___,contacts:____,...summary}=plan;void _;void __;void ___;void ____;const id=randomUUID();await tx.insert(worldContinuityPreview).values({id,actorId:userId,campaignId:context.campaignId,releaseId:context.releaseId,config:{kind:"gameplay",worldId,config},inputHash:worldContentHash(config),entitlement:{contextId:context.contextId,revision:context.revision},summary});return{id,...summary};});
}
export async function applyWorldGameplay(userId:string,worldId:string,input:unknown){
 const command=gameplayApplySchema.parse(input),hash=worldContentHash(command);return db.transaction(async tx=>{
  const context=await gameplayContext(tx,userId,worldId,true);
  const [retry]=await tx.select().from(worldContinuityOperation).where(and(eq(worldContinuityOperation.actorId,userId),eq(worldContinuityOperation.requestId,command.requestId)));if(retry){if(retry.contextId!==context.contextId||retry.inputHash!==hash||retry.action!=="gameplay")throw new WorldError("This gameplay request has different original details.",409);return retry.result;}
  const [preview]=await tx.select().from(worldContinuityPreview).where(and(eq(worldContinuityPreview.id,command.previewId),eq(worldContinuityPreview.actorId,userId),eq(worldContinuityPreview.campaignId,context.campaignId)));if(!preview||preview.config.kind!=="gameplay"||preview.config.worldId!==worldId)throw worldUnavailable();
  const config=gameplayConfigSchema.parse(preview.config.config),plan=await gameplayPlan(tx,userId,worldId,context,config);if(plan.fingerprint!==preview.summary.fingerprint)throw new WorldError("Definitions, mappings or location relationships changed. Review again; live gameplay state is retained.",409);if(plan.issues.length)throw new WorldError("Resolve the reviewed gameplay dependencies and representations first. No gameplay records were created.",409);
  const mapping=plan.mapped,created:{family:string;definitionId:string;runtimeId:number}[]=[];
  for(const family of ["town","place","shop","offering","npc"] as const)for(const row of plan.selected.filter(r=>r.family===family)){
   if(row.runtimeId)continue;let targetId:number;
   if(family==="town")targetId=await createTownDefinitionInTransaction(tx,userId,{campaignId:context.campaignId,name:row.name,category:String(row.body.category),overview:String(row.body.description),locationNotes:String(row.body.location_notes),godNotes:String(row.body.god_notes),...config.towns.find(r=>r.id===row.id)});
   else if(family==="place")targetId=await createPlaceDefinitionInTransaction(tx,userId,{campaignId:context.campaignId,townId:mapping.get(key("town",String(row.body.town_id)))!,name:row.name,category:String(row.body.category),description:String(row.body.description),locationNotes:String(row.body.location_notes),godNotes:String(row.body.god_notes),...config.places.find(r=>r.id===row.id)});
   else if(family==="shop")targetId=await createShopDefinitionInTransaction(tx,userId,{...(row.body.definition as ShopCoreValues),campaignId:context.campaignId});
   else if(family==="offering")targetId=await createOfferingDefinitionInTransaction(tx,userId,{...(row.body.definition as ShopOfferingValues),campaignId:context.campaignId,shopId:mapping.get(key("shop",String(row.body.shop_id)))!});
   else{const c=config.npcs.find(n=>n.id===row.id)!;targetId=c.existingNpcId??await createNpcDefinitionInTransaction(tx,userId,{...c.create!,campaignId:context.campaignId});}
   await tx.insert(worldGameplayMapping).values({contextId:context.contextId,campaignId:context.campaignId,worldId,family,definitionId:row.id,definitionHash:row.hash,actorId:userId,...{town:{townId:targetId},place:{placeId:targetId},shop:{shopId:targetId},offering:{offeringId:targetId},npc:{npcId:targetId}}[family]});mapping.set(key(family,row.id),targetId);created.push({family,definitionId:row.id,runtimeId:targetId});
  }
  for(const location of plan.locations){const shopId=mapping.get(key("shop",location.shop_id))!,townId=mapping.get(key("town",location.town_id))!,placeId=location.place_id?mapping.get(key("place",location.place_id))!:null;const [old]=await tx.select().from(townShopMembership).where(and(eq(townShopMembership.shopId,shopId),eq(townShopMembership.townId,townId)));if(old&&old.placeId!==placeId)throw new WorldError("An existing gameplay entrance has a different Place. Its live relationship was retained; review it separately or leave location attachment unselected.",409);if(!old)await tx.insert(townShopMembership).values({campaignId:context.campaignId,shopId,townId,placeId,continuityEntrance:true});}
  for(const contact of plan.contacts){const npcId=mapping.get(key("npc",contact.individual_id))!;if(contact.is_shop){const shopId=mapping.get(key("shop",contact.geography_id))!,values=normalizeShopStaffValues({shopId,campaignId:context.campaignId,npcCharacterId:npcId,responsibilityLabel:contact.role,isPrimaryContact:contact.primary_contact});await tx.insert(shopStaffAssignment).values(values).onConflictDoNothing({target:[shopStaffAssignment.shopId,shopStaffAssignment.npcCharacterId]});}else if(contact.town_id)await tx.insert(townNpcAssociation).values({campaignId:context.campaignId,townId:mapping.get(key("town",contact.town_id))!,npcCharacterId:npcId,relationshipLabel:contact.role,townNote:contact.note}).onConflictDoNothing({target:[townNpcAssociation.townId,townNpcAssociation.npcCharacterId]});}
  await finishWorldContentWrite(tx,userId,worldId,"owner");const [fresh]=await tx.select().from(worldCampaignContinuity).where(eq(worldCampaignContinuity.contextId,context.contextId));const result={contextId:context.contextId,campaignId:context.campaignId,worldId,revision:fresh.revision,created,retained:plan.selected.length-created.length};
  await tx.insert(worldContinuityOperation).values({id:randomUUID(),actorId:userId,campaignId:context.campaignId,contextId:context.contextId,requestId:command.requestId,inputHash:hash,action:"gameplay",result});return result;
 });
}
