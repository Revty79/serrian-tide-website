"use client";
import {useState} from "react";
import {isCelestialFamily} from "@/features/map-rendering/map-family";
import {mapDocument,type MapDocument} from "@/features/map-rendering/map-document";
import {alignTacticalImage,calibration,convert,measure,standardGrid,type Unit,type MapGrid} from "@/features/map-rendering/map-grid";
import type {MapPoint} from "@/features/map-rendering/model";

export type Ruler={mapId:string;mode:"distance"|"intervals"|"measure";points:MapPoint[]};
const round=(n:number)=>Number(n.toPrecision(9));
export function MapCalibration({doc,mapId,gridVisible,ruler,setRuler,apply,zoom}:{doc:MapDocument;mapId:string;gridVisible:boolean;ruler?:Ruler;setRuler:(v?:Ruler)=>void;apply:(doc:MapDocument,label:string)=>void;zoom:(factor:number)=>void}){
 const tactical=doc.family==="tactical",sky=isCelestialFamily(doc.family);
 const c=doc.calibration,unit=doc.displayUnit??c?.unit??(sky?"au":"ft");
 const [entry,setEntry]=useState<Unit>(unit),[amount,setAmount]=useState(tactical?5:1),[intervals,setIntervals]=useState(1);
 const [mode,setMode]=useState<"width"|"height"|"axes"|"distance"|"intervals">("width");
 const [alignId,setAlignId]=useState("");
 const [height,setHeight]=useState(1),[error,setError]=useState("");
 const g=doc.grid??{...standardGrid,visible:gridVisible};
 const units=(sky?["au","ly"]:["ft","yd","mi","m","km"]).map(id=><option value={id} key={id}>{({ft:"Feet",yd:"Yards",mi:"Miles",m:"Meters",km:"Kilometers",au:"Astronomical units",ly:"Light-years"} as Record<string,string>)[id]}</option>);
 const [a,b]=ruler?.points??[],distance=a&&b?measure(a,b,null):0;
 function save(next:MapDocument,label:string){
  const valid=mapDocument.safeParse(next);
  if(!valid.success){setError("Check the distances, grid dimensions and display settings.");return;}
  setError("");apply(valid.data,label);
 }
 function grid(values:Partial<MapGrid>){save({...doc,grid:{...g,...values}},"Configure grid");}
 function begin(which:typeof mode){
  setMode(which);setError("");
  setRuler(which==="distance"||which==="intervals"?{mapId,mode:which,points:[]}:undefined);
 }
 function preview(){
  if(amount<=0||mode==="axes"&&height<=0)return;
  const align=mode==="intervals",two=align||mode==="distance";
  if(two&&(!distance||mode!==ruler?.mode)||align&&(!Number.isSafeInteger(intervals)||intervals<1))return;
  const spacing=distance/intervals;
  const scale=two?amount/(align?spacing:distance):amount/(mode==="height"?doc.height:doc.width);
  if(!Number.isFinite(scale)||!scale)return;
  const value=calibration(scale,mode==="axes"?height/doc.height:scale,entry);
  const next={...doc,calibration:value,displayUnit:entry};
  if(align)next.grid={...g,x:a.x,y:a.y,spacing,visible:true};
  return next;
 }
 const next=preview();
 return <div className="space-y-2">
  <p>{c?round(convert(c.x*doc.width,c.unit,unit))+" × "+round(convert(c.y*doc.height,c.unit,unit))+" "+unit:"No physical scale"}</p>
  {tactical&&<p>Each rules cell stays 3 feet square. Set illustrated grid spacing below. For five-foot squares, fit the image to 5/3 cells per interval.</p>}
  <label>Display distances in<select className="st-control" aria-label="Display distances in" value={unit} onChange={e=>save({...doc,displayUnit:e.target.value as Unit},"Change display units")}>{units}</select></label>
  <label><input type="checkbox" checked={doc.scaleBar!==false} onChange={e=>save({...doc,scaleBar:e.target.checked},"Scale bar")}/> Show scale bar</label>
  <button type="button" className="st-button" onClick={()=>setRuler({mapId,mode:"measure",points:[]})}>Measure distance</button>
  {ruler&&<div role="status">
   <p>{!a?"Click the start on the map.":!b?"Click the end on the map.":"Measured "+round(measure(a,b,c,unit))+" "+(c?unit:"cells")+". Click to start again."}</p>
   {a&&<p>Start {round(a.x)}, {round(a.y)} {b&&" · End "+round(b.x)+", "+round(b.y)}</p>}
   <button type="button" className="st-button" onClick={()=>setRuler()}>Stop measuring</button>
  </div>}
  {tactical&&!!doc.images?.length&&<details><summary>Align an illustrated tactical grid</summary>
   <p>Show and unlock the image, then pick two intersections on the same line or two hex centers. Correct any rotation using Edit image first. The first point stays fixed. Only this image changes size. Existing drawings, locations and gameplay stay in place.</p>
   <label>Image to align<select className="st-control" value={alignId} onChange={e=>setAlignId(e.target.value)}>
    <option value="">Select an unlocked image</option>
    {doc.images.filter(p=>p.visible&&!p.locked).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
   </select></label>
   <button type="button" className="st-button" disabled={!alignId} onClick={()=>begin("intervals")}>Choose grid endpoints</button>
   <label>Intervals between points<input className="st-control" type="number" min={1} value={intervals} onChange={e=>setIntervals(Number(e.target.value))}/></label>
   <label>Feet per illustrated interval<input className="st-control" type="number" min={.000001} step="any" value={amount} onChange={e=>setAmount(Number(e.target.value))}/></label>
   {distance>0&&ruler?.mode==="intervals"&&<p>New size · {round(100*amount*intervals/(3*distance))}% of current size. The edges may extend past the map.</p>}
   <button type="button" className="st-button" disabled={!distance||!alignId||ruler?.mode!=="intervals"} onClick={()=>{
    try{save(alignTacticalImage(doc,alignId,a,b,intervals,amount),"Align tactical image");setRuler();}catch(e){setError((e as Error).message);}
   }}>Confirm image alignment</button>
  </details>}
  {!tactical&&<details><summary>Set scale</summary>
   <p>Linear distances are approximate across a distorted world projection. Changing scale leaves artwork, landmarks and connections at their existing coordinates.</p>
   <label>Known measurement<select aria-label="Known measurement" className="st-control" value={mode} onChange={e=>begin(e.target.value as typeof mode)}>
    <option value="width">Map width</option><option value="height">Map height</option><option value="distance">Two points</option><option value="intervals">Illustrated grid intervals</option><option value="axes">Independent width and height</option>
   </select></label>
   {mode==="intervals"&&<><p>Choose two intersections along one line or adjacent hex centers in one direction. Align any rotated image first with Edit image.</p>
   <label>Number of intervals<input className="st-control" type="number" min={1} value={intervals} onChange={e=>setIntervals(Number(e.target.value))}/></label></>}
   {(mode==="distance"||mode==="intervals")&&<button className="st-button" type="button" onClick={()=>begin(mode)}>Pick points again</button>}
   <label>{mode==="intervals"?"Distance per interval":mode==="axes"?"Map width":"Known distance"}<input type="number" min={0} step="any" className="st-control" value={amount} onChange={e=>setAmount(Number(e.target.value))}/></label>
   {mode==="axes"&&<><label>Map height<input className="st-control" type="number" min={0} step="any" value={height} onChange={e=>setHeight(Number(e.target.value))}/></label><p>Different axis scales can distort distances and angles.</p></>}
   <label>Distance units<select aria-label="Distance units" className="st-control" value={entry} onChange={e=>setEntry(e.target.value as Unit)}>{units}</select></label>
   {next&&<p>Preview · {round(next.calibration.x)} × {round(next.calibration.y)} {next.calibration.unit} per cell</p>}
   <button type="button" className="st-button is-primary" disabled={!next} onClick={()=>{if(next){save(next,"Calibrate map");setRuler();}}}>Confirm scale</button>
   <button type="button" className="st-button" onClick={()=>{setRuler();setMode("width");}}>Cancel calibration</button>
   {c&&<button type="button" className="st-button" onClick={()=>{if(window.confirm("Remove the physical scale and retain all map coordinates?"))save({...doc,calibration:null},"Clear calibration");}}>Clear scale</button>}
  </details>}
  <details><summary>Grid and snapping</summary>
   <label>Grid shape<select className="st-control" aria-label="Grid shape" value={g.shape} onChange={e=>grid({shape:e.target.value as MapGrid["shape"]})}><option value="square">Square</option><option value="pointy">Pointy hex</option><option value="flat">Flat hex</option></select></label>
   <p>Snap measurements and precision placements to square intersections or hex centers. Terrain still uses native squares. Zoom in if lines are too close.</p>
   <button className="st-button" type="button" onClick={()=>zoom(1.5)}>Zoom in to align</button>
   <label><input type="checkbox" checked={gridVisible} onChange={e=>grid({visible:e.target.checked})}/> Show grid</label>
   <label><input type="checkbox" checked={g.snap} onChange={e=>grid({snap:e.target.checked})}/> Snap placements</label>
   {c&&<label>Interval in {unit}<input className="st-control" type="number" step="any" min={0} value={round(convert(g.spacing*c.x,c.unit,unit))} onChange={e=>grid({spacing:convert(Number(e.target.value),unit,c.unit)/c.x})}/></label>}
   {tactical&&<button type="button" className="st-button" onClick={()=>grid({spacing:5/3})}>Five-foot grid</button>}
   {(["spacing","x","y","thickness","opacity"] as const).map(key=><label key={key}>Grid {key}<input type="number" step="any" className="st-control" value={g[key]} onChange={e=>grid({[key]:Number(e.target.value)})}/></label>)}
   <label>Grid color<input type="color" value={g.color} onChange={e=>grid({color:e.target.value})}/></label>
   {a&&<button type="button" className="st-button" onClick={()=>grid({x:a.x,y:a.y})}>Use measured start as grid origin</button>}
  </details>
  {error&&<p role="alert">{error}</p>}
 </div>;
}
