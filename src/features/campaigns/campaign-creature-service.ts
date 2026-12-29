import "server-only";
import {and,asc,eq,isNull,or,sql} from "drizzle-orm";
import {z} from "zod";
import {db} from "@/db";
import {campaign} from "@/db/campaign-schema";
import {campaignCreature,campaignCreatureSelection} from "@/db/realm-schema";
import {creature,creatureAbility,creatureAttribute,creatureForm,creatureVariant} from "@/db/creature-schema";
import {catalogVisibilityPredicate} from "@/features/catalog-visibility/catalog-query";
import {campaignCatalogWhere} from "@/features/catalog-visibility/campaign-catalog-access";

type Tx=Parameters<Parameters<typeof db.transaction>[0]>[0];
type Reader=Tx|typeof db;
export const creatureSelectionSchema=z.strictObject({revision:z.int().nonnegative(),ids:z.array(z.int().positive().max(2147483647))});
export type CreatureSelection=z.infer<typeof creatureSelectionSchema>;
export const unavailable="This Creature is unavailable for new use in this Campaign. Review Campaign settings → Creatures.";

export async function creatureSelectionReady(tx:Reader){
  const result=await tx.execute(sql`select to_regclass('public.campaign_creature_selection') is not null
    and to_regclass('public.campaign_creature') is not null ready`);
  return result.rows[0]?.ready===true;
}

// Callers authorize the Campaign and actor. Availability never widens master
// catalog access. A never-configured internal Campaign uses the creator's
// active catalog. Migration and both website save paths record explicit sets.
export async function campaignCreatureWhere(tx:Reader,campaignId:number){
  if(!await creatureSelectionReady(tx))return sql`false`;
  return and(isNull(creature.archivedAt),campaignCatalogWhere(creature,campaignId),sql`(
    not exists(select 1 from campaign_creature_selection where campaign_id=${campaignId})
    or exists(select 1 from campaign_creature allowed where allowed.campaign_id=${campaignId}
      and allowed.creature_id=${creature.id}))`)!;
}

// Acquire in the same order as Campaign administration. Never apply this to
// reading an existing snapshot, moving an individual, exact resale or undo.
export async function assertCampaignCreature(tx:Tx,campaignId:number,id:number){
  const [root]=await tx.select({id:campaign.id}).from(campaign)
    .where(and(eq(campaign.id,campaignId),isNull(campaign.archivedAt))).for("update");
  if(!root)throw new Error("Campaign not found.");
  const [found]=await tx.select({id:creature.id}).from(creature)
    .where(and(eq(creature.id,id),await campaignCreatureWhere(tx,campaignId))).for("share");
  if(!found)throw new Error(unavailable);
}

export async function readCreatureSelection(tx:Reader,campaignId:number):Promise<CreatureSelection|null>{
  if(!await creatureSelectionReady(tx))return null;
  const row=await tx.execute<{revision:number;ids:number[]}>(sql`select s.revision,
    array(select creature_id from campaign_creature where campaign_id=s.campaign_id order by creature_id) ids
    from campaign_creature_selection s where s.campaign_id=${campaignId}`);
  if(row.rows[0])return row.rows[0];
  const available=await tx.select({id:creature.id}).from(creature)
    .where(and(isNull(creature.archivedAt),campaignCatalogWhere(creature,campaignId)));
  return {revision:0,ids:available.map(c=>c.id)};
}

