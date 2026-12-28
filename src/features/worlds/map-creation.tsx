"use client";

import {calibration,standardGrid,type Unit,type MapGrid} from "@/features/map-rendering/map-grid";
import Image from "next/image";
import {MapImagePicker} from "./map-image-picker";
import {ImagePlacement} from "./map-image-layers";
import {containImage,newImagePlane,setImages,type ImagePlane} from "@/features/map-rendering/map-images";
import type {PackageAsset} from "@/features/map-rendering/artwork-package";
import {useId, useState} from "react";
import {emptyMap,mapDocument,type MapDocument} from "@/features/map-rendering/map-document";
import {instantiateTemplate} from "@/features/map-rendering/map-construction-library";
import {hasGeographicTerrain,isCelestialFamily,MAP_FAMILY_LABELS,type MapFamily} from "@/features/map-rendering/map-family";
import {bundledArtwork,bundledArtworkPin} from "@/features/map-rendering/bundled-artwork";
import {creationLimits,linkedDimension,recommendedSize,sizeProblem,startingSizes} from "@/features/map-rendering/map-start";
import type {MapDraft} from "@/features/map-rendering/map-edit";
import {PixelMapHelp} from "./pixel-map-help";
import {MapLibraryPicker} from "./map-library-picker";
import styles from "./pixel-map-workspace.module.css";


