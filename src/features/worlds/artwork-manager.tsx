"use client";
import {mapDocument} from "@/features/map-rendering/map-document";
import {reviseConstructionArtwork} from "@/features/map-rendering/artwork-construction-update";
import {constructionTransfer,type ConstructionDefinition} from "@/features/map-rendering/map-construction-library";
import {useCallback,useEffect,useId,useRef,useState} from "react";
import {ZodError} from "zod";
import Image from "next/image";
import {CardPanel} from "@/components/cards";
import {ARTWORK_LIMITS,artworkPackage,type ArtworkPackage,type PackageAsset,type ArtworkLicense,type LibraryArtworkKind} from "@/features/map-rendering/artwork-package";
import {ArtworkTagsInput} from "./artwork-tags-input";
import {ArtworkLibraryIntake} from "./artwork-library-intake";
import {ArtworkAssignmentList} from "./artwork-assignment-list";
import {artworkApi} from "./artwork-client";
import {SpriteArtworkEditor,starterSpriteArtwork} from "@/features/appearances/sprite-artwork-editor";
import {spriteWorkshopDirectory,spriteWorkshopExamples,spriteWorkshopGuide} from "@/features/appearances/sprite-workshop-examples";
type Collection={id:string;revision:number;headVersion:number;publishedVersion:number|null;archived:boolean;official:boolean;ownerId:string;manifest:ArtworkPackage;canUse:boolean;retiredSpriteIds?:string[];versions:number[];hasMoreVersions:boolean};
type Preview={id:string;stage:{manifest:ArtworkPackage;importOriginal:boolean}|null};
const button="st-button is-secondary";
const artworkUseLabels: Record<LibraryArtworkKind,string> = {
 race:"Race illustrations", "creature-image":"Creature illustrations", "character-image":"Portraits", "item-image":"Inventory images",
 body:"Character bodies", hair:"Hair", "facial-hair":"Facial hair", physical:"Physical characteristics", clothing:"Clothing",
 equipment:"Equipment", creature:"Creature sprites", npc:"NPC appearances", form:"Alternate forms",
 terrain:"Map terrain", structures:"Map structures", objects:"Map objects", tiles:"Tilesets", kits:"Construction kits", maps:"Map images",
};
const license:ArtworkLicense={creator:"",copyright:"",name:"",url:"https://example.invalid/license",source:"",cost:"unknown",credits:"",terms:"",display:false,modify:false,recipients:false,export:false};
function errorMessage(error:unknown){
 if(error instanceof ZodError)return error.issues.slice(0,3).map(issue=>{
  const field=issue.path.join(" / ");
  return field?field+" · "+issue.message
    :issue.code==="invalid_union"?"Check the artwork configuration or package specification, then validate again.":issue.message;
 }).join(" ");
 return error instanceof Error?error.message:"Artwork could not be prepared. Keep the original file and try again.";
}
export function ArtworkManager({actorId,official=false,canManage=true,privateSpritesOnly=false,initialCollection,initialVersion,initialAsset}:{actorId:string;official?:boolean;canManage?:boolean;privateSpritesOnly?:boolean;initialCollection?:string;initialVersion?:number;initialAsset?:string}){
 const [updateBase,setUpdateBase]=useState<ArtworkPackage>();
 const [collectionSearch,setCollectionSearch]=useState("");
 const [collectionQuery,setCollectionQuery]=useState("");
 const [collectionUse,setCollectionUse]=useState<LibraryArtworkKind|"">("");
 const [galleryPage,setGalleryPage]=useState(0);
 const uploadInput=useRef<HTMLInputElement>(null);
 const uploadHelp=useId();
 const [draggingFile,setDraggingFile]=useState(false);
 const creatorInput=useRef<HTMLTextAreaElement>(null),licenseInput=useRef<HTMLTextAreaElement>(null);
 const [previewError,setPreviewError]=useState("");
 const [feedbackAt,setFeedbackAt]=useState<"upload"|"collection">("upload");
 const [collections,setCollections]=useState<Collection[]>([]),[offset,setOffset]=useState(0),[more,setMore]=useState(false),[ready,setReady]=useState(true),[selected,setSelected]=useState<Collection>(),[pending,setPending]=useState<Preview[]>([]),[preview,setPreview]=useState<Preview>(),[manifest,setManifest]=useState<ArtworkPackage>(),[file,setFile]=useState<File>(),[updating,setUpdating]=useState<string>(),[original,setOriginal]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[assetIndex,setAssetIndex]=useState(0),[framePage,setFramePage]=useState(0),[recipient,setRecipient]=useState(""),[grantAccess,setGrantAccess]=useState<"view"|"use"|"use-and-export"|"revoked">("view"),[versionOffset,setVersionOffset]=useState(0);
 async function refresh(){const list=await artworkApi<{ready:boolean;collections:Collection[];hasMore:boolean}>(actorId,`/api/artwork/collections?managed=1&offset=${offset}&q=${encodeURIComponent(collectionQuery)}&purpose=${collectionUse}`);setReady(list.ready);setCollections(list.collections);if(list.ready&&canManage)setPending(await artworkApi<Preview[]>(actorId,"/api/artwork/imports"));setMore(list.hasMore);}
 useEffect(()=>{let active=true;void artworkApi<{ready:boolean;collections:Collection[];hasMore:boolean}>(actorId,`/api/artwork/collections?managed=1&offset=${offset}&q=${encodeURIComponent(collectionQuery)}&purpose=${collectionUse}`).then(async r=>{if(!active)return;setReady(r.ready);setCollections(r.collections);setMore(r.hasMore);if(r.ready&&canManage){const p=await artworkApi<Preview[]>(actorId,"/api/artwork/imports");if(active)setPending(p);}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[actorId,offset,canManage,collectionQuery,collectionUse]);
 async function run(work:()=>Promise<void>,location:"upload"|"collection"="collection"){if(busy)return;setFeedbackAt(location);setBusy(true);setError("");setNotice("");try{await work();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 function selectArtworkFiles(files:FileList){
  if(busy||!ready||!files.length)return;
  const [chosen]=Array.from(files);
  const count=files.length;
  if(uploadInput.current)uploadInput.current.value="";
  void run(async()=>{
   if(count!==1)throw Error("Choose one image, spritesheet or artwork ZIP at a time.");
   await chooseFile(chosen);
  },"upload");
 }
 const select=useCallback(async(id:string,version?:number,historyOffset=0,keepAsset?:string)=>{if(!id){setSelected(undefined);return;}const c=await artworkApi<Collection>(actorId,`/api/artwork/collections?id=${id}&historyOffset=${historyOffset}${version?`&version=${version}`:""}`);if(official&&!c.official)throw Error("Open your private collection from My artwork.");setVersionOffset(historyOffset);setPreviewError("");setOriginal(false);setFile(undefined);if(uploadInput.current)uploadInput.current.value="";setSelected(c);setUpdating(undefined);setUpdateBase(undefined);setManifest(c.manifest);setPreview(undefined);const index=Math.max(0,c.manifest.assets.findIndex(asset=>asset.id===keepAsset));setAssetIndex(index);setFramePage(0);setGalleryPage(Math.floor(index/24));},[actorId,official]);
 useEffect(()=>{
  if(!initialCollection)return;
  const timer=window.setTimeout(()=>{void select(initialCollection,initialVersion,0,initialAsset).catch(error=>setError(errorMessage(error)));},0);
  return()=>window.clearTimeout(timer);
 },[select,initialCollection,initialVersion,initialAsset]);
 function editCollection(key:keyof ArtworkPackage["collection"],value:unknown){if(!manifest)return;setManifest({...manifest,collection:{...manifest.collection,[key]:value}});}
 const asset=manifest?.assets[assetIndex];
 function setSpriteFormat(enabled:boolean){
  if(!manifest||!asset||preview||updating||selected||manifest.version===2)return;
  if(enabled){
   const next:PackageAsset={...asset,kind:"object-sheet",families:["tactical"],animations:[],autotiles:[],sprite:starterSpriteArtwork(),slicing:{...asset.slicing,framePixels:128},frames:asset.frames.map(frame=>({...frame,category:"Sprites",anchor:[.5,.875]}))};
   setManifest({...manifest,version:3,assets:[next]});
  }else{
   const next={...asset,families:["world","regional","settlement","building","interior","underground","mobile","local","tactical"]} as PackageAsset;
   delete next.sprite;
   setManifest({...manifest,version:1,assets:[next]});
  }
 }
 const spriteImageUrl = asset && (preview ? `/api/artwork/image?preview=${preview.id}&asset=${asset.id}` : selected && manifest ? `/api/artwork/image?collection=${selected.id}&collectionVersion=${manifest.collection.version}&asset=${asset.id}&version=${asset.version}` : undefined);
 function editAsset(next:PackageAsset){
  if(!manifest)return;
  if(updating&&manifest.version===2){
   if(!updateBase)throw Error("Open the original collection before preparing this update.");
   setManifest(reviseConstructionArtwork(manifest,updateBase,next));
   return;
  }
  const previous=updateBase?.assets.find(candidate=>candidate.id===next.id);
  if(previous){
   const candidate={...next,version:previous.version};
   next={...candidate,version:JSON.stringify(candidate)===JSON.stringify(previous)?previous.version:previous.version+1};
  }
  setManifest({...manifest,assets:manifest.assets.map((a,n)=>n===assetIndex?next:a)});
 }
 async function chooseFile(f:File){
  const ext=f.name.split(".").pop()?.toLowerCase()??"";
  if(!["png","jpg","jpeg","webp","zip"].includes(ext))throw Error("Choose a PNG, JPEG, WebP or portable artwork ZIP.");
  if(f.size===0)throw Error("This file is empty. Choose the original image or package.");
  if(ext==="zip"&&f.size>ARTWORK_LIMITS.packageBytes)throw Error("Choose a portable ZIP up to 64 MiB, or split the collection.");
  if(ext!=="zip"&&f.size>ARTWORK_LIMITS.imageBytes)throw Error("Choose an image up to 8 MiB, or export a smaller sheet.");
  if(ext==="zip"){
   setFile(f);setPreview(undefined);setSelected(undefined);setUpdating(undefined);setUpdateBase(undefined);setOriginal(false);
   setAssetIndex(0);setFramePage(0);setManifest(undefined);
   return;
  }
  const image=await createImageBitmap(f).catch(()=>{throw Error("This image could not be opened. Export a still PNG, JPEG or WebP and choose the new file.");});
  try{
   if(image.width>8192||image.height>8192||image.width*image.height>ARTWORK_LIMITS.pixels)throw Error("Use an image up to 8,192 pixels per side and 16 million pixels in total.");
   const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer()))).map(n=>n.toString(16).padStart(2,"0")).join("");
   const id=crypto.randomUUID(),name=f.name.replace(/\.[^.]+$/,"");
   if(updating&&manifest){
    const previous=manifest.assets[assetIndex],originalAsset=updateBase?.assets.find(candidate=>candidate.id===previous.id),next={...previous,file:{path:`images/${previous.id}-v${(originalAsset?.version??previous.version)+1}.${ext}`,sha256:sha,bytes:f.size},width:image.width,height:image.height};
    delete next.render;
    editAsset(next);
   }else{
    setUpdating(undefined);setUpdateBase(undefined);setAssetIndex(0);
    setManifest({format:"serrian-artwork-package",version:privateSpritesOnly?3:1,collection:{id:crypto.randomUUID(),version:1,name,description:"",genres:[],tags:[]},assets:[{id,version:1,kind:privateSpritesOnly?"object-sheet":"tile-sheet",name,genres:[],tags:[],file:{path:`images/${id}.${ext}`,sha256:sha,bytes:f.size},width:image.width,height:image.height,slicing:{width:image.width,height:image.height,margin:0,spacing:0,columns:1,rows:1,framePixels:privateSpritesOnly?128:64},frames:[{index:0,name,category:privateSpritesOnly?"Sprites":"Artwork",subcategory:"",tags:[],footprint:[1,1],anchor:[.5,privateSpritesOnly ? .875 : .5]}],families:privateSpritesOnly?["tactical"]:["world","regional","settlement","building","interior","underground","mobile","local","tactical"],animations:[],autotiles:[],license:{...license},...(privateSpritesOnly?{sprite:starterSpriteArtwork()}:{} )}],dependencies:[]});
   }
   setFile(f);setPreview(undefined);setSelected(undefined);setOriginal(false);setFramePage(0);setPreviewError("");
  }finally{image.close();}
 }
 const needsImageLicense=!!file&&!file.name.toLowerCase().endsWith(".zip")&&!preview&&!!asset;
 function validateWithLicense(){
  if(needsImageLicense&&asset&&(!asset.license.creator.trim()||!asset.license.name.trim())){
   setFeedbackAt("upload");
   setError("Enter License creator and License name before validating this image.");
   setNotice("");
   (!asset.license.creator.trim()?creatorInput:licenseInput).current?.focus();
   return;
  }
  void run(validate,"upload");
 }
 function licenseField(key:"creator"|"copyright"|"name"|"url"|"source"|"credits"|"terms"){
  if(!asset)return null;
  return <label className="block" key={key}>License {key}<textarea ref={key==="creator"?creatorInput:key==="name"?licenseInput:undefined} aria-required={needsImageLicense&&(key==="creator"||key==="name")||undefined} aria-label={`License ${key}`} className="st-control" value={asset.license[key]} onChange={e=>editAsset({...asset,license:{...asset.license,[key]:e.target.value}})}/></label>;
 }
 function slice(key:keyof PackageAsset["slicing"],value:number){if(!asset)return;const s={...asset.slicing,[key]:value},count=s.columns*s.rows;if(count>4096||count<1)return;editAsset({...asset,slicing:s,frames:Array.from({length:count},(_,index)=>asset.frames.find(f=>f.index===index)??{index,name:`Frame ${index+1}`,category:"Artwork",subcategory:"",tags:[],footprint:[1,1],anchor:[.5,.5]})});setFramePage(0);}
 async function validate(){if(!file&&!updating&&manifest?.version!==2)throw Error("Choose an image or portable ZIP first.");const id=crypto.randomUUID(),url=`/api/artwork/imports?requestId=${id}&official=${official?1:0}&original=${original?1:0}&sprite=${privateSpritesOnly||manifest?.version===3?1:0}`;let p:Preview;if(!file&&manifest?.version===2&&!updating)p=await artworkApi<Preview>(actorId,url,"POST",{manifest:artworkPackage.parse(manifest)});else if(updating&&!file)p=await artworkApi<Preview>(actorId,url,"POST",{collectionId:updating,manifest:artworkPackage.parse(manifest)});else if(file!.name.toLowerCase().endsWith(".zip"))p=await artworkApi<Preview>(actorId,url,"POST",file!);else{const m=artworkPackage.parse(manifest),data=new FormData();data.set("manifest",JSON.stringify(m));data.set("image",file!);p=await artworkApi<Preview>(actorId,updating?url+`&collectionId=${updating}&assetId=${manifest!.assets[assetIndex].id}`:url,"POST",data);}if(!p.stage)throw Error("No validated preview was returned. Keep the original file and validate again.");setPreviewError("");setPreview(p);setManifest(p.stage.manifest);setNotice("Validated preview retained. Review the images and metadata, then Import collection.");await refresh();}
 async function addConstruction(file:File){
  if(selected&&selected.manifest.collection.version!==selected.headVersion)throw Error("Open the latest collection version before adding a construction.");
  if(file&&manifest?.assets.length&&!selected&&!updating)throw Error("Import the artwork collection first, then add a construction to its next version. Your image preview is retained.");
  if(file.size>2*1024*1024)throw Error("Choose an Atlas construction transfer up to 2 MiB.");const transfer=constructionTransfer.parse(JSON.parse(await file.text()));
  const definition:ConstructionDefinition={id:crypto.randomUUID(),version:1,kind:transfer.kind,name:transfer.name,description:"",genres:[],creator:"",source:"Authored arrangement exported explicitly from Atlas",terms:"",display:false,modify:false,recipients:false,export:false,document:transfer.document,bodies:transfer.bodies};
  const base=manifest??{format:"serrian-artwork-package" as const,version:1 as const,collection:{id:crypto.randomUUID(),version:1,name:transfer.name,description:"",genres:[],tags:[]},assets:[],dependencies:[]};
  setManifest({...base,version:2,collection:{...base.collection,version:selected?selected.headVersion+1:base.collection.version},constructions:[...(base.version===2?base.constructions:[]),definition]});
  if(selected){setUpdating(selected.id);setUpdateBase(selected.manifest);}setSelected(undefined);setPreview(undefined);setFile(undefined);setNotice("Construction added to a draft collection. Enter its creator, provenance and terms, review permissions, then validate and import.");
 }
 function editConstruction(index:number,patch:Partial<ConstructionDefinition>){if(manifest?.version!==2)return;setManifest({...manifest,constructions:manifest.constructions.map((d,n)=>{if(n!==index)return d;const prior=updateBase?.version===2?updateBase.constructions.find(p=>p.id===d.id):undefined;return{...d,...patch,version:Math.max(patch.version??d.version,(prior?.version??0)+1)};})});}
 function prepareUpdate(){
  if(!selected||!manifest)return;
  setUpdateBase(manifest);setUpdating(selected.id);setSelected(undefined);setPreview(undefined);setFile(undefined);
  setManifest({...manifest,collection:{...manifest.collection,version:manifest.collection.version+1}});
  setNotice("Edition prepared. Changed artwork receives a new version. Other artwork and existing assignments keep their exact versions.");
 }
 async function replaceArrangement(index:number,file:File){
  if(manifest?.version!==2||file.size>2*1024*1024)throw Error("Choose a bounded Atlas construction transfer for this draft.");const transfer=constructionTransfer.parse(JSON.parse(await file.text())),current=manifest.constructions[index];if(current.kind!==transfer.kind)throw Error("Keep the construction kind or add a separate new definition.");
  const changes=transfer.document.artwork.filter(a=>a.id!=="starter"&&manifest.assets.some(p=>p.id===a.id&&(p.version!==a.version||p.slicing.framePixels!==a.framePixels||p.slicing.columns!==a.columns||p.slicing.rows!==a.rows)));
  if(changes.length&&!window.confirm("Use this collection draft's reviewed artwork versions in the new arrangement? Previous map instances retain their original exact versions. Review the changed frames and footprints before publishing."))return;
  const document=mapDocument.parse({...transfer.document,artwork:transfer.document.artwork.map(a=>{const p=manifest.assets.find(p=>p.id===a.id);return p?{id:a.id,version:p.version,framePixels:p.slicing.framePixels,columns:p.slicing.columns,rows:p.slicing.rows}:a;})}),prior=updateBase?.version===2?updateBase.constructions.find(d=>d.id===current.id):undefined;
  editConstruction(index,{version:Math.max(current.version,(prior?.version??0)+1),document,bodies:transfer.bodies});setNotice("New arrangement loaded into this draft definition. Its stable ID and historical versions are retained. Validate and review before publication.");
 }
 async function commit(){if(!preview||!manifest)return;const needsReview=!preview.stage?.importOriginal;const r=await artworkApi<{id:string;repeated:boolean}>(actorId,"/api/artwork/collections","POST",{action:"commit",requestId:crypto.randomUUID(),previewId:preview.id,manifest:artworkPackage.parse(manifest)});await refresh();await select(r.id);setFile(undefined);setNotice(r.repeated?"This exact collection version was already imported.":"Collection imported. "+(official?"Review the license before publishing.":needsReview?"Review the rights for this edition before using it in Atlas.":manifest.version===3?"You can find these sprites in the appearance library.":"You can find your artwork in the Atlas library."));}
 async function command(action:string,extra:Record<string,unknown>={}){if(!selected)return;await artworkApi(actorId,"/api/artwork/collections","POST",{action,requestId:crypto.randomUUID(),collectionId:selected.id,...(action==="grant"?{}:{revision:selected.revision}),...extra});await refresh();await select(selected.id);setNotice(action==="publish"?(official?"Published. The matching artwork libraries can use this version immediately.":"Artwork rights reviewed. You can share this exact version with a recipient."):"Collection updated. Historical map versions are retained.");}
 async function changeSpriteAvailability(asset:PackageAsset,available:boolean){
   if(!selected)return;
   await artworkApi(actorId,"/api/artwork/collections","POST",{
     action:"sprite-availability",requestId:crypto.randomUUID(),collectionId:selected.id,revision:selected.revision,assetId:asset.id,available,
   });
   await refresh();
   await select(selected.id,undefined,0,asset.id);
   setNotice(available ? `${asset.name} is available in the sprite library again.` : `${asset.name} was removed from the sprite choices. Saved appearances keep their artwork.`);
 }
 const retired=!!asset&&!!selected?.retiredSpriteIds?.includes(asset.id);
 const feedback=<>{busy&&<p role="status">Preparing artwork…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}</>;
 return <section className="space-y-5" aria-label={official?"Official artwork manager":"My artwork manager"}><CardPanel><h1 className="text-3xl">{official?"Official artwork & tilesets":"My artwork & tilesets"}</h1><p>{official?"Import, configure and publish reviewed artwork for maps and sprite appearances.":"Your uploads start private. Review the license and share an exact version when you want someone else to use it."}</p><p><a className={button} href="/api/artwork/specification">Download package specification</a> <a className={button} href="/sprites/sprite-workshop-example-v1.zip" download>Download sprite workshop example</a> {!privateSpritesOnly&&<><a className={button} href="/atlas-v2/packages/serrian-starter-v2.zip" download>Download example collection</a> <a className={button} href="/atlas-v2/packages/construction-example-v2.zip" download>Download construction examples</a></>}</p><form className="my-3 flex flex-wrap items-end gap-2" onSubmit={event=>{event.preventDefault();setOffset(0);setCollectionQuery(collectionSearch.trim());}}><label>Find artwork<input type="search" maxLength={120} className="st-control" value={collectionSearch} onChange={event=>setCollectionSearch(event.target.value)}/></label><button type="submit" className={button}>Search collections</button><label>Filter by use<select aria-label="Filter by use" className="st-control" value={collectionUse} onChange={event=>{setOffset(0);setCollectionUse(event.target.value as LibraryArtworkKind|"");}}><option value="">All artwork</option>{Object.entries(artworkUseLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label></form><label>Manage collection<select aria-label="Manage collection" className="st-control" value={selected?.id??""} disabled={busy} onChange={e=>{void run(()=>select(e.target.value));}}><option value="">Select a collection</option>{collections.filter(c=>c.official===official).map(c=><option value={c.id} key={c.id}>{c.manifest.collection.name} · v{c.headVersion}{c.archived?" · archived":""}</option>)}</select></label><button className={button} disabled={!offset||busy} onClick={()=>setOffset(v=>Math.max(0,v-24))}>Previous collections</button><button className={button} disabled={!more||busy} onClick={()=>setOffset(v=>v+24)}>Next collections</button>{!ready&&<p role="status">The reviewed artwork database update is required before imports.</p>}</CardPanel>
 {canManage&&<CardPanel><ArtworkLibraryIntake actorId={actorId} official={official} appearanceOnly={privateSpritesOnly} disabled={busy||!ready||!!file||!!updating}
   onUploaded={async ({ref})=>{await refresh();await select(ref.collectionId,ref.collectionVersion);}}/>
 <details className="mt-3" open={file||updating||manifest?.version===2&&!selected?true:undefined}><summary>Advanced upload and portable ZIPs</summary>
 <fieldset disabled={busy||!ready}>
  <div className={`my-3 rounded-lg border-2 border-dashed p-4 ${draggingFile?"border-amber-300 bg-amber-100/10":"border-current/35"}`}
   onDragOver={event=>{if(!event.dataTransfer.types.includes("Files"))return;event.preventDefault();event.dataTransfer.dropEffect=busy||!ready?"none":"copy";setDraggingFile(!busy&&ready);}}
   onDragLeave={event=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setDraggingFile(false);}}
   onDrop={event=>{if(!event.dataTransfer.types.includes("Files"))return;event.preventDefault();setDraggingFile(false);selectArtworkFiles(event.dataTransfer.files);}}>
   <input hidden aria-label="Artwork file" ref={uploadInput} type="file" accept=".png,.jpg,.jpeg,.webp,.zip" onChange={event=>{if(event.currentTarget.files)selectArtworkFiles(event.currentTarget.files);}}/>
   <button type="button" className="st-button" aria-describedby={uploadHelp} onClick={()=>uploadInput.current?.click()}>Browse files</button>
   <p id={uploadHelp} className="mt-2 text-sm">Or drop one file here. PNG, JPEG and WebP images and spritesheets up to 8 MiB. Portable ZIP packages up to 64 MiB.</p>
   {file&&<p role="status" className="mt-2 text-sm break-words">Selected for validation: {file.name} ({file.size.toLocaleString()} bytes)</p>}
  </div>
  <label className="block"><input type="checkbox" checked={original} onChange={e=>setOriginal(e.target.checked)}/> I created all uploaded artwork and have authority to claim it as original. External artwork requires a separate license review.</label>
  <button type="button" className="st-button" disabled={!file&&!updating&&manifest?.version!==2} onClick={validateWithLicense}>Validate and preview</button>
  {needsImageLicense&&<p className="text-sm">Enter the creator and license name in Collection configuration. For a spritesheet, set the frame size and count before validating.</p>}
 </fieldset>
 </details>
 {(feedbackAt==="upload"||!manifest)&&feedback}
 <details className="mt-3"><summary>Retained imports ({pending.length})</summary>{pending.map(p=><div key={p.id}><button className={button} disabled={busy} onClick={()=>{setSelected(undefined);if(p.stage){setPreview(p);setManifest(p.stage.manifest);setAssetIndex(0);setFramePage(0);}}}>{p.stage?.manifest.collection.name??"Interrupted import reservation"}</button><button className={button} disabled={busy} onClick={()=>{void run(async()=>{await artworkApi(actorId,"/api/artwork/collections","POST",{action:"discard",requestId:crypto.randomUUID(),previewId:p.id});if(preview?.id===p.id)setPreview(undefined);await refresh();});}}>Discard this import</button></div>)}</details><p className="text-sm">Retained imports and historical versions keep their files within your storage allowance, including discarded previews. Discard closes a pending import; it does not delete its original files.</p></CardPanel>}
 <CardPanel><details><summary className="font-semibold">Sprite authoring guide and examples</summary>
   <p className="my-2">Start with a transparent sheet or import one of these examples. Each ZIP contains the source PNG and its settings.</p>
   <a className={button} href="/sprites/workshop/add-artwork.md" download>Download the quick upload guide</a>
   <a className={button} href={spriteWorkshopGuide} download>Download the sprite authoring guide</a>
   <ul className="my-2 grid gap-2 sm:grid-cols-2">
     {spriteWorkshopExamples.map(([key,label,description])=><li className="flex flex-col items-start" key={key}>
       <a className="underline" href={`${spriteWorkshopDirectory}/${key}.zip`} download>{label} example ZIP</a>
       <span className="text-sm">{description}</span>
     </li>)}
   </ul>
 </details></CardPanel>
 {canManage&&!privateSpritesOnly&&<CardPanel><h2 className="text-xl">Reusable kits and map templates</h2><p>Export a construction from Atlas, then add it to a collection here. Custom artwork must be included at the exact pinned version in this collection. Starter-only definitions need no uploaded images.</p><label>Add Atlas construction<input aria-label="Add Atlas construction" type="file" accept=".json" disabled={busy||!ready} onChange={e=>{const file=e.target.files?.[0];if(file)void run(()=>addConstruction(file));e.target.value="";}}/></label></CardPanel>}
 {manifest&&<CardPanel><h2 className="text-xl">Collection configuration{preview?" · validated preview":""}</h2><fieldset disabled={busy||!!selected}><div className="grid gap-3 sm:grid-cols-2"><label>Collection name<input className="st-control" value={manifest.collection.name} onChange={e=>editCollection("name",e.target.value)}/></label><ArtworkTagsInput label="Collection genres" values={manifest.collection.genres} onChange={v=>editCollection("genres",v)}/><ArtworkTagsInput label="Collection tags" values={manifest.collection.tags} onChange={v=>editCollection("tags",v)}/><label>Description<textarea className="st-control" value={manifest.collection.description} onChange={e=>editCollection("description",e.target.value)}/></label></div></fieldset><p>Version {manifest.collection.version} · {manifest.assets.length} assets · {selected?.publishedVersion?`${official?"Published":"Rights reviewed for"} version ${selected.publishedVersion}`:official?"Not published":"Rights review available"}</p>{selected&&<div className="my-3"><label>Collection version<select aria-label="Collection version" className="st-control" disabled={busy} value={manifest.collection.version} onChange={e=>{void run(()=>select(selected.id,Number(e.target.value),versionOffset));}}>{!selected.versions.includes(manifest.collection.version)&&<option value={manifest.collection.version}>Version {manifest.collection.version}</option>}{selected.versions.map(v=><option value={v} key={v}>Version {v}</option>)}</select></label><button className={button} disabled={busy||!versionOffset} onClick={()=>{void run(()=>select(selected.id,manifest.collection.version,Math.max(0,versionOffset-24)));}}>Newer versions</button><button className={button} disabled={busy||!selected.hasMoreVersions} onClick={()=>{void run(()=>select(selected.id,manifest.collection.version,versionOffset+24));}}>Older versions</button></div>}<label>Configure asset<select aria-label="Configure asset" disabled={busy} className="st-control" value={assetIndex} onChange={e=>{setAssetIndex(Number(e.target.value));setFramePage(0);}}>{manifest.assets.map((a,n)=><option value={n} key={a.id}>{a.name} · v{a.version}</option>)}</select></label>
 {selected && manifest.assets.length>0 && <section aria-label="Artwork in this collection" className="my-3 grid gap-2">
   <ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">{manifest.assets.slice(galleryPage*24,(galleryPage+1)*24).map((piece,index)=><li key={piece.id}>
     <button type="button" className="st-button is-secondary flex h-full w-full flex-col gap-2" aria-pressed={asset?.id===piece.id} onClick={()=>{setAssetIndex(galleryPage*24+index);setFramePage(0);}}>
       <Image unoptimized className="h-14 w-16 rounded object-contain" alt="" width={64} height={56}
        src={`/api/artwork/image?collection=${selected.id}&collectionVersion=${manifest.collection.version}&asset=${piece.id}&version=${piece.version}`}/>
       <small>{piece.name}{selected.retiredSpriteIds?.includes(piece.id) ? " · Retired" : ""}</small>
     </button>
   </li>)}</ul>
   {manifest.assets.length>24&&<div className="flex gap-2"><button type="button" className={button} disabled={!galleryPage} onClick={()=>setGalleryPage(value=>value-1)}>Previous pictures</button>
     <button type="button" className={button} disabled={(galleryPage+1)*24>=manifest.assets.length} onClick={()=>setGalleryPage(value=>value+1)}>More pictures</button></div>}
   {asset&&<ArtworkAssignmentList key={`${selected.id}:${manifest.collection.version}:${asset.id}:${asset.version}`} actorId={actorId}
     artwork={{collectionId:selected.id,collectionVersion:manifest.collection.version,assetId:asset.id,assetVersion:asset.version}}/>}
   {!official && canManage && asset?.sprite && manifest.collection.version===selected.headVersion && !selected.archived &&
     <div className="grid justify-items-start gap-1">
       <p className="text-sm">{retired ? "This sprite is retired. You can make it available again." : "Remove this sprite from new choices. Saved characters and maps keep the version they use."}</p>
       <button type="button" className={button} disabled={busy} onClick={()=>{
         if(retired || window.confirm(`Delete ${asset.name} from the sprite choices? Saved work keeps this artwork. You can restore it here.`)) {
           void run(()=>changeSpriteAvailability(asset,retired));
         }
       }}>{retired ? "Restore sprite" : "Delete sprite"}</button>
     </div>}
 </section>}
 {asset&&file&&!file.name.toLowerCase().endsWith(".zip")&&!updating&&!preview&&!privateSpritesOnly&&<label className="block my-3"><input type="checkbox" checked={manifest.version===3} onChange={event=>setSpriteFormat(event.target.checked)}/> Use this artwork for character or creature sprites</label>}
 {asset?.sprite&&<SpriteArtworkEditor key={asset.id} actorId={actorId} asset={{...asset,sprite:asset.sprite}} change={editAsset} frozen={busy||!!preview||!!selected} imageUrl={spriteImageUrl}/>}
 {asset&&<><fieldset disabled={busy||!!selected}><label>Asset name<input className="st-control" value={asset.name} onChange={e=>editAsset({...asset,name:e.target.value})}/></label><ArtworkTagsInput label="Asset genres" values={asset.genres} onChange={v=>editAsset({...asset,genres:v})}/><ArtworkTagsInput label="Asset tags" values={asset.tags} onChange={v=>editAsset({...asset,tags:v})}/><label>Artwork kind<select aria-label="Artwork kind" className="st-control" value={asset.kind} onChange={e=>editAsset({...asset,kind:e.target.value as PackageAsset["kind"]})} disabled={!!preview||!!asset.sprite}><option value="tile-sheet">Terrain / tile sheet</option><option value="object-sheet">Object sheet</option></select></label><details open={!asset.sprite&&!selected}><summary>Sheet slicing</summary><p>Source: {asset.width}×{asset.height}px. Pixels never change the map&apos;s physical grid.</p><div className="flex flex-wrap gap-3">{(["width","height","margin","spacing","columns","rows"] as const).map(key=><label key={key}>Slice {key}<input aria-label={`Slice ${key}`} className="st-control w-24" type="number" disabled={!!preview} min={key==="margin"||key==="spacing"?0:1} value={asset.slicing[key]} onChange={e=>slice(key,Number(e.target.value))}/></label>)}<label>Frame pixels<select aria-label="Frame pixels" className="st-control" disabled={!!preview} value={asset.slicing.framePixels} onChange={e=>slice("framePixels",Number(e.target.value))}>{[32,64,128].map(n=><option key={n}>{n}</option>)}</select></label></div></details>{needsImageLicense&&<div className="mt-4"><h3>Required for image validation</h3>{licenseField("creator")}{licenseField("name")}</div>}<details className="mt-4"><summary>Source and usage rights</summary>{!needsImageLicense&&licenseField("creator")}{!needsImageLicense&&licenseField("name")}{(["copyright","url","source","credits","terms"]as const).map(licenseField)}<label>Artwork acquisition<select aria-label="Artwork acquisition" className="st-control" value={asset.license.cost} onChange={e=>editAsset({...asset,license:{...asset.license,cost:e.target.value as ArtworkLicense["cost"]}})}><option value="unknown">Needs review</option><option value="no-cost">No-cost rights</option><option value="purchased">Purchased license</option></select></label>{(["display","modify","recipients","export"]as const).map(key=><label className="block" key={key}><input type="checkbox" aria-label={`License permits ${key}`} checked={asset.license[key]} onChange={e=>editAsset({...asset,license:{...asset.license,[key]:e.target.checked}})}/> License permits {key}</label>)}</details></fieldset>
 {(preview||selected)&&<div className="my-3 overflow-auto rounded border border-white/20 bg-slate-800"><Image unoptimized loading="eager" onLoad={()=>setPreviewError("")} onError={()=>setPreviewError("The artwork preview did not load. Reload the retained preview. If it still fails, keep the original file and ask an administrator to check private artwork storage.")} width={asset.slicing.columns*asset.slicing.framePixels} height={asset.slicing.rows*asset.slicing.framePixels} className="h-auto max-h-80 w-auto max-w-full object-contain" style={{imageRendering:"pixelated"}} alt={`Artwork preview: ${asset.name}`} src={preview?`/api/artwork/image?preview=${preview.id}&asset=${asset.id}`:`/api/artwork/image?collection=${selected!.id}&collectionVersion=${manifest.collection.version}&asset=${asset.id}&version=${asset.version}`}/>{previewError&&<p role="alert">{previewError}</p>}</div>}
 <details className="mt-4"><summary>Frame names, categories and object footprints</summary><p>Frames {framePage*32+1}–{Math.min(asset.frames.length,(framePage+1)*32)} of {asset.frames.length}. Anchors are fractions of the logical object footprint.</p><fieldset disabled={busy||!!selected}>{asset.frames.slice(framePage*32,(framePage+1)*32).map(f=><div key={f.index} className="my-3 grid gap-2 rounded border border-white/15 p-3 sm:grid-cols-3">{(["name","category","subcategory"]as const).map(key=><label key={key}>Frame {f.index} {key}<input aria-label={`Frame ${f.index} ${key}`} className="st-control" value={f[key]} onChange={e=>editAsset({...asset,frames:asset.frames.map(v=>v.index===f.index?{...v,[key]:e.target.value}:v)})}/></label>)}{(["footprint","anchor"]as const).flatMap(key=>[0,1].map(n=><label key={`${key}${n}`}>Frame {f.index} {key} {n===0?"X":"Y"}<input aria-label={`Frame ${f.index} ${key} ${n===0?"X":"Y"}`} className="st-control" type="number" step={key==="anchor"?.05:1} min={key==="anchor"?0:1} max={key==="anchor"?1:128} value={f[key][n]} onChange={e=>editAsset({...asset,frames:asset.frames.map(v=>v.index===f.index?{...v,[key]:v[key].map((x,i)=>i===n?Number(e.target.value):x)} as typeof f:v)})}/></label>))}</div>)}</fieldset><button className={button} disabled={!framePage} onClick={()=>setFramePage(v=>v-1)}>Previous frames</button><button className={button} disabled={(framePage+1)*32>=asset.frames.length} onClick={()=>setFramePage(v=>v+1)}>Next frames</button></details></>}
 {manifest.version===2&&<section aria-label="Construction definitions"><h3>Kits and templates</h3>{manifest.constructions.map((d,n)=><details key={d.id} open><summary>{d.name} - {d.kind}, version {d.version}</summary><p>{d.document.width} by {d.document.height} cells; {d.document.objects.length} objects. Exact artwork and body pins are retained.</p><fieldset disabled={busy||!!selected}><label>Replace construction {n+1} arrangement<input aria-label={`Replace construction ${n+1} arrangement`} type="file" accept=".json" onChange={e=>{const file=e.target.files?.[0];if(file)void run(()=>replaceArrangement(n,file));e.target.value="";}}/></label>{(["name","description","creator","source","terms"]as const).map(field=><label className="block" key={field}>Construction {n+1} {field}<textarea aria-label={`Construction ${n+1} ${field}`} className="st-control" value={d[field]} onChange={e=>editConstruction(n,{[field]:e.target.value})}/></label>)}<ArtworkTagsInput label={`Construction ${n+1} genres`} values={d.genres} onChange={genres=>editConstruction(n,{genres})}/>{(["display","modify","recipients","export"]as const).map(field=><label className="block" key={field}><input type="checkbox" aria-label={`Construction ${n+1} permits ${field}`} checked={d[field]} onChange={e=>editConstruction(n,{[field]:e.target.checked})}/> Construction terms permit {field}</label>)}</fieldset></details>)}</section>}
 {preview&&updateBase&&asset&&(()=>{const old=updateBase.assets.find(row=>row.id===asset.id);if(!old)return null;
 const image=(edition:number,version:number)=>"/api/artwork/image?collection="+updateBase.collection.id+"&collectionVersion="+edition+"&asset="+asset.id+"&version="+version;
 return <section className="my-4 grid gap-3" aria-label="Compare artwork versions"><h3>Compare artwork versions</h3>
   <p>Importing saves a new edition for review. Publishing offers that edition for future choices. Existing assignments keep their exact versions.</p>
   <div className="grid gap-3 sm:grid-cols-2">
     <div><h4>Saved version {old.version}</h4><Image unoptimized src={image(updateBase.collection.version,old.version)} alt="Saved artwork" loading="eager" width={300} height={180} className="h-44 w-full object-contain"/>
       <p>{old.width} × {old.height} px · {old.slicing.columns} × {old.slicing.rows} frames</p>
       <p>{old.sprite&&`${old.sprite.bodyFamily} · ${old.sprite.alignment} · `}{old.sprite?.clips.length??old.animations.length} animation clips · {old.autotiles.length} connection rules</p>
       <p>First piece footprint {old.frames[0].footprint.join(" × ")}</p></div>
     <div><h4>Proposed version {asset.version}</h4><Image unoptimized src={"/api/artwork/image?preview="+preview.id+"&asset="+asset.id} alt="Proposed artwork" loading="eager" width={300} height={180} className="h-44 w-full object-contain"/>
       <p>{asset.width} × {asset.height} px · {asset.slicing.columns} × {asset.slicing.rows} frames</p>
       <p>{asset.sprite&&`${asset.sprite.bodyFamily} · ${asset.sprite.alignment} · `}{asset.sprite?.clips.length??asset.animations.length} animation clips · {asset.autotiles.length} connection rules</p>
       <p>First piece footprint {asset.frames[0].footprint.join(" × ")}</p></div>
   </div></section>;})()}
 {preview&&<button className="st-button mt-4" disabled={busy} onClick={()=>{void run(commit);}}>Import collection</button>}
 {selected&&canManage&&<div className="mt-5 space-y-3"><button className={button} disabled={busy||manifest.collection.version!==selected.headVersion} onClick={prepareUpdate}>Prepare collection update</button>{!official&&<button className={button} disabled={busy} onClick={()=>{void run(()=>command("archive",{archived:!selected.archived}));}}>{selected.archived?"Restore collection":"Archive collection"}</button>}<a className={button} href={`/api/artwork/collections?id=${selected.id}&version=${manifest.collection.version}&export=1`}>Export exact version</a>{<button className="st-button" disabled={busy||selected.archived} onClick={()=>{if(window.confirm(official?"Publish this exact artwork version? Confirm the creator, source, license and rights for every image.":"Confirm the rights review for this private artwork version? Check the recorded creator, source, license and rights. Share access separately for any recipient."))void run(()=>command("publish",{version:manifest.collection.version,reviewedLicense:true}));}}>{official?"Review license and publish":"Review rights for sharing"}</button>}<details><summary>Share an exact version</summary><p>People with access to a saved map or appearance can see its artwork. Use these settings to share it for other projects. Source package download includes original artwork and requires explicit permission and license terms.</p><label>Share with username<input className="st-control" value={recipient} onChange={e=>setRecipient(e.target.value)}/></label><label>Recipient access<select aria-label="Recipient access" className="st-control" value={grantAccess} onChange={e=>setGrantAccess(e.target.value as typeof grantAccess)}><option value="view">View collection only</option><option value="use">Use in new creations</option><option value="use-and-export">Use in new creations and export source package</option><option value="revoked">Revoke collection access and new use</option></select></label><button className={button} disabled={busy||!recipient} onClick={()=>{void run(async()=>{const target=await artworkApi<{id:string;revision:number}>(actorId,`/api/artwork/collections?id=${selected.id}&version=${manifest.collection.version}&recipient=${encodeURIComponent(recipient)}`);await command("grant",{version:manifest.collection.version,recipientId:target.id,revision:target.revision,access:grantAccess});});}}>Update recipient access</button></details></div>}
 {feedbackAt==="collection"&&canManage&&feedback}</CardPanel>}{!canManage&&error&&<p role="alert">{error}</p>}</section>;
}
