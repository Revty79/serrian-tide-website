import {joinNetwork,snapNetworkPoint,moveNetworkJunction} from "./map-network";
import {mapDocument,type MapTileValue} from "./map-document";
import {featurePoints,featureBounds,terrainOutline,moveGeographicFeature,polygonArea,polygonContains,segmentDistance,MapTerrainIndex,type MapConstructionSketch,type MapGeographicFeature} from "./map-geography";
import type {MapDraft,MapAutotile} from "./map-edit";
import type {MapPoint} from "./model";
import {extendFloorPath,floorPlanName,floorRectangle,openingRectangle,supportsFloorPlans,type FloorPlanRole} from "./floor-plan";
import {stockWallMaterial} from "./floor-plan-walls";
import {isCelestialFamily} from "./map-family";
import type { TerrainIllustration } from "./geographic-presentation";

export type ConstructionTool="construct-route"|"move-junction"|"construct-terrain"|"construct-boundary"|"construct-label"|"construct-marker"|"select-feature"|"move-feature"|"move-vertex";
export const constructionTools:readonly ConstructionTool[]=["construct-route","move-junction","construct-terrain","construct-boundary","construct-label","construct-marker","select-feature","move-feature","move-vertex"];

export function terrainOutlinePointAt(sketch: MapConstructionSketch, point: MapPoint, tolerance: number, wrapWidth?: number) {
 let closest: number | undefined;
 let bestDistance = tolerance;
 for (const [index, corner] of sketch.points.entries()) {
  let dx = point.x - corner.x;
  if (wrapWidth) dx -= Math.round(dx / wrapWidth) * wrapWidth;
  const distance = Math.hypot(dx, point.y - corner.y);
  if (distance <= bestDistance) { closest = index; bestDistance = distance; }
 }
 return closest;
}

export function moveTerrainOutlinePoint(sketch: MapConstructionSketch, index: number, point: MapPoint, document: MapDraft["document"]): MapConstructionSketch {
 const original = sketch.points[index];
 const { width, height, wrapEastWest } = document;
 if (!original || point.x < 0 || point.x > width || point.y < 0 || point.y > height) return sketch;
 const x = point.x + (wrapEastWest ? Math.round((original.x - point.x) / width) * width : 0);
 const y = point.y;
 if (x < -width || x > width * 2 || sketch.points.some(corner => corner.x === x && corner.y === y)) return sketch;
 const points = sketch.points.map((corner, at) => at === index ? {x, y} : corner);
 return { ...sketch, points };
}
export function editFeature(draft:MapDraft,id:string,update:(feature:MapGeographicFeature)=>MapGeographicFeature|null):MapDraft{
 const feature=draft.document.geography?.find(f=>f.id===id);if(!feature||draft.document.layers.find(l=>l.id===feature.layer)?.locked)throw Error("Choose a geographic feature on an unlocked layer.");
 const changed=update(structuredClone(feature));return{...draft,document:mapDocument.parse({...draft.document,geography:draft.document.geography!.flatMap(f=>f.id===id?changed?[changed]:[]:[f])})};
}

