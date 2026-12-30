import "server-only";
import {createActionDeclarationDraftInTransaction,lockActionDeclarationInTransaction,commitActionDeclarationInTransaction} from "@/features/tabletop-operations/action-declaration-service";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {readOpenDeclarationCheckpoint,finishDeclarationCheckpointChoiceInTransaction} from "@/features/tabletop-operations/declaration-checkpoint-service";
import {ensure,type Tx,type Context} from "@/features/tabletop-session/authority";
import {actor,ordinary,type Battle,type Entry,type Locked} from "./state";
import {seal} from "./flow";
import {prepareSources} from "./source";
import {prepareContests} from "./grapple";
import {planRoutes} from "./path-service";
import {pendingId,persistClock,runtime} from "./clock";

export async function choose(tx:Tx,c:Context,b:Battle,d:Locked):Promise<Entry[]>{
  const remaining=ordinary(b);
  if(!remaining.includes(d.actor)){
    ensure(d.pick.source==="pass"&&!d.pick.use);
    return seal(b,d);
  }
  const group=[...b.sealed,d];
  const pending=remaining.length>1;
  const check=pending?[d]:group;
  await planRoutes(tx,c,b,check);
  await prepareContests(tx,c,b,check);
  // Every actor in a sealed group is rechecked against the original point
  // and their own live membership. Preparing the draft spends nothing.
  const queue=await prepareSources(tx,c,{...b,sealed:[]},check);
  if(pending){
    if(d.review){b.sealed.push(d);return [];}
    return seal(b,d);
  }
  const local=group.filter(s=>!s.review);
  const result:Entry[]=[...b.responding?.events??[]];
  b.sealed=[];
  const drafts=[];
  for(const q of queue){
    const key=await createActionDeclarationDraftInTransaction(tx,q.context,q.who,q.draft);
    await lockActionDeclarationInTransaction(tx,q.context,q.who,key);
    drafts.push({...q,key});
  }
  for(const {key,context,who,id,review} of drafts){
    const action=await commitActionDeclarationInTransaction(tx,context,who,key,
      {method:"random",visibility:who.authority==="player"?"private":"god-only"});
    b.work.push({id:action,actor:id,label:review.name,source:"authored",review,declaration:key,cell:review.melee?actor(b,review.target).at:undefined});
    result.push({summary:actor(b,id).name+" began "+review.name,actors:[id],evidence:{review,action,key}});
  }
  if(queue.length)b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  const before=b.engine;
  const ids=[];
  for(const pick of local)if(!["pass","hold"].includes(pick.pick.source))ids.push(await pendingId(tx));
  for(const entry of local)result.push(...seal(b,entry,ids));
  // A response at a tied opportunity may already have opened the same
  // checkpoint. Hold, Pass and movement must finish it too, even if no
  // remaining player chose an authored source.
  const checkpoint=await readOpenDeclarationCheckpoint(tx,b.encounter);
  if(queue.length||checkpoint){
    const context=queue[0]?.context??await runtime(tx,c,b.encounter);
    if(local.length){
      ensure(checkpoint);
      await persistClock(tx,c,b,before);
      for(const request of local){
        const source=request.pick.source;
        await finishDeclarationCheckpointChoiceInTransaction(tx,checkpoint.id,{participantId:request.actor,
          kind:source==="hold"?"hold":source==="pass"?"pass":"action",declarationId:null,reactionId:null},context);
      }
    }
    ensure(!await readOpenDeclarationCheckpoint(tx,b.encounter),"Finish the simultaneous decisions first.");
    b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  }
  delete b.responding;
  return result;
}