export function MapCreation({index,actorId,disabled,create,setError,availableMapFamilies,blockedMapFamilies}:{
 index:{largeMaps?:boolean;construction?:boolean;structures?:boolean;connections?:boolean;bundled?:boolean};
 actorId:string;disabled:boolean;create:(name:string,draft:MapDraft,description?:string)=>void;
 setError:(error:string)=>void;availableMapFamilies:MapFamily[];blockedMapFamilies:MapFamily[];
}){
 const [mode,setMode]=useState<"scratch"|"image"|"template">("scratch");
 const [preview,setPreview]=useState("");
 const [asset,setAsset]=useState<PackageAsset>(),[placement,setPlacement]=useState<ImagePlane>();
 const [paper,setPaper]=useState("#efe2bc"),[transparent,setTransparent]=useState(true);
 const [newName, setNewName] = useState(""), [newFamily, setNewFamily] = useState<MapDocument["family"]>("local"), [newWidth, setNewWidth] = useState(64), [newHeight, setNewHeight] = useState(64);
 const[newSettlementType,setNewSettlementType]=useState("village");
 const[newUnit,setNewUnit]=useState<"none"|Unit>("none"),[newPhysicalWidth,setNewPhysicalWidth]=useState(1000000),[newPhysicalHeight,setNewPhysicalHeight]=useState(1000000),[newWrap,setNewWrap]=useState(false),[newBackground,setNewBackground]=useState("blank");
 const [independent,setIndependent]=useState(false),[axis,setAxis]=useState<"width"|"height">("width");
 const [grid,setGrid]=useState<MapGrid|undefined>();
 const physicalWidth=independent||axis==="width"?newPhysicalWidth:newPhysicalHeight*newWidth/newHeight;
 const physicalHeight=independent||axis==="height"?newPhysicalHeight:newPhysicalWidth*newHeight/newWidth;
 const newCelestial=isCelestialFamily(newFamily);
 const mapFamilyAvailabilityId = useId();
 function selectNewMapType(family: MapDocument["family"]) {
  const sky = isCelestialFamily(family);
  setPlacement(undefined);setNewFamily(family);setCustom(false);setRatio(null);
  const [width,height]=recommendedSize(family,!!index.largeMaps);
  setNewWidth(width);setNewHeight(height);
  if (sky !== newCelestial) {
    setNewUnit("none");
    setNewBackground("blank");
    setNewPhysicalWidth(sky ? 1 : 1000000);
    setNewPhysicalHeight(sky ? 1 : 1000000);
  }
 }
 const [ratio,setRatio]=useState<number|null>(null);
 const [custom,setCustom]=useState(false);
 const creationBounds=creationLimits(newFamily,!!index.largeMaps);
 const problem=sizeProblem(newFamily,newWidth,newHeight,!!index.largeMaps);
 function dimensions(w:number,h:number,source:"exact"|"width"|"height"="exact"){
  if(source==="exact")setRatio(current=>current===null?null:w/h);
  else if(ratio&&w>0&&h>0){
   if(source==="width")h=linkedDimension(w,ratio,source);
   else w=linkedDimension(h,ratio,source);
  }
  setNewWidth(w);setNewHeight(h);setCustom(source!=="exact");
  if(asset&&placement&&newWidth&&newHeight&&w&&h){
   for(const fill of [false,true]){
    const old=containImage({width:newWidth,height:newHeight},asset,fill);
    if(!placement.angle&&placement.x===old.x&&placement.y===old.y&&placement.width===old.width&&placement.height===old.height){
     const next=containImage({width:w,height:h},asset,fill);
     setPlacement({...placement,...(Math.max(next.width,next.height)>262144?containImage({width:w,height:h},asset):next)});
     break;
    }
   }
  }
 }
 function newMapDocument(){const document=emptyMap(crypto.randomUUID(),newFamily,newWidth,newHeight);if(hasGeographicTerrain(newFamily))document.geographicView={presentation:"illustrated"};if(index?.construction)document.constructionVersion=2;if(newFamily==="settlement"&&index?.structures){document.structuresVersion=1;document.settlementType=newSettlementType;}if(newFamily!=="tactical"&&newUnit!=="none"){document.calibration=calibration(physicalWidth/newWidth,physicalHeight/newHeight,newUnit);if(newUnit!==document.calibration.unit)document.displayUnit=newUnit;}if(grid)document.grid=grid;if(newFamily==="world"&&newWrap)document.wrapEastWest=true;if(mode==="scratch"&&newBackground!=="blank"&&index?.largeMaps)document.layers[0].background={artwork:"starter",frame:Number(newBackground)};if(mode==="scratch"&&newCelestial&&index?.bundled){const sky=bundledArtwork.find(pack=>pack.slug==="celestial")!,terrain=bundledArtwork.find(pack=>pack.slug==="terrain")!;document.artwork=[bundledArtworkPin(sky),bundledArtworkPin(terrain)];document.layers[0].background={artwork:terrain.asset.id,frame:15};}
  if(!transparent)document.paper=paper;
  if(mode==="image"){
   if(!asset)throw Error("Choose an image first.");
   const plane=placement??newImagePlane(document,asset,true);
   return mapDocument.parse(setImages(document,[plane],asset));
  }
  return mapDocument.parse(document);
 }
 return (
      <details className={styles.createMap}><summary>Create a map</summary>
        <div className="my-3 flex flex-wrap gap-2" role="group" aria-label="How to create a map">
          <button type="button" className={mode==="scratch"?"st-button is-primary":"st-button"} aria-pressed={mode==="scratch"} onClick={()=>setMode("scratch")}>Start from scratch</button>
          {index.largeMaps&&<button type="button" className={mode==="image"?"st-button is-primary":"st-button"} aria-pressed={mode==="image"} onClick={()=>setMode("image")}>Import existing map</button>}
          {index.connections && <button type="button" className={mode==="template"?"st-button is-primary":"st-button"} aria-pressed={mode==="template"} onClick={()=>setMode("template")}>Use a template</button>}
        </div>
        {mode==="template" ? <div className={styles.createForm}>
          <label>New map name<input className="st-control" maxLength={160} value={newName} onChange={e=>setNewName(e.target.value)}/></label>
          <p>Choose a template to make an independent copy. You can edit it without changing the original.</p>
          <MapLibraryPicker actorId={actorId} purpose="kits">{collection=>{
            const { manifest } = collection;
            if (manifest.version!==2) return null;
            const definitions=manifest.constructions.filter(def=>def.kind==="template");
            return definitions.length ? definitions.map(def=>{
              const unavailable=!availableMapFamilies.includes(def.document.family)||def.document.artwork.some(a=>collection.archivedAssetIds?.includes(a.id));
              return <div key={def.id} className="flex flex-wrap items-center gap-2">
                <strong>{def.name}</strong> {MAP_FAMILY_LABELS[def.document.family]} · {def.document.width} × {def.document.height}
                {unavailable ? <p>This template requires an unavailable map type or artwork.</p> :
                  <button type="button" className="st-button is-primary" disabled={disabled} onClick={()=>{
                    try {
                      const copy=instantiateTemplate(def,{instanceId:crypto.randomUUID(),kind:"template",definitionId:def.id,definitionVersion:def.version,collectionId:manifest.collection.id,collectionVersion:manifest.collection.version});
                      create(newName.trim()||def.name,copy,def.description);
                    } catch(error) {setError((error as Error).message);}
                  }}>Create from {def.name}</button>}
              </div>;
            }) : <p>This collection contains kits only. Choose one with a map template.</p>;
          }}</MapLibraryPicker>
        </div> : <form className={styles.createForm} onSubmit={event => {
          event.preventDefault();
          try {
           if(problem)throw Error(problem);
           const document=newMapDocument();
           if(mode==="image"&&!window.confirm("Create this map with a locked image and a separate drawing layer?"))return;
           create(newName.trim(),{document,bodies:{}});
          }
          catch (error) { setError((error as Error).message); }
        }}>
          {mode==="image"&&(!asset?<MapImagePicker actorId={actorId} disabled={disabled} choose={(a,url)=>{
            setPreview(url);setAsset(a);setRatio(null);setCustom(true);setPlacement(undefined);if(!newName)setNewName(a.name);
            const [w,h]=recommendedSize(newFamily,!!index.largeMaps),scale=Math.min(w/a.width,h/a.height);
            setNewWidth(Math.max(1,Math.round(a.width*scale)));setNewHeight(Math.max(1,Math.round(a.height*scale)));
          }}/>:<section><strong>{asset.name}</strong> · Locked background with an editable layer above it.
          {preview&&!problem&&<div className="relative my-2 max-w-full overflow-hidden rounded border border-current/25" style={{width:"min(100%,"+Math.min(560,264*newWidth/newHeight)+"px)",aspectRatio:newWidth+"/"+newHeight,backgroundColor:transparent?"#172028":paper}}>
            <Image unoptimized alt="Imported image placement preview" src={preview} width={asset.width} height={asset.height} className="absolute" style={placement?{
              left:100*placement.x/newWidth+"%",top:100*placement.y/newHeight+"%",width:100*placement.width/newWidth+"%",height:100*placement.height/newHeight+"%",maxWidth:"none",opacity:placement.opacity,transform:"rotate("+placement.angle+"deg) scale("+(placement.flipX?-1:1)+","+(placement.flipY?-1:1)+")",imageRendering:placement.sampling==="nearest"?"pixelated":"auto"
            }:{width:"100%",height:"100%",objectFit:"contain"}}/>
          </div>}
          <button type="button" className="st-button" onClick={()=>{setAsset(undefined);setPlacement(undefined);}}>Choose another image</button></section>)}
          <div className={styles.createFields}>
            <label>New map name<input className="st-control" placeholder="For example, Lantern Harbor" required maxLength={160} value={newName} onChange={event => setNewName(event.target.value)}/></label>
            <div>
              <div className={styles.fieldHeading}>
                <label htmlFor={`${mapFamilyAvailabilityId}-type`}>Map type</label>
                <PixelMapHelp topic="map types">
                  <p>Pick the kind of place you’re making. <strong>Planet or world</strong> suits continents and oceans, <strong>Settlement</strong> suits a village or city, and <strong>Interior</strong> suits rooms and floors.</p>
                  <p>Choose <strong>Underground</strong> for a dungeon or tunnels, <strong>Ship, station or vehicle</strong> for ships, stations, and vehicles, and <strong>Tactical map</strong> when each square should represent exactly 3 feet.</p>
                </PixelMapHelp>
              </div>
              <select id={`${mapFamilyAvailabilityId}-type`} aria-describedby={blockedMapFamilies.length ? mapFamilyAvailabilityId : undefined} className="st-control" value={newFamily} onChange={event => selectNewMapType(event.target.value as MapDocument["family"])}>
                {availableMapFamilies.map(family => <option key={family} value={family}>{MAP_FAMILY_LABELS[family]}</option>)}
              </select>
            </div>
          </div>
          {blockedMapFamilies.length > 0 && <p id={mapFamilyAvailabilityId} className={styles.availability}>Ask the server owner to update Atlas to add {blockedMapFamilies.map(family => MAP_FAMILY_LABELS[family]).join(", ")}.</p>}
          {newFamily === "settlement" && index.structures && <label>Settlement type<input aria-label="Settlement type" className="st-control" list="atlas-settlement-types" maxLength={80} value={newSettlementType} onChange={event => setNewSettlementType(event.target.value)}/><datalist id="atlas-settlement-types">{["village", "town", "city", "modern urban area", "military installation", "science-fiction colony", "custom"].map(type => <option key={type}>{type}</option>)}</datalist></label>}
          <div className={styles.fieldHeading}><strong>Size and starting surface</strong><PixelMapHelp topic="size and scale">
            <p>Width and height count the squares you can draw on. Start small if you’re unsure. You can resize a saved map later from <strong>Properties panel</strong>.</p>
            <p>Set a real-world width and height if distance matters. Leave the scale unset for a sketch. A tactical map already uses 3-foot squares.</p>
          </PixelMapHelp></div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Suggested dimensions">
            {startingSizes(newFamily, !!index.largeMaps).map(([w,h],i)=>{
              const chosen=!custom&&newWidth===w&&newHeight===h;
              return <button key={w} type="button" aria-pressed={chosen} className={chosen?"st-button is-primary":"st-button"} onClick={()=>dimensions(w,h)}>
                {(newFamily==="world"?["Small World","Medium World","Large World","Extra Large World"]:["Small","Standard","Large"])[i]} · {w} × {h}
              </button>;
            })}
            <button type="button" className={custom?"st-button is-primary":"st-button"} aria-pressed={custom} onClick={()=>{setCustom(true);document.getElementById(mapFamilyAvailabilityId+"-width")?.focus();}}>Custom</button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label><input type="checkbox" disabled={!!problem&&ratio===null} checked={ratio!==null} onChange={e=>setRatio(e.target.checked?newWidth/newHeight:null)}/> Lock map proportions</label>
            <button type="button" className="st-button" disabled={!newWidth||!newHeight} onClick={()=>{dimensions(newHeight,newWidth);setCustom(true);}}>Swap width and height</button>
            {ratio!==null&&<small>Linked sizes round to whole cells.</small>}
          </div>
          <div className={styles.sizeFields}>
            <label>Width in cells<input id={mapFamilyAvailabilityId+"-width"} className="st-control" type="number" required min={1} max={creationBounds.width} value={newWidth||""} onChange={event => dimensions(Number(event.target.value),newHeight,"width")}/></label>
            <label>Height in cells<input className="st-control" type="number" required min={1} max={creationBounds.height} value={newHeight||""} onChange={event => dimensions(newWidth,Number(event.target.value),"height")}/></label>
            {mode==="scratch"&&index.largeMaps && <label>Starting terrain<select aria-label="Starting terrain" className="st-control" value={newBackground} onChange={event => setNewBackground(event.target.value)}>
              <option value="blank">Blank</option><option value="5">Deep ocean</option><option value="4">Water</option><option value="0">Grassland</option><option value="2">Sand</option><option value="11">Snow</option>
            </select></label>}
          </div>
          {problem?<p role="alert">{problem}</p>:<div className="flex flex-wrap items-center gap-4">
            <div className="flex h-24 w-44 items-center justify-center rounded-md bg-black/35 p-2">
              <div role="img" aria-label={`Map proportions ${newWidth} by ${newHeight}`} className="rounded-sm bg-cyan-400/30 outline outline-cyan-200/80" style={{width:Math.min(160,80*newWidth/newHeight),aspectRatio:newWidth+"/"+newHeight}}/>
            </div>
            <div aria-live="polite"><strong>{newWidth} × {newHeight} cells</strong> · {newWidth===newHeight?"Square":newWidth>newHeight?"Landscape":"Portrait"}<br/>{(newWidth*newHeight).toLocaleString("en-US")} cells total</div>
          </div>}
          <label><input type="checkbox" checked={transparent} onChange={e=>setTransparent(e.target.checked)}/> Transparent background</label>
          {!transparent&&<label>Background color<input type="color" value={paper} onChange={e=>setPaper(e.target.value)}/></label>}
          {mode==="image"&&asset&&!problem&&<ImagePlacement map={{width:newWidth,height:newHeight}} source={asset} value={placement??newImagePlane(emptyMap(crypto.randomUUID(),newFamily,newWidth,newHeight),asset,true)} onChange={setPlacement}/>}
          <div className={styles.creationExtras}>
            {newFamily === "tactical" ? <p>Each square represents 3 feet by 3 feet.</p> : <label>Physical units<select aria-label="Physical units" className="st-control" value={newUnit} onChange={event => setNewUnit(event.target.value as typeof newUnit)}>
              <option value="none">{newCelestial ? "Illustrative" : "No physical scale"}</option>
              {newCelestial ? <><option value="au">Astronomical units</option><option value="ly">Light-years</option></> : <><option value="m">Metres</option><option value="ft">Feet</option><option value="yd">Yards</option><option value="mi">Miles</option><option value="km">Kilometers</option></>}
            </select></label>}
            {newFamily !== "tactical" && newUnit !== "none" && <>
              <label><input type="checkbox" checked={independent} onChange={e=>{setNewPhysicalWidth(physicalWidth);setNewPhysicalHeight(physicalHeight);setIndependent(e.target.checked);}}/> Independent axes (can distort distances)</label>
              <label>Physical width<input className="st-control" type="number" required min={.001} max={1000000000*newWidth} step="any" value={physicalWidth} onChange={event => {setAxis("width");setNewPhysicalWidth(Number(event.target.value));}}/></label>
              <label>Physical height<input className="st-control" type="number" required min={.001} max={1000000000*newHeight} step="any" value={physicalHeight} onChange={event => {setAxis("height");setNewPhysicalHeight(Number(event.target.value));}}/></label>
            </>}
            {newFamily === "world" && index.largeMaps && <label className={styles.checkbox}><input type="checkbox" checked={newWrap} onChange={event => setNewWrap(event.target.checked)}/> Wrap east/west</label>}
          </div>
          <details><summary>Grid preferences</summary>
           <label>Starting grid<select aria-label="Starting grid" className="st-control" value={grid?grid.visible?grid.shape:"none":"auto"} onChange={e=>{
            const shape=e.target.value;
            setGrid(shape==="auto"?undefined:{...grid??standardGrid,visible:shape!=="none",shape:shape==="none"?"square":shape as MapGrid["shape"]});
           }}><option value="auto">Map default</option><option value="none">Hidden</option><option value="square">Square</option><option value="pointy">Pointy hex</option><option value="flat">Flat hex</option></select></label>
           {grid&&<><label>Grid spacing in cells<input type="number" step="any" min={.000001} className="st-control" value={grid.spacing} onChange={e=>setGrid({...grid,spacing:Number(e.target.value)})}/></label>
           {newFamily==="tactical"&&<button type="button" className="st-button" onClick={()=>setGrid({...grid,spacing:5/3})}>Use five-foot spacing</button>}
           <label><input type="checkbox" checked={grid.snap} onChange={e=>setGrid({...grid,snap:e.target.checked})}/> Snap to grid</label></>}
           <p>After creation, use Set scale to align the grid with points on your map.</p>
          </details>
          <div className={styles.createButtons}>
            <button className="st-button is-primary" disabled={disabled||!!problem||mode==="image"&&!asset}>{mode==="image"?"Create imported map":"Create map"}</button>
            <button type="button" className="st-button" onClick={() => { selectNewMapType("settlement"); setNewWidth(128); setNewHeight(128); }}>Start a settlement</button>
            <details><summary>Advanced size limits</summary><p>{newFamily==="world"?"New World maps support up to 1,024 cells on either side and 524,288 cells total. Existing larger maps keep their dimensions.":<>Up to {creationBounds.width} × {creationBounds.height} cells for this map type.</>} Large maps use more resources. The starting sizes above are recommended for everyday use.</p></details>
          </div>
        </form>}
      </details>
 );
}