export function featureWithArtwork(feature: MapGeographicFeature, tile: MapTileValue, rule?: MapAutotile): MapGeographicFeature {
 if (feature.kind==="marker") return {...feature,tile};
 if (feature.kind!=="terrain"&&feature.kind!=="route") return feature;
 const next={...feature,tile};
 if (!rule?.frames.includes(tile.frame)) {
  delete next.transition;
  return next;
 }
 const sameRules=tile.artwork===feature.tile.artwork&&rule.frames.every((frame,index)=>frame===feature.transition?.frames[index]);
 const interiorFrame=sameRules?feature.transition?.interiorFrame??rule.interiorFrame:rule.interiorFrame;
 next.transition={
  frames:[...rule.frames],
  ...(rule.turns?{turns:[...rule.turns]}:{}),
  ...(interiorFrame!==undefined?{interiorFrame}:{}),
 };
 return next;
}
export function featureAt(draft:MapDraft,layer:string,point:MapPoint,tolerance:number){
 return[...(draft.document.geography??[])].reverse().find(f=>{
  if(!f.visible||f.layer!==layer)return false;
  const points=terrainOutline(f,isCelestialFamily(draft.document.family)),b=featureBounds(f);
  const at={...point,x:point.x+(draft.document.wrapEastWest?Math.round(((b.x0+b.x1)/2-point.x)/draft.document.width)*draft.document.width:0)};
  const closed=f.kind==="terrain"||f.kind==="boundary"&&f.closed;
  if(closed&&polygonContains(points,at.x,at.y))return true;
  if(closed&&segmentDistance(at,points.at(-1)!,points[0])<=tolerance)return true;
  return points.some(p=>Math.hypot(p.x-at.x,p.y-at.y)<=tolerance)||points.slice(1).some((p,n)=>segmentDistance(at,points[n],p)<=tolerance);
 });
}
export function featurePointer(draft:MapDraft,tool:ConstructionTool,layer:string,points:readonly MapPoint[],tile:MapTileValue,selected:string|undefined,tolerance:number,options?:{routeWidth?:number;snapRoutes?:boolean;roundTerrain?:boolean;closedBoundary?:boolean;illustration?:TerrainIllustration;transition?:MapAutotile;terrainProjection?:MapPoint}):{draft:MapDraft;selected?:string}{
 if(tool==="select-feature")return{draft,selected:featureAt(draft,layer,points.at(-1)!,tolerance)?.id};
 const point=points.at(-1)!;if(point.y<0||point.y>draft.document.height||point.x<0||point.x>draft.document.width)return{draft,selected};
 if(tool.startsWith("construct-")){
  if(draft.document.layers.find(l=>l.id===layer)?.locked)throw Error("Unlock the layer before constructing geography.");
  const kind=tool.slice(10) as "terrain"|"route"|"boundary"|"label"|"marker";
  if(draft.sketch&&(draft.sketch.floorPlan||draft.sketch.kind!==kind||draft.sketch.layer!==layer))throw Error("Finish or cancel the retained outline before starting another kind or layer.");
  const next=[...(draft.sketch?.points??[])],previous=next.at(-1);let x=point.x;
  const closed=kind==="boundary"&&(draft.sketch?draft.sketch.closed:options?.closedBoundary);
  if ((kind === "terrain"||closed) && draft.document.wrapEastWest && options?.terrainProjection) {
   // Keep the copy of the map the author actually clicked. The shortest
   // wrapped segment can invert an outline spanning more than half a world.
   x = kind === "terrain" ? Math.floor(options.terrainProjection.x) : options.terrainProjection.x;
   const width = draft.document.width;
   if (x < -width || x > 2 * width) return { draft, selected };
   const extent = [...next.map(point => point.x), x];
   if (Math.max(...extent) - Math.min(...extent) > width) throw Error("Keep the outline within one width of the world map.");
  } else if(previous&&draft.document.wrapEastWest)x+=Math.round((previous.x-x)/draft.document.width)*draft.document.width;
  if ((kind === "terrain"||closed) && next.some(corner => corner.x === x && corner.y === point.y)) return { draft, selected };
  if(next.length>=128)throw Error("Finish this outline; it has reached 128 corners.");const snapping=draft.sketch?.snapRoutes??options?.snapRoutes??true,chosenTransition=draft.sketch?draft.sketch.transition:options?.transition;const placed={x,y:point.y};next.push(kind==="route"&&snapping?snapNetworkPoint(draft.document,layer,placed,tolerance):placed);
  const illustration = kind === "terrain" ? (draft.sketch ? draft.sketch.illustration : options?.illustration) : undefined;
  return{draft:{...draft,sketch:{kind,layer,points:next,tile:draft.sketch?.tile??tile,...(closed?{closed:true}:{}),...(illustration?{illustration}:{}),...(kind==="terrain"&&(draft.sketch?draft.sketch.smooth:options?.roundTerrain)?{smooth:true}:{}),...(kind==="route"?{width:draft.sketch?.width??options?.routeWidth??3,snapRoutes:snapping,...(chosenTransition?{transition:{...(chosenTransition.interiorFrame!==undefined?{interiorFrame:chosenTransition.interiorFrame}:{}),frames:[...chosenTransition.frames],...(chosenTransition.turns?{turns:[...chosenTransition.turns]}:{})}}:{})}:{})}},selected};
 }
 const feature=(selected&&draft.document.geography?.find(f=>f.id===selected))||featureAt(draft,layer,points[0],tolerance);if(!feature)return{draft};
 let dx=point.x-points[0].x;if(draft.document.wrapEastWest)dx-=Math.round(dx/draft.document.width)*draft.document.width;const dy=point.y-points[0].y;
 const b=featureBounds(feature),start={...points[0],x:points[0].x+(draft.document.wrapEastWest?Math.round(((b.x0+b.x1)/2-points[0].x)/draft.document.width)*draft.document.width:0)};
 if(tool==="move-junction"){if(draft.document.layers.find(l=>l.id===feature.layer)?.locked)throw Error("Unlock the junction's layer before moving connected paths.");return{selected:feature.id,draft:{...draft,document:mapDocument.parse({...draft.document,geography:moveNetworkJunction(draft.document,feature,start,dx,dy,tolerance)})}};}
 return{selected:feature.id,draft:editFeature(draft,feature.id,f=>{
  if(tool==="move-feature")return moveGeographicFeature(f,dx,dy);
  const vertices=featurePoints(f),closest=vertices.map((p,n)=>({n,d:Math.hypot(p.x-start.x,p.y-start.y)})).sort((a,b)=>a.d-b.d)[0];if(closest.d>tolerance)throw Error("Start the drag on a corner. Zoom closer for precise editing.");
  return "points"in f?{...f,points:f.points.map((p,n)=>n===closest.n?{x:p.x+dx,y:p.y+dy}:p)}:{...f,point:{x:f.point.x+dx,y:f.point.y+dy}};
 })};
}
export function finishFeature(draft:MapDraft):{draft:MapDraft;id:string}{
 const sketch=draft.sketch;if(!sketch)throw Error("Click the map to start a feature.");
 if(sketch.floorPlan==="room")throw Error("Choose the opposite corner on the map to finish the room.");
 if(sketch.closed&&(sketch.points.length<3||Math.abs(polygonArea(sketch.points))<.000001))throw Error("Place at least three corners around the region so the boundary encloses an area.");
 if(!draft.document.layers.some(layer=>layer.id===sketch.layer&&layer.visible&&!layer.locked))throw Error("Show and unlock the outline's layer before finishing it.");
 const hidden=!!sketch.hiddenFloorPlan;
 const id=crypto.randomUUID(),common={id,layer:sketch.layer,name:hidden?"Secret passage":sketch.floorPlan?floorPlanName(sketch.floorPlan):sketch.kind==="label"?"New label":"New "+sketch.kind,classification:hidden?"Secret passage":"",geographyId:null,visible:true,protected:hidden,minZoom:.00001,maxZoom:8,...(sketch.floorPlan?{floorPlan:{role:sketch.floorPlan}}:{})};
 const sky=isCelestialFamily(draft.document.family);
 const feature:MapGeographicFeature=sketch.kind==="route"?{...common,kind:"route",points:sketch.points,tile:sketch.tile,width:sketch.width??3,...(sketch.transition?{transition:sketch.transition}:{})}:sketch.kind==="terrain"?{...common,kind:"terrain",points:sketch.points,tile:sketch.tile,...(sketch.smooth?{smooth:true}:{}),...(sketch.illustration?{illustration:sketch.illustration}:{})}:sketch.kind==="boundary"?{...common,kind:"boundary",points:sketch.points,closed:!!sketch.closed,color:"#e9dfbd",width:2}:sketch.kind==="label"?{...common,kind:"label",point:sketch.points[0],size:20,color:"#f4e5bd"}:{...common,kind:"marker",point:sketch.points[0],size:sky?40:24,tile:sketch.tile,...(sky?{showName:true}:{})};
 const geography=feature.floorPlan?insertFloorFeature(draft.document,feature):[...(sketch.kind==="route"&&sketch.snapRoutes!==false?joinNetwork(draft.document,feature):draft.document.geography??[]),feature];
 const document=mapDocument.parse({...draft.document,constructionVersion:2,geography});const next={...draft,document};delete next.sketch;return{draft:next,id};
}

