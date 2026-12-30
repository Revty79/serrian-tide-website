import "server-only";
import {createHash} from "node:crypto";
import {decimalMultiply} from "@/lib/decimal";
import {sql} from "drizzle-orm";
import {readCharacterEquipmentStateInTransaction} from "@/features/items/equipment-state-service";
import {resolveInventoryAvailability} from "@/features/items/inventory-access";
import {readPhysicalInventoryInTransaction} from "@/features/items/inventory-containment-service";
import {readMagazineInventoryInTransaction} from "@/features/items/magazine-inventory-service";
import {containerAccessState} from "@/features/items/inventory-access";
import {previewInventoryHandling,requestInventoryCost,startCombatInventory,type CombatInventoryCommand} from "@/features/tabletop-operations/combat-inventory-service";
import {readMeleeDrawOptions,startMeleeDraw,type MeleeDrawCommand} from "@/features/tabletop-operations/combat-melee-draw-service";
import {startCombatMagazineFill,type CombatMagazineFillCommand} from "@/features/tabletop-operations/combat-magazine-fill-service";
import {ruleOnPlayerCombatRequestInTransaction} from "@/features/tabletop-operations/player-combat-ruling-service";
import {assertActionChoiceAuthority,type ActionDeclarationActor} from "@/features/tabletop-operations/action-declaration-service";
import type {OwnedEncounterRuntimeContext} from "@/features/tabletop-operations/runtime-integration-service";
import {ensure,one,type Tx,type Context} from "@/features/tabletop-session/authority";
import {actor,ordinary,type Entry,type Review,type Battle} from "./state";
import {runtime} from "./clock";
import type {Selection,Order} from "./model";

type Details={kind:"draw";cost:number|null;before:unknown}|
  {kind:"fill";ammo:number;cost:number|null;loaded:number}|
  {kind:"handle";operation:CombatInventoryCommand["operation"];version:number;from:number|null};
type Item={key:string;name:string;instanceId:number|null;itemId:number;max:number;details:Details};
export type Handling={draw:MeleeDrawCommand}|{fill:CombatMagazineFillCommand}|{move:CombatInventoryCommand};
function hash(value:unknown){return createHash("sha256").update(JSON.stringify(value)).digest("hex");}
export async function inventory(tx:Tx,id:number,user:string){
  ensure(id>0);
  const options:Item[]=[];
  const add=(name:string,itemId:number,instanceId:number|null,details:Details,max=1)=>{
    const key=hash([id,itemId,instanceId,details,max]);
    options.push({key,name,itemId,instanceId,details,max});
  };
  const gear=await readPhysicalInventoryInTransaction(tx,user,id);
  ensure(gear.canManage);
  for(const m of await readMeleeDrawOptions(tx,id)){
    const access=resolveInventoryAvailability(gear.accessGraph,m.instanceId?{instanceId:m.instanceId}:{itemId:m.itemId,containerInstanceId:null});
    if(access.blocker||access.attached||access.custody!=="carried"||access.containerInstanceId!==null)continue;
    if(m.instanceId===null&&"wielded" in m.before&&
      (gear.stacks.find(s=>s.itemId===m.itemId)?.looseQuantity??0)<=(m.before.wielded??0))continue;
    add("Draw "+m.name,m.itemId,m.instanceId,{kind:"draw",cost:m.cost,before:m.before});
  }
  const magazines=await readMagazineInventoryInTransaction(tx,id,user);
  for(const m of magazines.magazines){
    if(m.archived||m.containerInstanceId||m.attachedWeaponInstanceId)continue;
    for(const a of m.ammunition){
      const max=Math.min(a.quantity,m.capacity-m.loadedRounds);
      if(max>0&&!a.archived&&(!m.loadedRounds||m.ammunitionItemId===a.id))
        add("Fill "+m.name+" #"+m.instanceId+" · "+a.name,m.itemId,m.instanceId,
          {kind:"fill",ammo:a.id,cost:m.fillInitiativeCostPerRound,loaded:m.loadedRounds},max);
    }
  }
  const equipment=await readCharacterEquipmentStateInTransaction(tx,id);
  const name=(id:number)=>gear.definitions.find(d=>d.itemId===id)?.name??"Item "+id;
  const containers=gear.instances.filter(i=>i.isContainer).map(i=>({id:i.instanceId,name:name(i.itemId)+" #"+i.instanceId,
    open:containerAccessState(gear.accessGraph,i.instanceId)==="open"}));
  const portion=(itemId:number,instanceId:number|null,from:number|null,max:number)=>{
    const access=resolveInventoryAvailability(gear.accessGraph,instanceId?{instanceId}:{itemId,containerInstanceId:from});
    if(access.custody!=="carried"||access.attached||access.blocker)return;
    const label=name(itemId)+(instanceId?" #"+instanceId:" × "+max);
    const entry=(verb:string,operation:CombatInventoryCommand["operation"])=>add(verb+" "+label,itemId,instanceId,
      {kind:"handle",operation,version:gear.commerceVersion,from},max);
    const own=containers.find(c=>c.id===instanceId);
    if(own)entry(own.open?"Close":"Open",own.open?"close":"open");
    if(from)entry("Retrieve from "+(containers.find(c=>c.id===from)?.name??"container")+" ·","retrieve");
    else{
      if(containers.some(c=>c.open&&c.id!==instanceId))entry("Stow","stow");
      const stack=equipment.stacks.find(i=>i.itemId===itemId);
      const copy=equipment.instances.find(i=>i.instanceId===instanceId);
      const loose=instanceId?(copy&&["wielded","worn"].includes(copy.state)?0:1):
        max-(stack?.wornQuantity??0)-(stack?.wieldedQuantity??0);
      if(loose>0)add("Drop "+name(itemId)+(instanceId?" #"+instanceId:" × "+loose),itemId,instanceId,
        {kind:"handle",operation:"drop",version:gear.commerceVersion,from},loose);
    }
  };
  for(const i of gear.instances)portion(i.itemId,i.instanceId,i.containerInstanceId,1);
  for(const s of gear.stacks){
    if(s.looseQuantity)portion(s.itemId,null,null,s.looseQuantity);
    for(const slot of s.allocations)portion(s.itemId,null,slot.containerInstanceId,slot.quantity);
  }
  return {options,containers};
}
export async function checkHandling(tx:Tx,b:Battle,context:OwnedEncounterRuntimeContext,who:ActionDeclarationActor,id:number,s:Selection){
  const {options,containers}=await inventory(tx,id,who.userId);
  const item=options.find(o=>o.key===s.key);
  ensure(item&&s.gear&&s.target===id,"Check the current equipment.");
  const {quantity,destination,ruling}=s.gear;
  ensure(quantity<=item.max&&(!ruling||who.authority==="god-owner"));
  const details=item.details;
  ensure(details.kind==="handle"||details.cost!==null,"Supply a preparation cost in Heavens before using this equipment.");
  const requestKey=hash([b.encounter,b.token,item.key,quantity,destination]).slice(0,32);
  const base={characterId:id,itemId:item.itemId,instanceId:item.instanceId,requestKey};
  let cost:number|null,handling:Handling;
  let explanation="";
  if(details.kind==="draw"){
    cost=details.cost;handling={draw:base};
  }else if(details.kind==="fill"){
    ensure(item.instanceId);
    cost=details.cost===null?null:decimalMultiply(details.cost,quantity);
    handling={fill:{characterId:id,instanceId:item.instanceId,requestKey,ammunitionItemId:details.ammo,rounds:quantity}};
    explanation=details.loaded+" loaded · Add "+quantity;
  }else{
    const operation=details.operation;
    const slot=containers.find(c=>c.id===destination&&c.id!==item.instanceId&&c.open);
    if(operation==="stow")ensure(slot,"Choose an open container.");
    const receipt=b.costs?.findLast(c=>c.key===requestKey);
    const move:CombatInventoryCommand={...base,quantity,operation,expectedCommerceVersion:details.version,
      containerInstanceId:operation==="retrieve"?details.from:operation==="stow"?slot!.id:null,
      ...ruling?{initiativeRuling:ruling}:receipt?.approved?{rulingRequestId:receipt.id}:{}};
    const review=await previewInventoryHandling(tx,context,who,move);
    if(!review)return {kind:"cost" as const,move,receipt,name:item.name};
    cost=review.cost;handling={move};
    explanation=review.reason+(slot?" · "+slot.name:"");
  }
  ensure(cost!==null,"This item needs a saved preparation cost before use.");
  const review:Review={name:item.name,key:s.key,target:id,cost,modifiers:[],effects:[explanation].filter(Boolean),targetNumber:null,
    resources:[],review:hash([item.key,handling,cost])};
  return {kind:"ready" as const,handling,review};
}

