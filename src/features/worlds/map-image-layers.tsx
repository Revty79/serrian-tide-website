"use client";
import {useState} from "react";
import {mapDocument,type MapDocument} from "@/features/map-rendering/map-document";
import type {PackageAsset} from "@/features/map-rendering/artwork-package";
import {containImage,moveImage,newImagePlane,setImages,type ImagePlane} from "@/features/map-rendering/map-images";
import {MapImagePicker} from "./map-image-picker";

export function ImagePlacement({map,source,value,onChange}:{map:{width:number;height:number};source:{width:number;height:number};value:ImagePlane;onChange:(value:ImagePlane)=>void}){
 const [aspect,setAspect]=useState(true);
 function update(p:Partial<ImagePlane>){onChange({...value,...p});}
 return <div className="space-y-2">
  <button type="button" className="st-button" onClick={()=>update({...containImage(map,source),angle:0})}>Fit image to map</button>
  <p>{source.width} × {source.height} source pixels · {+value.width.toFixed(4)} × {+value.height.toFixed(4)} cells</p>
  <label>Working detail<select aria-label="Working detail" className="st-control" value={value.detail} onChange={e=>update({detail:Number(e.target.value) as ImagePlane["detail"]})}>
   <option value="1024">Small · 1,024 px</option><option value="2048">Standard · 2,048 px</option><option value="4096">High · 4,096 px</option>
  </select></label>
  <p>These are maximum sizes. Smaller sources keep their resolution. Atlas can lower detail when layers share memory.</p>
  <label>Image sampling<select className="st-control" value={value.sampling} onChange={e=>update({sampling:e.target.value as ImagePlane["sampling"]})}>
   <option value="smooth">Smooth illustration</option><option value="nearest">Sharp pixel art</option>
  </select></label>
  <details><summary>Custom image position and size</summary>
   <p>Measure from the upper left in logical cells. Rotation uses the center. Moving the image leaves locations, grids and gameplay information in place.</p>
   <label><input type="checkbox" checked={aspect} onChange={e=>setAspect(e.target.checked)}/> Keep source proportions</label>
   <div className="grid grid-cols-2 gap-2">
    {(["x","y","width","height","angle","opacity"] as const).map(field=><label key={field}>Image {field}
     <input className="st-control w-full" type="number" step={field==="opacity"?.05:"any"} value={value[field]} min={field==="angle"?-360:field==="opacity"?0:field==="width"||field==="height"?.000001:-262144} max={field==="angle"?360:field==="opacity"?1:262144} onChange={e=>{
      const n=Number(e.target.value);
      update({[field]:n,...aspect&&field==="width"?{height:n*source.height/source.width}:aspect&&field==="height"?{width:n*source.width/source.height}:{}});
     }}/>
    </label>)}
   </div>
   <label><input type="checkbox" checked={value.flipX} onChange={()=>update({flipX:!value.flipX})}/> Flip horizontally</label>
   <label><input type="checkbox" checked={value.flipY} onChange={()=>update({flipY:!value.flipY})}/> Flip vertically</label>
  </details>
 </div>;
}

