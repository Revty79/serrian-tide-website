"use client";

import { ChevronDown, ChevronUp, Grip, Minus, SlidersHorizontal, X } from "lucide-react";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { snap, visibleBox, type Bounds, type Placement } from "./layout";

export function ToolWindow({id,label,box,area,level,hidden,patch,activate,remove,children}:{
  id:string; label:string; box: Placement; area:Bounds; level:number; hidden:boolean;
  patch:(delta:Partial<Placement>)=>void; activate:()=>void; remove:(minimize:boolean)=>void; children:ReactNode;
}) {
  const [options, setOptions] = useState(false);
  const place = visibleBox(box,area);
  const drag = useRef<{source:typeof place; x:number; y:number; resize:boolean; moved:boolean; pointer:number} | null>(null);

  function begin(event:PointerEvent, resize:boolean) {
    if (event.button !== 0 || box.pinned || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { source:place,x:event.clientX,y:event.clientY,resize,moved:false,pointer:event.pointerId };
  }
  function move(event:PointerEvent) {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId) return;
    const dx = event.clientX-state.x, dy = event.clientY-state.y;
    if (Math.abs(dx)+Math.abs(dy)<3 && !state.moved) return;
    state.moved = true;
    const from = state.source;
    if (state.resize) patch({dock:"free",x:from.x,y:from.y,width:Math.min(area.width-from.x,Math.max(312,from.width+dx)),height:Math.min(area.height-from.y,Math.max(175,from.height+dy))});
    else patch({dock:"free",x:Math.max(0,Math.min(area.width-from.width,from.x+dx)),y:Math.max(0,Math.min(area.height-from.height,from.y+dy))});
  }
  function end() {
    if (drag.current?.moved && !drag.current.resize) patch({dock:snap(place,area)});
    drag.current = null;
  }
  const pointer = { onPointerMove:move, onPointerUp:end, onPointerCancel:()=>{ drag.current=null; } };
  return <section className="ct-tool" aria-label={label} data-tool={id} hidden={hidden} tabIndex={-1}
    style={{left:place.x,top:place.y,width:place.width,height:place.height,zIndex:level,backgroundColor:`color-mix(in srgb,var(--st-surface) ${box.opacity}%,transparent)`}}
    onFocusCapture={activate} onPointerDownCapture={activate}>
    <header>
      <h2 className="ct-grab" onPointerDown={event=>begin(event,false)} {...pointer}>{label}{box.pinned && " · pinned"}</h2>
      <button className="st-button" aria-label={`Arrange ${label}`} aria-expanded={options&&!box.folded} onClick={()=>{
        setOptions(!options || box.folded); patch({folded:false});
      }}><SlidersHorizontal size={16}/></button>
      <button className="st-button" aria-label={`${box.folded?"Expand":"Collapse"} ${label}`} onClick={()=>patch({folded:!box.folded})}>
        {box.folded ? <ChevronDown size={16}/> : <ChevronUp size={16}/>}</button>
      <button className="st-button" aria-label={`Minimize ${label}`} onClick={()=>remove(true)}><Minus size={16}/></button>
      <button className="st-button" aria-label={`Close ${label}`} onClick={()=>remove(false)}><X size={16}/></button>
    </header>
    <div className="ct-scroll" hidden={box.folded}>
      {options && <fieldset className="ct-arrange">
        <legend>Window settings</legend>
        <button className="st-button" aria-pressed={box.pinned} onClick={()=>patch({pinned:!box.pinned})}>{box.pinned ? "Unpin" : "Pin in place"}</button>
        {(["left","right","bottom","free"] as const).map(dock=><button key={dock} disabled={box.pinned} className="st-button"
          aria-pressed={dock===box.dock} onClick={()=>patch({dock})}>{dock==="free"?"Float":`Dock ${dock}`}</button>)}
        {(["x","y","width","height","opacity"] as const).map(k=><label key={k} className="st-field">
          {{x:"Horizontal",y:"Vertical",width:"Width",height:"Height",opacity:"Opacity"}[k]} · {box[k]}
          <input type="range" disabled={box.pinned && k!=="opacity"} value={box[k]} step={k==="opacity"?1:4}
            min={{x:0,y:0,width:312,height:175,opacity:76}[k]} max={{x:area.width-place.width,y:area.height-place.height,width:area.width,height:area.height,opacity:100}[k]}
            onChange={event=>patch({[k]:Number(event.target.value),...(k==="opacity"?{}:{dock:"free"})})}/>
        </label>)}
        <button className="st-button is-primary" onClick={()=>setOptions(false)}>Done</button>
      </fieldset>}
      {children}
    </div>
    {!box.pinned && !box.folded && <div className="ct-size" aria-hidden="true" onPointerDown={event=>begin(event,true)} {...pointer}><Grip size={18}/></div>}
  </section>;
}
