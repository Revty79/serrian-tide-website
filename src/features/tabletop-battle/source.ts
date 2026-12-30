import "server-only";
import {createHash} from "node:crypto";
import {choiceDraft,type CombatChoice} from "@/features/tabletop-operations/authored-choice";
import {assertActionChoiceAuthority,previewCombatDeclarationInTransaction,type ActionDeclarationActor} from "@/features/tabletop-operations/action-declaration-service";
import {calculateFinalPercentileTarget} from "@/features/tabletop-operations/percentile-resolution";
import {initiativeAffordabilityIssue} from "@/features/tabletop-operations/initiative-affordability";
import {ensure,type Context,type Tx} from "@/features/tabletop-session/authority";
import {index} from "@/features/tabletop-map/model";
import {stepVector} from "@/features/tabletop-map/travel";
import {runtime} from "./clock";
import {site} from "./admission";
import {sources} from "./catalog";
import {actor,initiative,ordinary,type Actor,type Review,type Battle,type Locked} from "./state";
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
  return {context,who,options:await sources(tx,context,a.id,who.userId)};
}

export async function inspectSource(tx:Tx,c:Context,b:Battle,id:number,selection:Selection){
  const {context,who,options}=await list(tx,c,b,id);
  const source=options.find(s=>s.key===selection.key);
  ensure(source&&!source.unavailable,"That source is unavailable. Review your equipment and current abilities.");
  const a=actor(b,id),target=b.actors.find(p=>p.id===selection.target&&!p.waiting&&!p.absent&&(!a.player||!p.hidden));
  ensure(target,"Choose an available target.");
  const attack=["weapon","creature-attack","race-natural-attack"].includes(source.kind);
  ensure(!attack||target.id!==a.id,"Choose another target.");
  const choice:CombatChoice={participantId:id,targetIds:[target.id],source,weaponHands:selection.hands};
  const s=b.field&&await site(tx,c,b.field);
  let distance:number|undefined;
  if(s){
    ensure(a.at&&target.at&&(!a.player||s.area.visible(a.at).has(index(target.at,s.area.width))),"Choose a visible target.");
    const offset=stepVector(a.at,target.at,s.area.width,s.wrap);
    distance=Math.hypot(offset.x,offset.y)*s.field.feet;
  }
  if(attack){
    const mode=source.rangeMode==="hybrid"?selection.mode:source.rangeMode??"melee";
    ensure(mode==="melee"||mode==="ranged","Choose melee or ranged.");
    const unit=source.distanceUnit??"ft";
    const measured=distance===undefined?null:convert(distance,unit);
    if(mode==="melee"&&source.reach!=null&&measured!=null)ensure(measured<=source.reach,"Out of reach.");
    choice.range={attackMode:mode,unit,distance:measured};
  }
  const draft=choiceDraft(choice);
  const snap=await previewCombatDeclarationInTransaction(tx,context,who,draft);
  const frozen=snap.authoredSource;
  ensure(frozen&&snap.governing?.status!=="needs-god-ruling","Ask the G.O.D. to resolve the governing check first.");
  const modifiers=[...snap.explicitModifiers];
  const targetNumber=snap.governing?.rollOverTarget;
  const data={
    key:source.key,name:source.name,target:target.id,melee:choice.range?.attackMode==="melee",distance,cost:snap.initiativeCost,modifiers,
    resources:frozen.resourceCosts.map(r=>({name:r.resourceKey??r.kind,amount:r.amount})),
    effects:attack?["Check for a hit, location, armor and damage"]:frozen.effects.map(e=>e.effect?.kind??"G.O.D. review"),
    targetNumber:targetNumber==null?null:calculateFinalPercentileTarget(targetNumber,modifiers.map(m=>({
      label:m.label,magnitude:Math.abs(m.value),kind:m.value>=0?"bonus":"penalty"}))),
  };
  const review:Review={...data,review:createHash("sha256").update(JSON.stringify([b.token,a.id,data,frozen.identity,frozen.liveRevision])).digest("hex")};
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
    const issue=initiativeAffordabilityIssue(review.cost,initiative(b,d.actor).currentInitiative);
    ensure(!issue,issue??"Insufficient Initiative.");
    d.review=review;
    queue.push({id:d.actor,...prepared});
  }
  return queue;
}
