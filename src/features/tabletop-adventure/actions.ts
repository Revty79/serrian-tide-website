"use server";

import {requireSession} from "@/lib/server-access";
import {Refusal} from "@/features/tabletop-session/authority";
import {adventureCommand} from "./service";

export async function adventureAction(input:unknown){
  const {user}=await requireSession();
  try{return await adventureCommand(user.id,input)}
  catch(error){
    return {kind:"error" as const,message:error instanceof Refusal?error.message:
      "Could not complete the change. Review your permissions, the latest version and the selected resources."};
  }
}
