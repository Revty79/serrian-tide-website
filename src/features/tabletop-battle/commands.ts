import "server-only";
import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {ensure,notify,one,roster,type Tx,type Context} from "@/features/tabletop-session/authority";
import {recordTransition} from "@/features/tabletop-session/chronicle";
import {guardPlay} from "@/features/tabletop-multiplayer/state";
import {mapsReady,mapUpdate} from "@/features/tabletop-map/records";
import {prepareTabletopLifecycleMutationInTransaction} from "@/features/lifecycle/tabletop-lifecycle-service";
import * as clock from "@/features/tabletop-operations/initiative-runtime";
import type {Command,Order} from "./model";
import {actor,adjust,boundary,finish,unresolved,type Battle,type Entry} from "./state";
import {initiate,reinforce,placement,site} from "./admission";
import {gripTarget,settleContests,ruleGrip} from "./grapple";
import {settleContact,endWork} from "./contact";
import {interrupt} from "./travel";
import {resolve} from "./resolve";
import {handleRequest} from "./inventory";
import {distanceRequest} from "./range";
import {correct} from "./corrections";
import {approved,configure} from "./automation";
import {answer,permit,windows} from "./response";
import {ruleCondition} from "./conditions";
import {ruleSource} from "./source-ruling";
import {choose} from "./declare";
import {settlePaths} from "./path-service";
import {advance} from "./flow";
import {withBattleRules} from "./authority";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {persistClock} from "./clock";
import {current,persist} from "./records";

async function close(tx:Tx,c:Context,b:Battle){
  ensure(!c.player&&c.session&&b.ended&&!b.reconciled);
  ensure(!b.actors.some(a=>a.disposition!==undefined||a.frozen?.action),"Wait for each outstanding action decision.");
  ensure(!b.engine.pendingActions.some(p=>p.status==="active"),"Resolve the actions that continued after combat.");
  await prepareTabletopLifecycleMutationInTransaction(tx,{entityKind:"encounter",entityId:b.encounter},
    {userId:c.user,roles:["god"]});
  b.engine=clock.closeInitiativeRuntime(b.engine);
  b.reconciled=true;
}

async function conclude(tx:Tx,c:Context,b:Battle){
  ensure(c.session);
  await one(tx,sql`update campaign_session_encounter set status='completed',completed_at=now(),updated_at=now()
    where id=${b.encounter} and campaign_id=${c.campaign} and session_id=${c.session}
    and scene_id=${b.scene} and status='active' and encounter_type='combat' returning id`);
  await recordTransition(tx,c.campaign,c.session,c.user,"Encounter",b.encounter,b.title,"complete");
}