const floorDrawOrder:Record<FloorPlanRole,number>={room:0,corridor:0,wall:1,door:2,window:2,opening:2,stairs:2};

function insertFloorFeature(document:MapDraft["document"],feature:MapGeographicFeature,additional:readonly MapGeographicFeature[]=[]){
 const features=[...document.geography??[]];
 const order=floorDrawOrder[feature.floorPlan!.role];
 const above=features.findIndex(other=>other.layer===feature.layer&&other.floorPlan&&floorDrawOrder[other.floorPlan.role]>order);
 features.splice(above<0?features.length:above,0,feature,...additional);
 return features;
}

export function floorBelowWalls(draft:MapDraft,wall:MapGeographicFeature,tile:MapTileValue):{draft:MapDraft;id:string}{
 if(wall.kind!=="route"||wall.floorPlan?.role!=="wall")throw Error("Select the walls around the floor first.");
 const layer=draft.document.layers.find(layer=>layer.id===wall.layer);
 if(!layer?.visible||layer.locked)throw Error("Show and unlock the wall's layer first.");
 if(!wall.visible)throw Error("Show the selected wall before laying a floor.");
 const geography=[...draft.document.geography??[]];
 const firstFloor=geography.findIndex(feature=>feature.layer===wall.layer&&feature.floorPlan);
 if(firstFloor<0||!geography.some(feature=>feature.id===wall.id))throw Error("The selected wall is no longer on this map.");
 const perimeter=enclosedWallOutline(wall,geography);
 const id=crypto.randomUUID();
 const floor:MapGeographicFeature={id,layer:wall.layer,kind:"terrain",name:"Floor inside walls",classification:"",geographyId:null,
  visible:wall.visible,protected:wall.protected,minZoom:wall.minZoom,maxZoom:wall.maxZoom,
  points:perimeter.map(({x,y})=>({x:x+.5,y:y+.5})),tile,floorPlan:{role:"room"}};
 geography.splice(firstFloor,0,floor);
 return {id,draft:{...draft,document:mapDocument.parse({...draft.document,geography})}};
}

