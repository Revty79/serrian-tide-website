import { z } from "zod";
import { db } from "@/db";
import { requireSession } from "@/lib/server-access";
import { authorize } from "@/features/tabletop-session/authority";
import { illustration } from "@/features/tabletop-session/materials";
const id=z.coerce.number().int().positive();
const query=z.object({campaign:id,session:id,scene:id.optional(),player:id.optional(),id,revision:id}).strict();
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
export async function GET(request:Request) {
  try{
    const {user}=await requireSession();
    const {id,revision,...scope}=query.parse(Object.fromEntries(new URL(request.url).searchParams));
    const bytes=await db.transaction(async tx=>{
      const c=await authorize(tx,{...scope,user:user.id},scope.player?"player":"owner");
      return illustration(tx,c,id,revision);
    },{isolationLevel:"repeatable read",accessMode:"read only"});
    return new Response(new Uint8Array(bytes),{headers:{...headers,"Content-Type":"image/webp"}});
  }catch{return new Response(null,{status:404,headers});}
}
