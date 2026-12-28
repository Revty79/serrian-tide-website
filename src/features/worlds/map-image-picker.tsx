"use client";
import Image from "next/image";
import {useEffect,useRef,useState} from "react";
import {artworkPackage,type ArtworkPackage,type PackageAsset} from "@/features/map-rendering/artwork-package";
import {artworkApi} from "./artwork-client";
import {buildContextArtwork,ownArtworkLicense} from "./artwork-intake";
import {readImage} from "./context-artwork-upload";
import {MapLibraryPicker} from "./map-library-picker";

function imagePreview(manifest:ArtworkPackage,asset:PackageAsset){
 return "/api/artwork/image?collection="+manifest.collection.id+"&collectionVersion="+manifest.collection.version+"&asset="+asset.id+"&version="+asset.version;
}
type Upload={image:Awaited<ReturnType<typeof readImage>>;preview:string;commit:string;checked?:ArtworkPackage;url:string};
export function MapImagePicker({actorId,disabled,choose}:{actorId:string;disabled:boolean;choose:(asset:PackageAsset,preview:string)=>void}){
 const [upload,setUpload]=useState<Upload>();
 const [creator,setCreator]=useState(""),[own,setOwn]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef(false);
 useEffect(()=>{if(upload)return ()=>URL.revokeObjectURL(upload.url);},[upload]);
 async function select(file:File){
  setBusy(true);setError("");setUpload(undefined);setOwn(false);
  try{
   const image=await readImage(file,false);
   setUpload({image,preview:crypto.randomUUID(),commit:crypto.randomUUID(),url:URL.createObjectURL(file)});
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function submit(run:Upload){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");
  try{
   if(!run.checked){
    const {file,source,collectionId,assetId,name}=run.image;
    const {asset,manifest}=buildContextArtwork({source,collectionId,assetId,name:name||"Map image",
      purpose:{kind:"map",category:"Map images",family:"local",use:"object"},license:ownArtworkLicense(creator.trim(),false)});
    asset.mapImage=1;
    const form=new FormData();form.set("image",file);form.set("manifest",JSON.stringify(artworkPackage.parse(manifest)));
    const response=await artworkApi<{stage?:{manifest:ArtworkPackage}}>(actorId,"/api/artwork/imports?official=0&original=1&sprite=0&requestId="+run.preview,"POST",form);
    if(!response.stage)throw Error("Could not verify this image. Keep your original and try again.");
    run.checked=response.stage.manifest;
   }
   await artworkApi(actorId,"/api/artwork/collections","POST",{action:"commit",requestId:run.commit,previewId:run.preview,manifest:run.checked});
   choose(run.checked.assets[0],imagePreview(run.checked,run.checked.assets[0]));
  }catch(e){setError((e as Error).message+" Your original file is unchanged. Retry or select a different image.");}
  finally{pending.current=false;setBusy(false);}
 }
 return <fieldset className="space-y-2" disabled={disabled||busy}>
  <label>Choose map image<input className="st-control" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
    const file=e.target.files?.[0];e.target.value="";if(file)void select(file);
  }}/></label>
  <p>PNG, JPEG or WebP up to 8 MiB, 8,192 pixels per side and 16,777,216 pixels total. Atlas keeps the original in your private artwork library. People who can see the layer can see its working image.</p>
  {upload&&<>
    <Image unoptimized src={upload.url} alt="Selected map preview" width={upload.image.source.width} height={upload.image.source.height} className="max-h-52 w-full object-contain"/>
    <p>{upload.image.name} · {upload.image.source.width} × {upload.image.source.height} pixels. Working images use up to 4,096 pixels on the longest side. Atlas reduces detail to fit the display budget.</p>
    <label>Creator credit<input className="st-control" disabled={!!upload.checked} maxLength={160} value={creator} onChange={e=>setCreator(e.target.value)}/></label>
    <label><input type="checkbox" disabled={!!upload.checked} checked={own} onChange={e=>setOwn(e.target.checked)}/> I created this artwork and can use it here.</label>
    <button type="button" className="st-button" disabled={!creator.trim()||!own} onClick={()=>void submit(upload)}>Save image to my library</button>
  </>}
  {busy&&<p role="status">Checking image…</p>}
  {error&&<p role="alert">{error}</p>}
  <details><summary>Choose from my library</summary><MapLibraryPicker actorId={actorId} purpose="maps">{item=>
   item.manifest.assets.filter(a=>a.mapImage&&!item.archivedAssetIds?.includes(a.id)).map(a=>
    <button type="button" key={a.id} className="st-button" onClick={()=>choose(a,imagePreview(item.manifest,a))}><Image unoptimized src={imagePreview(item.manifest,a)} alt="" width={64} height={64} className="h-14 w-14 object-contain"/>Use {a.name} · {a.width} × {a.height}</button>)
  }</MapLibraryPicker></details>
 </fieldset>;
}
