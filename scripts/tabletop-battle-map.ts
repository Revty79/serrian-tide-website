import {randomUUID} from "node:crypto";
import {emptyMap,mapChunk} from "../src/features/map-rendering/map-document";
import {worldContentHash} from "../src/features/worlds/world-continuity-codec";

export async function tacticalField(user:string,world:string,campaign:number,session:number,scene:number){
  const {changePixelMap}=await import("../src/features/worlds/pixel-map-service");
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const map=randomUUID(),layer=randomUUID(),document=emptyMap(layer,"tactical",32,24);
  const body=mapChunk.parse({version:1,runs:Array.from({length:768},(_,i)=>{
    const x=i%32,y=Math.floor(i/32);
    const frame=x===19&&y===12?26:y===9&&x>11&&x<17?43:x===17||y===13?2:i%17===1?16:0;
    return [i,1,{artwork:"starter",frame}];
  }),mechanics:{"403":{wall:true,notes:"PRIVATE-TABLETOP-BATTLE"}}});
  const hash=worldContentHash(body);
  document.chunks[layer+":0:0"]=hash;
  await changePixelMap(user,world,{name:"Harbor crossing",description:"",geographyId:null,protected:false,mapId:map,
    action:"create",requestId:randomUUID(),document,bodies:{[hash]:body}});
  await executeCommand(user,{campaign,request:randomUUID(),action:{kind:"atlas",operation:{op:"approve",expected:0,confirm:true,
    settings:{world,map,revision:1,entry:{x:16,y:12},sight:8,floor:"open",camera:"explore",label:"Harbor crossing"}}}});
  const scope={campaign,session,scene,playRevision:0};
  await executeCommand(user,{...scope,request:randomUUID(),action:{kind:"atlas",operation:{op:"bind",map,pin:1,expected:0}}});
  return {map,pin:1};
}
