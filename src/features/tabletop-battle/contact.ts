import "server-only";
import {sql} from "drizzle-orm";
import {campaignSessionEncounterResponderOpportunity} from "@/db/tabletop-operations-schema";
import {ensure,one,rows,type Tx,type Context} from "@/features/tabletop-session/authority";
import {canHoldingParticipantIntervene,canParticipantReactToAction,hasUnfinishedInitiativeAction,type InitiativeEngineState} from "@/features/tabletop-operations/initiative-runtime";
import {loadInitiativeEngineInTransaction} from "@/features/tabletop-operations/runtime-integration-service";
import {abandonActionDeclarationInTransaction,cancelActionDeclarationInTransaction,recordActionDeclarationAuditEventInTransaction,
  resolveActionDeclarationInTransaction} from "@/features/tabletop-operations/action-declaration-service";
import {cancelDeclaredResponseInTransaction} from "@/features/tabletop-operations/defense-intervention-service";
import type {ActionDeclarationStatus} from "@/features/tabletop-operations/action-declaration";
import {cancelFirearmAttackInTransaction} from "@/features/tabletop-operations/firearm-attack-service";
import {impactEvent} from "@/features/tabletop-operations/physical-impact";
import {occupies} from "./admission";
import {runtime,persistClock} from "./clock";
import {actor,initiative,ready,unresolved,type Battle,type Entry,type Work} from "./state";

async function retireResponses(tx:Tx,ctx:Awaited<ReturnType<typeof runtime>>,w:Work,reason:string){
  const open=await rows<{id:number}>(tx,sql`select id from campaign_session_encounter_reaction
    where encounter_id=${ctx.encounterId} and pending_action_id=${w.id} and status='declared' for update`);
  for(const r of open)await cancelDeclaredResponseInTransaction(tx,ctx,{authority:"god-owner",userId:ctx.ownerUserId},r.id,reason);
}

// The Player's disposition was authorized by recovery or the end of combat.
// Reconcile the linked declaration too. The ledger keeps begun costs and rolls.
export async function endWork(tx:Tx,c:Context,b:Battle,w:Work,abandon:boolean,reason:string){
  ensure(w.declaration);
  const ctx=await runtime(tx,c,b.encounter);
  await retireResponses(tx,ctx,w,reason);
  const transition=abandon?abandonActionDeclarationInTransaction:cancelActionDeclarationInTransaction;
  if(w.shot)await cancelFirearmAttackInTransaction(tx,ctx,ctx.ownerUserId,w.shot,reason);
  else await transition(tx,ctx,{authority:"god-owner",userId:ctx.ownerUserId},w.declaration,reason);
  w.settled=true;
}

export async function settleContact(tx:Tx,c:Context,b:Battle,prior:InitiativeEngineState):Promise<Entry[]>{
  if(b.conflict)return [];
  const due=unresolved(b).filter(w=>w.suspended&&w.cell&&w.contact===undefined);
  if(!due.length)return [];
  ensure(!c.player);
  await persistClock(tx,c,b,prior);
  const ctx=await runtime(tx,c,b.encounter);
  const god={authority:"god-owner" as const,userId:c.user};
  const logs:Entry[]=[];
  for(const w of due){
    const cell=w.cell;
    const span=b.engine.pendingActions.find(p=>p.id===w.id);
    ensure(cell&&w.declaration&&w.review&&span?.status==="completed");
    const occupants=b.actors.filter(a=>a.id!==w.actor&&!a.waiting&&occupies(a,cell.x,cell.y));
    ensure(occupants.length<=1,"Review the overlapping participants at the point of contact.");
    const recipient=occupants[0];
    w.contact=recipient?.id??null;
    const original=w.review.target;
    if(w.contact===original)continue;
    const reason="The resumed swing reached the committed square after its target moved.";
    await retireResponses(tx,ctx,w,reason);
    await tx.execute(sql`update campaign_session_encounter_responder_opportunity set status='ineligible',ruling_reason=${reason},
      reconciled_by_user_id=${c.user},reconciled_at=now(),updated_at=now()
      where encounter_id=${b.encounter} and declaration_id=${w.declaration} and status='pending' and reaction_id is null`);
    const {status}=await one<{status:ActionDeclarationStatus}>(tx,sql`select status from campaign_session_encounter_action_declaration
      where id=${w.declaration} and encounter_id=${b.encounter} and pending_action_id=${w.id} for update`);
    const evidence={cell,original,recipient:w.contact,action:w.id};
    await recordActionDeclarationAuditEventInTransaction(tx,ctx,w.declaration,status,impactEvent,c.user,reason,evidence);
    if(!recipient){
      await resolveActionDeclarationInTransaction(tx,ctx,god,w.declaration,reason+" No participant was there.");
      w.settled=true;
      logs.push({summary:actor(b,w.actor).name+" missed the empty square.",actors:[w.actor],evidence});
      continue;
    }
    const p=initiative(b,recipient.id);
    // Crossing is inclusive. Someone busy during this Step cannot react
    // retroactively, even if their work finished at the very same point.
    const opportunity=ready(recipient)&&!hasUnfinishedInitiativeAction([...prior.pendingActions,...b.engine.pendingActions],recipient.id)
      &&["active","holding"].includes(p.participationStatus)&&p.currentInitiative>0&&p.currentInitiative>=b.engine.runtime.timelineInitiative
      &&(canParticipantReactToAction(span,p.currentInitiative)||canHoldingParticipantIntervene(b.engine.runtime,p));
    if(opportunity){
      const {seq}=await one<{seq:number}>(tx,sql`select coalesce(max(window_sequence),0)+1 as seq
        from campaign_session_encounter_responder_opportunity where declaration_id=${w.declaration}`);
      await tx.insert(campaignSessionEncounterResponderOpportunity).values({declarationId:w.declaration,pendingActionId:w.id,
        encounterId:b.encounter,sceneId:b.scene,sessionId:ctx.sessionId,campaignId:c.campaign,responderCharacterId:p.characterId,
        source:"initiative",windowSequence:seq,reachedAtInitiative:p.currentInitiative,reason,requiresGodConfirmation:true});
    }
    logs.push({summary:recipient.name+" occupied the square of the resumed swing.",actors:[w.actor,recipient.id],
      private:true,evidence:{...evidence,opportunity}});
  }
  b.engine=await loadInitiativeEngineInTransaction(tx,b.encounter);
  return logs;
}
