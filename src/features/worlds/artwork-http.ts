import "server-only";
import { WorldError } from "./world-errors";
let uploading=false;
/** One bounded import body/decoder per application process; do not queue large
 * in-memory packages. The browser retains the original for an explicit retry. */
export async function withArtworkUploadSlot<T>(run:()=>Promise<T>){if(uploading)throw new WorldError("Another artwork import is being prepared. Keep your original file and retry shortly.",429);uploading=true;try{return await run();}finally{uploading=false;}}
export async function boundedArtworkBody(request:Request,limit:number){const reader=request.body?.getReader();if(!reader)throw new WorldError("Artwork content is required.",400);let size=0;const parts:Uint8Array[]=[];try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>limit){await reader.cancel();throw new WorldError("The artwork request exceeds its upload allowance. Keep the original package and split it into smaller collections.",413);}parts.push(r.value);}}finally{reader.releaseLock();}return Buffer.concat(parts);}
export const pixelImageResponse=(data:Buffer)=>new Response(new Uint8Array(data),{headers:{"Content-Type":"image/png","Cache-Control":"private, no-store, max-age=0","Vary":"Cookie","Content-Disposition":"inline; filename=atlas-artwork.png","Content-Security-Policy":"default-src 'none'; sandbox"}});
