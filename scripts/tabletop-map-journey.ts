import assert from "node:assert/strict";
import sharp from "sharp";
import {artworkPackage} from "../src/features/map-rendering/artwork-package";
import {createHash,randomBytes,randomUUID} from "node:crypto";
import {rename} from "node:fs/promises";
import path from "node:path";
import type {Page,Locator} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {TableView} from "../src/features/tabletop-map/read";
import {APPEARANCE_PRESETS,getAppearanceCssVariables,parseSiteAppearance,contrastRatio} from "../src/features/appearance/appearance";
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
export async function mapJourney(h:Harness,t:Table,restart:()=>Promise<void>){
  const town=h.stage.startsWith("TOWN");
  const {pool,base,fixture:f,out,worldId,complete}=h;
  if(h.stage==="LINK"){
    const god=await h.contexts.get("god")!.newPage();
    const query="?campaign="+f.campaignId;
    await continuityCase(h,t,god,base+"/api/tabletop/atlas"+query+"&session="+t.session+"&scene="+t.first,
      base+"/convergence/god/prepare"+query);
    await god.close();
    return;
  }
  if(h.stage==="MAP194"){
    const god=await h.contexts.get("god")!.newPage();
    const campaign=f.campaignId;
    assert.equal((await pool.query("select to_regclass('public.tabletop_map_state') as target")).rows[0].target,null);
    assert.equal((await pool.query("select count(*)::int n from drizzle.__drizzle_migrations")).rows[0].n,194);
    await open(god,base+"/convergence/god/prepare?campaign="+campaign);
    await click(god,"Maps");
    await god.getByText(/World maps need a database update/).waitFor();
    assert.equal(await god.getByRole("button",{name:"Add World map"}).count(),0);
    await god.screenshot({path:path.join(out,"01-update.png")});
    await click(god,"Session Record");
    await god.getByLabel("Session Number").first().waitFor();
    const board=await god.request.get(base+"/api/tabletop/atlas?campaign="+campaign+"&session="+t.session+"&scene="+t.first);
    assert.equal(board.status(),200);assert.deepEqual(await board.json(),{kind:"mapless"});
    const {executeCommand}=await import("../src/features/tabletop-session/service");
    await assert.rejects(()=>executeCommand(f.godId,{campaign,request:randomUUID(),action:{kind:"atlas",operation:{
      op:"withdraw",map:randomUUID(),pin:1}}}),/need a database update/);
    complete("194 before migration · Prepare, Maps guidance, Session record, mapless read and safe refusal");
    await god.close();
    return;
  }
  const {changePixelMap}=await import("../src/features/worlds/pixel-map-service");
  const large=h.stage==="BIGOPT";
  const map=randomUUID(),layer=randomUUID(),document=emptyMap(layer,"tactical",large?1024:32,large?1024:24);
  const asset=await sheet(h);
  document.artwork.push({id:asset,version:1,framePixels:64,columns:2,rows:1});
  const body=mapChunk.parse({version:1,runs:Array.from({length:768},(_,i)=>{
    if(!i||i===402)return [i,1,{artwork:asset,frame:i===402?0:1}];
    const x=i%32,y=Math.floor(i/32);
    const frame=x<10?4:x===10?6:i===367?36:x===13&&y===12?47:y===12||y===13||x===16&&y>=14?3:
      y===9&&x>=17&&x<=20?33:y===10&&x>=17&&x<=20?x===18?43:42:
      y===11&&x===20?26:y===11&&x===19?25:(i*13%37===3||y===8&&x%3===1)?16:i%21===3?19:0;
    return [i,1,{artwork:"starter",frame}];
  }),mechanics:{
    "400":{notes:"PRIVATE-DOCK-GOD",classification:"grass"},"367":{wall:true}}});
  const hash=worldContentHash(body);
  const outer=mapChunk.parse({version:1,runs:[[0,1024,{artwork:"starter",frame:1}]]});
  const grass=worldContentHash(outer);
  if(large){
    for(let x=0;x<32;x++)for(let y=0;y<32;y++)document.chunks[layer+":"+x+":"+y]=grass;
  }
  document.chunks[layer+":0:0"]=hash;
  document.layers[0].name="PRIVATE-LAYER";
  const {changeWorldTown}=await import("../src/features/worlds/world-town-service");
  const {changeWorldBusiness}=await import("../src/features/worlds/world-business-service");
  const {emptyShop}=await import("../src/features/worlds/world-business");
  const {townId}=await changeWorldTown(f.godId,worldId,{action:"save",requestId:randomUUID(),id:null,revision:null,
    geographyRevision:null,draft:{name:"Harbor Town",description:"PRIVATE-SOURCE-TOWN"}});
  const make=(data:Record<string,unknown>)=>changeWorldBusiness(f.godId,worldId,{requestId:randomUUID(),id:null,revision:null,...data});
  const shop=await make({action:"save-shop",townId,placeId:null,definition:{...emptyShop,name:"Pier Supply"},godNotes:"",sortOrder:0});
  const {getWorld}=await import("../src/features/worlds/world-service");
  const {changePeople}=await import("../src/features/worlds/peoples-service");
  const {emptyLore}=await import("../src/features/worlds/peoples");
  const timelineId=(await getWorld(f.godId,worldId)).selectedTimeline.id;
  const person=await changePeople(f.godId,worldId,{action:"create",requestId:randomUUID(),timelineId,
    draft:{...emptyLore("individual"),name:"Iona",description:"PRIVATE-SOURCE-PERSON",visibility:"ordinary"}});
  await make({action:"save-person",geographyId:shop.id,residentId:person,role:"Keeper",note:"PRIVATE-SOURCE-NOTE",primaryContact:true,sortOrder:0});
  const config={name:"Harbor walk",description:"PRIVATE-SOURCE",geographyId:townId,protected:false,mapId:map};
  const save=(revision:number)=>changePixelMap(f.godId,worldId,{...config,action:revision?"save":"create",requestId:randomUUID(),
    ...(revision?{revision}:{}),document,bodies:revision?{}:{[hash]:body,...large?{[grass]:outer}:{}}});
  await save(0);
  const roaming=h.stage!=="A";
  const inn=randomUUID(),link=randomUUID(),smith=randomUUID(),archive=randomUUID();
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const gear=roaming?await wardrobe(h):null;
  if(roaming){
    const inside=emptyMap(randomUUID(),"tactical",24,18);
    inside.layers[0].background={artwork:"starter",frame:1};
    await changePixelMap(f.godId,worldId,{...config,name:"Lantern Room",action:"create",requestId:randomUUID(),mapId:inn,document:inside,bodies:{}});
    const {changeMapTransition}=await import("../src/features/worlds/pixel-map-transitions");
    await changeMapTransition(f.godId,worldId,{action:"create",requestId:randomUUID(),id:link,name:"Lantern arch",classification:"stairs",reciprocal:true,
      protected:false,source:{mapId:map,x:13,y:12},destination:{mapId:inn,x:3,y:3}});
    await executeCommand(f.godId,{campaign:f.campaignId,request:randomUUID(),action:{kind:"atlas",operation:{op:"approve",expected:0,confirm:true,
      settings:{world:worldId,map:inn,revision:1,entry:{x:3,y:3},sight:6,floor:"open",camera:"explore",label:"Lantern Room"}}}});
  }
  if(town){
    const {changeMapTransition}=await import("../src/features/worlds/pixel-map-transitions");
    for(const [id,name,x,y,tile] of [[smith,"Blacksmith",19,12,3],[archive,"Vault",16,16,1]] as const){
      const inside=emptyMap(randomUUID(),"tactical",24,18);
      inside.layers[0].background={artwork:"starter",frame:tile};
      await changePixelMap(f.godId,worldId,{...config,name,action:"create",requestId:randomUUID(),mapId:id,document:inside,bodies:{}});
      await changeMapTransition(f.godId,worldId,{action:"create",requestId:randomUUID(),id:randomUUID(),name:name+" steps",
        classification:"stairs",reciprocal:true,protected:false,source:{mapId:map,x,y},destination:{mapId:id,x:3,y:3}});
      await executeCommand(f.godId,{campaign:f.campaignId,request:randomUUID(),action:{kind:"atlas",operation:{op:"approve",expected:0,confirm:true,
        settings:{world:worldId,map:id,revision:1,entry:{x:3,y:3},sight:6,floor:"open",camera:"explore",label:name}}}});
    }
  }
  const original=async()=>(await pool.query("select to_jsonb(m) as snapshot from world_pixel_map m where id=$1",[map])).rows[0].snapshot;
  const before=await original();
  const [god,player,peer,outsider]=await Promise.all(["god","player","admin-player","outsider"].map(key=>h.contexts.get(key)!.newPage()));
  const pages=[god,player,peer,outsider];
  for(const p of pages){p.setDefaultNavigationTimeout(115000);p.setDefaultTimeout(32000);}
  const shot=async(p:Page,file:string)=>{
    if(!file.startsWith("attempt")&&await p.locator(".tt-viewport").count()){
      await p.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
      if(await p.locator(".tt-token[data-loading=true]").count())await p.locator(".tt-token[data-painted]").first().waitFor();
      await p.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const frame=await p.locator(".tt-viewport").screenshot();
      const stats=await sharp(frame).stats();
      assert.ok(stats.channels.slice(0,3).some(c=>c.stdev>12),"The projected map should be visible in "+file);
    }
    await p.screenshot({path:path.join(out,file+".png")});
  };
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
    assert.doesNotMatch(JSON.stringify(data),/Harbor Town|Pier Supply|Iona|PRIVATE-|mechanics|bodies|\.png\?world|refereeNotes/);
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
    const fields="attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id";
    const empty=(await pool.query("insert into campaign (name,"+fields+") select 'Before the first Session',"+fields+" from campaign where id=$1 returning id",[f.campaignId])).rows[0].id;
    await open(god,base+"/convergence/god/prepare?campaign="+empty);
    await click(god,"Maps");
    await click(god,"Add World map");
    await library.locator("select").first().selectOption(map);
    await library.locator("[name=confirm]").check();
    await click(library,"Approve for this Campaign");
    await library.getByText(/Campaign uses revision 1/).waitFor();
    await click(library,"Close");
    await shot(god,"00-before-session");
    assert.equal((await pool.query("select 1 from campaign_session where campaign_id=$1",[empty])).rowCount,0);
    assert.equal((await pool.query("select 1 from tabletop_map_state where campaign_id=$1 and subject=$2",[f.campaignId,"publication:"+map])).rowCount,0);
    complete("Map approval works before creating a Session and stays in its own Campaign");
    await open(god,prepare);
    await click(god,"Maps");
    await shot(god,"00-maps");
    await click(god,"Add World map");
    await library.locator("select").first().selectOption(map);
    await library.locator("[name=floor]").waitFor();
    assert.equal(await library.locator("[name=label]").inputValue(),"Harbor walk");
    assert.equal(await library.locator("[name=x]").inputValue(),large?"512":"16");
    assert.equal(await library.locator("[name=y]").inputValue(),large?"512":"12");
    if(large){
      // Center is the suggested entry. Use the same authored harbor as the
      // smaller map for comparable crowd movement by its fixed landmarks.
      if(!await library.locator("[name=x]").isVisible())await library.getByText("Entrance, sight and camera",{exact:true}).click();
      await library.locator("[name=x]").fill("16");
      await library.locator("[name=y]").fill("12");
    }
    assert.equal(await library.locator("[name=floor]").inputValue(),"open");
    assert.match(await library.innerText(),/3 × 3 ft per cell/);
    if(roaming){
      await library.getByText(town?"Travel links (3)":"Travel links (1)").click();
      await library.getByText(/Lantern arch → Lantern Room/).waitFor();
    }
    await library.getByText(/Places and people/).click();
    await library.getByText("Town · Harbor Town",{exact:true}).waitFor();
    await library.getByText("Shop · Pier Supply",{exact:true}).waitFor();
    await library.getByText("Iona · Pier Supply · Keeper",{exact:true}).waitFor();
    assert.doesNotMatch(await library.textContent()??"",/PRIVATE-/);
    await shot(god,"01-directory");
    await library.getByText(/Places and people/).click();
    complete("Prepare Maps adds from Worlds with automatic title, valid entrance, scale, walking surface and permitted routes");
    await library.locator("[name=confirm]").check();
    await shot(god,"01-approval");
    await click(library,"Approve for this Campaign");
    await library.getByText(/Campaign uses revision 1/).waitFor();
    await click(library,"Close");
    const card=god.locator("article").filter({hasText:"Harbor walk"}).filter({has:god.getByRole("button",{name:"Map details"})}).last();
    await click(card,"Map details");
    await card.getByText(/3 × 3 ft per cell/).waitFor();
    await card.getByText(/Places and people/).click();
    await card.getByText("Iona · Pier Supply · Keeper",{exact:true}).waitFor();
    await shot(god,"01-campaign");
    await click(god,"Session Record");
    await god.goBack();
    await card.waitFor();
    await god.goForward();
    await god.getByLabel("Session Number").first().waitFor();
    complete("Linked World town, shop, saved Individual, private notes withheld and tab navigation after approval");
    if(town){
      const more=await Promise.all(["extra-3","extra-4"].map(key=>h.contexts.get(key)!.newPage()));
      pages.push(...more);
      await (await import("./tabletop-living-town")).townJourney(h,t,{god,players:[player,peer,...more],map,inn,smith,archive,prepare,play,table,shot,restart,
        themes:reopen=>checkThemes(h,player,peer,reopen)});
      assert.deepEqual(await original(),before);
      return;
    }
    await table(god,run);
    await god.locator(".tt-map .stt-form select").selectOption(map);
    await click(god,"Open selected map");
    await god.locator(".tt-token").first().waitFor();
    await god.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
    await shot(god,"02-director");
    await table(player,play(f.heroId));
    await player.locator(".tt-token").first().waitFor();
    await player.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
    if(gear)await player.locator(".tt-token[data-painted]").first().waitFor();
    await shot(player,"03-player");
    const view=await get(player);
    if(h.stage==="CROWDOPT"||large){
      if(large)assert.ok(view.terrain.width===1024&&view.terrain.height===1024);
      const clients=new Map<string,Page>([["player",player],["admin-player",peer]]);
      for(const key of t.characters.keys())if(!clients.has(key)){
        const p=await h.contexts.get(key)!.newPage();
        pages.push(p);clients.set(key,p);
      }
      await (await import("./tabletop-crowd-journey")).crowd(h,clients,t.characters,god,async(p,id)=>table(p,play(id)),get);
      return;
    }
    assert.equal(view.tokens.length,2);
    assert.equal(view.center.x,16);assert.equal(view.center.y,12);
    assert.ok(view.terrain.known.length<150);
    assert.equal(view.terrain.layers[0].tiles[0],undefined);
    assert.equal(view.terrain.layers[0].tiles[400]?.frame,3);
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
    if(h.stage.startsWith("WALK")){
      assert.ok(gear);
      await table(peer,play(h.peerCharacterId!));
      await (await import("./tabletop-motion-journey")).walk(h,{player,peer,god,gear,get:()=>get(player)});
      return;
    }
    if(h.stage==="MARKET"){
      await (await import("./tabletop-living-journey")).market(h,t,{god,player,peer,api,mine,shot});
      return;
    }
    if(h.stage==="PEOPLE"){
      await (await import("./tabletop-living-journey")).people(h,t,{god,player,peer,api,mine,shot});
      return;
    }
    if(h.stage==="DOOR"){
      await (await import("./tabletop-living-journey")).doors(h,t,{god,player,peer,api,mine,shot});
      return;
    }
    const {assetObjectPath,assetStorageRoot}=await import("../src/features/worlds/atlas-asset-storage");
    const digest=(await pool.query("select o->>'sha256' hash from atlas_asset_version, jsonb_array_elements(objects) o where asset_id=$1 and o->>'type'='pixel'",[asset])).rows[0].hash;
    const file=assetObjectPath(assetStorageRoot(),digest);
    assert.match(file,/serrian-atlas-convergence-/);
    await rename(file,file+".held");
    try{await deny(player,mine);await deny(player,media);}
    finally{await rename(file+".held",file);}
    assert.equal((await get(player)).atlasRevision,1);
    complete("Missing private artwork refused and restored on the same pin");
    if(gear){
      const sprite=base+view.tokens.find(t=>t.mine)!.sprite;
      const image=await player.request.get(sprite);
      assert.equal(image.status(),200);
      const pixels=await image.body();
      const meta=await sharp(pixels).metadata();
      const outfit=view.tokens.find(t=>t.mine)!.art!;
      assert.ok(outfit.sheet.clips.south!.move.frames.length>=4);
      assert.equal(meta.width,outfit.sheet.columns*outfit.sheet.pixels);
      assert.equal(meta.height,Math.ceil(outfit.sheet.anchors.length/outfit.sheet.columns)*outfit.sheet.pixels);
      await deny(peer,sprite);
      await gear.remove();
      await deny(player,sprite);
      const replacement=(await get(player)).tokens.find(t=>t.mine)!;
      assert.notEqual(replacement.art?.identity,outfit.identity);
      const empty=await player.request.get(base+replacement.sprite);
      assert.equal(empty.status(),200);
      assert.notDeepEqual(await empty.body(),pixels);
      await gear.equip();
      await player.locator(".tt-token[data-painted]").first().waitFor();
      complete("Composited visible directional movement frames, current physical equipment and direct cross-actor refusal");
      await table(peer,play(h.peerCharacterId!));
      await peer.locator(".tt-token").first().waitFor();
      const move=(x:number,y:number)=>({campaign:f.campaignId,session:t.session,scene:t.first,player:f.heroId,request:randomUUID(),playRevision:0,
        action:{kind:"atlas",operation:{op:"move",...view.selection,step:view.step,from:view.center,to:{x,y}}}});
      for(const [x,y] of [[17,12],[15,11],[15,10],[17,13],[400,300],[16,12]])await assert.rejects(executeCommand(f.playerId,move(x,y)));
      await assert.rejects(executeCommand(f.godId,move(15,12)));
      const field=player.locator(".tt-viewport");
      const where=async(x:number,y:number)=>player.locator(".tt-map footer").filter({hasText:x+", "+y+" ·"}).waitFor();
      await field.press("ArrowLeft");
      await where(15,12);await deny(player,sprite);
      await field.press("d");await where(16,12);
      const command={...move(15,12)};command.action.operation.step=(await get(player)).step;
      const saved=await executeCommand(f.playerId,command);
      assert.deepEqual(await executeCommand(f.playerId,command),saved);
      await assert.rejects(executeCommand(f.playerId,{...command,request:randomUUID()}));
      await where(15,12);
      assert.equal((await get(player)).step,view.step!+3);
      complete("Occupant, wall, diagonal corners, stale and forgery refusals, WASD, arrows, exact replay and second browser sync");
      async function pick(p:Page,dx:number,dy:number){
        const canvas=p.locator(".tt-viewport [data-map-camera]"),box=await canvas.boundingBox();assert.ok(box);
        const cell=64*JSON.parse((await canvas.getAttribute("data-map-camera"))!).zoom;
        await p.mouse.click(box.x+box.width/2+dx*cell,box.y+box.height/2+dy*cell);
      }
      await click(player,"Measure");await pick(player,0,0);await pick(player,-2,0);
      await player.getByText(/6 ft · 0 ft²/).waitFor();
      await click(player,"Measure");
      await pick(player,-2,0);await where(13,12);
      await click(player,"Enter · Lantern arch");await where(3,3);
      assert.equal((await get(player)).selection.map,inn);
      assert.equal((await get(player)).tokens.length,1);
      const other=await get(peer,api+"&player="+h.peerCharacterId);
      assert.equal(other.selection.map,map);assert.equal(other.tokens.length,1);
      await deny(player,media);
      await god.getByRole("button",{name:"Focus map on Rowan",exact:true}).click();
      assert.equal(await god.getByLabel("Map focus").inputValue(),"g"+f.heroId);
      await god.locator(".tt-bar strong").filter({hasText:"Lantern Room"}).first().waitFor();
      await shot(god,"05-split");
      await table(player,play(f.heroId));await where(3,3);
      await click(player,"Enter · Lantern arch");await where(13,12);
      await click(god,"Live controls");await click(god.locator('[data-tool="live"]'),"Pause play");
      await player.locator(".tt-roam").getByText(/Paused/).waitFor();
      await field.press("w");assert.equal((await get(player)).center.y,12);
      await click(god.locator('[data-tool="live"]'),"Resume play");
      await player.locator(".tt-roam").getByText(/Paused/).waitFor({state:"detached"});
      await field.press("s");await where(13,13);await shot(player,"06-memory");
      assert.ok((await get(player)).terrain.known.length>(await get(player)).terrain.current.length);
      await table(god,run);
      await god.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
      await click(god,"Place");await pick(god,6,1);
      await god.locator(".tt-placement select").selectOption(String(h.peerCharacterId));
      await shot(god,"10-place");
      await click(god,"Confirm placement");
      await god.locator(".tt-placement").waitFor({state:"detached"});
      await player.locator(".tt-token").filter({hasText:"Second Voyager"}).waitFor({state:"detached"});
      assert.equal((await get(player)).tokens.length,1);
      assert.equal((await get(peer,api+"&player="+h.peerCharacterId)).center.x,22);
      await god.getByLabel("Map focus").selectOption("p"+f.heroId);
      await god.getByText(/Player preview/).first().waitFor();
      assert.equal(await god.locator(".tt-token").count(),1);
      await shot(god,"11-preview");
      complete("G.O.D. placement and a Player preview that removes an out-of-sight Character");
      await checkThemes(h,player,peer,()=>table(player,play(f.heroId)));
      complete("Measurement, click path, independent reciprocal travel, focus, reconnect, pause, resume and retained terrain");
    }
    document.layers[0].name="PRIVATE-SECOND";
    await save(1);
    assert.equal((await get(player)).atlasRevision,1);
    complete("A later source save leaves adopted historical revision 1 playable");
    await setup();
    await library.getByText(/Atlas revision 2/).waitFor();
    await library.locator("input[type=checkbox]").last().check();
    await click(library,"Withdraw map access");
    await library.getByText(/Ready to review/).waitFor();
    await deny(player,mine);await deny(player,media);
    if(gear)await deny(player,base+view.tokens.find(t=>t.mine)!.sprite);
    await click(player,"Refresh map");await player.getByText("Map unavailable").waitFor();
    assert.equal(await player.locator(".tt-actors,.tt-token").count(),0);
    await player.reload();await deny(player,mine);
    complete("Campaign withdrawal blocks the board, direct requests and reconnect");
    await continuityCase(h,t,god,api,prepare);
    if(roaming){
      for(const [id,tab,name] of [[t.second,"scenes","Complete Scene"],[t.first,"scenes","Complete Scene"],[t.first,"closeout","Finalize Session"]] as const){
        await open(god,run.replace("scene="+t.first,"scene="+id).replace("workspace=live","workspace="+tab));
        await click(god,name);
        const modal=god.getByRole("dialog");
        await click(modal,name);await modal.waitFor({state:"hidden"});
      }
      await open(god,prepare);
      await click(god,"Quick Start");
      const dialog=god.getByRole("dialog",{name:"Quick Start"});
      await dialog.getByLabel("Session title (optional)").fill("Lantern Room improvised");
      await dialog.locator('input[name="characters"][value="'+f.heroId+'"]').check();
      await click(dialog,"Review Quick Start");
      await dialog.locator("select").selectOption(inn);
      await shot(god,"07-quick");
      await click(dialog,"Start mapped Session");
      await god.waitForURL(url=>url.pathname.endsWith("run-active")&&!!url.searchParams.get("scene"));
      await table(player,play(f.heroId));
      await player.locator(".tt-map footer").filter({hasText:"3, 3 ·"}).waitFor();
      await player.locator(".tt-token[data-painted]").first().waitFor();
      await shot(player,"08-quick-player");
      await deny(player,mine);
      complete("Actual completion of both mapped Scenes, Session closeout, mapped Quick Start and new Character scope");
    }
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
  let proof:import("../src/features/worlds/world-permissions").WorldEditorProof|null=null;
  const as=<T,>(run:()=>Promise<T>)=>withWorldRequestAuthority({userId:user,sessionId,proof,review:false,operationId:randomUUID(),reads:new Map()},run);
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
  const playRevision=Number((await h.pool.query("select coalesce(max(revision),0) n from tabletop_live_decision where session_id=$1 and kind='pause'",[t.session])).rows[0].n);
  await executeCommand(user,{campaign,session:t.session,scene:t.second,playRevision,request:randomUUID(),action:{kind:"atlas",operation:{op:"bind",map,pin:1,expected:0}}});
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
  const {changeWorldTown}=await import("../src/features/worlds/world-town-service");
  const {previewWorldGameplay,applyWorldGameplay}=await import("../src/features/worlds/world-gameplay-service");
  const {changeWorldCollaboration}=await import("../src/features/worlds/world-collaboration-service");
  proof={clientId:randomUUID(),token:randomBytes(32).toString("hex")};
  const lease=await as(()=>changeWorldCollaboration(user,world,{action:"acquire-control",requestId:randomUUID(),proof}));
  proof.fence=lease.access.editor.fence!;
  const {townId}=await as(()=>changeWorldTown(user,world,{action:"save",requestId:randomUUID(),id:null,revision:null,
    geographyRevision:null,draft:{name:"Quay market"}}));
  const attached=randomUUID();
  await as(()=>changePixelMap(user,world,{action:"create",mapId:attached,requestId:randomUUID(),
    name:"Market Square",description:"",geographyId:townId,protected:false,document:doc,bodies:{}}));
  const revision=(await h.pool.query("select revision from world_campaign_continuity where world_id=$1",[world])).rows[0].revision;
  const proposal=await as(()=>previewWorldGameplay(user,world,{revision,towns:[{id:townId}]}));
  assert.deepEqual(proposal.issues,[]);
  await as(()=>applyWorldGameplay(user,world,{requestId:randomUUID(),previewId:proposal.id,confirm:true}));
  await executeCommand(user,{campaign,request:randomUUID(),action:{kind:"atlas",operation:{op:"approve",expected:0,
    settings:{...settings,map:attached,revision:1,label:"Market Square"},confirm:true}}});
  await open(god,prepare+"&session="+t.session+"&workspace=maps");
  const approved=god.locator("article").filter({hasText:"Market Square"}).last();
  await click(approved,"Map details");
  await approved.getByText(/Places and people/).click();
  await click(approved,"Prepare Quay market for this Session");
  await approved.getByText("Prepared for this Session").waitFor();
  await god.screenshot({path:path.join(h.out,"05-linked-town.png")});
  await god.reload();
  await god.locator(".tabletop-location-prepared-grid").getByText("Quay market",{exact:true}).first().waitFor();
  assert.equal((await h.pool.query("select count(*)::int n from world_gameplay_mapping where world_id=$1 and definition_id=$2",[world,townId])).rows[0].n,1);
  h.complete("Linked Campaign World uses the original Town association for private Session preparation without duplicating records");
}