export function roomWallOutline(room:MapGeographicFeature):MapPoint[]|undefined{
 if(room.kind!=="terrain"||room.floorPlan?.role!=="room"||room.points.length!==4)return;
 const {x0,y0,x1,y1}=featureBounds(room);
 if(Math.abs(polygonArea(room.points))!==(x1-x0)*(y1-y0)||
  !room.points.every(point=>(point.x===x0||point.x===x1)&&(point.y===y0||point.y===y1)))return;
 const left=Math.floor(x0),top=Math.floor(y0),right=Math.ceil(x1)-1,bottom=Math.ceil(y1)-1;
 if(left>=right||top>=bottom)return;
 return [{x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom},{x:left,y:top}];
}

export function wallsAroundRoom(draft:MapDraft,room:MapGeographicFeature,tile:MapTileValue):{draft:MapDraft;id:string}{
 const outline=roomWallOutline(room);
 if(!outline)throw Error("Choose a rectangular room to add walls around it.");
 const {document}=draft,layer=document.layers.find(layer=>layer.id===room.layer);
 if(!room.visible||!layer?.visible||layer.locked)throw Error("Show the room and unlock its layer before adding walls.");
 const geography=document.geography??[];
 if(!geography.some(feature=>feature.id===room.id))throw Error("The selected room is no longer on this map.");
 const starterVersion=document.artwork.find(art=>art.id==="starter")?.version;
 const paths=roomWallGaps(outline,geography,room,starterVersion);
 if(!paths.length)throw Error("This room already has a closed wall around it.");
 const features:MapGeographicFeature[]=paths.map(points=>({id:crypto.randomUUID(),layer:room.layer,kind:"route",name:`Walls around ${room.name}`.slice(0,160),classification:"",geographyId:null,
  visible:true,protected:room.protected,minZoom:room.minZoom,maxZoom:room.maxZoom,points,tile,width:1,floorPlan:{role:"wall"}}));
 const updated=insertFloorFeature(document,features[0],features.slice(1));
 return {id:features[0].id,draft:{...draft,document:mapDocument.parse({...document,geography:updated})}};
}

