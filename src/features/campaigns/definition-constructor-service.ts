import "server-only";
import {and,eq,inArray,isNull,max} from "drizzle-orm";
import {db} from "@/db";
import {campaign,campaignPlayer} from "@/db/campaign-schema";
import {userRole} from "@/db/authorization-schema";
import {town,townPlace} from "@/db/town-schema";
import {shop,shopOffering} from "@/db/shop-schema";
import {race} from "@/db/race-schema";
import {item} from "@/db/item-schema";
import {campaignCharacter,campaignCharacterProfile,campaignCharacterAttribute,campaignRace,campaignInventoryItem} from "@/db/realm-schema";
import {assertOwnedRootManager} from "@/features/lifecycle/policy";
import {normalizeTownCoreValues,normalizeTownPlaceValues,type TownCoreValues,type TownPlaceValues} from "@/features/towns/town-builder";
import {normalizeShopCoreValues,normalizeShopOfferingValues,type ShopCoreValues,type ShopOfferingValues} from "@/features/shops/shop-builder";
import {normalizeCreateNpcValues,type CreateNpcValues} from "@/features/npcs/npc-workflow";
import {assertCampaignRaceGrantsInTransaction} from "./campaign-skill-access-service";
import {assertNewCatalogReferences} from "@/features/catalog-visibility/catalog-access";
import {CHARACTER_ATTRIBUTE_KEYS} from "@/features/characters/models";
import {buildCreatureNpcSnapshot,createCreatureNpcInTransaction,readCreatureNpcTemplateInTransaction} from "@/features/creatures/creature-npc-constructor-service";
import {validateCreatureOwnerInTransaction} from "@/features/creatures/creature-ownership-service";

export type DefinitionConstructorTransaction=Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Shared by Heavens and reviewed World materialization. These are the
 * established constructors/defaults, with authority refreshed inside the tx. */