export async function wardrobe(h:Harness){
  const {fixture:f,pool}=h;
  const {db}=await import("../src/db");
  const {saveAppearance,readAppearance}=await import("../src/features/appearances/appearance-service");
  const {bundledSpriteAssets,bundledSpriteReference}=await import("../src/features/appearances/bundled-sprite-artwork");
  const ref=(name:string)=>bundledSpriteReference(bundledSpriteAssets.find(a=>a.name===name)!);
  const body=ref("Feminine, athletic"),blade=ref("Iron sword • athletic");
  const race=(await pool.query("select race_id id from campaign_character_profile where character_id=$1",[f.heroId])).rows[0].id;
  const item=(await pool.query("insert into items(canonical_id,name,catalog_scope,equipment_group,record_type,family,category,price_basis,credits,created_by_user_id) values('MAP-SWORD','Tide blade','equipment','general','Item','Workshop','Workshop','unit',0,$1) returning id",[f.godId])).rows[0].id;
  await pool.query("insert into campaign_inventory_item(campaign_id,item_id,sort_order) values($1,$2,92)",[f.campaignId,item]);
  await pool.query("insert into campaign_character_item(character_id,item_id,quantity,unit_cost_credits) values($1,$2,1,0)",[f.heroId,item]);
  const equip=()=>pool.query("insert into campaign_character_item_equipment_state(character_id,item_id,state,quantity) values($1,$2,'wielded',1)",[f.heroId,item]);
  await equip();
  await db.transaction(async tx=>{
    await saveAppearance(tx,f.godId,{kind:"race",id:race},0,{version:1,bodyFamily:"humanoid",defaultBody:body,optionalComponents:[],forms:[]});
    await saveAppearance(tx,f.godId,{kind:"item",id:item},0,{version:1,variants:[blade]});
    if(h.stage!=="WALKOPT")await saveAppearance(tx,f.playerId,{kind:"character",id:f.heroId},0,{version:1,primary:{kind:"modular",body,components:[]},forms:[]});
  });
  if(h.stage==="WALKOPT"){
    // Make the synthetic adventurer a completed Character. The Player must
    // choose, save and reopen the actual appearance in Realms before walking.
    await pool.query("update campaign_character_profile set creation_completed_at=coalesce(creation_completed_at,now()) where character_id=$1",[f.heroId]);
    const editor=await h.contexts.get("player")!.newPage();
    try{
      await open(editor,h.base+"/realms/characters/"+f.heroId);
      const appearance=editor.getByRole("tab",{name:"Appearance",exact:true});
      await appearance.click();
      await editor.getByRole("button",{name:/^(Choose a body type|Change body type)$/}).click();
      await editor.getByLabel("Search sprite artwork",{exact:true}).fill("Feminine, athletic");
      await click(editor,"Search");
      await click(editor,"Feminine, athletic");
      await click(editor,"Save appearance");
      await editor.getByText("Appearance saved.",{exact:true}).waitFor();
      await editor.reload();
      await appearance.click();
      await editor.getByRole("button",{name:"Change body type",exact:true}).waitFor();
      await editor.screenshot({path:path.join(h.out,"00-realms.png")});
      h.complete("Realms appearance saved by its Player and reopened before entering the map");
    }catch(e){
      await editor.screenshot({path:path.join(h.out,"00-realms-error.png")});
      throw e;
    }finally{await editor.close();}
  }
  const record=await readAppearance(f.playerId,{kind:"character",id:f.heroId});
  assert.ok(record.equipped.some(x=>x.itemId===item&&x.artwork.length>0));
  return {equip,remove:()=>pool.query("delete from campaign_character_item_equipment_state where character_id=$1 and item_id=$2",[f.heroId,item])};
}

