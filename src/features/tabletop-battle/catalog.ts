import "server-only";
import {createHash} from "node:crypto";
import {and,eq,isNull} from "drizzle-orm";
import {campaignSessionEncounterParticipant as participant} from "@/db/tabletop-operations-schema";
import {campaignCharacter,campaignCharacterItem,campaignCharacterItemInstance,campaignCreatureNpcProfile,campaignCharacterSkillAllocation as allocation} from "@/db/realm-schema";
import {item,itemPower,itemRuntimeProfile,weaponProfile} from "@/db/item-schema";
import {skill,skillExtension} from "@/db/skill-schema";
import {effectiveCreatureSnapshotInTransaction} from "@/features/forms/effective-form-service";
import {loadCharacterDerivedAbilitiesInTransaction} from "@/features/derived-abilities/character-derived-ability-service";
import {readCharacterEquipmentStateInTransaction} from "@/features/items/equipment-state-service";
import {weaponAttackMode} from "@/features/items/weapon-range";
import {authoritativeCreatureSnapshot,creatureAttackRuntime} from "@/features/tabletop-operations/creature-attack-runtime";
import {readRaceAttackSourcesInTransaction} from "@/features/tabletop-operations/race-natural-attack-service";
import type {CombatSourceChoice} from "@/features/tabletop-operations/authored-choice";
import type {OwnedEncounterRuntimeContext} from "@/features/tabletop-operations/runtime-integration-service";
import {ensure,type Tx} from "@/features/tabletop-session/authority";

