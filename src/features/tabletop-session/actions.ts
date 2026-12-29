"use server";

import { requireSession } from "@/lib/server-access";
import { ChatError } from "@/features/chat/chat";
import { Refusal } from "./authority";
import { executeCommand } from "./service";
import type { Result } from "./commands";

export async function actAtTable(input:unknown,file?:File):Promise<Result & {error?:boolean}>{
  const {user}=await requireSession();
  try { return await executeCommand(user.id,input,file); }
  catch(error) {
    const safe=error instanceof Refusal || error instanceof ChatError || (error instanceof Error &&
      /^(This Campaign already|This award correction|Choose a positive adjustment|An award would|Every award recipient|New catalog selections|An award recipient)/.test(error.message));
    return {error:true,message:safe?error.message:"That change could not be saved. Refresh the table and check your access and selection."};
  }
}