async function checkThemes(h:Harness,player:Page,peer:Page,reopen:()=>Promise<void>){
  const admin=await peer.context().newPage();
  const sample=async(name:string,accent:string)=>{
    await player.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
    await player.locator(".tt-token[data-painted]").first().waitFor();
    const colors=await player.locator(".tt-roam").evaluate(el=>{
      const css=getComputedStyle(el);
      return [css.getPropertyValue("--st-primary").trim(),css.getPropertyValue("--st-surface").trim(),css.getPropertyValue("--st-text").trim()];
    });
    assert.equal(colors[0].toUpperCase(),accent);assert.ok(contrastRatio(colors[1],colors[2])>=4.5);
    await player.screenshot({path:path.join(h.out,"09-"+name+".png")});
  };
  const publish=async(label:string)=>{
    await open(admin,h.base+"/admin/appearance");
    await click(admin,label);await click(admin,"Save appearance");
    await admin.getByText(/Site appearance saved/).waitFor();
  };
  try{
    await sample("serrian",APPEARANCE_PRESETS["serrian-tide"].primaryAccent);
    await publish("Classic");await reopen();
    await sample("classic",APPEARANCE_PRESETS.classic.primaryAccent);
    const custom=parseSiteAppearance({...APPEARANCE_PRESETS.classic,primaryAccent:"#68B8D4",surfaceBackground:"#161627"});
    await player.locator(".tt-map").evaluate((el,vars)=>{
      el.setAttribute("data-appearance-theme-scope","");
      for(const [k,v] of Object.entries(vars))el.style.setProperty(k,v);
    },getAppearanceCssVariables(custom));
    await sample("scoped",custom.primaryAccent);
    assert.equal((await player.locator("html").evaluate(e=>getComputedStyle(e).getPropertyValue("--st-primary").trim())).toUpperCase(),APPEARANCE_PRESETS.classic.primaryAccent);
    await player.setViewportSize({width:390,height:844});
    await sample("narrow",custom.primaryAccent);
    assert.ok(await player.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await player.setViewportSize({width:1440,height:1000});
    await publish("Serrian Tide");await reopen();
    await sample("restored",APPEARANCE_PRESETS["serrian-tide"].primaryAccent);
    h.complete("Mapped published Serrian Tide and Classic, scoped theme with root unaffected, 390 CSS pixels and restored preset");
  }finally{await admin.close();}
}
