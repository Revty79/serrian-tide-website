import {z} from "zod";
import {ARTWORK_PACKAGE_SPEC,artworkPackage} from "@/features/map-rendering/artwork-package";
import {spriteWorkshopDirectory,spriteWorkshopExamples,spriteWorkshopGuide} from "@/features/appearances/sprite-workshop-examples";
export async function GET(){return Response.json({...ARTWORK_PACKAGE_SPEC,schema:z.toJSONSchema(artworkPackage),example:"/atlas-v2/packages/serrian-starter-v2.zip",spriteGuide:spriteWorkshopGuide,spriteExamples:spriteWorkshopExamples.map(([key,label,description])=>({label,description,path:`${spriteWorkshopDirectory}/${key}.zip`}))},{headers:{"Content-Disposition":"attachment; filename=serrian-artwork-specification.json","X-Content-Type-Options":"nosniff"}});}