export async function lockDefinitionCampaign(tx:DefinitionConstructorTransaction,actorId:string,campaignId:number){
 const [parent]=await tx.select().from(campaign).where(eq(campaign.id,campaignId)).for("update");
 const roles=(await tx.select({role:userRole.role}).from(userRole).where(eq(userRole.userId,actorId)).for("share")).map(r=>r.role);
 if(!parent)throw new Error("Campaign not found.");
 assertOwnedRootManager({userId:actorId,roles},parent.createdByUserId,"Campaign");
 if(parent.archivedAt)throw new Error("Restore this Campaign before creating gameplay records.");
 return{parent,roles};
}
export async function createTownDefinitionInTransaction(tx:DefinitionConstructorTransaction,actorId:string,input:TownCoreValues){
 const normalized=normalizeTownCoreValues(input);await lockDefinitionCampaign(tx,actorId,normalized.campaignId);
 return (await tx.insert(town).values(normalized).returning({id:town.id}))[0].id;
}
export async function createPlaceDefinitionInTransaction(tx:DefinitionConstructorTransaction,actorId:string,input:TownPlaceValues){
 const normalized=normalizeTownPlaceValues(input);await lockDefinitionCampaign(tx,actorId,normalized.campaignId);
 const [parent]=await tx.select().from(town).where(and(eq(town.id,normalized.townId),eq(town.campaignId,normalized.campaignId),isNull(town.archivedAt))).for("update");if(!parent)throw new Error("Restore the Town before creating a place.");
 const [maximum]=await tx.select({value:max(townPlace.sortOrder)}).from(townPlace).where(and(eq(townPlace.townId,parent.id),isNull(townPlace.archivedAt)));
 return(await tx.insert(townPlace).values({...normalized,sortOrder:(maximum?.value??-1)+1}).returning({id:townPlace.id}))[0].id;
}
export async function createShopDefinitionInTransaction(tx:DefinitionConstructorTransaction,actorId:string,input:ShopCoreValues){
 const normalized=normalizeShopCoreValues({...input,storefrontState:"closed",characterPurchaseMode:"god-approval-required",soldItemHandling:"add-to-shop-stock",changedSaleConfirmationMode:"character-owner-accepts"});
 await lockDefinitionCampaign(tx,actorId,normalized.campaignId);
 return(await tx.insert(shop).values(normalized).returning({id:shop.id}))[0].id;
}
export async function createOfferingDefinitionInTransaction(tx:DefinitionConstructorTransaction,actorId:string,input:ShopOfferingValues){
 const normalized=normalizeShopOfferingValues(input);await lockDefinitionCampaign(tx,actorId,normalized.campaignId);
 const [parent]=await tx.select().from(shop).where(and(eq(shop.id,normalized.shopId),eq(shop.campaignId,normalized.campaignId),isNull(shop.archivedAt))).for("update");if(!parent)throw new Error("Restore this Shop before adding offerings.");
 const [authorized]=await tx.select({id:item.id}).from(campaignInventoryItem).innerJoin(item,eq(item.id,campaignInventoryItem.itemId)).where(and(eq(campaignInventoryItem.campaignId,normalized.campaignId),eq(item.id,normalized.itemId),isNull(item.archivedAt),inArray(item.catalogScope,["equipment","inventory"]))).limit(1);
 if(!authorized)throw new Error("Shop offerings must use an active Equipment or Inventory Item authorized by this Campaign.");
 if((await tx.select({id:shopOffering.id}).from(shopOffering).where(and(eq(shopOffering.shopId,parent.id),eq(shopOffering.itemId,normalized.itemId)))).length)throw new Error("This Item already has a listing in the Shop.");
 const [maximum]=await tx.select({value:max(shopOffering.sortOrder)}).from(shopOffering).where(eq(shopOffering.shopId,parent.id));
 return(await tx.insert(shopOffering).values({...normalized,sortOrder:(maximum?.value??-1)+1}).returning({id:shopOffering.id}))[0].id;
}
export async function createNpcDefinitionInTransaction(tx:DefinitionConstructorTransaction,actorId:string,input:CreateNpcValues){
 const normalized=normalizeCreateNpcValues(input),{parent,roles}=await lockDefinitionCampaign(tx,actorId,normalized.campaignId);
 await tx.insert(campaignPlayer).values({campaignId:parent.id,userId:parent.createdByUserId,isNpcController:true}).onConflictDoNothing();
 if(normalized.origin==="race"){
  await assertCampaignRaceGrantsInTransaction(tx,parent.id,normalized.sourceId);
  const [source]=await tx.select({id:race.id}).from(race).where(and(eq(race.id,normalized.sourceId),isNull(race.archivedAt))).for("update");if(!source)throw new Error("The selected origin Race is archived or no longer exists.");
  const [allowed]=await tx.select({raceId:campaignRace.raceId}).from(campaignRace).where(and(eq(campaignRace.campaignId,parent.id),eq(campaignRace.raceId,source.id))).limit(1);if(!allowed)throw new Error("The selected origin Race is not in this Campaign's available race catalog.");
  const [created]=await tx.insert(campaignCharacter).values({campaignId:parent.id,playerUserId:parent.createdByUserId,name:normalized.name,isNpc:true,npcKind:"race",npcBuildMode:normalized.buildMode,npcRoleLabel:normalized.roleLabel}).returning({id:campaignCharacter.id});
  await tx.insert(campaignCharacterProfile).values({characterId:created.id,raceId:source.id,personality:normalized.personalityDescription,backstory:normalized.notes,creditsRemaining:parent.startingCreditAmount});
  await tx.insert(campaignCharacterAttribute).values(CHARACTER_ATTRIBUTE_KEYS.map(attributeKey=>({characterId:created.id,attributeKey,value:25})));
  return created.id;
 }
 await assertNewCatalogReferences(tx,{userId:actorId,roles},"creature",[normalized.sourceId]);
 const template=await readCreatureNpcTemplateInTransaction(tx,normalized.sourceId,{activeOnly:true});if(!template)throw new Error("The selected master Creature is archived or no longer exists.");
 await validateCreatureOwnerInTransaction(tx,parent.id,normalized.ownerCharacterId??null);
 const id=await createCreatureNpcInTransaction(tx,{campaignId:parent.id,controllerUserId:parent.createdByUserId,creatureId:normalized.sourceId,name:normalized.name,roleLabel:normalized.roleLabel,buildMode:normalized.buildMode,personalityDescription:normalized.personalityDescription,notes:normalized.notes,snapshot:buildCreatureNpcSnapshot(template)});
 if(normalized.ownerCharacterId!=null)await tx.update(campaignCharacter).set({ownerCharacterId:normalized.ownerCharacterId}).where(eq(campaignCharacter.id,id));
 return id;
}
