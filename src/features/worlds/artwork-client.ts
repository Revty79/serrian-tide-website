"use client";
export async function artworkApi<T>(actorId:string,url:string,method="GET",body?:unknown):Promise<T>{
 const binary=body instanceof FormData||body instanceof Blob,response=await fetch(url,{method,credentials:"same-origin",cache:"no-store",headers:{"X-World-Actor":actorId,...(body instanceof Blob?{"Content-Type":"application/zip"}:body&&!binary?{"Content-Type":"application/json"}:{})},...(body?{body:binary?body as FormData|Blob:JSON.stringify(body)}:{})});
 const data=await response.json().catch(()=>({error:"The artwork response could not be read. Keep the original file and retry."}));if(!response.ok||data.error)throw Error(data.error??"Artwork could not be loaded.");if(response.headers.get("X-World-Actor")!==actorId)throw Error("The signed-in account changed. Reload before changing this artwork.");return data;
}
