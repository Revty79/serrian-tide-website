import { MAP_FAMILY_BOUNDS, type MapFamily } from "./map-family";

type Size = readonly [width: number, height: number];
const square = (...sizes: number[]): Size[] => sizes.map(size => [size, size]);
const rooms: Size[] = [[24,16],[48,32],[96,64]];
const choices: Record<MapFamily, Size[]> = {
  tactical: [[24,18],[40,30],[80,60]], building: rooms, interior: rooms,
  mobile: rooms, underground: [[64,48],[128,96],[256,192]], local: square(32,64,128),
  settlement: [[128,96],[256,192],[512,384]], regional: [[256,192],[512,384],[1024,768]],
  continental: [[256,128],[512,256],[1024,512]],
  world: [[128,64],[256,128],[512,256],[1024,512]],
  galaxy: square(256,512,1024), "star-system": square(128,256,512),
  constellation: square(64,128,256), "sky-chart": square(128,256,512),
};

// Standard new canvases only. Existing documents, resize, history and portable
// artwork use the technical bounds, including earlier large World maps.
export function creationLimits(family: MapFamily, largeMaps = true) {
  const available = largeMaps ? MAP_FAMILY_BOUNDS[family] : { width:1024, height:1024 };
  return family === "world" ? {width:1024,height:1024,cells:524288} :
    { ...available, cells:available.width*available.height };
}

export function sizeProblem(family: MapFamily, width: number, height: number, largeMaps = true) {
  const allowed=creationLimits(family,largeMaps);
  if(![width,height].every(n=>Number.isInteger(n)&&n>0))return "Enter whole numbers of at least one cell.";
  if(width>allowed.width||height>allowed.height)return `Choose up to ${allowed.width} columns and ${allowed.height} rows.`;
  if(width*height>allowed.cells)return "A new World can have up to 524,288 cells. Shorten either side or try 1,024 × 512.";
}

export function startingSizes(family: MapFamily, largeMaps = true) {
  return choices[family].filter(([w,h])=>!sizeProblem(family,w,h,largeMaps));
}

export function recommendedSize(family: MapFamily, largeMaps = true): Size {
  const sizes = startingSizes(family, largeMaps);
  return sizes[family==="world"?2:1] ?? sizes[0];
}

export function linkedDimension(value:number, ratio:number, changed:"width"|"height"){
  return Math.max(1,Math.round(changed==="width"?value/ratio:value*ratio));
}