export type Missing={cost:boolean;check:"choice"|"automatic"|"opposed"|"natural";anatomy?:boolean;unarmed?:boolean;existing?:string};
export type Option=CombatSourceChoice&{key:string;position?:boolean;missing?:Missing;preparation?:import("./equipment").Preparation;reach?:number|null;modes?:{id:number;name:string;sustained:boolean}[]};
const records=(value:unknown):Record<string,unknown>[]=>Array.isArray(value)?value.filter(r=>r&&typeof r==="object"):[];
export async function sources(tx:Tx,context:OwnedEncounterRuntimeContext,id:number,user:string){
  const list:Option[]=[];
  function add(s:Pick<Option,"name"|"kind"|"ref">&Partial<Omit<Option,"key">>){
    const key=createHash("sha256").update(JSON.stringify([context.encounterId,id,s.kind,s.ref,s.itemId,s.instanceId])).digest("hex");
    list.push({instanceId:null,itemId:null,description:"",...s,key});
  }
  const [m]=await tx.select({participantKind:participant.participantKind,isNpc:campaignCharacter.isNpc,npcKind:campaignCharacter.npcKind,
    occurrence:participant.creatureSnapshotJson,persistent:campaignCreatureNpcProfile.currentSnapshotJson}).from(participant)
    .leftJoin(campaignCharacter,eq(campaignCharacter.id,participant.characterId))
    .leftJoin(campaignCreatureNpcProfile,eq(campaignCreatureNpcProfile.characterId,participant.characterId))
    .where(and(eq(participant.encounterId,context.encounterId),eq(participant.characterId,id)));
  ensure(m);
  const creature=await effectiveCreatureSnapshotInTransaction(tx,id,authoritativeCreatureSnapshot({...m,participantId:id}));
  if(creature&&typeof creature==="object"){
    for(const attack of records("attacks" in creature&&creature.attacks)){
      const result=creatureAttackRuntime(attack);
      add({name:String(attack.attackName),kind:"creature-attack",ref:String(attack.canonicalId),rangeMode:result.authoring?result.authoring.mode:"melee",position:!result.authoring,
        attackTarget:result.target,missing:result.target===null||result.initiative.cost===null?
          {cost:result.initiative.cost===null,check:"opposed"}:undefined,unavailable:result.authoring&&!result.authoring.mode?"Set the attack mode before using this source.":undefined,
        distanceUnit:result.authoring?.range.unit,reach:result.authoring?.range.reach,description:result.description});
    }
    for(const ability of records("abilities" in creature&&creature.abilities)){
      const rule=ability.authoring;
      const data=rule&&typeof rule==="object"?rule as Record<string,unknown>:{};
      if(data.activationType==="passive")continue;
      const cost=typeof data.initiativeCost!=="number";
      const fixed=data.resolutionMode==="fixed-roll"&&typeof data.fixedRollTarget==="number";
      const auto=data.resolutionMode==="automatic";
      add({name:String(ability.abilityName),kind:"creature-ability",ref:String(ability.canonicalId),
        missing:!fixed&&(cost||!auto)?{cost,check:auto?"automatic":"choice"}:undefined});
    }
  }
  if(id<0)return list;
  for(const s of await readRaceAttackSourcesInTransaction(tx,context,id)){
    const rule=s.definition.authoring;
    const selected=s.governance.selected?.source;
    const existing=selected?.kind==="attribute"?"att-"+selected.attributeKey:selected?.kind==="skill"?"skill-"+selected.allocationId:undefined;
    const missing:Missing|undefined=!selected||s.anatomyRulingRequired||rule.initiativeCost===null?
      {cost:rule.initiativeCost===null,unarmed:s.unarmed,check:"natural",anatomy:s.anatomyRulingRequired,existing}:undefined;
    add({missing,name:s.definition.attackName,kind:"race-natural-attack",ref:s.ref,rangeMode:rule.mode,distanceUnit:rule.range.unit,
      reach:rule.range.reach,unavailable:s.unavailable??undefined});
  }
  const gear=await readCharacterEquipmentStateInTransaction(tx,id);
  for(const w of gear.wieldedWeapons){
    const [profile]=await tx.select({reach:weaponProfile.reachDistance}).from(weaponProfile).where(eq(weaponProfile.itemId,w.itemId));
    let rangeMode:string|undefined;
    try{rangeMode=w.rangeMode==="hybrid"?"hybrid":weaponAttackMode(w.rangeMode,null,!!w.ammunitionTiming,w.weaponType);}
    catch{ /* Preserve the source, explicitly require a ruling. */ }
    add({name:w.itemName,kind:"weapon",ref:w.ownershipKey,itemId:w.itemId,instanceId:w.instanceId,handedness:w.handedness,rangeMode,
      modes:w.firingModes.flatMap(m=>m.id?[{id:m.id,name:m.name,sustained:m.deliveryCadence==="sustained-per-initiative"}]:[]),
      distanceUnit:w.distanceUnit,reach:profile?.reach,unavailable:w.firingModes.length&&!w.firingModes.some(m=>m.id)?"Review the firing mode for this weapon.":!rangeMode?"Review this weapon’s attack mode.":w.initiativeCost==null&&!w.firingModes.length?"Review the missing weapon timing.":undefined});
  }
  const learned=await tx.select({name:skill.name,id:allocation.id,points:allocation.points}).from(allocation)
    .innerJoin(skill,eq(skill.id,allocation.skillId)).innerJoin(skillExtension,and(eq(skillExtension.skillId,skill.id),
      eq(skillExtension.extensionType,"spell-construction"))).where(eq(allocation.characterId,id));
  for(const s of learned)if(s.points>0)add({kind:"spell",name:s.name,ref:"catalog:"+s.id});
  const derived=await loadCharacterDerivedAbilitiesInTransaction(tx,id,user,false);
  for(const a of derived.catalog){
    const status=derived.resolution.statuses.find(s=>s.abilityId===a.id);
    if(status?.possessed&&a.activationType!=="passive")add({kind:"derived-ability",name:a.name,
      missing:{cost:!a.costs.some(c=>c.costType==="initiative"&&c.amount>0),check:"choice"},ref:"derived-ability:"+a.id,unavailable:status.available?undefined:"Unavailable to this Character."});
  }
  const fields={itemId:item.id,name:item.name,mode:itemRuntimeProfile.useMode,power:itemPower.id,powerName:itemPower.name,powerTime:itemPower.initiativeCost,method:itemPower.resolutionMode};
  const stacks=await tx.select({...fields,amount:campaignCharacterItem.quantity}).from(campaignCharacterItem)
    .innerJoin(item,eq(item.id,campaignCharacterItem.itemId)).leftJoin(itemRuntimeProfile,eq(itemRuntimeProfile.itemId,item.id))
    .leftJoin(itemPower,and(eq(itemPower.itemId,item.id),eq(itemPower.trigger,"activated"))).where(eq(campaignCharacterItem.characterId,id));
  const copies=await tx.select({...fields,instanceId:campaignCharacterItemInstance.id}).from(campaignCharacterItemInstance)
    .innerJoin(item,eq(item.id,campaignCharacterItemInstance.itemId)).leftJoin(itemRuntimeProfile,eq(itemRuntimeProfile.itemId,item.id))
    .leftJoin(itemPower,and(eq(itemPower.itemId,item.id),eq(itemPower.trigger,"activated")))
    .where(and(eq(campaignCharacterItemInstance.characterId,id),isNull(campaignCharacterItemInstance.retiredAt)));
  for(const s of [...stacks.filter(s=>s.amount>0).map(s=>({...s,instanceId:null})),...copies]){
    const {itemId,instanceId}=s;
    if(!instanceId&&s.mode&&s.mode!=="none"&&s.mode!=="charges"&&!list.some(o=>o.kind==="item"&&o.ref==="item:"+itemId&&o.instanceId===instanceId))
      add({kind:"item",name:s.name,instanceId,ref:"item:"+itemId,missing:{cost:true,check:"automatic"}});
    if(s.power)add({kind:"item",name:s.name+" · "+s.powerName,itemId,instanceId,ref:"item-power:"+s.power,
      missing:s.method!=="fixed-roll"&&(s.powerTime===null||s.method==="manual")?{cost:s.powerTime===null,check:s.method==="manual"?"choice":"automatic"}:undefined});
  }
  return list.sort((a,b)=>Number(!!a.missing?.unarmed)-Number(!!b.missing?.unarmed));
}