export function MapImageLayers({doc,actorId,disabled,apply}:{doc:MapDocument;actorId:string;disabled:boolean;apply:(doc:MapDocument,label:string)=>void}){
 const [selected,setSelected]=useState(""),[edit,setEdit]=useState<ImagePlane>(),[adding,setAdding]=useState<"add"|"replace">();
 const [error,setError]=useState("");
 const images=doc.images??[],current=images.find(p=>p.id===selected)??images[0];
 const source=doc.artwork.find(a=>a.id===current?.artwork)?.image;
 function choose(id:string){setSelected(id);setAdding(undefined);setEdit(undefined);setError("");}
 function save(next:MapDocument,label:string,id=current?.id){
  try{apply(mapDocument.parse(next),label);choose(id??"");}catch(e){setError((e as Error).message);}
 }
 function patch(values:Partial<ImagePlane>,label:string){
  if(!current||current.locked&&values.locked!==false&&values.visible===undefined)return;
  save(setImages(doc,images.map(p=>p===current?{...p,...values}:p)),label);
 }
 function insert(asset:PackageAsset){
  try{
   if(adding==="replace"&&current&&!current.locked&&current.visible){
    if(!window.confirm("Replace this image and match the new proportions at the current width? All locations and gameplay information stay fixed."))return;
    const replacement={...current,artwork:asset.id,height:current.width*asset.height/asset.width};
    save(setImages(doc,images.map(p=>p===current?replacement:p),asset),"Replace image");
   }else if(adding==="add"){
    const p=newImagePlane(doc,asset,false);
    save(setImages(doc,[...images,p],asset),"Add image",p.id);
   }
  }catch(e){setError((e as Error).message);}
 }
 return <details className="mb-3 border-b border-current/25 pb-2"><summary>Image layers ({images.length}/8)</summary>
  <fieldset disabled={disabled} className="space-y-2">
   <p>Drawing uses the active drawing layer. Images have separate controls.</p>
   {current&&source&&<>
    <label>Selected image<select aria-label="Selected image" className="st-control" value={current.id} onChange={e=>choose(e.target.value)}>
     {images.map(p=><option key={p.id} value={p.id}>{p.name} · {p.at?"above "+doc.layers[p.at-1].name:"background"}{p.locked?" · locked":""}{p.visible?"":" · hidden"}</option>)}
    </select></label>
    <button type="button" className="st-button" onClick={()=>patch({visible:!current.visible},"Image visibility")}>{current.visible?"Hide image":"Show image"}</button>
    <button type="button" className="st-button" onClick={()=>patch({locked:!current.locked},"Image lock")}>{current.locked?"Unlock image":"Lock image"}</button>
    {adding?null:(current.locked||!current.visible)?<p>Show and unlock this image to change it. Hiding is a display choice. Use protected access for private information.</p>:<>
     <label><input type="checkbox" checked={current.protected} onChange={()=>patch({protected:!current.protected},"Image protection")}/> Protected access only</label>
     <div className="flex flex-wrap gap-1">
      <button type="button" className="st-button" onClick={()=>save(moveImage(doc,current.id,1),"Raise image")}>Raise image</button>
      <button type="button" className="st-button" onClick={()=>save(moveImage(doc,current.id,-1),"Lower image")}>Lower image</button>
      <button type="button" className="st-button" onClick={()=>{setEdit(current);setAdding(undefined);}}>Edit image</button>
      <button type="button" className="st-button" disabled={images.length>=8} onClick={()=>{
       const copy={...current,id:crypto.randomUUID(),name:current.name.slice(0,75)+" copy"};
       save(setImages(doc,[...images,copy]),"Duplicate image",copy.id);
      }}>Duplicate image</button>
      <button type="button" className="st-button" onClick={()=>{setAdding("replace");setEdit(undefined);}}>Replace image</button>
      <button type="button" className="st-button" onClick={()=>{if(window.confirm("Remove this layer from the map? The library original remains available."))save(setImages(doc,images.filter(p=>p!==current)),"Remove image","");}}>Remove image</button>
     </div>
     {edit&&edit.id===current.id&&edit.artwork===current.artwork&&<>
      <label>Image layer name<input className="st-control" maxLength={80} value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></label>
      <ImagePlacement map={doc} source={source} value={edit} onChange={setEdit}/>
      <button type="button" className="st-button is-primary" onClick={()=>patch({...edit,protected:current.protected},"Transform image")}>Apply image changes</button>
      <button type="button" className="st-button" onClick={()=>setEdit(undefined)}>Cancel image changes</button>
     </>}
    </>}
   </>}
   {!adding&&images.length<8&&<button type="button" className="st-button" onClick={()=>{setAdding("add");setEdit(undefined);}}>Add image</button>}
   {adding&&<><p>{adding==="add"?"Add an image above the drawing layers.":"Choose the replacement."}</p>
    <MapImagePicker actorId={actorId} disabled={disabled} choose={insert}/>
    <button type="button" className="st-button" onClick={()=>setAdding(undefined)}>Cancel upload</button></>}
   {error&&<p role="alert">{error}</p>}
  </fieldset>
 </details>;
}
