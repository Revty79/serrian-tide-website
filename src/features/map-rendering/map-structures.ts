import type {MapObject,MapDocument} from "./map-document";
export type StructureBounds={x0:number;y0:number;x1:number;y1:number};
export function structureBounds(object:Pick<MapObject,"x"|"y"|"width"|"height"|"anchorX"|"anchorY"|"turn">):StructureBounds{
 const dx=(.5-object.anchorX)*object.width,dy=(.5-object.anchorY)*object.height,[ox,oy]=object.turn===1?[-dy,dx]:object.turn===2?[-dx,-dy]:object.turn===3?[dy,-dx]:[dx,dy],w=object.turn%2?object.height:object.width,h=object.turn%2?object.width:object.height;
 return{x0:object.x+ox-w/2,y0:object.y+oy-h/2,x1:object.x+ox+w/2,y1:object.y+oy+h/2};
}
export function snapStructure(object:MapObject,step:number){if(!Number.isInteger(step)||step<1||step>64)throw Error("Choose a grid step from 1 to 64 cells.");const b=structureBounds(object),origin=structureBounds({...object,x:0,y:0});return{...object,x:Math.round(b.x0/step)*step-origin.x0,y:Math.round(b.y0/step)*step-origin.y0};}
export function structurePlacement(document:MapDocument,object:MapObject){
 const b=structureBounds(object),outside=b.y0<0||b.y1>document.height||(document.wrapEastWest?b.x1-b.x0>document.width:b.x0<0||b.x1>document.width),overlaps:MapObject[]=[];
 for(const other of document.objects)if(other.id!==object.id&&other.layer===object.layer&&other.structure){const a=structureBounds(other);if((document.wrapEastWest?[-document.width,0,document.width]:[0]).some(offset=>b.x0<a.x1+offset&&b.x1>a.x0+offset&&b.y0<a.y1&&b.y1>a.y0))overlaps.push(other);}
 return{bounds:b,outside,overlaps};
}
export function alignStructure(object:MapObject,reference:MapObject,alignment:"left"|"right"|"top"|"bottom"|"center-x"|"center-y"){const a=structureBounds(object),b=structureBounds(reference);let dx=0,dy=0;if(alignment==="left")dx=b.x0-a.x0;else if(alignment==="right")dx=b.x1-a.x1;else if(alignment==="top")dy=b.y0-a.y0;else if(alignment==="bottom")dy=b.y1-a.y1;else if(alignment==="center-x")dx=(b.x0+b.x1-a.x0-a.x1)/2;else dy=(b.y0+b.y1-a.y0-a.y1)/2;return{...object,x:object.x+dx,y:object.y+dy};}
export function duplicateStructure(object:MapObject):MapObject{
 const next=structuredClone(object);next.id=crypto.randomUUID();if(next.structure){next.structure.name+=" copy";next.structure.townId=null;next.structure.placeId=null;next.structure.shopId=null;next.structure.geographyId=null;if(next.structure.interior)next.structure.interior.id=crypto.randomUUID();}return next;
}
