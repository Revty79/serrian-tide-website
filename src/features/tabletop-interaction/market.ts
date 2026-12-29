import "server-only";
import {and,eq,sql} from "drizzle-orm";
import {lifecycleAuditEvent} from "@/db/lifecycle-schema";
import {shop,shopOffering} from "@/db/shop-schema";
import {createOfferingDefinitionInTransaction,createShopDefinitionInTransaction} from "@/features/campaigns/definition-constructor-service";
import {normalizeShopOfferingValues} from "@/features/shops/shop-builder";
import {ensure,notify,rows,one,type Context,type Tx} from "@/features/tabletop-session/authority";
import {startOrAddShopVisitInTransaction,endShopVisitInTransaction} from "@/features/tabletop-operations/shop-visit-service";
import {mapsReady} from "@/features/tabletop-map/records";
import type {Audience,Command,Scene,Target} from "./model";
import {logEvent} from "./records";
import {catalog} from "./inventory";

type Stock={id:number;item:number;name:string;version:number;count:number|null;sell:number|null;buy:number|null;enabled:boolean;price:number|null};
type Store={id:number;name:string;version:number;review:boolean;open:boolean;stock:Stock[];balance:number};
type Management=Extract<Command,{op:"merchant"|"storefront"|"stock"}>;

export async function markets(tx:Tx,c:Context,data:Scene){
  const active=data.targets.flatMap(t=>t.merchant?[t.merchant.id]:[]);
  const shops=await rows<Omit<Store,"stock">>(tx,sql`select id,name,commerce_version as version,balance_credits balance,
    storefront_state='open' as open,character_purchase_mode='god-approval-required' as review
    from shop s where s.campaign_id=${c.campaign} and archived_at is null order by name,id`);
  const stock=active.length?await rows<Stock&{shop:number}>(tx,sql`select o.id,o.item_id item,o.shop_id shop,i.name,o.version,o.limited_quantity count,
    o.selling_price_override_credits sell,o.buying_price_override_credits buy,o.enabled,i.credits price
    from shop_offering o join items i on i.id=o.item_id
    where o.campaign_id=${c.campaign} and o.shop_id=any(${sql.param(active)}::integer[]) order by o.sort_order,o.id`):[];
  return shops.map(s=>({...s,stock:stock.filter(i=>i.shop===s.id)}));
}
async function visitors(tx:Tx,c:Context,shopId:number){
  return rows<{id:number}>(tx,sql`select id from campaign_session_scene_shop_visit
    where campaign_id=${c.campaign} and scene_id=${c.scene} and shop_id=${shopId} and status='active' for update`);
}
export async function noVisitors(tx:Tx,c:Context,t:Target){
  if(t.merchant)ensure(!(await visitors(tx,c,t.merchant.id)).length,"End current visits before moving or hiding this merchant.");
}
export async function trade(tx:Tx,c:Context,t:Target,actor:Audience){
  ensure(c.scene&&t.merchant&&actor.id===c.player);
  const shopId=t.merchant.id;
  const {visitId}=await startOrAddShopVisitInTransaction(tx,{sceneId:c.scene,shopId,placement:{kind:"independent"},
    characterIds:[actor.id],mode:"shopping",closedShopOverrideReason:""},{userId:c.user,roles:["player"]},true);
  t.merchant.visitors=[...t.merchant.visitors.filter(v=>v.id!==actor.id),{...actor,visit:visitId}];
  await notify(tx,c,[actor.id]);
}
async function temporary(tx:Tx,campaign:number,shopId:number){
  return (await rows(tx,sql`select 1 from tabletop_map_state b join campaign_session s on s.id=b.session_id and s.status='active', lateral jsonb_array_elements(b.details->'targets') as t
    where b.campaign_id=${campaign} and b.subject like 'scene:%:interactions' and t->'merchant'->>'id'=${String(shopId)}
      and t->'merchant'->>'temporary'='true' limit 1`)).length>0;
}
export async function manage(tx:Tx,c:Context,data:Scene,t:Target,a:Management){
  ensure(t.person&&c.scene&&c.session&&!c.player);
  const campaignId=c.campaign;
  if(a.op==="merchant"){
    ensure(!t.merchant&&!t.locked);
    const shopId=a.shop??await createShopDefinitionInTransaction(tx,c.user,{campaignId,name:a.name||t.name,category:"Merchant",
      description:"",locationNotes:"",storefrontState:"closed",characterPurchaseMode:"god-approval-required",balanceCredits:0,
      soldItemHandling:"add-to-shop-stock",changedSaleConfirmationMode:"character-owner-accepts"});
    ensure(!data.targets.some(o=>o.merchant?.id===shopId)&&!await temporary(tx,campaignId,shopId),
      "Use the existing merchant or keep the Shop for the Campaign before placing it again.");
    const source=await one<{name:string}>(tx,sql`select name from shop where id=${shopId} and campaign_id=${campaignId} and archived_at is null for update`);
    ensure(!(await visitors(tx,c,shopId)).length,"End the current visit before linking a merchant.");
    // Prepare the established independent placement. Binding an NPC does
    // not grant a Scene-wide reveal. Its audience and proximity still apply.
    await tx.execute(sql`insert into campaign_session_prepared_shop(session_id,campaign_id,shop_id)
      values(${c.session},${campaignId},${shopId}) on conflict do nothing`);
    await tx.execute(sql`insert into campaign_session_scene_shop(scene_id,session_id,campaign_id,shop_id,revealed)
      values(${c.scene},${c.session},${campaignId},${shopId},false) on conflict do nothing`);
    t.merchant={id:shopId,temporary:!a.shop,visitors:[]};t.version++;
    await logEvent(tx,c,a.shop?"Merchant selected":"Session shop created",source.name+" · "+t.name);
    return a.shop?"Shop attached.":"Add stock and open the shop when ready.";
  }
  ensure(t.merchant);
  const shopId=t.merchant.id;
  const [current]=await tx.select().from(shop).where(and(eq(shop.id,shopId),eq(shop.campaignId,campaignId))).for("update");
  ensure(current&&!current.archivedAt);
  if(a.op==="storefront"){
    ensure(current.commerceVersion===a.expected,"The balance or storefront changed. Review it again.");
    if(!a.open){
      for(const visit of await visitors(tx,c,shopId))await endShopVisitInTransaction(tx,visit.id,a.reason,{userId:c.user,roles:["god"]});
      t.merchant.visitors=[];
    }
    const state=a.open?"open":"closed";
    await tx.update(shop).set({storefrontState:state,characterPurchaseMode:a.review?"god-approval-required":"immediate",
      commerceVersion:current.commerceVersion+1,updatedAt:new Date()}).where(eq(shop.id,shopId));
    if(a.retain)t.merchant.temporary=false;
    t.version++;
    await logEvent(tx,c,current.name+" · "+state,[a.reason,a.review?"Approval required":"Automatic purchases",
      t.merchant.temporary?"Session only":"Kept for Campaign"].join(" · "));
    await notify(tx,c);
    return "Shop updated.";
  }
  const definition=(await catalog(tx,c)).find(i=>i.id===a.item);
  ensure(definition,"Choose an authorized Campaign item.");
  const [old]=a.offering?await tx.select().from(shopOffering).where(and(eq(shopOffering.shopId,shopId),
    eq(shopOffering.id,a.offering),eq(shopOffering.campaignId,campaignId))).for("update"):[];
  if(a.offering)ensure(old&&old.version===a.expected&&old.itemId===a.item,"Stock or terms changed. Review the current quantity.");
  const values=normalizeShopOfferingValues({campaignId,shopId,itemId:a.item,
    fulfillmentKind:old?.fulfillmentKind==="service-narrative"?"service-narrative":"inventory-transfer",
    enabled:a.enabled,unlimitedStock:a.count===null,limitedQuantity:a.count,sellingPriceOverrideCredits:a.sell,
    buyingPriceOverrideCredits:a.buy,shopNote:old?.shopNote??""});
  if(old){
    await tx.update(shopOffering).set({enabled:values.enabled,limitedQuantity:values.limitedQuantity,unlimitedStock:values.unlimitedStock,
      sellingPriceOverrideCredits:values.sellingPriceOverrideCredits,buyingPriceOverrideCredits:values.buyingPriceOverrideCredits,
      version:old.version+1,updatedAt:new Date()}).where(eq(shopOffering.id,old.id));
  }else await createOfferingDefinitionInTransaction(tx,c.user,values);
  const before=old?[old.enabled?"listed":"withheld",old.limitedQuantity??"unlimited",old.sellingPriceOverrideCredits??"base",
    old.buyingPriceOverrideCredits??"base"].join(" / "):"new";
  await logEvent(tx,c,"Merchandise adjustment",current.name+" · "+definition.name+" · listing / quantity / sell / buy · "+before+
    " → "+[a.enabled?"listed":"withheld",a.count??"unlimited",a.sell??"base",a.buy??"base"].join(" / ")+" · "+a.reason);
  await notify(tx,c);
  return "Stock and prices saved.";
}

