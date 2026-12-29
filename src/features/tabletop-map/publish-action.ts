"use server";
import {z} from "zod";
import {requireSession} from "@/lib/server-access";
import {Refusal} from "@/features/tabletop-session/authority";
import {publishAtlas} from "./publication";

export async function publishSavedMap(world:string,map:string,revision:number){
  const {user}=await requireSession();
  try{return await publishAtlas(user.id,z.uuid().parse(world),z.uuid().parse(map),z.int().positive().parse(revision));}
  catch(error){return error instanceof Refusal?error.message:"Unable to publish this revision. Check the current map and your Campaign access.";}
}
