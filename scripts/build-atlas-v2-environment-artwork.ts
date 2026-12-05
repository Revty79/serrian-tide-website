import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { artworkPackage, type PackageAsset } from "../src/features/map-rendering/artwork-package";
import { emptyMap, mapDocument } from "../src/features/map-rendering/map-document";
import type { MapFamily } from "../src/features/map-rendering/map-family";
import { writeArtworkZip } from "../src/features/worlds/artwork-zip";
import { railTrackArt, railTrackFrames, railTrackRule, utilityPipeArt, utilityPipeFrames, utilityPipeRule } from "./atlas-v2-rail-track-art";
import { fenceArt, fenceFrames, fenceRule } from "./atlas-v2-fence-art";

const directory = "public/atlas-v2/environments";
const hash = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
function identity(name: string) {
  const value = hash(`serrian-tide/atlas-v2/environments/${name}`);
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-4${value.slice(13, 16)}-a${value.slice(17, 20)}-${value.slice(20, 32)}`;
}

type Name = [name: string, category: string, footprint?: [number, number]];
type Collection = { slug:string; name:string; kind: PackageAsset["kind"]; family:MapFamily; families:MapFamily[]; frames:Name[]; columns?:number; exclude?:number; genres:string[]; description:string };
const householdGutters = { x: [0, 321, 614, 925, 1254], y: [0, 335, 666, 940, 1254] };

const collections: Collection[] = [
  {
    slug:"terrain",name:"Terrain and waters",kind:"tile-sheet",family:"world",families:["world","continental","regional","settlement","underground","interior","mobile","local","tactical","galaxy","star-system","sky-chart","constellation"],genres:["fantasy","modern","science fiction"],
    description:"Paint natural terrain, coastlines, underground floors and night skies.",
    frames:[["Volcanic basalt","Terrain"],["Desert dunes","Terrain"],["Agricultural fields","Terrain"],["Marsh pools","Water"],["Deciduous forest","Vegetation"],["Evergreen forest","Vegetation"],["Tropical canopy","Vegetation"],["Snowy tundra","Terrain"],["Open ocean","Water"],["Coastal shallows","Water"],["Gravel shoreline","Water"],["Sea ice","Water"],["Slate cavern floor","Underground"],["Weathered masonry","Underground"],["Industrial floor","Interiors"],["Quiet star field","Celestial"]],
  },
  {
    slug:"settlement",name:"Settlements and landmarks",kind:"object-sheet",family:"settlement",families:["world","continental","regional","settlement","local","tactical"],genres:["historical fantasy","modern","science fiction"],
    description:"Place houses, shops, civic buildings and landmarks in three settings.",
    frames:[["Timber tavern","Structures",[4,4]],["Stone civic hall","Structures",[5,4]],["Red-roof shop","Structures",[4,4]],["Fortified tower","Structures",[3,3]],["Modern home","Structures",[4,4]],["Corner supermarket","Structures",[5,4]],["Office block","Structures",[5,4]],["Plaza fountain","Decorations",[2,2]],["Frontier habitat","Structures",[5,4]],["Greenhouse dome","Structures",[4,4]],["Technology station","Structures",[5,4]],["Civic spire","Structures",[3,3]],["Stone bridge","Infrastructure",[3,2]],["Rail crossing","Infrastructure",[3,3]],["Mountain ridge marker","Terrain",[3,3]],["Landmark obelisk","Decorations",[2,2]]],
  },
  {
    slug:"interiors",name:"Rooms and furnishings",kind:"object-sheet",family:"interior",families:["building","interior","settlement","underground","mobile","local","tactical"],genres:["historical fantasy","modern","science fiction"],
    description:"Furnish homes, offices, labs, sickbays and transport cabins.",
    frames:[["Tavern counter","Furniture",[2,1]],["Bookshelf","Furniture"],["Worktable","Furniture",[2,1]],["Stone brazier","Decorations"],["Office desk","Furniture",[2,1]],["Office partition","Interiors",[2,1]],["Diner booth","Furniture",[2,2]],["Industrial shelves","Furniture",[2,1]],["Laboratory bench","Equipment",[2,1]],["Medical bed","Furniture",[1,2]],["Bridge console","Equipment",[2,1]],["Server rack","Equipment"],["Passenger seats","Furniture",[2,2]],["Cargo locker","Equipment"],["Crew bunk","Furniture",[1,2]],["Industrial drum","Equipment"]],
  },
  {
    slug: "household", name: "Kitchens, bathrooms and living rooms", kind: "object-sheet", family: "interior",
    families: ["building", "interior", "settlement", "underground", "mobile", "local", "tactical"], genres: ["historical", "historical fantasy", "modern"],
    description: "Furnish homes, working kitchens and shops with fixtures that sit over the floor.",
    frames: [
      ["Cast iron stove", "Kitchen"], ["Kitchen sink", "Kitchen", [2,1]], ["Kitchen prep counter", "Kitchen", [2,1]], ["Pantry icebox", "Kitchen"],
      ["Ceramic toilet", "Bathroom"], ["Bathroom washbasin", "Bathroom"], ["Claw-foot bathtub", "Bathroom", [1,2]], ["Shower tray", "Bathroom"],
      ["Two-seat settee", "Living room", [2,1]], ["Leather armchair", "Living room"], ["Woven rug", "Living room", [2,1]], ["Bedside cabinet", "Bedroom"],
      ["Kitchen sideboard", "Kitchen", [2,1]], ["Oak dining bench", "Kitchen", [2,1]], ["Linen shelf", "Bathroom"], ["Shop display shelves", "Shop", [2,2]],
    ],
  },
  {
    slug:"underground",name:"Caves, mines and utilities",kind:"object-sheet",family:"underground",families:["underground","interior","settlement","mobile","local","tactical"],genres:["historical fantasy","modern","science fiction"],
    description:"Build cave chambers, constructed dungeons, excavations and sewer access.",
    frames:[["Barred gate","Access",[2,1]],["Drainage grate","Utilities"],["Maintenance hatch","Access"],["Iron ladder","Access",[1,2]],["Stone support","Structures"],["Cavern spires","Underground",[2,2]],["Loose rubble","Underground",[2,2]],["Chasm mouth","Underground",[3,3]],["Mine bracing","Structures",[2,1]],["Mine cart","Equipment",[2,1]],["Ore pile","Underground"],["Water wheel","Utilities",[2,2]],["Ruined column","Structures",[2,2]],["Sarcophagus","Furniture",[2,1]],["Underground crates","Furniture",[2,2]],["Pipe junction","Utilities",[2,2]]],
  },
  {
    slug:"mobile",name:"Ships, spacecraft and vehicles",kind:"object-sheet",family:"mobile",families:["world","continental","regional","settlement","mobile","interior","local","tactical","star-system"],genres:["historical fantasy","modern","science fiction"],columns:5,exclude:14,
    description:"Place mobile exteriors and furnish working decks, engines and hangars.",
    frames:[["Sailing ship","Maritime",[3,7]],["Steamship","Maritime",[4,8]],["Cargo vessel","Maritime",[4,8]],["Submarine","Maritime",[3,7]],["Rail engine","Vehicles",[2,5]],["Passenger aircraft","Vehicles",[6,6]],["Cargo truck","Vehicles",[2,4]],["Tracked crawler","Vehicles",[3,4]],["Cargo spacecraft","Spacecraft",[5,6]],["Station hub","Spacecraft",[6,6]],["Airlock","Access",[2,1]],["Hangar door","Access",[3,1]],["Timber deck hatch","Access"],["Mast and sail","Maritime",[3,2]],["Engine machinery","Equipment",[2,2]]],
  },
  {
    slug:"celestial",name:"Stars, planets and galaxies",kind:"object-sheet",family:"star-system",families:["galaxy","star-system","constellation","sky-chart"],genres:["fantasy","science fiction"],
    description:"Construct fictional star systems and sky charts with illustrated celestial symbols.",
    frames:[["Golden sun","Stars",[6,6]],["Blue star","Stars",[4,4]],["Red star","Stars",[3,3]],["White star","Stars"],["Rocky planet","Planets",[2,2]],["Terrestrial planet","Planets",[4,4]],["Gas giant","Planets",[6,6]],["Ringed planet","Planets",[6,5]],["Cratered moon","Moons"],["Asteroid field","Small bodies",[4,3]],["Comet","Small bodies",[4,2]],["Nebula","Deep sky",[6,6]],["Black hole","Deep sky",[5,5]],["Spiral galaxy","Deep sky",[6,6]],["Orbital station","Spacecraft",[3,3]],["Celestial waypoint","Markers"]],
  },
  {
    slug: "railway", name: "Railway cars and interiors", kind: "object-sheet", family: "mobile",
    families: ["settlement", "building", "interior", "underground", "mobile", "local", "tactical"],
    genres: ["historical", "modern"], description: "Build a train from matching vehicles, couplings and interior furnishings.",
    frames: [
      ["Steam locomotive","Rail vehicles",[2,5]],["Passenger coach","Rail vehicles",[2,5]],["Freight boxcar","Rail vehicles",[2,5]],["Loaded flatcar","Rail vehicles",[2,5]],
      ["Rail caboose","Rail vehicles",[2,5]],["Tank car","Rail vehicles",[2,5]],["Rail coupling","Rail connections"],["Buffer stop","Rail infrastructure",[2,1]],
      ["Coach seats","Rail interiors",[2,1]],["Luggage shelf","Rail interiors",[2,1]],["Coach access door","Rail connections",[2,1]],["Strapped freight crates","Rail interiors",[1,2]],
      ["Coach gangway","Rail connections",[2,2]],["Brake cabinet","Rail interiors"],["Coach floor panel","Rail interiors"],["Coach wall panel","Rail interiors"],
    ],
  },
  {
    slug: "rail-track", name: "Railway track", kind: "tile-sheet", family: "settlement",
    families: ["regional", "settlement", "building", "underground", "mobile", "local", "tactical"], genres: ["historical", "modern"],
    description: "Paint compatible track ends, curves, turnouts and crossings with the terrain brush.",
    frames: railTrackFrames,
  },
  {
    slug: "decks", name: "Ship decks and station modules", kind: "object-sheet", family: "mobile",
    families: ["settlement", "building", "interior", "underground", "mobile", "local", "tactical", "star-system"],
    genres: ["historical", "science fiction"], description: "Build practical deck stations, cargo holds, docking access and space-habitat interiors.",
    frames: [
      ["Rowing launch","Maritime",[2,4]],["Steering helm","Maritime"],["Rope capstan","Maritime"],["Porthole wall","Maritime",[2,1]],
      ["Timber gangplank","Access",[2,4]],["Deck provisions","Maritime",[2,2]],["Maritime bulkhead door","Access",[2,1]],["Cargo hatch","Access",[2,2]],
      ["Pressurized habitat","Spacecraft",[3,5]],["Observation window","Spacecraft",[3,1]],["Docking collar","Access",[3,3]],["Pressurized corridor","Access",[2,4]],
      ["Cargo tie-down panel","Spacecraft",[2,2]],["Coolant cabinet","Equipment",[2,1]],["Air duct junction","Utilities",[2,2]],["Life-support pods","Equipment",[2,2]],
    ],
  },
  {
    slug:"utility-pipes",name:"Utility pipe networks",kind:"tile-sheet",family:"underground",
    families:["settlement","building","interior","underground","mobile","local","tactical"],genres:["historical","modern","science fiction"],
    description:"Lay matching pipe ends, elbows, junctions and valves in sewers, mines, ships and service corridors.",
    frames:utilityPipeFrames,
  },
  {
    slug:"fences",name:"Timber fences",kind:"tile-sheet",family:"settlement",
    families:["regional","settlement","building","local","tactical"],genres:["historical fantasy","modern"],
    description:"Build timber fences with matching ends, straight runs, corners and junctions.",
    frames:fenceFrames,
  },
];

async function rows(slug: string) {
  const path = `${directory}/sources/${slug}.png`;
  const bytes = await readFile(path), meta = await sharp(bytes).metadata();
  if(!meta.width||!meta.height)throw Error(`Missing image dimensions for ${slug}`);
  const edge = { width:meta.width,height:meta.height };
  const gutters = slug === "household" ? householdGutters : undefined;
  if (gutters && (gutters.x.at(-1) !== edge.width || gutters.y.at(-1) !== edge.height)) throw Error("The household fixtures require their reviewed source grid.");
  return Array.from({length:16},(_,index)=>{
    const col=index%4,row=Math.floor(index/4),left=gutters?.x[col]??Math.floor(col*edge.width/4),top=gutters?.y[row]??Math.floor(row*edge.height/4);
    const right=gutters?.x[col+1]??Math.floor((col+1)*edge.width/4),bottom=gutters?.y[row+1]??Math.floor((row+1)*edge.height/4);
    return sharp(bytes).extract({left,top,width:right-left,height:bottom-top}).ensureAlpha().png().toBuffer();
  });
}

async function pack(images: Buffer[], columns: number, pixels: number, inset = false, frames?: Name[]) {
  const rows = images.length/columns;
  const border=inset?Math.max(1,Math.floor(pixels*.06)):0, edge=pixels-border*2;
  const tiles = await Promise.all(images.map(async (input,index) => {
    if (frames) {
      const [width,height]=frames[index][2]??[1,1];
      // Fit the silhouette in world-cell proportions before storing a square
      // frame. The renderer stretches that frame back over its footprint.
      input=await sharp(input).trim({background:"#00000000",threshold:8})
        .resize(edge*width,edge*height,{fit:"contain",kernel:"nearest",background:"#00000000"}).png().toBuffer();
    }
    return {
      input:await sharp(input).resize(edge,edge,{fit:"fill",kernel:"nearest"}).png().toBuffer(),
      left:index%columns*pixels+border,top:Math.floor(index/columns)*pixels+border,
    };
  }));
  return sharp({create:{width:columns*pixels,height:rows*pixels,channels:4,background:"#00000000"}}).composite(tiles).png({compressionLevel:9}).toBuffer();
}

async function collection(input: Collection) {
  const {slug,name,kind,families,genres,frames,description}=input, columns=input.columns??4, rowsCount=frames.length/columns;
  if(!Number.isInteger(rowsCount))throw Error(`${slug} must have complete rows`);
  const source=slug==="rail-track"?await railTrackArt():slug==="utility-pipes"?await utilityPipeArt():slug==="fences"?await fenceArt():await Promise.all(await rows(slug));
  if(slug==="celestial")source[5]=await readFile(`${directory}/sources/fictional-planet.png`);
  if(input.exclude!==undefined)source.splice(input.exclude,1);
  if(source.length!==frames.length)throw Error(`Artwork frame count mismatch for ${slug}`);
  const prefix=`${directory}/${slug}/v1`;
  await mkdir(prefix,{recursive:true});
  const sizes=[32,64,128] as const;
  const output=Object.fromEntries(await Promise.all(sizes.map(async size=>{
    const household=slug==="household";
    const bytes=await pack(source,columns,size,slug==="railway"||slug==="decks"||household,household?frames:undefined);
    await writeFile(`${prefix}/tiles-${size}.png`,bytes);
    return [size,{sha256:hash(bytes),bytes:bytes.length}] as const;
  })));
  const asset:PackageAsset={
    id:identity(`${slug}/artwork`),version:1,kind,name,genres,tags:["starter","original"],
    file:{path:`images/${slug}.png`,...output[64]},width:columns*64,height:rowsCount*64,
    slicing:{width:64,height:64,margin:0,spacing:0,columns,rows:rowsCount,framePixels:64},
    frames:frames.map(([name,category,footprint],index)=>({index,name,category,subcategory:"",tags:[],footprint:footprint??[1,1],anchor:[.5,.5]})),
    families,animations:[],autotiles:slug==="rail-track"?[railTrackRule]:slug==="utility-pipes"?[utilityPipeRule]:slug==="fences"?[fenceRule]:[],
    license:{creator:"Serrian Tide project (AI-assisted)",copyright:"Original commissioned project artwork with retained ImageGen provenance.",name:"Serrian Tide built-in starter artwork",url:"https://github.com/Revty79/serrian-tide-website",source:`Original generation and selected frame arrangement recorded under atlas-v2/environments/sources for ${slug}.`,cost:"no-cost",credits:"Serrian Tide project (using ImageGen)",terms:"Delivered with Serrian Tide for map authoring, modification of placements and sharing resulting maps or editable packages. Final commercial terms and unrelated standalone distribution are outside this starter release.",display:true,modify:true,recipients:true,export:true},
  };
  if (["railway","rail-track","decks"].includes(slug)) {
    asset.license.copyright="Original project artwork. No exclusive copyright claim is asserted for AI-generated imagery.";
    asset.license.source=slug==="rail-track"?"Original compatible rail bitmap frames generated from the recorded N/E/S/W connection masks.":asset.license.source;
    if (slug==="rail-track") { asset.license.creator="Serrian Tide project"; asset.license.credits="Serrian Tide project"; }
  }
  if (slug==="utility-pipes") {
    asset.license.creator="Serrian Tide project";
    asset.license.credits="Serrian Tide project";
    asset.license.copyright="Original utility network artwork created for Serrian Tide.";
    asset.license.source="Original bitmapped pipe and valve architecture computed from the N/E/S/W connection masks.";
  }
  if (slug==="fences") {
    asset.license.creator="Serrian Tide project";
    asset.license.credits="Serrian Tide project";
    asset.license.copyright="Original timber fence artwork created for Serrian Tide.";
    asset.license.source="Original bitmap fence pieces generated for the N/E/S/W connection masks.";
  }
  if (slug==="household") {
    asset.license.copyright="Original project artwork. No exclusive copyright claim is asserted for AI-generated imagery.";
    asset.license.source="Original generated household fixture sprites. The prompt and source are retained in atlas-v2/environments/sources/household-source.md.";
  }
  const id=identity(`${slug}/collection`),layer=identity(`${slug}/template/layer`),document=emptyMap(layer,input.family,24,slug==="railway"?26:20);
  document.artwork=[{id:asset.id,version:1,framePixels:64,columns,rows:rowsCount}];
  if(kind==="tile-sheet")document.layers[0].background={artwork:asset.id,frame:["rail-track","utility-pipes","fences"].includes(slug)?10:8};
  else for(const [index,x,y] of slug==="railway"?[[0,8,3],[6,8,6],[1,8,9],[6,8,12],[2,8,15],[6,8,18],[4,8,21]]:[[0,7,8],[1,16,11]]){
    const [width,height]=asset.frames[index].footprint;
    document.objects.push({id:identity(`${slug}/template/object/${index}${slug==="railway"?`-${x}-${y}`:""}`),layer,tile:{artwork:asset.id,frame:index},x,y,width,height,anchorX:.5,anchorY:.5,turn:0,mirrorX:false,mirrorY:false,mechanics:{}});
  }
  const packageManifest=artworkPackage.parse({format:"serrian-artwork-package",version:2,collection:{id,version:1,name,description,genres,tags:["starter","original"]},assets:[asset],dependencies:[],constructions:[{id:identity(`${slug}/template`),version:1,kind:"template",name:`${name} example`,description,genres,creator:asset.license.creator,source:asset.license.source,terms:asset.license.terms,display:true,modify:true,recipients:true,export:true,document:mapDocument.parse(document),bodies:{}}]});
  const manifest=JSON.stringify(packageManifest,null,2)+"\n";
  await writeFile(`${prefix}/package.zip`,writeArtworkZip(new Map([["manifest.json",Buffer.from(manifest)],[asset.file.path,await readFile(`${prefix}/tiles-64.png`)]])));
  return {slug,id,version:1,name,description,asset,output};
}

async function main(){
  const metadata=[];
  for(const item of collections)metadata.push(await collection(item));
  const code="// Generated by scripts/build-atlas-v2-environment-artwork.ts.\nimport type { BundledArtworkPack } from './bundled-artwork';\n\nexport const bundledArtworkCatalog = "+JSON.stringify(metadata,null,2)+" satisfies BundledArtworkPack[];\n";
  await writeFile("src/features/map-rendering/bundled-artwork-catalog.ts",code);
  const names=[...collections.filter(item=>!["rail-track","utility-pipes","fences"].includes(item.slug)).map(item=>item.slug),"fictional-planet"];
  const sources=Object.fromEntries(await Promise.all(names.map(async name=>[name,hash(await readFile(`${directory}/sources/${name}.png`))])));
  await writeFile(`${directory}/inventory.json`,JSON.stringify({sourceHashes:sources,collections:metadata},null,2)+"\n");
  console.log(JSON.stringify({collections:metadata.length,frames:metadata.reduce((total,pack)=>total+pack.asset.frames.length,0),sources},null,2));
}

main().catch(error=>{console.error(error);process.exitCode=1;});