export async function retireSessionShops(tx:Tx,campaign:number,session:number,user:string){
  if(!await mapsReady(tx))return;
  const ids=await rows<{id:number}>(tx,sql`select distinct (t->'merchant'->>'id')::int id
    from tabletop_map_state b,lateral jsonb_array_elements(b.details->'targets') t
    where b.campaign_id=${campaign} and b.session_id=${session} and b.subject like 'scene:%:interactions'
      and t->'merchant'->>'temporary'='true'`);
  for(const {id} of ids){
    const reason="Temporary merchant · Session "+session+" ended";
    const [current]=await tx.select().from(shop).where(and(eq(shop.id,id),eq(shop.campaignId,campaign))).for("update");
    if(!current||current.archivedAt)continue;
    const uses=await rows(tx,sql`select 1 from campaign_session_prepared_shop where shop_id=${id} and session_id<>${session}
      union all select 1 from campaign_session_scene_shop_visit where shop_id=${id} and status='active'
      union all select 1 from town_shop_membership where shop_id=${id} limit 1`);
    if(uses.length)continue;
    await tx.update(shop).set({archivedByUserId:user,archiveReason:reason,archivedAt:new Date(),updatedAt:new Date(),storefrontState:"closed"}).where(eq(shop.id,id));
    await tx.insert(lifecycleAuditEvent).values({action:"archive",entityKind:"shop",targetId:String(id),targetName:current.name,
      campaignIdSnapshot:campaign,ownerUserIdSnapshot:user,actorUserId:user,reason,dependencySummaryJson:{session}});
  }
}