async function act(tx:Tx,c:Context,b:Battle,o:Exclude<Order,{op:"start"|"assist"}>):Promise<Entry[]>{
  if(o.op==="policy"||o.op==="standing"||o.op==="assign"||o.op==="take")return configure(b,c,o);
  if(c.player){
    ensure((o.op==="choose"||o.op==="range"||o.op==="askCost"||o.op==="disposition"||o.op==="respond")&&o.actor===c.player);
    ensure(b.actors.some(a=>a.id===c.player&&a.player===c.user));
  }else if(o.op==="choose"||o.op==="disposition"){
    ensure(!actor(b,o.actor).player,"That decision belongs to the Player.");
  }
  if(o.op==="pause"){
    ensure(o.paused!==b.paused);
    b.paused=o.paused;
    return [{summary:o.paused?"Combat paused":"Combat resumed",actors:[]}];
  }
  ensure(!b.paused,"The G.O.D. paused combat. Pending decisions are saved.");
  const pending=await windows(tx,b,c);
  if(o.op==="permit")return permit(tx,c,b,pending,o);
  if(o.op==="awareness"||o.op==="respond")return answer(tx,c,b,pending,o);
  ensure(!pending.length,"Resolve the pending responses before continuing.");
  if(o.op==="askCost"||o.op==="ruleCost")return handleRequest(tx,c,b,o);
  if(o.op==="range"||o.op==="distance")return distanceRequest(tx,c,b,o);
  ensure(!b.responding||o.op==="choose"||o.op==="reset","Complete the other simultaneous decisions first.");
  if(o.op==="resolve"||o.op==="incoming"||o.op==="ruleHit"||o.op==="ruleEffect"||o.op==="ruleDefense"){
    ensure(!b.conflict&&!b.rulings?.length,"Finish the outstanding ruling first.");
    return resolve(tx,c,b,o);
  }
  if(o.op==="grip")return ruleGrip(b,o.work,o.success,o.reason);
  ensure(!b.rulings?.length,"Resolve the open ruling before continuing.");
  ensure(!unresolved(b).length||o.op==="award","Resolve the completed actions first.");
  ensure(!b.conflict||o.op==="award","Resolve the tied claim first.");
  if(o.op==="reset"){
    ensure(b.sealed.length);
    b.sealed=[];
    return [{summary:"G.O.D. reopened the simultaneous choices. Nothing was spent.",actors:[],evidence:o}];
  }
  ensure(!b.sealed.length||o.op==="choose","Waiting for the rest of the simultaneous choices.");
  ensure(!b.ended||["recover","disposition","step","reconcile","award","stop","release"].includes(o.op),"Combat has ended.");
  switch(o.op){
    case "correct":return correct(tx,c,b,o);
    case "condition":return ruleCondition(tx,c,b,o);
    case "sourceRule":return ruleSource(tx,c,b,o);
    case "choose":return choose(tx,c,b,{actor:o.actor,pick:o.pick});
    case "step":return [...advance(b),...await settlePaths(tx,c,b),...await settleContests(tx,c,b)];
    case "grappling":{
      const a=actor(b,o.actor);
      ensure(await gripTarget(tx,b,{...a,grappling:undefined},"Grappling")===undefined,"A saved Grappling check is available.");
      a.grappling={value:o.value,reason:o.reason};
      return [{summary:"Grappling target recorded for "+a.name,actors:[o.actor],evidence:o,private:true}];
    }
    case "hands":{
      const a=actor(b,o.actor);
      a.hands=o.hands;
      return [{summary:"The G.O.D. reviewed grappling anatomy for "+a.name,actors:[o.actor],evidence:o}];
    }
    case "release":{
      const a=actor(b,o.actor);
      ensure(a.heldBy);
      delete a.heldBy;
      return [{summary:a.name+" was released.",actors:[o.actor],evidence:o}];
    }
    case "stop":return [interrupt(b,o.actor,o.reason)];
    case "award":return [...await settlePaths(tx,c,b,o),...await settleContests(tx,c,b)];
    case "round":
      boundary(b);
      return [{summary:"Began Round "+b.engine.runtime.roundNumber,actors:[],evidence:b.engine.participants}];
    case "join":{
      const a=await reinforce(tx,c,b,o);
      return [{summary:a.name+(o.nextRound?" will join next Round.":" arrived."),actors:[a.id],evidence:o}];
    }
    case "offer":{
      const a=actor(b,o.actor);
      b.offers.push({id:randomUUID(),label:o.label,cost:o.cost,actor:a.id,reason:o.reason});
      return [{summary:a.name+" may choose "+o.label,actors:[a.id],evidence:o,private:true}];
    }
    case "return":placement(await site(tx,c,b.field),b.actors,actor(b,o.actor));return [adjust(b,o)];
    case "disposition":case "leave":{
      const entry=adjust(b,o);
      if(o.op==="leave"||!o.resume){
        const work=b.work.find(w=>w.actor===o.actor&&w.declaration&&!w.settled&&b.engine.pendingActions.some(p=>p.id===w.id&&["ended","abandoned"].includes(p.status)));
        if(work)await endWork(tx,c,b,work,o.op==="disposition",o.op==="leave"?o.reason:"Actor chose to abandon the outstanding action.");
      }
      return [entry];
    }
    case "freeze":case "recover":case "balance":case "reveal":return [adjust(b,o)];
    case "finish":
      finish(b);
      return [{summary:"Combat ended. Review the shared period.",actors:[],evidence:o}];
    case "reconcile":
      await close(tx,c,b);
      return [{summary:"Exploration resumed.",actors:[],evidence:o}];
  }
}

