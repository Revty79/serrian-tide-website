import type {MapDocument} from "./map-document";
import {featurePoints,segmentDistance,type GeographicPoint,type MapGeographicFeature} from "./map-geography";
const epsilon=.000001;
export function sameNetworkPoint(a:GeographicPoint,b:GeographicPoint,document:Pick<MapDocument,"wrapEastWest"|"width">){let dx=a.x-b.x;if(document.wrapEastWest)dx-=Math.round(dx/document.width)*document.width;return Math.abs(dx)<epsilon&&Math.abs(a.y-b.y)<epsilon;}
export function snapNetworkPoint(document:MapDocument,layer:string,point:GeographicPoint,tolerance:number){
 let best=point,distance=tolerance;
 for(const feature of document.geography??[])if(feature.kind==="route"&&feature.layer===layer&&feature.visible)for(const vertex of feature.points){const offset=document.wrapEastWest?Math.round((point.x-vertex.x)/document.width)*document.width:0,p={x:vertex.x+offset,y:vertex.y},d=Math.hypot(p.x-point.x,p.y-point.y);if(d<distance){distance=d;best=p;}}
 if(best!==point)return best;

 for(const feature of document.geography??[])if(feature.layer===layer&&feature.visible&&feature.kind==="route")for(let n=1;n<feature.points.length;n++){
  const a=feature.points[n-1],b=feature.points[n],offset=document.wrapEastWest?Math.round((point.x-(a.x+b.x)/2)/document.width)*document.width:0,dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((point.x-offset-a.x)*dx+(point.y-a.y)*dy)/length)):0,candidate={x:a.x+offset+t*dx,y:a.y+t*dy},d=Math.hypot(candidate.x-point.x,candidate.y-point.y);
  if(d<distance){distance=d;best=candidate;}
 }
 return best;
}
/** Insert explicit shared vertices when a snapped branch touches an existing
 * path. Other layers stay independent for bridges/overpasses. */
export function joinNetwork(document:MapDocument,created:MapGeographicFeature):MapGeographicFeature[]{
 if(created.kind!=="route")return document.geography??[];let checks=0;
 return(document.geography??[]).map(feature=>{
  if(feature.kind!=="route"||feature.layer!==created.layer||feature.id===created.id)return feature;
  const points:GeographicPoint[]=[];
  for(let n=1;n<feature.points.length;n++){
   const a=feature.points[n-1],b=feature.points[n];points.push(a);const insert:{point:GeographicPoint;along:number}[]=[];
   for(const source of created.points){if(++checks>1048576)throw Error("Joining this path exceeds the bounded junction allowance. Finish a shorter path or use a separate layer.");const offset=document.wrapEastWest?Math.round(((a.x+b.x)/2-source.x)/document.width)*document.width:0,p={x:source.x+offset,y:source.y};if(!sameNetworkPoint(a,p,document)&&!sameNetworkPoint(b,p,document)&&segmentDistance(p,a,b)<epsilon)insert.push({point:p,along:Math.hypot(p.x-a.x,p.y-a.y)});}
   insert.sort((a,b)=>a.along-b.along);for(const item of insert)if(!sameNetworkPoint(points.at(-1)!,item.point,document))points.push(item.point);
  }
  points.push(feature.points.at(-1)!);if(points.length>256)throw Error("The existing path has reached its 256-vertex allowance. Split it before adding this branch.");return{...feature,points};
 });
}
export function moveNetworkJunction(document:MapDocument,selected:MapGeographicFeature,at:GeographicPoint,dx:number,dy:number,tolerance:number):MapGeographicFeature[]{
 if(selected.kind!=="route")throw Error("Choose a path junction.");const closest=selected.points.map(point=>({point,distance:Math.hypot(point.x-at.x,point.y-at.y)})).sort((a,b)=>a.distance-b.distance)[0];if(closest.distance>tolerance)throw Error("Start the drag on a path corner or junction.");
 return(document.geography??[]).map(feature=>feature.kind==="route"&&feature.layer===selected.layer?{...feature,points:feature.points.map(p=>sameNetworkPoint(p,closest.point,document)?{x:p.x+dx,y:p.y+dy}:p)}:feature);
}
/** Curve each section independently so shared junctions and endpoints stay exact. */
export function curveNetworkPath(document:MapDocument,feature:MapGeographicFeature):MapGeographicFeature{
 if(feature.kind!=="route")throw Error("Choose an editable path.");const other=(document.geography??[]).filter(f=>f.id!==feature.id&&f.kind==="route"&&f.layer===feature.layer),fixed=new Set([0,feature.points.length-1]);
 let checks=0;feature.points.forEach((p,n)=>{if(other.some(f=>featurePoints(f).some(q=>{if(++checks>1048576)throw Error("Curving this path exceeds the bounded junction allowance. Split or simplify the path first.");return sameNetworkPoint(p,q,document);})))fixed.add(n);});
 const indexes=[...fixed].sort((a,b)=>a-b),points:GeographicPoint[]=[];
 for(let section=1;section<indexes.length;section++){
  const part=feature.points.slice(indexes[section-1],indexes[section]+1);if(!points.length)points.push(part[0]);
  for(let n=1;n<part.length;n++){const a=part[n-1],b=part[n];points.push({x:.75*a.x+.25*b.x,y:.75*a.y+.25*b.y},{x:.25*a.x+.75*b.x,y:.25*a.y+.75*b.y});}points.push(part.at(-1)!);
 }
 if(points.length>256)throw Error("Curving this path would exceed 256 editable vertices. Keep this path or split it first.");return{...feature,points};
}