export async function saveCreatureSelection(tx:Tx,campaignId:number,actor:string,admin:boolean,input:unknown){
  const [parent]=await tx.select({owner:campaign.createdByUserId}).from(campaign)
    .where(eq(campaign.id,campaignId)).for("update");
  if(!parent||(parent.owner!==actor&&!admin))throw new Error("Only the Campaign creator or an administrator can manage Creatures.");
  const before=await readCreatureSelection(tx,campaignId);
  if(before===null){
    if(input!==null)throw new Error("Update the website database before choosing Creatures.");
    return;
  }
  const {revision,ids}=creatureSelectionSchema.parse(input);
  if(before.revision!==revision)throw new Error("Creature choices changed in another tab. Reopen this Campaign before saving.");
  const selected=new Set(ids),previous=new Set(before.revision?before.ids:[]);
  if(selected.size!==ids.length)throw new Error("Choose each Creature only once.");
  const added=ids.filter(id=>!previous.has(id));
  const removed=[...previous].filter(id=>!selected.has(id));
  if(revision&&!added.length&&!removed.length)return;
  if(added.length){
    const valid=await tx.select({id:creature.id}).from(creature).where(and(
      sql`${creature.id}=any(${sql.param(added)}::integer[])`,isNull(creature.archivedAt),
      catalogVisibilityPredicate(creature,parent.owner,"canon-and-mine"))).orderBy(asc(creature.id)).for("share");
    if(valid.length!==added.length)throw new Error("Choose active official Creatures or those made by the Campaign creator.");
  }
  if(!revision)await tx.insert(campaignCreatureSelection).values({campaignId});
  else await tx.update(campaignCreatureSelection).set({revision:revision+1}).where(eq(campaignCreatureSelection.campaignId,campaignId));
  if(removed.length)await tx.delete(campaignCreature).where(and(eq(campaignCreature.campaignId,campaignId),
    sql`creature_id=any(${sql.param(removed)}::integer[])`));
  if(added.length)await tx.execute(sql`insert into campaign_creature(campaign_id,creature_id)
    select ${campaignId},unnest(${sql.param(added)}::integer[])`);
}

export async function campaignCreatureCatalog(creatorId:string,actorId:string,campaignId?:number){
  if(!await creatureSelectionReady(db))return null;
  const retained=campaignId?sql`exists(select 1 from campaign_creature picked where picked.campaign_id=${campaignId}
    and picked.creature_id=${creature.id})`:undefined;
  const records=await db.select({id:creature.id,name:creature.canonicalName,size:creature.size,
    family:creature.family,category:creature.creatureType,parentId:creature.parentCreatureId,official:creature.isSystemCanon,
    archived:sql<boolean>`${creature.archivedAt} is not null`}).from(creature)
    .where(and(catalogVisibilityPredicate(creature,creatorId,"canon-and-mine"),or(isNull(creature.archivedAt),retained)))
    .orderBy(asc(creature.canonicalName),asc(creature.id));
  const used=campaignId?(await db.execute<{id:number}>(sql`
    select p.creature_id id from campaign_creature_npc_profile p join campaign_character c on c.id=p.character_id where c.campaign_id=${campaignId}
    union select creature_id from campaign_session_encounter_participant where campaign_id=${campaignId} and creature_id is not null
    union select (details->>'creature')::integer from tabletop_preparation where campaign_id=${campaignId}
      and kind in ('group','reinforcement') and jsonb_typeof(details->'creature')='number'`)).rows:[];
  const known=new Set(records.map(c=>c.id)),inUse=new Set(used.map(r=>r.id));
  return {actorId,records:records.map(c=>({...c,parentId:c.parentId&&known.has(c.parentId)?c.parentId:null,inUse:inUse.has(c.id)}))};
}
export type CreatureCatalog=NonNullable<Awaited<ReturnType<typeof campaignCreatureCatalog>>>;

export async function creatureSummary(creatorId:string,id:number){
  return db.transaction(async tx=>{
    const [row]=await tx.select({name:creature.canonicalName,description:creature.description,
      hp:creature.totalHp,challenge:creature.challengeRating,movement:creature.baseMovementSteps,
      magic:creature.baseMagicSteps}).from(creature).where(and(eq(creature.id,id),isNull(creature.archivedAt),
        catalogVisibilityPredicate(creature,creatorId,"canon-and-mine")));
    if(!row)throw new Error("This Creature is no longer available.");
    const stats=await tx.select({name:creatureAttribute.attributeKey,value:creatureAttribute.value}).from(creatureAttribute)
      .where(and(eq(creatureAttribute.creatureId,id),isNull(creatureAttribute.variantId))).orderBy(asc(creatureAttribute.sortOrder));
    const abilities=await tx.select({name:creatureAbility.abilityName,description:creatureAbility.description}).from(creatureAbility)
      .where(and(eq(creatureAbility.creatureId,id),isNull(creatureAbility.variantId))).orderBy(asc(creatureAbility.sortOrder));
    const forms=await tx.select({name:creatureForm.name}).from(creatureForm).where(eq(creatureForm.creatureId,id)).orderBy(asc(creatureForm.sortOrder));
    const variants=await tx.select({name:creatureVariant.variantName}).from(creatureVariant).where(eq(creatureVariant.creatureId,id)).orderBy(asc(creatureVariant.id));
    return {...row,stats,abilities,forms,variants};
  },{isolationLevel:"repeatable read",accessMode:"read only"});
}
