import "server-only";
import {createHash} from "node:crypto";
import {previewFirearmAttackInTransaction} from "@/features/tabletop-operations/firearm-attack-service";
import {choiceDraft,firearmCommand,type CombatChoice} from "@/features/tabletop-operations/authored-choice";
import {assertActionChoiceAuthority,previewCombatDeclarationInTransaction,type ActionDeclarationActor} from "@/features/tabletop-operations/action-declaration-service";
import {calculateFinalPercentileTarget} from "@/features/tabletop-operations/percentile-resolution";
import {initiativeAffordabilityIssue} from "@/features/tabletop-operations/initiative-affordability";
import {ensure,type Context,type Tx} from "@/features/tabletop-session/authority";
import {index} from "@/features/tabletop-map/model";
import {stepVector} from "@/features/tabletop-map/travel";
import {runtime} from "./clock";
import {site} from "./admission";
import {checkHandling} from "./inventory";
import {handling,prepare} from "./equipment";
import {groups,selectSpell} from "./magic";
import {sources} from "./catalog";
import {recognized,actor,initiative,ordinary,type Actor,type Review,type Measure,type Battle,type Locked} from "./state";
import type {Selection} from "./model";

function convert(feet:number,unit:string){
  switch(unit.trim().toLowerCase()){
    case "ft":case "feet":case "foot":return feet;
    case "m":case "metres":case "meters":return feet*.3048;
    case "yd":case "yards":return feet/3;
    default:ensure(false,"Check the unit for this attack before using it.");
  }
}
export function controller(a:Actor,owner:string):ActionDeclarationActor{
  return a.player?{authority:"player",userId:a.player,characterId:a.id}:{authority:"god-owner",userId:owner};
}

export async function list(tx:Tx,c:Context,b:Battle,id:number){
  const a=actor(b,id);
  ensure(ordinary(b).includes(id)&&!b.paused);
  const context=await runtime(tx,c,b.encounter);
  const who=controller(a,context.ownerUserId);
  await assertActionChoiceAuthority(tx,context,who,id);
  const options=await sources(tx,context,a.id,who.userId);
  if(id>0&&a.capacity.sourceKind!=="creature-npc")options.push(...await handling(tx,context,who,id));
  return {context,who,options};
}

