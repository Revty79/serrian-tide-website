import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { artworkPackage, type PackageAsset } from "../src/features/map-rendering/artwork-package";
import { writeArtworkZip } from "../src/features/worlds/artwork-zip";
import { terrainIllustrations, terrainIllustrationLabels } from "../src/features/map-rendering/geographic-presentation";
import { illustratedTerrainTexture } from "../src/features/map-rendering/illustrated-terrain-v1";
import { emptyMap } from "../src/features/map-rendering/map-document";

async function main(){
  const columns=5,rows=4,framePixels=128,width=columns*framePixels,height=rows*framePixels;
  const images=await Promise.all(terrainIllustrations.map(async (kind,index)=>{
    const master=illustratedTerrainTexture(kind);
    const input=await sharp(Buffer.from(master.pixels),{raw:{width:master.width,height:master.height,channels:4}})
      .resize(framePixels,framePixels,{fit:"fill",kernel:"nearest"}).png().toBuffer();
    return {input,left:index%columns*framePixels,top:Math.floor(index/columns)*framePixels};
  }));
  const png=await sharp({create:{width,height,channels:4,background:"#00000000"}}).composite(images).png().toBuffer();
  const creator="Serrian Tide project";
  const name="Illustrated geographic terrain";
  const source="Original programmatically drawn pixel artwork in illustrated-terrain-v1.ts. The four owner references guided terrain legibility and supplied no source pixels.";
  const terms="Provided for Serrian Tide map authoring, modification of placements and sharing resulting maps or editable packages. Standalone commercial distribution is outside this starter release.";
  const rights={display:true,modify:true,recipients:true,export:true};
  const genres=["fantasy","modern","science-fiction"];
  const asset:PackageAsset={
    id:"02cf762e-7915-4432-a876-d56bbb74ab89",version:1,kind:"tile-sheet",name,genres,tags:["terrain","geography","original"],
    file:{path:"images/illustrated-terrain.png",sha256:createHash("sha256").update(png).digest("hex"),bytes:png.length},width,height,
    slicing:{width:framePixels,height:framePixels,margin:0,spacing:0,columns,rows,framePixels},
    frames:terrainIllustrations.map((kind,index)=>({index,name:terrainIllustrationLabels[kind],category:"Geographic terrain",subcategory:"",tags:[kind],footprint:[1,1],anchor:[.5,.5]})),
    families:["world","continental","regional","settlement","local"],animations:[],autotiles:[],
    license:{creator,copyright:"Original Serrian Tide terrain artwork",name:"Serrian Tide starter artwork",url:"https://github.com/Revty79/serrian-tide-website",source,cost:"no-cost",credits:creator,terms,...rights},
  };
  const layer="6eba42b1-5624-44fa-986f-695cf8914f34";
  const document=emptyMap(layer,"regional",192,128);
  document.artwork=[{id:asset.id,version:asset.version,framePixels,columns,rows}];
  document.layers[0].background={artwork:asset.id,frame:0};
  document.geographicView={presentation:"illustrated"};
  const description="Twenty original repeatable terrain tiles for world, continent, region and local construction.";
  const manifest=artworkPackage.parse({format:"serrian-artwork-package",version:2,
    collection:{id:"159cd475-f47e-416a-8d0e-a5257e3ad340",version:1,name,description,genres,tags:["terrain","geography","original"]},
    assets:[asset],dependencies:[],constructions:[{id:"1232b23b-b5df-4e78-83f0-f0a241520997",version:1,kind:"template",name:"Illustrated terrain sample",description,genres,creator,source,terms,...rights,document,bodies:{}}],
  });
  const archive=writeArtworkZip(new Map([["manifest.json",Buffer.from(JSON.stringify(manifest,null,2)+"\n")],[asset.file.path,png]]));
  await writeFile("public/atlas-v2/packages/illustrated-geographic-terrain-v1.zip",archive);
  console.log(createHash("sha256").update(archive).digest("hex"));
}

main().catch(error=>{console.error(error);process.exitCode=1;});
