import type {MapDocument} from "@/features/map-rendering/map-document";
import {convert} from "@/features/map-rendering/map-grid";
import {formatMapDistance} from "@/features/map-rendering/map-scale";

export function PixelMapScale({document,zoom}:{document:MapDocument;zoom:number}){
 if(!document.calibration)return <span>Uncalibrated · no physical distances</span>;
 const c=document.calibration,unit=document.displayUnit??c.unit,x=convert(c.x,c.unit,unit),raw=100/(64*zoom)*x,power=10**Math.floor(Math.log10(raw)),amount=[5,2,1].map(n=>n*power).find(n=>n<=raw)??power/2,pixels=amount/x*64*zoom;
 const format=(v:number)=>document.displayUnit?Number(v.toPrecision(4))+" "+unit:formatMapDistance(v,c.unit);
 return <span className="inline-flex flex-col align-middle" aria-label="Physical map scale"><span style={{width:pixels,borderBottom:"2px solid currentColor",borderLeft:"1px solid currentColor",borderRight:"1px solid currentColor",height:5}}/><span>{format(amount)} horizontally{c.x!==c.y?` · ${format(amount/c.x*c.y)} vertically`:""}</span></span>;
}