export async function candidate(tx:Tx,c:Context,b:Battle,id:number,selection:Selection){
  const {context,who,options}=await list(tx,c,b,id);
  const source=options.find(s=>s.key===selection.key);
  ensure(source&&!source.unavailable,"That source is unavailable. Review your equipment and current abilities.");
  const a=actor(b,id),target=b.actors.find(p=>p.id===selection.target&&!p.waiting&&!p.absent&&(!a.player||recognized(p,a)));
  ensure(target,"Choose an available target.");
  if(source.missing?.unarmed){
    const ruling=b.reach?.[source.key];
    ensure(ruling?.actor===id&&ruling.foe===target.id&&ruling.from?.x===a.at?.x&&ruling.from?.y===a.at?.y
      &&ruling.to?.x===target.at?.x&&ruling.to?.y===target.at?.y,
      "Ask the G.O.D. to confirm reach and the check under Manage participant.");
  }
  if(source.position)ensure(!a.player&&selection.position,"Confirm melee reach for this older attack.");
  else ensure(!selection.position);
  const attack=!source.preparation&&["weapon","creature-attack","race-natural-attack"].includes(source.kind);
  const captives=b.actors.filter(p=>p.heldBy===a.id&&!p.absent);
  if(source.kind==="weapon"&&attack&&captives.length&&target.heldBy!==a.id){
    const {readTimingLimbsInTransaction}=await import("@/features/tabletop-operations/combat-injury-timing-service");
    const limbs=await readTimingLimbsInTransaction(tx,b.encounter,a.id,true);
    const free=limbs.filter(l=>/\b(?:arms?|hands?)\b/i.test(l.name)&&!l.disabled).length;
    ensure(a.hands,"Ask the G.O.D. to review the hands used to hold the captive.");
    const occupied=captives.length*(a.hands==="two-handed"?2:1);
    const authored=source.handedness?.toLowerCase().replace(/[\s-]+/g,"");
    const required=authored==="twohanded"||authored==="2h"?2:authored==="onehanded"||authored==="1h"?1:selection.hands;
    ensure(required&&free-occupied>=required,"This weapon needs a free hand. Release the hold or use a suitable ability.");
  }
  ensure(!attack||target.id!==a.id,"Choose another target.");
  const choice:CombatChoice={participantId:id,targetIds:[target.id],source,weaponHands:selection.hands};
  const s=b.field&&await site(tx,c,b.field);
  const targeted=source.kind==="spell"||source.kind==="item"&&source.ref.startsWith("item-power:");
  ensure(targeted||!selection.spell);
  if(targeted){
    const spec=await groups(tx,id,who.userId,source.ref);
    const spell=selectSpell(id,spec,selection.spell??[]);
    ensure((spell.targetIds[0]??id)===target.id);
    const visible=s&&a.at&&s.vision(a.at,{id:a.id,owner:a.player??""});
    for(const other of spell.targetIds){
      const p=b.actors.find(v=>v.id===other&&!v.waiting&&!v.absent);
      ensure(p&&(!a.player||recognized(p,a)&&(!s||p.at&&visible?.has(index(p.at,s.area.width)))),"Choose visible spell targets.");
    }
    Object.assign(choice,spell);
  }
  let distance:number|undefined;
  if(s){
    ensure(a.at&&target.at&&(!a.player||s.vision(a.at,{id:a.id,owner:a.player}).has(index(target.at,s.area.width))),"Choose a visible target.");
    const offset=stepVector(a.at,target.at,s.area.width,s.wrap);
    distance=Math.hypot(offset.x,offset.y)*s.field.feet;
  }
  let measure:Measure|undefined;
  if(attack){
    const mode=source.rangeMode==="hybrid"?selection.mode:source.rangeMode;
    ensure(mode==="melee"||mode==="ranged","Choose melee or ranged.");
    const unit=source.distanceUnit??"ft";
    const measured=distance===undefined?selection.distance??null:convert(distance,unit);
    if(mode==="melee"&&source.reach!=null&&measured!=null)ensure(measured<=source.reach,"Out of reach.");
    choice.range={attackMode:mode,unit,distance:measured};
    if(mode==="ranged"){
      ensure(measured!==null,"Enter the distance to this target.");
      if(source.modes?.length){
        const firing=source.modes.find(m=>m.id===selection.firingMode);
        ensure(source.instanceId&&firing,"Select an exact weapon copy and firing mode.");
        ensure(firing.sustained||!selection.duration||selection.duration===1);
        choice.firearm={firingModeId:firing.id,aimInitiative:selection.aim??0,firingDurationInitiative:selection.duration??1};
      }else ensure(!selection.firingMode&&!selection.duration&&!selection.aim);
      measure={key:source.key,actor:id,target:target.id,name:source.name,distance:measured,unit,firingMode:choice.firearm?.firingModeId};
    }
  }
  return {context,who,choice,measure,distance,a,target,source,attack};
}

export function matching(b:Battle,m:Measure){
  return b.distances?.findLast(r=>r.actor===m.actor&&r.target===m.target&&r.key===m.key&&r.unit===m.unit&&r.distance===m.distance&&r.firingMode===m.firingMode);
}

