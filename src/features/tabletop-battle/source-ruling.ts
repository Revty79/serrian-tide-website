import "server-only";
import {CHARACTER_ATTRIBUTE_KEYS} from "@/features/characters/models";
import {resolveCharacterSkillLineageSelection,type CharacterWeaponGoverningSelection} from "@/features/items/character-weapon-governance";
import {loadCharacterSkillLineageInputInTransaction} from "@/features/items/character-weapon-governance-service";
import {recordCombatSourceResolutionInTransaction,type CombatSourceResolutionRuling} from "@/features/tabletop-operations/combat-source-resolution-service";
import {ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {actor,type Battle,type Entry} from "./state";
import {runtime} from "./clock";
import {sources} from "./catalog";
import type {Order} from "./model";

async function choices(tx:Tx,id:number){
  if(id<0)return [];
  const lineage=await loadCharacterSkillLineageInputInTransaction(tx,id);
  const all:CharacterWeaponGoverningSelection[]=[
    ...CHARACTER_ATTRIBUTE_KEYS.map(attributeKey=>({kind:"attribute" as const,attributeKey})),
    ...lineage.allocations.map(a=>({kind:"skill" as const,allocationId:a.id}))
  ];
  return all.flatMap(selection=>{
    const roll=resolveCharacterSkillLineageSelection(lineage,selection)?.source;
    if(!roll||roll.kind==="manual")return [];
    const key=selection.kind==="attribute"?"att-"+selection.attributeKey:"skill-"+selection.allocationId;
    const name=roll.kind==="attribute"?roll.attributeDisplayName:roll.allocationPath.map(entry=>entry.skillName).join(" → ")||roll.skillName;
    return [{key,name:name+" · "+roll.originalTarget,selection}];
  });
}

export async function optionsForRuling(tx:Tx,c:Context,b:Battle,id:number){
  ensure(!c.player&&!b.ended&&!b.sealed.length&&!b.paused&&!b.responding);
  const a=actor(b,id);
  const context=await runtime(tx,c,b.encounter);
  ensure(context.ownerUserId===c.user&&!a.absent&&!a.waiting);
  const available=await sources(tx,context,id,a.player??c.user);
  const options=available.flatMap(s=>s.missing&&!s.unavailable?[{key:s.key,name:s.name,kind:s.kind,ref:s.ref,missing:s.missing,target:s.attackTarget}]:[]);
  const opponents=b.actors.filter(p=>p.id!==id&&!p.absent&&!p.waiting).map(p=>({id:p.id,name:p.name}));
  return {context,options,opponents,choices:options.length?await choices(tx,id):[]};
}

export async function ruleSource(tx:Tx,c:Context,b:Battle,o:Extract<Order,{op:"sourceRule"}>):Promise<Entry[]>{
  const {options,opponents,choices,context}=await optionsForRuling(tx,c,b,o.actor);
  const s=options.find(v=>v.key===o.key);
  ensure(s);
  const {check,existing,cost,anatomy}=s.missing;
  ensure(cost===(o.cost!==undefined)&&!!anatomy===o.usable,"Review the required timing and anatomy.");
  ensure(!existing||existing===o.method);
  const selected=choices.find(r=>r.key===o.method)?.selection;
  const automatic=o.method==="automatic";
  const fixed=o.method==="target";
  ensure(check==="automatic"?automatic:check==="opposed"?fixed:check==="natural"?selected||fixed:automatic||selected||fixed);
  ensure(fixed===(o.target!==undefined));
  if(s.target!=null)ensure(o.target===s.target,"Keep the recorded Attack %.");
  if(s.missing.unarmed){
    ensure(o.foe&&opponents.some(p=>p.id===o.foe),"Choose a nearby participant.");
    (b.reach??={})[s.key]={actor:o.actor,foe:o.foe,from:actor(b,o.actor).at,to:actor(b,o.foe).at};
  }else ensure(!o.foe);
  const input:CombatSourceResolutionRuling={
    targetParticipantIds:o.foe?[o.foe]:undefined,
    sourceRef:s.ref,sourceKind:s.kind,participantId:o.actor,initiativeCost:o.cost,
    useRequirementsReason:o.usable?o.reason:undefined,effectScaling:{},reason:o.reason,
    mode:automatic?"automatic-no-roll":fixed||check==="natural"?"opposed-roll":selected?.kind==="skill"?"skill-roll":"attribute-roll",
    governing:fixed?{kind:"manual",label:s.name,originalTarget:o.target!}:selected??null
  };
  const receipt=await recordCombatSourceResolutionInTransaction(tx,context,{authority:"god-owner",userId:c.user},input);
  return [{summary:"G.O.D. ruling for "+actor(b,o.actor).name+" · "+s.name,actors:[o.actor],private:true,evidence:{receipt,input}}];
}