export async function runBattle(tx:Tx,c:Context,command:Command){
  ensure(c.session&&c.scene&&c.sceneStatus==="active"&&c.status==="active","Choose an active Scene.");
  await guardPlay(tx,c.session,{session:c.session,revision:c.playRevision??0});
  ensure(await mapsReady(tx),mapUpdate);
  const saved=await current(tx,c,true);
  let o=command.order;
  ensure(saved?.data.token===command.token,"The encounter changed. Review the table before acting.");
  let before=saved&&o.op!=="start"?structuredClone(saved.data.engine):undefined;
  let b:Battle,events:Entry[];
  if(o.op==="start"){
    ensure(!c.player&&(!saved||saved.data.reconciled));
    b=await initiate(tx,c,o);
    events=[{summary:"Initiative calculated.",actors:[],evidence:{order:o,people:b.actors}}];
  }else{
    ensure(saved&&!saved.data.reconciled&&saved.data.scene===c.scene);
    b=saved.data;
    await one(tx,sql`select 1 from campaign_session_encounter where id=${b.encounter} and session_id=${c.session}
      and scene_id=${c.scene} and campaign_id=${c.campaign} and encounter_type='combat' and status='active' and frozen_at is null for update`);
    const present=await roster(tx,c,c.scene);
    if(o.op==="assist"||o.op==="choose"||o.op==="respond"||o.op==="step"||o.op==="round"||o.op==="return"){
      ensure(b.actors.every(a=>!a.player||a.absent||present.some(m=>m.id===a.id&&m.owner===a.player&&!m.npc)),
        "The roster changed. Ask the G.O.D. to review control.");
    }
    const request=o;
    const result=await withBattleRules(tx,c,b,async()=>{
      const applied=request.op==="assist"?await approved(tx,c,b,saved.revision,request):{order:request,context:c};
      const entries=await act(tx,applied.context,b,applied.order);
      if(applied.order.op==="step"||applied.order.op==="award")entries.push(...await settleContact(tx,c,b,before!));
      if("record" in applied)entries.push(applied.record);
      return {entries,order:applied.order};
    });
    events=result.entries;
    o=result.order;
    if(o.op==="correct"||o.op==="condition"||o.op==="step"||o.op==="award"||o.op==="disposition"||o.op==="leave"||o.op==="choose"||o.op==="respond"||o.op==="resolve"||o.op==="incoming"||o.op==="ruleHit"||o.op==="ruleEffect"||o.op==="ruleDefense")before=await loadInitiativeEngineInTransaction(tx,b.encounter);
    // Other tied clients can commit against the same opportunity. Every
    // other state change invalidates outstanding forms in all windows.
    if(o.op!=="askCost"&&o.op!=="ruleCost"&&o.op!=="range"&&o.op!=="distance"&&(o.op!=="choose"||!b.sealed.length))b.token=randomUUID();
  }
  await persist(tx,c,saved?.revision??0,b,events);
  await withBattleRules(tx,c,b,()=>persistClock(tx,c,b,before));
  if(b.reconciled)await conclude(tx,c,b);
  // Private evidence stays private. A changed token still needs to
  // invalidate every participant's stale controls.
  if(events.length||b.token!==command.token)await notify(tx,c,[],b.token===command.token&&o.op!=="distance"&&o.op!=="ruleCost"&&events.every(e=>e.private));
  if(["policy","take","assign","standing"].includes(o.op))return {message:"Orders updated."};
  return {message:b.sealed.length?"Choice locked. Waiting for the others.":"Encounter updated."};
}
