import {affectedActors,type SpellArea} from "./spell-area";
import "server-only";
import {and,eq} from "drizzle-orm";
import {itemPower,itemPowerConstruction,itemPowerEffect,itemPowerSource} from "@/db/item-schema";
import {skillExtension} from "@/db/skill-schema";
import {parseSpellDocument} from "@/features/spell-construction/spellDocumentCodec";
import {resolveItemPowerConstruction} from "@/features/items/item-powers";
import {analyzeSpellTargetGroups} from "@/features/spell-construction/spell-target-groups";
import {prepareCharacterSpellCastInTransaction} from "@/features/characters/character-spell-runtime-service";
import {resolveSpellCastTargetSelection} from "@/features/characters/character-spell-runtime";
import {ensure,type Tx} from "@/features/tabletop-session/authority";
import type {TargetGroup,Battle} from "./state";

async function itemGroups(tx:Tx,power:number){
  const [source]=await tx.select({document:itemPowerConstruction.documentJson,learned:skillExtension.dataJson,level:itemPower.fixedPowerLevel})
    .from(itemPower).leftJoin(itemPowerConstruction,eq(itemPowerConstruction.itemPowerId,itemPower.id))
    .leftJoin(itemPowerSource,eq(itemPowerSource.itemPowerId,itemPower.id))
    .leftJoin(skillExtension,and(eq(skillExtension.skillId,itemPowerSource.sourceSkillId),eq(skillExtension.extensionType,"spell-construction")))
    .where(and(eq(itemPower.id,power),eq(itemPower.trigger,"activated")));
  ensure(source);
  const list:TargetGroup[]=[];
  const document=source.document??source.learned;
  const [effect]=await tx.select({id:itemPowerEffect.id}).from(itemPowerEffect).where(eq(itemPowerEffect.itemPowerId,power)).limit(1);
  if(!document||effect)list.push({id:"",label:"Item target",range:null,area:false,self:false,capacity:1});
  if(document){
    const magic=resolveItemPowerConstruction(parseSpellDocument(document),source.level);
    ensure(magic.adapter.valid,"Check the item’s Magic before using it.");
    for(const g of analyzeSpellTargetGroups(magic.spell,magic.adapter.effects).groups){
      ensure(g.id);
      list.push({id:g.id,label:g.label,range:[g.rangeLabel,g.shapeLabel].filter(Boolean).join(" · ")||null,
        area:g.kind==="aoe",self:g.selfTargeted,capacity:g.capacity});
    }
  }
  return list;
}

export async function groups(tx:Tx,id:number,user:string,ref:string):Promise<TargetGroup[]>{
  if(/^item-power:\d+$/.test(ref))return itemGroups(tx,Number(ref.slice(11)));
  ensure(/^catalog:\d+$/.test(ref));
  const result=await prepareCharacterSpellCastInTransaction(tx,{
    casterCharacterId:id,source:{kind:"catalog",allocationId:Number(ref.slice(8))},
    selections:{targetGroups:{},applications:{}}
  },user,true);
  return result.authoredTargetGroups.map(g=>({
    id:g.id,label:g.label,range:[g.rangeLabel,g.shapeLabel].filter(Boolean).join(" · ")||null,
    area:g.kind==="aoe",self:g.selfTargeted,capacity:g.capacity
  }));
}

export function selectSpell(id:number,groups:TargetGroup[],inputs:number[][]){
  const direct=groups.filter(g=>!g.area);
  ensure(inputs.length===direct.length,"Review every target group.");
  const entries=direct.map((g,i)=>{
    const {issue,selected}=resolveSpellCastTargetSelection({...g,selfTargeted:g.self},id,inputs[i]);
    ensure(!issue&&selected.length,"Check the number of targets for "+g.label+".");
    return [g.id,selected] as const;
  });
  return {targetIds:[...new Set(entries.flatMap(([,ids])=>ids))],
    itemTargetIds:entries.find(([key])=>!key)?.[1],
    spellSelections:{targetGroups:Object.fromEntries(entries.filter(([key])=>key)),applications:{}}};
}

export function areas(b:Battle,groups:TargetGroup[],inputs:(number[]|{regions:SpellArea[]})[],board?:{width:number;height:number}){
  ensure(groups.length===inputs.length,"Confirm everyone in each area, even when it is empty.");
  return Object.fromEntries(groups.map((g,i)=>{
    const input=inputs[i];
    if(b.field){
      ensure(board&&!Array.isArray(input),"Mark the spell area on this map.");
      return [g.id,affectedActors(b.actors,input.regions,board)];
    }
    ensure(Array.isArray(input),"Review the mapless targets.");
    const ids=input;
    ensure(ids.length===new Set(ids).size&&ids.every(id=>b.actors.some(a=>a.id===id&&!a.absent&&!a.waiting)),
      "Choose each present participant only once per area.");
    return [g.id,ids];
  }));
}
