import "server-only";
import {randomUUID} from "node:crypto";
import {campaignCreatureNpcProfile} from "@/db/realm-schema";
import {and,eq} from "drizzle-orm";
import {campaignSessionEncounterParticipant as member,campaignSessionEncounterRewardDecision as decision} from "@/db/tabletop-operations-schema";
import {ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {interactions} from "@/features/tabletop-interaction/records";
import {combatObject} from "@/features/tabletop-operations/combat-condition-state";
import {awardCombatExperienceInTransaction,type CombatExperienceDecisionInput} from "@/features/tabletop-operations/combat-xp-service";
import {creatureExperienceEvidence,creatureDefeatFameEvidence,npcRewardEvidence} from "@/features/tabletop-operations/combat-xp";
import {lockEncounterCloseoutContextInTransaction,readEncounterCloseoutInTransaction,finalizeEncounterCloseoutInTransaction} from "@/features/tabletop-operations/encounter-closeout-service";
import type {Order} from "./model";
import {actor,type Battle,type Entry} from "./state";

async function context(tx:Tx,c:Context,b:Battle){
  ensure(!c.player&&b.ended&&!b.sealed.length&&!b.responding);
  const result=await lockEncounterCloseoutContextInTransaction(tx,b.encounter,c.user);
  ensure(result.sceneId===c.scene&&result.campaignId===c.campaign&&result.sessionId===c.session&&result.encounterStatus==="active");
  return result;
}

export async function conclude(tx:Tx,c:Context,b:Battle){
  const ctx=await context(tx,c,b);
  const report=await readEncounterCloseoutInTransaction(tx,ctx);
  ensure(report.canFinalize,report.blockers[0]?.message??"Check outstanding work before returning to exploration.");
  await finalizeEncounterCloseoutInTransaction(tx,ctx,{awards:[]});
}

export async function endReview(tx:Tx,c:Context,b:Battle){
  const report=await readEncounterCloseoutInTransaction(tx,await context(tx,c,b));
  const members=await tx.select({id:member.characterId,local:member.localStateJson,snapshot:member.creatureSnapshotJson,persistent:campaignCreatureNpcProfile.currentSnapshotJson})
    .from(member).leftJoin(campaignCreatureNpcProfile,eq(campaignCreatureNpcProfile.characterId,member.characterId)).where(and(eq(member.encounterId,b.encounter),eq(member.campaignId,c.campaign)));
  const awarded=(await tx.select({key:decision.sourceKey}).from(decision).where(eq(decision.encounterId,b.encounter))).map(d=>d.key);
  const creatures=members.flatMap(({id,local,snapshot})=>{
    if(id>=0)return [];
    const source=creatureExperienceEvidence(local);
    if(!source)return [];
    const value=source.defeatValueXp??combatObject(combatObject(snapshot).core).killXp;
    const credit=combatObject(source.credit).characterId;
    return [{id,name:actor(b,id).name,value:typeof value==="number"?value:undefined,credit:typeof credit==="number"?credit:undefined}];
  });
  const npcs=members.filter(m=>m.id>0&&!actor(b,m.id).player&&npcRewardEvidence(m.local))
    .map(({id})=>({id,name:actor(b,id).name}));
  const fame=members.filter(m=>actor(b,m.id).capacity.sourceKind==="creature-npc"&&creatureDefeatFameEvidence(m.local))
    .map(({id,local,snapshot,persistent})=>{
      const source=creatureDefeatFameEvidence(local)!;
      const cr=source.challengeRating??combatObject(combatObject(snapshot??(persistent?JSON.parse(persistent):{})).core).challengeRating;
      return {id,name:actor(b,id).name,value:typeof cr==="number"&&cr>=0?cr:undefined};
    });
  const recipients=report.recipients.map(({characterId,name})=>({id:characterId,name,player:!!actor(b,characterId).player}));
  const loot=(await interactions(tx,c)).data.targets.filter(t=>t.lots.length>0).map(t=>({
    id:t.id,name:t.name,visibility:t.visibility,take:t.take,locked:t.locked,
    contents:t.lots.map(l=>l.quantity+" × "+l.label)
  }));
  return {creatures,npcs,fame,loot,awarded,recipients,rewards:report.rewards,
    blockers:report.blockers.filter(x=>x.code!=="initiative-active").map(x=>x.message),warnings:report.warnings,
    effects:report.durations.sceneEffectsContinuing};
}

export async function grant(tx:Tx,c:Context,b:Battle,o:Extract<Order,{op:"grant"}>):Promise<Entry[]>{
  ensure(!b.actors.some(a=>a.disposition!==undefined||a.frozen?.action));
  const report=await endReview(tx,c,b);
  ensure(!report.blockers.length,"Resolve outstanding actions before awarding rewards.");
  const r=o.reward;
  const source=r.kind==="encounter"?r.kind:r.kind+":"+r.defeatedParticipantId;
  ensure(!report.awarded.includes(source),"This reward was already recorded.");
  const ids=r.kind==="creature-kill-fame"?[r.killerCharacterId]:r.recipientCharacterIds;
  ensure(ids.length===new Set(ids).size&&ids.every(id=>report.recipients.some(a=>a.id===id)),"Choose eligible recipients once each.");
  const common={note:o.reason,requestKey:randomUUID()};
  let input:CombatExperienceDecisionInput;
  switch(r.kind){
    case "encounter":input={...common,...r};break;
    case "npc":
      ensure(report.npcs.some(a=>a.id===r.defeatedParticipantId)&&(r.amountPerCharacter>0||r.famePerCharacter>0));
      input={...common,...r,reason:o.reason};
      break;
    case "creature-kill-fame":
      ensure(report.fame.some(a=>a.id===r.defeatedParticipantId)&&actor(b,r.killerCharacterId).player);
      input={...common,...r,recipientCharacterIds:ids,reason:o.reason};
      break;
    case "creature":{
      const {value,credit,...spec}=r;
      const creature=report.creatures.find(a=>a.id===r.defeatedParticipantId);
      ensure(creature&&(value??creature.value??0)>0,"Choose an eligible Creature and check the XP value.");
      input={...common,...spec,killerRuling:credit?{characterId:credit,reason:o.reason}:undefined,
        valueRuling:value!==undefined?{value,reason:o.reason}:undefined};
    }
  }
  const result=await awardCombatExperienceInTransaction(tx,b.encounter,{authority:"god-owner",userId:c.user},input);
  ensure(!result.reused);
  return [{summary:"Rewards recorded for "+ids.map(id=>actor(b,id).name).join(", "),actors:ids,evidence:{input,result},private:true},
    ...ids.map(id=>{
      const xp=result.awards.find(x=>x.characterId===id)?.amount??0;
      const fame=result.fameAwards.find(x=>x.characterId===id)?.amount??0;
      return {summary:actor(b,id).name+" · "+xp+" XP · "+fame+" Fame",actors:[id],evidence:{receipt:result.decisionId,xp,fame}};
    })];
}
