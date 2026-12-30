import "server-only";
import {createHash} from "node:crypto";
import {sql} from "drizzle-orm";
import {ensure,one,type Context,type Tx} from "@/features/tabletop-session/authority";
import {readActiveEffectsInTransaction,applyConditionInTransaction,resolveConditionInTransaction} from "@/features/active-state/active-effects-service";
import {lockActiveHealthInTransaction,readActiveHealthInTransaction,persistActiveHealthStateInTransaction} from "@/features/active-state/active-health-service";
import {readActiveManaInTransaction,restoreActiveManaInTransaction,spendActiveManaInTransaction} from "@/features/active-state/active-mana-service";
import {reconcileCombatRecoveryInTransaction} from "@/features/tabletop-operations/combat-spell-recovery-service";
import {reconcileFormLifecycleInTransaction} from "@/features/forms/form-runtime-service";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {actor,type Battle,type Entry} from "./state";
import {syncConditions} from "./conditions";
import {runtime} from "./clock";
import type {Order} from "./model";

export async function inspectRecords(tx:Tx,c:Context,b:Battle,id:number){
  ensure(!c.player&&id>0&&!b.sealed.length&&!b.responding,"Finish simultaneous choices before editing a saved Character.");
  const a=actor(b,id);
  ensure(!a.absent&&!a.waiting&&!a.frozen&&a.disposition===undefined&&a.unable!=="dead"&&a.unable!=="defeated",
    "Only present participants may be adjusted. Resolve paralysis or outstanding decisions first.");
  const {kind}=await one<{kind:string}>(tx,sql`select coalesce(c.npc_kind,'race') as kind from campaign_character c
    join campaign_session_encounter_participant p on p.character_id=c.id
    where c.id=${id} and c.campaign_id=${c.campaign} and c.archived_at is null and p.encounter_id=${b.encounter}
      and (c.is_npc or c.player_user_id=${a.player??null}) for update of c,p`);
  const health=await readActiveHealthInTransaction(tx,id,kind);
  const mana=await readActiveManaInTransaction(tx,id);
  const effects=await readActiveEffectsInTransaction(tx,id);
  const data={damage:[{key:"",name:"Total",damage:health.view.totalDamage,maximumHp:health.anatomy.totalMaximumHp},
      ...health.view.tracks.filter(t=>!t.orphaned).map(({key,name,damage,maximumHp})=>({key,name,damage,maximumHp}))],
    mana:mana.pools.map(({system,maximumMana,manaSpent,currentMana})=>({system,maximumMana,manaSpent,currentMana})),
    conditions:effects.conditions.map(({id,name,source,description})=>({id,name,from:source.name,description}))};
  const review=createHash("sha256").update(JSON.stringify([b.token,id,data])).digest("hex");
  return {kind,review,data};
}

export async function correct(tx:Tx,c:Context,b:Battle,o:Extract<Order,{op:"correct"}>):Promise<Entry[]>{
  const id=o.actor,a=actor(b,id);
  const before=await inspectRecords(tx,c,b,id);
  ensure(before.review===o.review,"Records changed. Check the current amounts.");
  const update=o.correction;
  let change:string;
  switch(update.kind){
    case "mana":{
      const pool=before.data.mana.find(m=>m.system===update.system);
      ensure(pool&&pool.manaSpent!==update.spent,"Choose a different amount of spent Mana.");
      const delta=update.spent-pool.manaSpent;
      ensure(delta<=pool.currentMana,"The Character does not have that much Mana.");
      const apply=delta>0?spendActiveManaInTransaction:restoreActiveManaInTransaction;
      const result=await apply(tx,{characterId:id,system:pool.system,amount:Math.abs(delta)});
      change=pool.system+" Mana spent "+pool.manaSpent+" → "+result.manaSpent;
      break;
    }
    case "damage":{
      const item=before.data.damage.find(t=>t.key===update.key);
      ensure(item&&item.damage!==update.value&&(!!item.key||!update.includeTotal),"Choose a track and a different amount.");
      const {anatomy,state}=await lockActiveHealthInTransaction(tx,id,before.kind);
      const delta=update.value-item.damage;
      const total=state.totalDamage+(!item.key||update.includeTotal?delta:0);
      ensure(total>=0,"This would make total damage negative. Check the total separately.");
      // A correction is not an attack. Crossing a mechanical threshold
      // needs a real incoming outcome with the corresponding evidence.
      if(delta>0)ensure(item.maximumHp!==null&&update.value<item.maximumHp&&
        (total===state.totalDamage||anatomy.totalMaximumHp!==null&&total<anatomy.totalMaximumHp),
        "Use the incoming damage ruling for a new injury or exhausted HP track.");
      if(item.key){
        const pool=anatomy.pools.find(p=>p.key===item.key);
        ensure(pool);
        const track=state.pools.find(p=>p.poolKey===item.key);
        if(track)track.damage=update.value;
        else state.pools.push({poolKey:item.key,poolNameSnapshot:item.name,damage:update.value});
      }
      state.totalDamage=total;
      await persistActiveHealthStateInTransaction(tx,anatomy,state);
      change=item.name+" damage "+item.damage+" → "+update.value+(update.includeTotal?" · Total "+total:"");
      break;
    }
    case "condition":{
      const result=await applyConditionInTransaction(tx,{characterId:id,
        effect:{kind:"condition.apply",name:update.name,description:update.description,duration:{kind:"until-removed"}},
        source:{kind:"god",id:c.user,name:"G.O.D. combat adjustment"}});
      change="Added "+result.name;
      break;
    }
    case "remove":{
      const prior=before.data.conditions.find(p=>p.id===update.id);
      ensure(prior,"Choose a current condition on this Character.");
      await resolveConditionInTransaction(tx,id,prior.id,o.reason);
      change="Removed "+prior.name;
      break;
    }
  }
  await reconcileFormLifecycleInTransaction(tx,{characterIds:[id],cause:"G.O.D. combat adjustment"});
  await reconcileCombatRecoveryInTransaction(tx,await runtime(tx,c,b.encounter),id);
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  await syncConditions(tx,b);
  const after=await inspectRecords(tx,c,b,id);
  return [{summary:a.name+" · "+change,actors:[id],private:true,
    evidence:{order:o,before:before.data,after:after.data,by:c.user}}];
}
