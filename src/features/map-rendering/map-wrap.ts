import type {MapCellArea} from "./map-body-cache";
/** Split a virtual seam-crossing viewport/stroke into at most two real areas. */
export function wrappedMapAreas(width:number,area:MapCellArea):MapCellArea[]{
 const across=area.x1-area.x0;if(across>=width-1)return[{...area,x0:0,x1:width-1}];
 const x0=((area.x0%width)+width)%width,x1=x0+across;
 return x1<width?[{...area,x0,x1}]:[{...area,x0,x1:width-1},{...area,x0:0,x1:x1-width}];
}
