import {emptyMap,mapChunk} from "../src/features/map-rendering/map-document";
import {mapHash} from "../src/features/map-rendering/map-edit";
import {mapDeviceKey,writeDeviceMapDraft,readDeviceMapDraft,listDeviceMapDrafts,removeDeviceMapDraft,type DeviceMapDraft} from "../src/features/map-rendering/map-draft-storage";
export async function deviceDraftContracts(){
 const assert=(condition:unknown,message:string)=>{if(!condition)throw Error(message);},refuses=async(run:()=>Promise<unknown>)=>{let failed=false;try{await run();}catch{failed=true;}assert(failed,"Unsafe device operation accepted");};
 const scope={actorId:"owned-draft-account-a",worldId:crypto.randomUUID(),contextId:crypto.randomUUID(),mapId:crypto.randomUUID()},id=crypto.randomUUID(),layer=crypto.randomUUID(),document=emptyMap(layer),body=mapChunk.parse({version:1,runs:[[0,1,{artwork:"starter",frame:1}]],mechanics:{"0":{notes:"PRIVATE-DEVICE-A"}}}),hash=await mapHash(body);document.chunks[`${layer}:0:0`]=hash;
 const value:DeviceMapDraft={version:1,id,key:mapDeviceKey(scope,id),scope,savedAt:Date.now(),baseRevision:1,name:"Owned draft",description:"",geographyId:null,protected:true,draft:{document,bodies:{[hash]:body}},request:null};
 const created:{scope:typeof scope;key:string}[]=[];
 try{
  await writeDeviceMapDraft(value);created.push({scope,key:value.key});assert((await listDeviceMapDrafts(scope)).length===1,"Own draft missing");
  for(const changed of [{...scope,actorId:"owned-draft-account-b"},{...scope,worldId:crypto.randomUUID()},{...scope,contextId:crypto.randomUUID()},{...scope,mapId:crypto.randomUUID()}]){assert((await listDeviceMapDrafts(changed)).length===0,"Cross-scope draft listed");await refuses(()=>readDeviceMapDraft(changed,value.key));await refuses(()=>removeDeviceMapDraft(changed,value.key));}
  const damaged=structuredClone(value);damaged.draft.bodies[hash].runs[0][2].frame=2;await writeDeviceMapDraft(damaged);await refuses(()=>readDeviceMapDraft(scope,value.key));await writeDeviceMapDraft(value);
  const second={...value,id:crypto.randomUUID()};second.key=mapDeviceKey(scope,second.id);await writeDeviceMapDraft(second);created.push({scope,key:second.key});assert((await listDeviceMapDrafts(scope)).length===2,"Independent tab copy replaced another draft");
  const packet={...value,request:{action:"save" as const,requestId:crypto.randomUUID(),mapId:scope.mapId,revision:1,name:value.name,description:"",geographyId:null,protected:true,document,bodies:{[hash]:body}}};
  await writeDeviceMapDraft(packet);const late=writeDeviceMapDraft(packet).then(()=>false,()=>true);await removeDeviceMapDraft(scope,packet.key,{requestId:packet.request.requestId,revision:2});await late;await refuses(()=>writeDeviceMapDraft(packet));assert((await listDeviceMapDrafts(scope)).length===1,"Acknowledged request reappeared or another tab copy was removed");
  const next={...value,baseRevision:2,savedAt:Date.now()};await writeDeviceMapDraft(next);assert((await readDeviceMapDraft(scope,next.key)).baseRevision===2,"A new edit after acknowledgement was blocked");
  for(let n=(await listDeviceMapDrafts(scope)).length;n<200;n++){const copy={...next,id:crypto.randomUUID()};copy.key=mapDeviceKey(scope,copy.id);await writeDeviceMapDraft(copy);created.push({scope,key:copy.key});}
  const overflow={...next,id:crypto.randomUUID()};overflow.key=mapDeviceKey(scope,overflow.id);await refuses(()=>writeDeviceMapDraft(overflow));assert((await listDeviceMapDrafts(scope)).length===200,"Capacity refusal changed retained entries");
  return{passed:true,actualIndexedDB:true,scopeIsolation:["account","World","continuity","map"],checksumCorruption:true,independentTabCopies:true,acknowledgementRace:true,newEditsAfterAck:true,capacity200:true};
 }finally{for(const row of created)await removeDeviceMapDraft(row.scope,row.key);}
}
