import "server-only";
import {and,eq} from "drizzle-orm";
import type {db} from "@/db";
import {campaignSessionEncounterActionDeclarationEvent as audit} from "@/db/tabletop-operations-schema";
import {parseLockedActionDeclarationSnapshot} from "./action-declaration";

type Tx=Parameters<Parameters<typeof db.transaction>[0]>[0];
export const impactEvent="tabletop-melee-impact";

// Never edit the source, original targets, governing check or historical Roll.
// Only a server-recorded physical contact changes the receiving participant.
export async function atImpact(tx:Tx,declaration:{id:number;lockedSnapshotJson:unknown}){
  const locked=parseLockedActionDeclarationSnapshot(declaration.lockedSnapshotJson);
  const source=locked.authoredSource;
  if(!source||!["weapon","creature-attack","race-natural-attack"].includes(source.kind)||
    locked.weapon?.firingModeId!=null||locked.targetCharacterIds.length!==1)return locked;
  const context=locked.context;
  const records=await tx.select({data:audit.metadata}).from(audit).where(and(
    eq(audit.declarationId,declaration.id),eq(audit.eventKind,impactEvent),eq(audit.encounterId,context.encounterId),
    eq(audit.sceneId,context.sceneId),eq(audit.sessionId,context.sessionId),eq(audit.campaignId,context.campaignId)));
  if(!records.length)return locked;
  const {original,recipient}=records[0].data as Record<string,unknown>;
  if(records.length!==1||original!==locked.targetCharacterIds[0]||typeof recipient!=="number"||
    !Number.isSafeInteger(recipient)||!recipient||recipient===locked.actorCharacterId)
    throw new Error("Check the recorded contact before applying a melee action.");
  const effects=source.effects.map(e=>({...e,targetParticipantIds:e.targetParticipantIds.map(id=>id===original?recipient:id)}));
  return {...locked,targetCharacterIds:[recipient],authoredSource:{...source,effects}};
}