function roomWallGaps(outline:MapPoint[],geography:readonly MapGeographicFeature[],room:MapGeographicFeature,starterVersion?:number){
 type Range=[number,number];
 type Axis="x"|"y";
 const lines=new Map<string,[low:number,high:number,stock:boolean][]>();
 for(const wall of geography){
  if(wall.kind!=="route"||wall.floorPlan?.role!=="wall"||wall.layer!==room.layer||!wall.visible||wall.width!==1||
   wall.protected!==room.protected||wall.minZoom!==room.minZoom||wall.maxZoom!==room.maxZoom)continue;
  const stock=!!stockWallMaterial(wall.tile,starterVersion);
  for(let i=1;i<wall.points.length;i++){
   const start=wall.points[i-1],end=wall.points[i];
   const axis=start.x===end.x?"x":"y";
   const along=axis==="x"?"y":"x";
   if(start[axis]!==end[axis]||![start.x,start.y,end.x,end.y].every(Number.isInteger))continue;
   const key=`${axis}:${start[axis]}`;
   const ranges=lines.get(key)??[];
   ranges.push([Math.min(start[along],end[along]),Math.max(start[along],end[along]),stock]);
   lines.set(key,ranges);
  }
 }
 for(const ranges of lines.values())ranges.sort((a,b)=>a[0]-b[0]);
 function gaps(axis:Axis,line:number,start:number,end:number,stockOnly=false){
  let covered=Math.min(start,end);
  const limit=Math.max(start,end);
  const missing:Range[]=[];
  for(const [low,high,stock] of lines.get(`${axis}:${line}`)??[]){
   if(high<=covered||stockOnly&&!stock)continue;
   if(low>=limit)break;
   if(low>covered)missing.push([covered,low]);
   covered=Math.max(covered,high);
  }
  if(covered<limit)missing.push([covered,limit]);
  return missing;
 }

 // If an existing wall covers an entire neighboring side, extend that side to
 // the shared partition. The two authored room floors keep their own bounds.
 const [topLeft,,bottomRight]=outline;
 let {x:left,y:top}=topLeft;
 let {x:right,y:bottom}=bottomRight;
 function sharedLine(axis:Axis,line:number,outside:number,start:number,end:number){
  const unbuilt=gaps(axis,line,start,end);
  if(unbuilt.length!==1||unbuilt[0][0]!==start||unbuilt[0][1]!==end)return line;
  return !gaps(axis,line+outside,start,end,true).length?line+outside:line;
 }
 if(starterVersion===2){
  // Compare against the original bounds so the result is independent of side order.
  left=sharedLine("x",left,-1,topLeft.y,bottomRight.y);
  right=sharedLine("x",right,1,topLeft.y,bottomRight.y);
  top=sharedLine("y",top,-1,topLeft.x,bottomRight.x);
  bottom=sharedLine("y",bottom,1,topLeft.x,bottomRight.x);
 }
 const corners=[{x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom},{x:left,y:top}];
 const paths:MapPoint[][]=[];
 const samePoint=(a:MapPoint,b:MapPoint)=>a.x===b.x&&a.y===b.y;
 for(let i=1;i<corners.length;i++){
  const a=corners[i-1],b=corners[i],fixed=a.x===b.x?"x":"y",along=fixed==="x"?"y":"x";
  const ranges=gaps(fixed,a[fixed],a[along],b[along]);
  if(a[along]>b[along])ranges.reverse();
  for(const [low,high] of ranges){
   const cell=(value:number):MapPoint=>fixed==="x"?{x:a.x,y:value}:{x:value,y:a.y};
   const [start,end]=a[along]<b[along]?[cell(low),cell(high)]:[cell(high),cell(low)];
   const previous=paths.at(-1);
   if(previous&&samePoint(previous.at(-1)!,start))previous.push(end);
   else paths.push([start,end]);
  }
 }
 const first=paths[0],last=paths.at(-1);
 if(paths.length>1&&last&&samePoint(last.at(-1)!,first[0])){
  paths[0]=[...last,...first.slice(1)];
  paths.pop();
 }
 return paths;
}

function enclosedWallOutline(wall: Extract<MapGeographicFeature,{kind:"route"}>, geography:readonly MapGeographicFeature[]) {
 const endpoint = ({x,y}: MapPoint) => `${x},${y}`;
 const start = endpoint(wall.points[0]);
 let end = endpoint(wall.points.at(-1)!);
 const points = [...wall.points];
 if (start !== end) {
  const sections = new Map<string, { id:string; points:readonly MapPoint[] }[]>();
  for (const candidate of geography) {
   if (candidate.id === wall.id || candidate.kind !== "route" || candidate.floorPlan?.role !== "wall" ||
       candidate.layer !== wall.layer || !candidate.visible || candidate.protected !== wall.protected) continue;
   const first = endpoint(candidate.points[0]), last = endpoint(candidate.points.at(-1)!);
   if (first === last) continue;
   for (const [key, oriented] of [[first, candidate.points], [last, [...candidate.points].reverse()]] as const) {
    const choices = sections.get(key) ?? [];
    choices.push({ id:candidate.id, points:oriented });
    sections.set(key, choices);
   }
  }
  const used = new Set<string>();
  while (end !== start) {
   const choices = sections.get(end)?.filter(section => !used.has(section.id)) ?? [];
   if (choices.length !== 1) throw Error("The walls need to form one closed outline. Join the ends at the same corner or select a closed wall around the room.");
   const next = choices[0];
   used.add(next.id);
   points.push(...next.points.slice(1));
   end = endpoint(points.at(-1)!);
   if (points.length > 129) throw Error("This floor has too many corners. Fill a smaller room at a time.");
  }
 }
 points.pop();
 if (points.length < 3 || Math.abs(polygonArea(points)) < .000001) throw Error("The walls must enclose an area before you can lay a floor.");
 return points;
}

