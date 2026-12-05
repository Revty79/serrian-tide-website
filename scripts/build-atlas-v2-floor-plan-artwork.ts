import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import { floorPlanWallPixels } from "../src/features/map-rendering/floor-plan-walls";

async function main(){
  const {width,height,pixels}=floorPlanWallPixels();
  await mkdir("public/atlas-v2/floor-plan",{recursive:true});
  await sharp(pixels,{raw:{width,height,channels:4}}).png().toFile("public/atlas-v2/floor-plan/walls-v1.png");
}

main().catch(error=>{console.error(error);process.exitCode=1;});
