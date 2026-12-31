import "server-only";
import {sql} from "drizzle-orm";
import {resolveEffectiveCreatureStatistics,type CreatureStatisticsSource} from "@/features/creatures/creature-size-rules";
import {loadCharacterSkillLineageInputInTransaction} from "@/features/items/character-weapon-governance-service";
import {resolveCharacterSkillLineageSelection} from "@/features/items/character-weapon-governance";
import {readTimingLimbsInTransaction} from "@/features/tabletop-operations/combat-injury-timing-service";
import {grappleCost,grappleResult} from "@/features/tabletop-operations/round-continuity";
import {resolvePercentileCheck} from "@/features/tabletop-operations/percentile-resolution";
import {ensure,one,type Tx,type Context} from "@/features/tabletop-session/authority";
import {index,same} from "@/features/tabletop-map/model";
import {recognized,actor,ready,type Actor,type Battle,type Contest,type Entry,type Locked,type Work} from "./state";
import {site} from "./admission";
import {roll} from "./rolls";
import {interrupt} from "./travel";

export async function gripTarget(tx:Tx,b:Battle,a:Actor,method:Contest["kind"]){
  if(a.id<0){
    if(method!=="Strength")return a.grappling?.value;
    const {snapshot}=await one<{snapshot:CreatureStatisticsSource}>(tx,sql`select creature_snapshot_json snapshot
      from campaign_session_encounter_participant where encounter_id=${b.encounter} and character_id=${a.id}`);
    const strength=resolveEffectiveCreatureStatistics(snapshot).attributeValues.Strength;
    if(strength==null)return;
    return resolveCharacterSkillLineageSelection({context:{characterId:a.id},attributes:{STR:strength},allocations:[],
      skillCatalog:[],skillRelationships:[]},{kind:"attribute",attributeKey:"STR"})?.source.originalTarget;
  }
  const input=await loadCharacterSkillLineageInputInTransaction(tx,a.id);
  if(method==="Strength")return resolveCharacterSkillLineageSelection(input,{kind:"attribute",attributeKey:"STR"})?.source.originalTarget;
  const matches=input.allocations.filter(x=>input.skillCatalog.some(s=>s.id===x.skillId&&s.name.trim().toLowerCase()==="grappling"));
  if(matches.length!==1)return a.grappling?.value;
  return resolveCharacterSkillLineageSelection(input,{kind:"skill",allocationId:matches[0].id})?.source.originalTarget;
}

export async function prepareContests(tx:Tx,c:Context,b:Battle,group:Locked[]){
  for(const d of group){
    const method=d.pick.source;
    if(method!=="Grapple"&&method!=="Strength"&&method!=="Grappling")continue;
    const a=actor(b,d.actor);
    const initiating=method==="Grapple";
    const target=initiating?d.pick.target:a.heldBy;
    ensure(!d.pick.path&&target&&target!==a.id&&(initiating||d.pick.target===undefined));
    const other=b.actors.find(x=>x.id===target);
    ensure(other&&!other.absent&&!other.waiting,"Choose a current target.");
    if(initiating){
      ensure(!a.heldBy&&(!a.player||recognized(other,a)));
      if(b.field){
        const s=await site(tx,c,b.field);
        ensure(s&&a.at&&other.at&&(!a.player||s.vision(a.at,{id:a.id,owner:a.player}).has(index(other.at,s.area.width))),"Choose a visible target.");
      }
    }else ensure(ready(other)||other.frozen&&!other.unable,"Ask the G.O.D. to review the hold.");
    const unopposed=!initiating&&!!other.frozen;
    const cost=unopposed?1:grappleCost(a.hands??"",await readTimingLimbsInTransaction(tx,b.encounter,a.id));
    const contest:Contest={kind:method,target,cost,cell:other.at};
    if(unopposed)contest.unopposed=true;
    else if(!initiating){
      contest.attempt=await gripTarget(tx,b,a,method);
      contest.resistance=await gripTarget(tx,b,other,method);
      ensure(contest.attempt!==undefined&&contest.resistance!==undefined,"A matching check is missing. Ask the G.O.D. to review both participants. Nothing was spent.");
    }
    ensure(!d.contest||d.contest.cost===cost,"The cost changed. Reopen the simultaneous choices.");
    d.contest=contest;
  }
}
function apply(b:Battle,w:Work,won:boolean,reason?:string){
  const test=w.contest;
  ensure(test&&!w.settled);
  const a=actor(b,w.actor),other=actor(b,test.target);
  const entries:Entry[]=[];
  if(test.kind==="Grapple"){
    if(won){
      ensure(!other.heldBy&&!a.absent&&!other.absent,"Resolve the other hold or departure first.");
      if(b.engine.pendingActions.some(p=>p.actorCharacterId===other.id&&p.actionKind==="tactical-move"&&p.status==="active"))
        entries.push(interrupt(b,other.id,"Grappled"));
      other.heldBy=a.id;
    }
  }else if(won&&a.heldBy===other.id)delete a.heldBy;
  w.settled=true;
  entries.push({summary:a.name+(test.kind==="Grapple"?won?" established a hold.":" did not establish a hold.":won?" escaped.":" remains held."),
    actors:[a.id],evidence:{contest:test,won,reason}});
  return entries;
}
export function ruleGrip(b:Battle,work:number,success:boolean,reason:string){
  const current=b.work.find(w=>w.id===work);
  ensure(current&&b.rulings?.some(r=>r.work===work));
  b.rulings=b.rulings?.filter(r=>r.work!==work);
  return apply(b,current,success,reason);
}
export async function settleContests(tx:Tx,c:Context,b:Battle){
  const logs:Entry[]=[];
  if(b.conflict)return logs;
  for(const w of b.work){
    const test=w.contest;
    if(!test||w.settled||b.rulings?.some(x=>x.work===w.id)||!b.engine.pendingActions.some(p=>p.id===w.id&&p.status==="completed"))continue;
    const a=actor(b,w.actor),other=actor(b,test.target);
    const review=(reason:string)=>{
      (b.rulings??=[]).push({work:w.id,reason});
      logs.push({summary:a.name+" needs a ruling on "+w.label+".",actors:[a.id],evidence:{reason,test}});
    };
    if(test.kind==="Grapple"){
      // No source here defines reach, usable anatomy or a universal contest
      // for initiating a hold. Never infer a successful grapple from timing.
      review(test.cell&&(!other.at||!same(test.cell,other.at))?"The target moved. Check the original square and contact.":
        "The cost has been paid. Confirm legal contact and resolve the hold at the table.");
      continue;
    }
    if(test.unopposed){
      logs.push(...apply(b,w,true,"The holder was paralyzed when escape was declared."));
      continue;
    }
    if(test.attempt===undefined||test.resistance===undefined||!ready(other)){
      review("A matching "+test.kind+" check is missing or the grappler is unavailable. Resolve this escape at the table.");
      continue;
    }
    const checks=[];
    for(const [id,target] of [[a.id,test.attempt],[other.id,test.resistance]]){
      const record=await roll(tx,c,b,id,"Opposed "+test.kind,target);
      const result=resolvePercentileCheck({originalTarget:target,resultTotal:record.resultTotal});
      checks.push(result);
      logs.push({personal:true,actors:[id],summary:actor(b,id).name+" rolled "+result.resultTotal+" for "+test.kind+".",evidence:{record,result}});
    }
    const result=grappleResult(checks[0],checks[1]);
    if(result==="ruling")review("Resolve the exceptional percentile result.");
    else logs.push(...apply(b,w,result==="won"));
  }
  return logs;
}
