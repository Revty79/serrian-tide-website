import {z} from "zod";
import {ARTWORK_PACKAGE_SPEC,artworkPackage} from "@/features/map-rendering/artwork-package";
export async function GET(){return Response.json({...ARTWORK_PACKAGE_SPEC,schema:z.toJSONSchema(artworkPackage),example:"/atlas-v2/packages/serrian-starter-v2.zip"},{headers:{"Content-Disposition":"attachment; filename=serrian-artwork-v2-specification.json","X-Content-Type-Options":"nosniff"}});}