export async function inspectSource(tx:Tx,c:Context,b:Battle,id:number,selection:Selection){
  if(selection.gear){
    const {context,who}=await list(tx,c,b,id);
    const result=await checkHandling(tx,b,context,who,id,selection);
    ensure(result.kind==="ready","Confirm the handling cost before proceeding.");
    return {context,who,review:result.review,handling:result.handling};
  }
  const {context,who,choice,measure,distance,a,target,source,attack}=await candidate(tx,c,b,id,selection);
  if(source.preparation){
    const {review,input}=await prepare(tx,b,context,who,id,source,selection);
    return {context,who,review,preparation:input};
  }
  ensure(!selection.rounds);
  const approval=measure&&a.player?matching(b,measure):undefined;
  if(measure&&a.player){
    ensure(approval?.accepted&&choice.range,"Request distance confirmation from the G.O.D.");
    choice.range.distanceRulingRequestId=approval.id;
    choice.range.beyondLongModifier=approval.modifier;
    choice.range.beyondLongReason=approval.reason;
  }
  const range=measure?measure.distance+" "+measure.unit:undefined;
  if(choice.firearm){
    const shot=firearmCommand(choice);
    const v=await previewFirearmAttackInTransaction(tx,context,who,shot);
    const data={key:source.key,name:source.name+" · "+v.firearm.firingModeName,target:target.id,distance,range,approval:approval?.id,
      cost:v.timing.firingInitiativeCost+v.timing.aimInitiativeCost,
      modifiers:v.modifiers.map(m=>({label:m.label,value:m.kind==="penalty"?-m.magnitude:m.magnitude})),
      resources:[{name:v.firearm.ammunitionName+" ("+v.firearm.roundsLoaded+" loaded)",amount:v.delivery.declaredRounds}],
      effects:[v.range.label,"Aim "+v.timing.aimInitiativeCost+" · Fire "+v.timing.firingInitiativeCost,...v.rulingReasons],targetNumber:v.finalTarget};
    const review:Review={...data,review:createHash("sha256").update(JSON.stringify([b.token,id,data,v.firearm,shot])).digest("hex")};
    return {context,who,shot,review};
  }
  const draft={...choiceDraft(choice),...(source.position?{godNotes:selection.position!}:{})};
  const snap=await previewCombatDeclarationInTransaction(tx,context,who,draft);
  const frozen=snap.authoredSource;
  ensure(frozen&&snap.governing?.status!=="needs-god-ruling","Ask the G.O.D. to resolve the governing check first.");
  const modifiers=[...snap.explicitModifiers];
  const targetNumber=snap.governing?.rollOverTarget;
  const areas=Array.isArray(frozen.authoredData.targetGroups)?frozen.authoredData.targetGroups.flatMap(g=>
    g?.kind==="aoe"&&typeof g.id==="string"?[{id:g.id,label:String(g.label??"Area"),range:[g.rangeLabel,g.shapeLabel].filter(Boolean).join(" · ")||null,area:true,self:false,capacity:null}]:[]):[];
  const casting=frozen.authoredData.casting as {caster?:{practitionerLevel?:string}}|undefined;
  const data={
    ...(source.kind==="spell"?{castingLevel:casting?.caster?.practitionerLevel}:{}),
    ...(source.position?{position:selection.position}:{}),...(areas.length?{areas}:{}),...(choice.spellSelections?{targets:choice.targetIds}:{}),
    approval:approval?.id,range,key:source.key,name:source.name,target:target.id,melee:choice.range?.attackMode==="melee",distance,cost:snap.initiativeCost,modifiers,
    resources:frozen.resourceCosts.map(r=>({name:r.kind==="mana"?(r.resourceKey?r.resourceKey+" mana":"Mana"):r.resourceKey??r.kind,amount:r.amount})),
    effects:attack?[source.missing?.unarmed?"Base damage "+String(frozen.authoredData.damage)+" blunt":"Check for a hit, location, armor and damage"]:frozen.effects.map(({effect})=>{
      switch(effect?.kind){
        case "condition.apply":return "Apply "+effect.name;
        case "modifier.apply":return effect.label;
        case "health.damage":return "Base damage "+effect.amount;
        case "health.heal":return "Base healing "+effect.amount;
        default:return effect?.kind.replace(/[.-]/g," ")??"G.O.D. review";
      }
    }),
    targetNumber:targetNumber==null?null:calculateFinalPercentileTarget(targetNumber,modifiers.map(m=>({
      label:m.label,magnitude:Math.abs(m.value),kind:m.value>=0?"bonus":"penalty"}))),
  };
  const review:Review={...data,review:createHash("sha256").update(JSON.stringify([b.token,a.id,data,frozen.identity,frozen.liveRevision,choice.spellSelections,choice.itemTargetIds])).digest("hex")};
  return {context,who,draft,review};
}

export async function prepareSources(tx:Tx,c:Context,b:Battle,requests:Locked[]){
  const queue=[];
  for(const d of requests){
    const {source,use,target,path}=d.pick;
    if(source!=="authored"){ensure(!use);continue;}
    ensure(use&&target===undefined&&path===undefined);
    const prepared=await inspectSource(tx,c,b,d.actor,use);
    const review=prepared.review;
    ensure(review.review===use.review,"Your action changed. Review it before confirming.");
    const issue=prepared.preparation&&review.cost===0?null:initiativeAffordabilityIssue(review.cost,initiative(b,d.actor).currentInitiative);
    ensure(!issue,issue??"Insufficient Initiative.");
    d.review=review;
    queue.push({id:d.actor,...prepared});
  }
  return queue;
}
