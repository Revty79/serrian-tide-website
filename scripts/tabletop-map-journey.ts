import assert from "node:assert/strict";
import sharp from "sharp";
import {artworkPackage} from "../src/features/map-rendering/artwork-package";
import {createHash,randomUUID} from "node:crypto";
import {rename} from "node:fs/promises";
import path from "node:path";
import type {Page,Locator} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {TableView} from "../src/features/tabletop-map/read";
import {emptyMap,mapChunk} from "../src/features/map-rendering/map-document";
import {worldContentHash} from "../src/features/worlds/world-continuity-codec";

type Table=Awaited<ReturnType<typeof import("./tabletop-multiplayer-journey").seedTable>>;
const click=(p:Page|Locator,name:string)=>p.getByRole("button",{name,exact:true}).first().click();
async function open(p:Page,url:string){
  await p.goto(url);
  await p.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>Object.keys(b).some(k=>k.startsWith("__reactProps$"))));
}
async function sheet(h:Harness){
  const userId=h.fixture.godId,id=randomUUID(),collectionId=randomUUID();
  const {withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context");
  const {previewArtworkImport,changeArtwork}=await import("../src/features/worlds/artwork-library-service");
  const sessionId=(await h.pool.query("select id from session where user_id=$1 order by created_at desc limit 1",[userId])).rows[0].id;
  const as=<T,>(run:()=>Promise<T>)=>withWorldRequestAuthority({userId,sessionId,proof:null,review:false,operationId:randomUUID(),reads:new Map()},run);
  const image=await sharp({create:{width:128,height:64,channels:4,background:{r:20,g:100,b:55,alpha:1}}}).png().toBuffer();
  const name="Original waymark",file={path:"images/waymark.png",bytes:image.length,sha256:createHash("sha256").update(image).digest("hex")};
  const manifest=artworkPackage.parse({format:"serrian-artwork-package",version:1,dependencies:[],
    collection:{id:collectionId,version:1,name,genres:["fantasy"],tags:[],description:"Isolated fixture only"},
    assets:[{id,version:1,kind:"object-sheet",name,genres:["fantasy"],tags:[],file,width:128,height:64,
      slicing:{width:64,height:64,margin:0,spacing:0,columns:2,rows:1,framePixels:64},
      frames:[0,1].map(index=>({index,name:"Marker "+index,category:"Objects",subcategory:"Fixture",tags:[],footprint:[1,1],anchor:[.5,.5]})),
      families:["tactical"],animations:[],autotiles:[],license:{creator:"Fixture",copyright:"Fixture",name:"Synthetic",
      url:"https://example.invalid/license",source:"Original synthetic fixture",cost:"no-cost",credits:"Fixture",
      terms:"Synthetic test-only permission for display, modification, recipient use and editable export.",display:true,modify:true,recipients:true,export:true}}]});
  const preview=await as(()=>previewArtworkImport(userId,randomUUID(),manifest,new Map([[file.path,image]]),false,true));
  assert.ok(preview.stage);
  await as(()=>changeArtwork(userId,{action:"commit",requestId:randomUUID(),previewId:preview.id,manifest:preview.stage!.manifest}));
  await as(()=>changeArtwork(userId,{action:"publish",requestId:randomUUID(),collectionId,revision:1,version:1,reviewedLicense:true}));
  return id;
}
export async function mapJourney(h:Harness,t:Table){
  const {pool,base,fixture:f,out,worldId,complete}=h;
  const {changePixelMap}=await import("../src/features/worlds/pixel-map-service");
  const map=randomUUID(),layer=randomUUID(),document=emptyMap(layer,"tactical",32,24);
  const asset=await sheet(h);
  document.artwork.push({id:asset,version:1,framePixels:64,columns:2,rows:1});
  const body=mapChunk.parse({version:1,runs:[[0,1,{artwork:asset,frame:1}],[1,401,{artwork:"starter",frame:0}],[402,1,{artwork:asset,frame:0}],[403,365,{artwork:"starter",frame:0}]],mechanics:{
    "400":{notes:"PRIVATE-DOCK-GOD",classification:"grass"},"367":{wall:true}}});
  const hash=worldContentHash(body);
  document.chunks[layer+":0:0"]=hash;
  document.layers[0].name="PRIVATE-LAYER";
  const config={name:"Harbor walk",description:"PRIVATE-SOURCE",geographyId:null,protected:false,mapId:map};
  const save=(revision:number)=>changePixelMap(f.godId,worldId,{...config,action:revision?"save":"create",requestId:randomUUID(),
    ...(revision?{revision}:{}),document,bodies:revision?{}:{[hash]:body}});
  await save(0);
  const original=async()=>(await pool.query("select to_jsonb(m) as snapshot from world_pixel_map m where id=$1",[map])).rows[0].snapshot;
  const before=await original();
  const [god,player,peer,outsider]=await Promise.all(["god","player","admin-player","outsider"].map(key=>h.contexts.get(key)!.newPage()));
  const pages=[god,player,peer,outsider];
  for(const p of pages){p.setDefaultNavigationTimeout(115000);p.setDefaultTimeout(32000);}
  const shot=async(p:Page,file:string)=>{await p.screenshot({path:path.join(out,file+".png")});};
  const campaign="?campaign="+f.campaignId,scope=campaign+"&session="+t.session+"&scene="+t.first;
  const prepare=base+"/convergence/god/prepare"+campaign;
  const run=base+"/convergence/god/run-active"+scope+"&workspace=live";
  const play=(id:number)=>base+"/convergence/play"+campaign+"&character="+id+"&tab=rolls";
  const api=base+"/api/tabletop/atlas"+scope;
  const mine=api+"&player="+f.heroId;
  const get=async(p:Page,url=mine)=>{
    const r=await p.request.get(url);
    assert.match(r.headers()["cache-control"],/no-store/);
    assert.equal(r.status(),200);
    const data:TableView=await r.json();
    assert.equal(data.kind,"map");
    assert.doesNotMatch(JSON.stringify(data),/PRIVATE-|mechanics|bodies|\.png\?world|refereeNotes/);
    return data;
  };
  const deny=async(p:Page,url:string)=>{
    const r=await p.request.get(url);assert.equal(r.status(),404);assert.match(r.headers()["cache-control"],/no-store/);
  };
  const library=god.getByRole("dialog",{name:"Campaign maps"});
  const setup=async()=>{
    await open(god,prepare);
    await god.getByRole("button",{name:/^Campaign maps/}).click();
    await library.locator("select").first().selectOption(map);
  };
  async function table(p:Page,url:string){
    await open(p,url);
    await p.locator(".tabletop-live-status--live").first().waitFor();
    const close=p.locator('.ct-tool:visible > header > button[aria-label^="Close "]');
    for(let count=await close.count();count>0;count--)await close.first().press("Enter");
    await click(p,"Map");
  }
  try{
    await setup();
    await library.locator("[name=floor]").selectOption("open");
    await library.locator("[name=confirm]").check();
    await shot(god,"01-approval");
    await click(library,"Approve for this Campaign");
    await library.getByText(/Campaign uses revision 1/).waitFor();
    await click(library,"Close");
    await table(god,run);
    await god.locator(".tt-map .stt-form select").selectOption(map);
    await click(god,"Open selected map");
    await god.locator(".tt-token").first().waitFor();
    await god.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
    await shot(god,"02-director");
    await table(player,play(f.heroId));
    await player.locator(".tt-token").first().waitFor();
    await player.waitForFunction(()=>window.document.querySelectorAll(".tt-viewport canvas").length>=2);
    await shot(player,"03-player");
    const view=await get(player);
    assert.equal(view.tokens.length,2);
    assert.equal(view.center.x,16);assert.equal(view.center.y,12);
    assert.ok(view.terrain.known.length<150);
    assert.equal(view.terrain.layers[0].tiles[0],undefined);
    assert.equal(view.terrain.layers[0].tiles[400]?.frame,0);
    assert.deepEqual((await get(god,api+"&preview="+f.heroId)).terrain.current,view.terrain.current);
    await deny(outsider,mine);await deny(peer,mine);await deny(player,api);
    await deny(player,mine+"&preview="+f.heroId);
    await deny(player,mine.replace("scene="+t.first,"scene="+t.second));
    assert.ok(!view.terrain.known.includes(303),"The wall shadows this corner");
    const media=base+view.terrain.artwork.find(a=>a.id===asset)!.url;
    const image=await player.request.get(media);
    assert.equal(image.status(),200);
    assert.match(image.headers()["cache-control"],/no-store/);
    const pixels=await sharp(await image.body()).ensureAlpha().raw().toBuffer();
    assert.deepEqual([...pixels.subarray(0,4)],[20,100,55,255]);
    assert.deepEqual([...pixels.subarray(256,260)],[0,0,0,0]);
    await deny(peer,media);await deny(outsider,media);await deny(player,media.replace(asset,randomUUID()));
    const raw=base+"/api/worlds/"+worldId+"/pixel-";
    for(const suffix of ["maps?id="+map,"maps?id="+map+"&history=1","maps?id="+map+"&window=1&revision=1&x=0&y=0&across=1&down=1",
      "artwork?id="+asset+"&version=1&mapId="+map,"artwork?id="+asset+"&version=1&mapId="+map+"&metadata=1"]){
      assert.ok([403,404].includes((await player.request.get(raw+suffix)).status()),suffix);
    }
    complete("Visible imported frame, zeroed hidden frame, media isolation, private history, window, metadata and file denial");
    assert.deepEqual(await original(),before);
    complete("G.O.D. approval, active Scene binding, two Characters, private fog, source equality, preview and unauthorized requests");
    const {assetObjectPath,assetStorageRoot}=await import("../src/features/worlds/atlas-asset-storage");
    const digest=(await pool.query("select o->>'sha256' hash from atlas_asset_version, jsonb_array_elements(objects) o where asset_id=$1 and o->>'type'='pixel'",[asset])).rows[0].hash;
    const file=assetObjectPath(assetStorageRoot(),digest);
    assert.match(file,/serrian-atlas-convergence-/);
    await rename(file,file+".held");
    try{await deny(player,mine);await deny(player,media);}
    finally{await rename(file+".held",file);}
    assert.equal((await get(player)).atlasRevision,1);
    complete("Missing private artwork refused and restored on the same pin");
    document.layers[0].name="PRIVATE-SECOND";
    await save(1);
    assert.equal((await get(player)).atlasRevision,1);
    complete("A later source save leaves adopted historical revision 1 playable");
    await setup();
    await library.getByText(/Atlas revision 2/).waitFor();
    await library.locator("input[type=checkbox]").last().check();
    await click(library,"Withdraw map access");
    await library.getByText(/No active publication/).waitFor();
    await deny(player,mine);await deny(player,media);
    await click(player,"Refresh map");await player.getByText("Map unavailable").waitFor();
    await player.reload();await deny(player,mine);
    complete("Campaign withdrawal blocks the board, direct requests and reconnect");
    await continuityCase(h,t,god,api,prepare);
  }catch(error){
    for(const [i,p] of pages.entries())if(!p.isClosed()&&p.url()!=="about:blank"){
      await shot(p,"attempt-"+i).catch(()=>{});
      console.error((await p.locator("body").innerText({timeout:3000}).catch(()=>"")).slice(-440));
    }
    throw error;
  }finally{await Promise.all(pages.map(p=>p.close()));}
}

async function continuityCase(h:Harness,t:Table,god:Page,api:string,prepare:string){
  const user=h.fixture.godId,campaign=h.fixture.campaignId;
  const {withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context");
  const sessionId=(await h.pool.query("select id from session where user_id=$1 order by created_at desc limit 1",[user])).rows[0].id;
  const as=<T,>(run:()=>Promise<T>)=>withWorldRequestAuthority({userId:user,sessionId,proof:null,review:false,operationId:randomUUID(),reads:new Map()},run);
  const {createWorld,getWorld}=await import("../src/features/worlds/world-service");
  const {changePixelMap,listPixelMaps}=await import("../src/features/worlds/pixel-map-service");
  const {createSourceRelease}=await import("../src/features/worlds/world-source-release-service");
  const {previewWorldContinuity,initializeWorldContinuity}=await import("../src/features/worlds/world-continuity-service");
  const {publishAtlas}=await import("../src/features/tabletop-map/publication");
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const worldId=await createWorld(user,{name:"Quay district"}),timelineId=(await getWorld(user,worldId)).selectedTimeline.id;
  const doc=emptyMap(randomUUID(),"tactical",32,24);
  doc.layers[0].background={artwork:"starter",frame:0};
  const source=randomUUID();
  const write=(world:string,mapId:string,revision:number,width=32)=>changePixelMap(user,world,{action:revision?"save":"create",
    ...(revision?{revision}:{}),mapId,requestId:randomUUID(),name:"Quay "+revision,description:"",geographyId:null,protected:false,
    document:{...doc,width},bodies:{}});
  const release=()=>as(()=>createSourceRelease(user,{requestId:randomUUID(),worldId,timelineId,scope:"ordinary",published:true,confirm:true}));
  await write(worldId,source,0);
  const first=await release();
  const preview=await as(()=>previewWorldContinuity(user,{campaignId:campaign,config:{worldId,timelineId,releaseId:first.id,name:"Quay continuity",classification:"independent"}}));
  assert.equal(preview.blocked,false);
  const copy=await as(()=>initializeWorldContinuity(user,{campaignId:campaign,previewId:preview.id,requestId:randomUUID(),confirm:true}));
  const world=copy.worldId,local=(await listPixelMaps(user,world)).records[0],map=local.id;
  assert.notEqual(map,source);
  const settings={world,map,revision:local.revision,entry:{x:3,y:4},sight:6,floor:"open",camera:"follow",label:"Quay"};
  const approve={campaign,request:randomUUID(),action:{kind:"atlas",operation:{op:"approve",expected:0,settings,confirm:true}}};
  await assert.rejects(executeCommand(h.fixture.playerId,approve));
  await assert.rejects(executeCommand(user,{...approve,action:{kind:"atlas",operation:{...approve.action.operation,settings:{...settings,revision:999}}}}));
  await executeCommand(user,approve);
  await executeCommand(user,{campaign,session:t.session,scene:t.second,request:randomUUID(),action:{kind:"atlas",operation:{op:"bind",map,pin:1,expected:0}}});
  async function version(){
    const r=await god.request.get(api.replace("scene="+t.first,"scene="+t.second));
    assert.equal(r.status(),200);return (await r.json()).atlasRevision;
  }
  assert.equal(await version(),local.revision);
  await write(worldId,source,1);
  await release();
  await open(god,prepare);
  await god.getByRole("button",{name:/Campaign maps.*Review/}).click();
  const library=god.getByRole("dialog",{name:"Campaign maps"});
  await library.locator("select").first().selectOption(map);
  await library.getByText(/A newer source release/).waitFor();
  await god.screenshot({path:path.join(h.out,"04-source-review.png")});
  assert.equal(await version(),local.revision);
  const next=local.revision+1;
  await write(world,map,local.revision);
  assert.equal(await version(),local.revision);
  assert.match(await publishAtlas(user,world,map,next),/Campaign updated/);
  assert.equal(await version(),next);
  await write(world,map,next,33);
  assert.match(await publishAtlas(user,world,map,next+1),/Kept the last safe version/);
  assert.equal(await version(),next);
  h.complete("Independent continuity, external notification, unavailable revision refusal, local draft isolation, publication and incompatible geometry hold");
}