export async function handleRequest(tx:Tx,c:Context,b:Battle,o:Extract<Order,{op:"askCost"|"ruleCost"}>):Promise<Entry[]>{
  const ctx=await runtime(tx,c,b.encounter);
  if(o.op==="askCost"){
    ensure(c.player===o.actor&&ordinary(b).includes(o.actor)&&actor(b,o.actor).player===c.user);
    const who={authority:"player" as const,characterId:o.actor,userId:c.user};
    await assertActionChoiceAuthority(tx,ctx,who,o.actor);
    const request=await checkHandling(tx,b,ctx,who,o.actor,o.selection);
    ensure(request.kind==="cost"&&!request.receipt);
    const {move,name}=request;
    const {requestId}=await requestInventoryCost(tx,ctx,who,move);
    (b.costs??=[]).push({key:move.requestKey,id:requestId,name,actor:o.actor,quantity:move.quantity});
    return [{summary:"Handling cost requested.",actors:[o.actor],private:true,evidence:requestId}];
  }
  const r=b.costs?.find(e=>e.id===o.request);
  ensure(!c.player&&r&&r.approved===undefined&&ordinary(b).includes(r.actor));
  await ruleOnPlayerCombatRequestInTransaction(tx,ctx,c.user,r.id,{response:o.reason,status:o.cost==null?"rejected":"approved",ruling:{initiativeCost:o.cost}});
  r.approved=o.cost!=null;r.reason=o.reason;
  return [{summary:r.approved?"Handling cost approved.":"Handling request declined.",actors:[r.actor],private:true,evidence:o}];
}

export async function handle(tx:Tx,context:OwnedEncounterRuntimeContext,who:ActionDeclarationActor,handling:Handling){
  const {declarationId}=await ("draw" in handling?startMeleeDraw(tx,context,who,handling.draw):
    "fill" in handling?startCombatMagazineFill(tx,context,who,handling.fill):startCombatInventory(tx,context,who,handling.move));
  if(!declarationId)return;
  const {id}=await one<{id:number}>(tx,sql`select pending_action_id as id from campaign_session_encounter_action_declaration
    where id=${declarationId} and encounter_id=${context.encounterId}`);
  ensure(id);
  return {id,declaration:declarationId};
}
