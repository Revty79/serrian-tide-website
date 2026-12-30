"use server";
import {requireSession} from "@/lib/server-access";
import {db} from "@/db";
import {readGodCalledCheckWorkspaceInTransaction} from "@/features/tabletop-operations/called-check-service";
import {authorize,ensure} from "@/features/tabletop-session/authority";
import type {AtTable} from "@/features/tabletop-session/commands";

export async function discoverySkills(scope:AtTable){
  const {user}=await requireSession();
  const {campaign,session,scene}=scope;
  return db.transaction(async tx=>{
    ensure(Number.isSafeInteger(campaign)&&session&&Number.isSafeInteger(session)&&scene&&Number.isSafeInteger(scene));
    const c=await authorize(tx,{campaign,session,scene,user:user.id},"owner");
    ensure(c.status!=="completed"&&(c.sceneStatus==="active"||c.sceneStatus==="planned"));
    return (await readGodCalledCheckWorkspaceInTransaction(tx,session,user.id)).skillPaths
      .filter(p=>p.valid).map(p=>({path:p.rootToEndpointSkillIds.join(":"),label:p.pathLabel}));
  },{accessMode:"read only"});
}
