"use server";
import {z} from "zod";
import {sql} from "drizzle-orm";
import {db} from "@/db";
import {requireSession} from "@/lib/server-access";
import {authorize,ensure,one,Refusal} from "@/features/tabletop-session/authority";
import {loadPin,mapsReady,mapUpdate} from "./records";
import {approvedSource,entrances} from "./source";
import {suggestEntry} from "./entry";
import {worldDirectory} from "./adoption";

const request=z.strictObject({campaign:z.int().positive(),world:z.uuid(),map:z.uuid(),revision:z.int().positive(),inUse:z.boolean()});
export async function reviewWorldMap(input:unknown){
  const {user}=await requireSession();
  try{
    const {campaign,world,map,revision,inUse}=request.parse(input);
    return await db.transaction(async tx=>{
      await authorize(tx,{user:user.id,campaign},"owner");
      ensure(await mapsReady(tx),mapUpdate);
      const prior=(await loadPin(tx,campaign,map))?.data;
      if(inUse)ensure(prior?.active&&prior.revision===revision&&prior.world===world);
      const {source,context}=await approvedSource(tx,campaign,{world,map,revision},inUse?prior:undefined);
      const meta=await one<{geography:string|null}>(tx,sql`select snapshot->>'geography_id' geography
        from world_pixel_map_version where map_id=${map} and revision=${revision}`);
      const edges=inUse?prior!.edges:await entrances(tx,world,map);
      const info=await worldDirectory(tx,world,source,meta.geography,context);
      return {ok:true as const,info,local:!!context,suggestion:suggestEntry(source,edges,prior),
        routes:edges.map(e=>({name:e.label,destination:e.destination})),
        width:source.document.width,height:source.document.height};
    },{isolationLevel:"repeatable read",accessMode:"read only"});
  }catch(e){
    return {ok:false as const,message:e instanceof Refusal?e.message:
      "Couldn’t load this saved map. Check the map and its artwork permissions in Worlds, then try again."};
  }
}
