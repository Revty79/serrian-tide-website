"use client";
import {informationPresets,type InformationTool} from "@/features/map-rendering/map-information";
import type {MapMechanics} from "@/features/map-rendering/map-mechanics";
import {PixelMapMechanicsFields} from "./pixel-map-mechanics-fields";

export type InformationState={mapId:string;visible:boolean;value:MapMechanics;tool?:InformationTool};
export function MapInformationTools({state,set,disabled,selected,paint}:{state:InformationState;set:(s:InformationState)=>void;disabled:boolean;selected:number;paint:(value:MapMechanics|null)=>void}){
 return <details className="mb-3"><summary>Gameplay information</summary>
  <p>Paint properties on the active drawing layer. Moving an image leaves these properties in place. Zoom in to see individual cells.</p>
  <label><input type="checkbox" checked={state.visible} onChange={e=>set({...state,visible:e.target.checked,tool:e.target.checked?state.tool:undefined})}/> Show gameplay overlay</label>
  {state.visible&&<p>Red walls · Gold doors · Blue water · Green open · Purple other</p>}
  <fieldset disabled={disabled}>
   <label>Property preset<select aria-label="Property preset" className="st-control" value={Object.keys(informationPresets).find(key=>informationPresets[key]===state.value)??""} onChange={e=>set({...state,value:informationPresets[e.target.value]??{}})}>
    <option value="">Custom</option>{Object.keys(informationPresets).map(name=><option key={name}>{name}</option>)}
   </select></label>
   <PixelMapMechanicsFields cells label="Cell properties" value={state.value} onChange={value=>set({...state,value})}/>
   {(["brush","line","erase"] as const).map(tool=><button key={tool} type="button" className={tool===state.tool?"st-button is-primary":"st-button"} aria-pressed={tool===state.tool} onClick={()=>set({...state,visible:true,tool})}>Property {tool}</button>)}
   <button type="button" className="st-button" onClick={()=>set({...state,tool:undefined})}>Return to drawing</button>
   <p>Return to drawing, select cells with a rectangle or polygon, then apply properties to that selection.</p>
   <button type="button" className="st-button" disabled={!selected} onClick={()=>paint(state.value)}>Apply to {selected} cells</button>
   <button type="button" className="st-button" disabled={!selected} onClick={()=>paint(null)}>Erase selected properties</button>
  </fieldset>
 </details>;
}
