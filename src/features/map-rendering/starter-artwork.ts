/** Immutable naming/slicing contracts; v1 remains available for saved maps. */
export const starterNamesV1=["Grass","Dirt","Sand","Stone","Water","Road east–west","Road north–south","Road junction","Tree","Shrub","Boulder","Well","Cottage","Palisade","Gate","Wood floor"];
export const starterNamesV2=["Grass","Dirt","Sand","Stone","Water","Deep water","Shallow water","Mud","Gravel","Moss","Dry grass","Snow","Cave rock","Stone floor","Terracotta roof","Wood floor","Tree","Pine","Shrub","Flowers","Boulder","Rock cluster","Tall grass","Stacked logs","Well","Crate","Barrel","Bench","Table","Chair","Bed","Torch","Cottage","Large cottage","Terracotta roof component","Slate roof","Stone wall east–west","Stone wall north–south","Stone corner","Timber wall east–west","Timber wall north–south","Timber corner","Closed door","Open door","Window","Palisade gate","Stairs down","Cave entrance","Road isolated","Road north","Road east","Road north east","Road south","Road north south","Road east south","Road north east south","Road west","Road north east south variant","Road east west","Road north south west variant","Road south west","Road north south west","Road east south west","Road crossroads"];
export const genreExampleNames=["Sedan","Van","Street barrier","Streetlamp","Concrete barricade","Park bench","Utility cabinet","Cargo container","Spacecraft","Rover","Metal wall","Bulkhead door","Console","Energy unit","Cargo pod","Antenna dish"];
export const starterRoads={id:"Dirt paths",neighbors:"cardinal-4" as const,frames:Array.from({length:16},(_,n)=>n===9?51:n===11?55:48+n),turns:Array.from({length:16},(_,n)=>n===9||n===11?3:0)};
/** Geographic path rendering metadata; the immutable v1 portable rule stays exact. */
export const starterNetworkRoads={...starterRoads,interiorFrame:1};
export function starterFrameIsObject(version:number,index:number){
 return version===1?index>=8&&index<=14:version===2&&index>=16&&index<48;
}

// Colors used for the built-in terrain at cartographic scale. Detailed views
// retain the pinned artwork. Sprite frames remain transparent in every view.
const overviewGroundV1 = ["#778954", "#9c7756", "#c7ad77", "#857c6d", "#3c758e"];
const overviewGroundV2 = ["#778954", "#9c7756", "#c7ad77", "#857c6d", "#3c758e", "#284a68", "#5e99a3", "#715b4e", "#908775", "#4d6b51", "#a3a17b", "#dce3db", "#62636a", "#aaa495", "#ab6a4e", "#a48362"];

export function starterOverviewColor(version: number, index: number) {
  return version === 1 ? overviewGroundV1[index] : version === 2 ? overviewGroundV2[index] : undefined;
}

export function starterFrame(version:number,index:number){
 const names=version===1?starterNamesV1:starterNamesV2,name=names[index]??`Tile ${index}`;
 const footprint:readonly[number,number]=/large cottage/i.test(name)?[6,5]:/cottage/i.test(name)?[4,4]:/tree|pine/i.test(name)?[2,2]:/bed/i.test(name)?[1,2]:[1,1];
 return {index,name,category:version===1?"Original starter":index<16?"Ground":index<32?"Objects":index<48?"Structures":"Paths",subcategory:"",tags:[] as string[],footprint,anchor:[.5,.5] as const};
}
