"use client";
export async function artworkApi<T>(actorId:string,url:string,method="GET",body?:unknown):Promise<T>{
 const binary=body instanceof FormData||body instanceof Blob;
 const response=await fetch(url,{method,credentials:"same-origin",cache:"no-store",headers:{"X-World-Actor":actorId,...(body instanceof Blob?{"Content-Type":"application/zip"}:body&&!binary?{"Content-Type":"application/json"}:{})},...(body?{body:binary?body as FormData|Blob:JSON.stringify(body)}:{})})
  .catch(()=>{throw Error("The artwork server could not be reached. Keep the original file, check your connection and try again.");});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data||data.error){
  if(typeof data?.error==="string"&&data.error.trim())throw Error(data.error);
  if(response.status===413)throw Error("The website rejected the upload size. Use an image up to 8 MiB or split the collection into smaller ZIPs up to 64 MiB.");
  if(response.status===401||response.redirected)throw Error("Your session may have expired. Keep the original file, sign in again and retry.");
  if(response.status===403)throw Error("The website refused access to this artwork action. Check that you are signed into the correct account. Official uploads require an administrator.");
  throw Error("The artwork server returned an unreadable response (HTTP "+response.status+"). Keep the original file and retry.");
 }
 if(response.headers.get("X-World-Actor")!==actorId)throw Error("The signed-in account changed. Reload before changing this artwork.");
 return data;
}
