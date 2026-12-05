import type {MapDocument} from "@/features/map-rendering/map-document";
import {formatMapDistance} from "@/features/map-rendering/map-scale";

export function PixelMapScale({document,zoom}:{document:MapDocument;zoom:number}){
 if(!document.calibration)return <span>Uncalibrated · no physical distances</span>;
 const c=document.calibration,raw=100/(64*zoom)*c.x,power=10**Math.floor(Math.log10(raw)),amount=[5,2,1].map(n=>n*power).find(n=>n<=raw)??power/2,pixels=amount/c.x*64*zoom;
 return <span className="inline-flex flex-col align-middle" aria-label="Physical map scale"><span style={{width:pixels,borderBottom:"2px solid currentColor",borderLeft:"1px solid currentColor",borderRight:"1px solid currentColor",height:5}}/><span>{formatMapDistance(amount,c.unit)} horizontally{c.x!==c.y?` · ${formatMapDistance(amount/c.x*c.y,c.unit)} vertically`:""}</span></span>;
}
