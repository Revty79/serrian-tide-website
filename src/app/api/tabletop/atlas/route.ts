import {auth} from "@/lib/auth";
import {mapRequest} from "@/features/tabletop-map/read";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0",Vary:"Cookie","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
export async function GET(request:Request){
  try{
    const active=await auth.api.getSession({headers:request.headers});
    if(!active)return new Response(null,{headers,status:401});
    const result=await mapRequest(active.user.id,active.session.id,new URL(request.url).searchParams);
    if(result.kind==="image")return new Response(new Uint8Array(result.bytes),{headers:{...headers,"Content-Type":"image/png"}});
    return Response.json(result,{headers});
  }catch{return new Response(null,{headers,status:404});}
}