function floorPortalPosition(document:MapDraft["document"],layer:string,point:MapPoint):MapPoint{
 if(!document.geography?.some(f=>f.visible&&f.layer===layer&&f.floorPlan?.role==="wall"))return point;
 const terrain=new MapTerrainIndex(document);
 const wall=(x:number,y:number)=>terrain.featureAtCell(layer,x,y)?.floorPlan?.role==="wall";
 if(wall(point.x,point.y))return point;
 const adjacent=[{x:point.x,y:point.y-1},{x:point.x+1,y:point.y},{x:point.x,y:point.y+1},{x:point.x-1,y:point.y}];
 const supported=adjacent.filter(({x,y})=>wall(x,y)&&(wall(x-1,y)&&wall(x+1,y)||wall(x,y-1)&&wall(x,y+1)));
 return supported.length===1?supported[0]:point;
}

export function floorPlanPointer(draft:MapDraft,role:FloorPlanRole,layerId:string,start:MapPoint,end:MapPoint,tile:MapTileValue,width:number,hidden=false):{draft:MapDraft;id?:string;overlaps:number}{
 const {document,sketch}=draft;
 const layer=document.layers.find(layer=>layer.id===layerId);
 if(!supportsFloorPlans(document.family)||!layer?.visible||layer.locked)throw Error("Choose a visible, unlocked layer on a detailed map.");
 if(sketch&&(sketch.floorPlan!==role||sketch.layer!==layerId||!!sketch.hiddenFloorPlan!==hidden))throw Error("Finish or cancel the retained outline before starting another kind or layer.");
 if(hidden&&role!=="door"&&role!=="corridor")throw Error("Choose a door or passage for a hidden connection.");
 if([start,end].some(({x,y})=>!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=document.width||y>=document.height))throw Error("Choose a floor-plan cell inside the map.");
 if(role==="wall"||role==="corridor"){
  const points=extendFloorPath(sketch?.points??[start],end);
  if(points.length>128)throw Error("Finish this path before adding more than 128 corners.");
  return {draft:{...draft,sketch:{kind:"route",floorPlan:role,layer:layerId,points,tile:sketch?.tile??tile,width:role==="wall"?1:sketch?.width??width,snapRoutes:false,...(hidden?{hiddenFloorPlan:true}:{})}},overlaps:0};
 }
 const corner=sketch?.points[0]??start;
 if(role==="room"&&!sketch&&start.x===end.x&&start.y===end.y)return {draft:{...draft,sketch:{kind:"terrain",floorPlan:"room",layer:layerId,points:[corner],tile}},overlaps:0};
 const portal=(role==="door"||role==="window")?floorPortalPosition(document,layerId,end):end;
 const points=role==="opening"?openingRectangle(start,end):floorRectangle(role==="room"?corner:portal,portal);
 const feature:MapGeographicFeature={id:crypto.randomUUID(),layer:layerId,kind:"terrain",points,name:hidden?"Secret door":floorPlanName(role),classification:hidden?"Secret door":"",geographyId:null,visible:true,protected:hidden,minZoom:.00001,maxZoom:8,tile:sketch?.tile??tile,floorPlan:{role}};
 const bounds=featureBounds(feature);
 const overlaps=(role==="room"?document.geography??[]:[]).filter(other=>{
  if(other.layer!==layerId||!other.visible||other.floorPlan?.role!=="room")return false;
  const placed=featureBounds(other);
  return placed.x0<bounds.x1&&placed.x1>bounds.x0&&placed.y0<bounds.y1&&placed.y1>bounds.y0;
 }).length;
 const next={...draft,document:mapDocument.parse({...document,constructionVersion:2,geography:insertFloorFeature(document,feature)})};
 delete next.sketch;
 return {draft:next,id:feature.id,overlaps};
}
