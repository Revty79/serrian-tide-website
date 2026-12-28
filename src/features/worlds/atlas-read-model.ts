import "server-only";
import {getPixelMap,getPixelMapWindow} from "./pixel-map-service";
import {worldReadAccess} from "./world-service";
import {WorldError} from "./world-errors";

type Window=Parameters<typeof getPixelMapWindow>[4];
type Immutable<T>=T extends object?{readonly [K in keyof T]:Immutable<T[K]>}:T;
type ApprovedMap=Awaited<ReturnType<typeof getPixelMap>>;
export type AtlasReadModel=Immutable<{
 format:"serrian-atlas-read";version:1;audience:"player"|"referee";
 worldId:string;mapId:string;revision:number;
 document:ApprovedMap["document"];bodies:ApprovedMap["bodies"];
}>;

// No route or live session. Derive a fresh projection from the authenticated
// principal for every window, and never serialize the unfiltered snapshot.
export async function readAtlasModel(userId:string,worldId:string,mapId:string,revision:number,
 audience:"player"|"referee",window?:Window):Promise<AtlasReadModel>{
 const {permission}=await worldReadAccess(userId,worldId,false,"atlas");
 const ordinary=audience==="player";
 if(!ordinary&&(audience!=="referee"||!permission.protectedContent||!permission.canCreateWorld))throw new WorldError("Protected referee access is required.",403);
 const map=await getPixelMap(userId,worldId,mapId,ordinary?undefined:revision,ordinary,true);
 if(map.revision!==revision||map.archived)throw new WorldError("Reopen the current approved map revision.",409);
 const bodies=window&&map.windowed?(await getPixelMapWindow(userId,worldId,mapId,revision,window,ordinary)).bodies:map.bodies;
 return {format:"serrian-atlas-read",version:1,audience,worldId,mapId,revision,document:map.document,bodies};
}
