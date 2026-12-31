import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import type {Page} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {TableView} from "../src/features/tabletop-map/read";
import type {Command} from "../src/features/tabletop-interaction/model";

type Table=Awaited<ReturnType<typeof import("./tabletop-multiplayer-journey").seedTable>>;
type Game={god:Page;player:Page;peer:Page;api:string;mine:string;shot:(p:Page,name:string)=>Promise<void>};
type Board=Extract<TableView,{kind:"map"}>;
export async function doors(h:Harness,t:Table,{god,player,peer,api,mine,shot}:Game){
  const {fixture:f,pool,complete}=h;
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const scope={campaign:f.campaignId,session:t.session,scene:t.first,playRevision:0};
  const get=async(p:Page=player,url=mine):Promise<Board>=>{
    const r=await p.request.get(url);assert.equal(r.status(),200);
    assert.match(r.headers()["cache-control"],/no-store/);
    const data=await r.json();assert.equal(data.kind,"map");return data;
  };
  const other=()=>get(peer,api+"&player="+h.peerCharacterId);
  const me=await get(),selection=me.selection;
  const owner=(operation:Command)=>executeCommand(f.godId,{...scope,request:randomUUID(),action:{kind:"interact",operation}});
  const act=(operation:Command,request=randomUUID())=>executeCommand(f.playerId,{...scope,request,player:f.heroId,action:{kind:"interact",operation}});
  const config:Extract<Command,{op:"configure"}>={op:"configure",name:"Night latch",type:"door",where:{...selection,x:16,y:13},
    description:"Iron",contents:"",visibility:"public",notes:"Keeper only",readers:[],width:1,height:1,control:"default",
    locked:false,open:false,automatic:false,take:false,deposit:false};
  const panel=god.locator(".tt-actions");
  await god.getByRole("button",{name:/^Assisted ·/}).click();
  await configureInteractions(god,"automatic");
  await panel.getByRole("button",{name:"Quick Add"}).click();
  await panel.getByLabel("Name",{exact:true}).fill("Tide marker");
  await panel.getByLabel("Text to read").fill("One bell before dawn.");
  await panel.getByRole("button",{name:"Add to Scene"}).click();
  await panel.waitFor({state:"detached"});
  await player.getByRole("button",{name:"Select Tide marker"}).waitFor();
  await player.locator(".tt-viewport").focus();await player.keyboard.press("e");
  const tools=player.locator(".tt-actions");
  await tools.getByRole("button",{name:"Read",exact:true}).click();
  await tools.getByText("One bell before dawn.").waitFor();
  await shot(player,"04-read");
  assert.doesNotMatch(JSON.stringify(await other()),/One bell/);
  await tools.getByRole("button",{name:"Close panel"}).click();
  complete("Quick Add, keyboard read, private information absent for second Player");
  await owner(config);
  const closed=await get();
  assert.ok(!closed.terrain.current.includes(16+14*32));
  const door=closed.activity.markers.find(m=>m.name===config.name)!;
  const common={op:"act" as const,id:door.id,version:door.version,pin:selection.pin,step:me.step!};
  const move=(x:number,y:number)=>executeCommand(f.playerId,{...scope,player:f.heroId,request:randomUUID(),
    action:{kind:"atlas",operation:{...selection,op:"move",from:me.center,to:{x,y},step:me.step}}});
  await assert.rejects(move(16,13));
  await player.getByRole("button",{name:"Select Night latch"}).click();
  await tools.getByRole("button",{name:"Open",exact:true}).click();
  await tools.getByRole("button",{name:"Close",exact:true}).waitFor();
  assert.ok((await get()).terrain.current.includes(16+14*32));
  assert.equal((await other()).activity.markers.find(m=>m.id===door.id)?.state,"Open");
  await assert.rejects(act({...common,action:"Open"}));
  await shot(player,"05-door");
  await tools.getByRole("button",{name:"Close panel"}).click();
  complete("Door controls movement, updates fog and second client, stale version refused");
  await owner({...config,type:"search",name:"Loose board",where:{...selection,x:16,y:12}});
  const search=(await get()).activity.markers.find(m=>m.name==="Loose board")!;
  const edge=(await get(god,api)).activity.manager!.edges[0];
  await owner({...config,type:"entrance",name:"Moon stair",edge:edge.id,where:{...selection,x:edge.x,y:edge.y},
    visibility:"discoverable",discoverAt:search.id});
  assert.doesNotMatch(JSON.stringify(await get()),/Moon stair|Keeper only|Lantern arch/);
  await owner({op:"mode",expected:1,mode:"review"});
  const intent={...common,action:"Search" as const,id:search.id,version:search.version},request=randomUUID();
  await act(intent,request);await act(intent,request);
  assert.equal((await get(god,api)).activity.manager!.requests.length,1);
  await god.getByRole("button",{name:/^Assisted · 1/}).click();
  await shot(god,"06-pending");
  await panel.getByText("Request a check",{exact:true}).click();
  await panel.getByLabel("Check source").selectOption("WIS");
  await panel.getByRole("button",{name:"Request private check"}).click();
  await panel.getByText(/Review the private result/).waitFor();
  const requestId=(await get(god,api)).activity.manager!.requests[0];
  const {answerCalledCheckInTransaction}=await import("../src/features/tabletop-operations/called-check-service");
  const checks=await import("../src/db");
  const roll=(await pool.query("select id from campaign_session_called_check_request where batch_id=$1 and recipient_character_id=$2",[requestId.check,f.heroId])).rows[0];
  await assert.rejects(owner({op:"rule",result:"allow",request:requestId.id,note:""}));
  assert.doesNotMatch(JSON.stringify(await other()),/Moon stair|Review the private result/);
  const rollKey=randomUUID();
  const answer=()=>checks.db.transaction(tx=>answerCalledCheckInTransaction(tx,{kind:"player",userId:f.playerId,characterId:f.heroId},
    {requestId:roll.id,method:"random",idempotencyKey:rollKey}));
  assert.equal(await answer(),await answer());
  assert.doesNotMatch(JSON.stringify(await get()),/Moon stair/);
  complete("Private WIS percentile check requested through live controls. No early approval or automatic discovery. Retry returned the original roll");
  await panel.getByRole("button",{name:"Approve",exact:true}).click();
  await god.getByRole("button",{name:/^Assisted · 0/}).waitFor();
  assert.match(JSON.stringify(await get()),/Moon stair/);
  assert.doesNotMatch(JSON.stringify(await other()),/Moon stair|Keeper only/);
  assert.doesNotMatch(JSON.stringify(await get(god,api+"&preview="+h.peerCharacterId)),/Moon stair|Keeper only/);
  complete("Approved discovery, repeated request consumed once, hidden from peer and preview");
  await owner({op:"mode",expected:2,mode:"automatic"});
  const id=(await pool.query("select id from items where canonical_id='MAP-SWORD'")).rows[0].id;
  await pool.query("update campaign_character_item set quantity=4 where character_id=$1 and item_id=$2",[f.heroId,id]);
  const drop={op:"drop" as const,inventory:(await get()).activity.bag!.version,step:me.step!,pin:selection.pin,item:id,instance:null,amount:2};
  const key=randomUUID();await act(drop,key);await act(drop,key);
  const {db}=await import("../src/db");
  const {handleInventoryInTransaction}=await import("../src/features/items/inventory-custody-service");
  const recover=async(user:string,sceneId?:number)=>{
    const c=(await pool.query("select id,quantity from inventory_stack_custody where character_id=$1 and item_id=$2 and scene_id=$3",[f.heroId,id,t.first])).rows[0];
    const version=(await pool.query("select commerce_version from campaign_character_profile where character_id=$1",[f.heroId])).rows[0].commerce_version;
    return db.transaction(tx=>handleInventoryInTransaction(tx,user,{characterId:f.heroId,operation:"recover",itemId:id,instanceId:null,
      expectedCommerceVersion:version,custodyId:c.id,sceneId,quantity:c.quantity,requestKey:randomUUID(),reason:"End of Scene retrieval"}));
  };
  await assert.rejects(recover(f.playerId,t.first),/Use the object/);
  const ground=(await other()).activity.markers.find(m=>m.type==="ground")!;
  const lot=ground.lots[0];
  assert.equal(lot.quantity,2);
  const take={...common,id:ground.id,version:ground.version,action:"Take" as const,lot:lot.id,amount:2};
  const peerId=(await pool.query("select player_user_id from campaign_character where id=$1",[h.peerCharacterId])).rows[0].player_user_id;
  const collect=async()=>executeCommand(peerId,{...scope,player:h.peerCharacterId,request:randomUUID(),action:{kind:"interact",
    operation:{...take,step:(await other()).step,inventory:(await other()).activity.bag!.version}}});
  const results=await Promise.allSettled([collect(),collect()]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1,JSON.stringify(results.map(r=>r.status==="rejected"?String(r.reason):"ok")));
  const quantities=await pool.query("select character_id,quantity from campaign_character_item where character_id=any($1) and item_id=$2",[[h.peerCharacterId,f.heroId],id]);
  assert.deepEqual(quantities.rows.map(r=>r.quantity),[2,2]);
  complete("Real inventory drop retry and contested pickup transfer exactly two loose copies, preserving wielded item");
  const unique=(await pool.query("insert into items(canonical_id,name,catalog_scope,record_type,family,category,credits,price_basis,created_by_user_id) values('SEAL-7','Charged seal','inventory','misc','Travel','Travel',2,'Each',$1) returning id",[f.godId])).rows[0].id;
  await pool.query("insert into item_runtime_profiles(item_id,use_mode,maximum_charges,charges_per_use) values($1,'charges',5,1)",[unique]);
  await pool.query("insert into campaign_inventory_item(campaign_id,item_id,sort_order) values($1,$2,94)",[f.campaignId,unique]);
  const instance=(await pool.query("insert into campaign_character_item_instance(character_id,item_id,current_charges,unit_cost_credits) values($1,$2,3,2) returning id",[f.heroId,unique])).rows[0].id;
  const deposit={...drop,item:unique,instance,amount:1,inventory:(await get()).activity.bag!.version};
  await act(deposit);
  await assert.rejects(act(deposit));
  const seal=(await other()).activity.markers.find(m=>m.type==="ground"&&m.lots.some(l=>l.label==="Charged seal"))!;
  const counterpart=await other();
  const claim=()=>executeCommand(peerId,{...scope,player:h.peerCharacterId,request:randomUUID(),action:{kind:"interact",
    operation:{...take,id:seal.id,version:seal.version,step:counterpart.step,inventory:counterpart.activity.bag!.version,lot:seal.lots[0].id,amount:1}}});
  assert.equal((await Promise.allSettled([claim(),claim()])).filter(r=>r.status==="fulfilled").length,1);
  assert.deepEqual((await pool.query("select id,current_charges,character_id from campaign_character_item_instance where item_id=$1",[unique])).rows,
    [{id:instance,current_charges:3,character_id:h.peerCharacterId}]);
  complete("Two simultaneous claims on a unique charged item preserve one copy, its identity, its charges and exactly one new owner");
  await owner({op:"mode",mode:"review",expected:3});
  await act(intent);
  const pending=(await get(god,api)).activity.manager!.requests[0];
  const walk=async(x:number,y:number)=>{
    const now=await get();
    return executeCommand(f.playerId,{...scope,player:f.heroId,request:randomUUID(),
      action:{kind:"atlas",operation:{...now.selection,op:"move",from:now.center,to:{x,y},step:now.step}}});
  };
  const beforeRuling=await get();
  await assert.rejects(walk(15,12),/Finish the current interaction first/);
  assert.deepEqual((await get()).center,beforeRuling.center);
  await owner({op:"rule",request:pending.id,result:"deny",note:"Too far away."});
  assert.match((await get()).activity.reply!,/Too far/);
  await walk(15,12);
  await assert.rejects(owner({op:"rule",request:pending.id,result:"allow",note:""}));
  await owner({op:"mode",mode:"automatic",expected:4});
  const gate=(await get(god,api)).activity.manager!.targets.find(o=>o.type==="entrance")!;
  await owner({...config,type:"entrance",where:gate.where,edge:gate.edge,name:gate.name,locked:true,key:id,visibility:"selected",readers:[f.heroId],
    prior:{id:gate.id,version:gate.version},automatic:true});
  await walk(14,12);await walk(13,12);
  const here=await get();
  assert.equal(here.selection.map,selection.map);assert.equal(here.doors.length,0);
  await assert.rejects(executeCommand(f.playerId,{...scope,player:f.heroId,request:randomUUID(),action:{kind:"atlas",operation:{
    op:"cross",...selection,step:here.step,from:here.center,edge:gate.edge,targetPin:1}}}));
  await act({...common,id:gate.id,step:here.step!,version:gate.version+1,action:"Unlock"});
  await walk(14,12);await walk(13,12);
  const inside=await get();assert.equal(inside.title,"Lantern Room");
  assert.equal((await other()).title,"Harbor walk");
  complete("Stale approval rejected, private denial delivered, locked direct crossing blocked, actual key and automatic transition for one Character");
  const hereDrop={...drop,amount:1,step:inside.step!,pin:inside.selection.pin,inventory:inside.activity.bag!.version};
  await act(hereDrop);
  await assert.rejects(recover(f.godId),/Use the object/);
  await god.getByRole("button",{name:"Scenes",exact:true}).first().click();
  await god.getByRole("button",{name:"Complete Scene",exact:true}).first().click();
  const modal=god.getByRole("dialog");
  await modal.getByRole("button",{name:"Complete Scene",exact:true}).click();
  await modal.waitFor({state:"hidden"});
  await recover(f.godId);
  complete("Active location recovery refused on ordinary inventory and normal G.O.D. recovery succeeds after actual Scene close");
}

export async function people(h:Harness,t:Table,{god,player,peer,api,mine,shot}:Game){
  const {fixture:f,pool,complete}=h;
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const scope={campaign:f.campaignId,session:t.session,scene:t.first,playRevision:0};
  const get=async(p:Page,url:string):Promise<Board>=>{
    const r=await p.request.get(url);assert.equal(r.status(),200);
    const data=await r.json();assert.equal(data.kind,"map");return data;
  };
  const other=()=>get(peer,api+"&player="+h.peerCharacterId);
  const panel=god.locator(".tt-actions"),tools=player.locator(".tt-actions");
  const click=async(p:typeof panel,name:string)=>p.getByRole("button",{name,exact:true}).click();
  await god.getByRole("button",{name:/^Assisted ·/}).click();
  await configureInteractions(god,"automatic");
  await click(panel,"Quick Add");
  await panel.locator("select[name=type]").selectOption("person");
  await panel.locator("select[name=source]").selectOption({label:"Iona · Pier Supply"});
  assert.equal(await panel.getByLabel("Name",{exact:true}).inputValue(),"Iona");
  await panel.locator("select[name=look]").selectOption({label:"Village gardener"});
  await panel.getByLabel("Opening line (optional)").fill("The post has arrived.");
  await panel.getByText("Dialogue and relationships").click();
  await panel.getByText("Choice 1",{exact:true}).click();
  await panel.getByLabel("Player question").first().fill("Whose seal?");
  await panel.getByLabel("NPC answer").first().fill("The crown.");
  await shot(god,"04-people");
  await click(panel,"Add to Scene");await panel.waitFor({state:"detached"});
  await player.getByRole("button",{name:"Select Iona"}).click();
  assert.doesNotMatch(JSON.stringify(await get(player,mine)),/The crown|post has arrived|PRIVATE-|Whose seal/);
  await click(tools,"Talk");
  await tools.getByText("Iona · The post has arrived.").waitFor();
  const {CHAT_RATE_MIN_INTERVAL_MS}=await import("../src/features/chat/chat");
  await player.waitForTimeout(CHAT_RATE_MIN_INTERVAL_MS+50);
  await click(tools,"Whose seal?");
  await tools.getByText("Iona · The crown.").waitFor();
  await shot(player,"05-dialogue");
  await god.getByRole("button",{name:"Select Iona"}).click();
  await panel.getByLabel("Reply or leave blank to speak aloud").fill("Meet at sundown.");
  await click(panel,"Speak as Iona");
  await tools.getByText("Iona · Meet at sundown.").waitFor();
  assert.equal(await tools.getByText("Whose seal?",{exact:true}).count(),0);
  await tools.getByLabel("Reply",{exact:true}).fill("I will be there.");
  await click(tools,"Send privately");
  await panel.getByText("I will be there.",{exact:true}).waitFor();
  await shot(god,"06-takeover");
  const privateText=/Meet at sundown|post has arrived|crown|Whose seal|I will be there/;
  assert.doesNotMatch(JSON.stringify(await other()),privateText);
  assert.doesNotMatch(JSON.stringify(await get(god,api+"&preview="+h.peerCharacterId)),privateText);
  const lines=(await pool.query("select audience,speaker from session_chat_message where session_id=$1 order by id",[t.session])).rows;
  assert.equal(lines.length,5);
  for(const l of lines)assert.deepEqual(l.audience,[{id:f.heroId,owner:f.playerId}]);
  complete("World contact, starter appearance, real prepared dialogue and takeover. Five lines with exclusive Player account and Character audience");
  await click(panel,"Save NPC to Prep");
  await panel.getByRole("link",{name:/Edit Campaign NPC/}).waitFor();
  const npc=(await get(god,api)).activity.manager!.targets.find(o=>o.name==="Iona")!;
  assert.ok(npc.saved&&npc.person?.npc);
  const char=npc.person.npc;
  const [row]=(await pool.query("select race_id,credits_remaining from campaign_character_profile where character_id=$1",[char])).rows;
  assert.equal(row.race_id,null);assert.equal(row.credits_remaining,0);
  assert.equal((await pool.query("select 1 from campaign_character_attribute where character_id=$1",[char])).rowCount,0);
  assert.equal((await pool.query("select 1 from tabletop_preparation where id=$1 and session_id is null and kind='note'",[npc.saved])).rowCount,1);
  await assert.rejects(executeCommand(f.godId,{...scope,request:randomUUID(),action:{kind:"interact",operation:{op:"keep",id:npc.id,version:npc.version}}}));
  complete("Saved to Campaign and Prep once with no physical stats, origin Race or money invented");
  const send=(operation:Command)=>executeCommand(f.godId,{...scope,scene:t.second,request:randomUUID(),action:{kind:"interact",operation}});
  await send({op:"configure",name:"Iona",type:"person",person:npc.person,description:"",contents:"",visibility:"public",notes:"",
    readers:[],width:1,height:1,control:"default",locked:false,open:false,automatic:false,take:false,deposit:false});
  const r=await god.request.get(api.replace("scene="+t.first,"scene="+t.second));
  assert.equal(r.status(),200);
  const mapless=await r.json();assert.equal(mapless.kind,"mapless");
  assert.equal(mapless.activity.manager.targets[0].person.npc,char);
  complete("Reused same saved Character in a second explicitly mapless Scene");
  const owner=(operation:Command)=>executeCommand(f.godId,{...scope,request:randomUUID(),action:{kind:"interact",operation}});
  const pc=(operation:Command)=>executeCommand(f.playerId,{...scope,player:f.heroId,request:randomUUID(),action:{kind:"interact",operation}});
  const target=async()=>(await get(god,api)).activity.manager!.targets.find(o=>o.id===npc.id)!;
  const stock=await pool.query("insert into campaign_character_item(character_id,item_id,quantity,unit_cost_credits) values($1,$2,3,7)",[char,t.item]);
  assert.equal(stock.rowCount,1);
  await owner({op:"configure",name:"Iona",type:"person",person:npc.person,description:"",contents:"",visibility:"public",notes:"",
    readers:[],width:1,height:1,control:"default",locked:false,open:false,automatic:false,take:true,deposit:true,where:npc.where,prior:{id:npc.id,version:npc.version}});
  const a=await target();
  await owner({op:"offer",id:a.id,version:a.version,cargo:{item:t.item,instance:null,amount:2,inventory:a.inventory!.version}});
  const b=await target();
  const bag=await get(player,mine);
  const visit={op:"act" as const,step:bag.step!,pin:bag.selection.pin,id:a.id};
  await pc({...visit,action:"Take",version:b.version,inventory:bag.activity.bag!.version,lot:b.lots[0].id,amount:1});
  const c=await target();
  const next=await get(player,mine);
  await pc({...visit,action:"Place",version:c.version,cargo:{item:t.item,instance:null,amount:1,inventory:next.activity.bag!.version}});
  const d=await target();
  for(const l of d.lots){
    const current=await target();
    await owner({op:"receive",id:a.id,version:current.version,inventory:current.inventory!.version,lot:l.id,amount:l.quantity});
  }
  assert.equal((await target()).lots.length,0);
  const received=await pool.query("select character_id,quantity from campaign_character_item where character_id=any($1) and item_id=$2",[[char,f.heroId],t.item]);
  assert.deepEqual(received.rows,[{character_id:char,quantity:3}]);
  complete("Saved NPC offered two, Player took one, returned it, NPC recovered both lots without changing total ownership");
  await owner({op:"remove",id:a.id,version:(await target()).version});
  assert.doesNotMatch(JSON.stringify(await get(player,mine)),/Iona|The crown/);
  complete("Removing an occurrence withdraws its sprite and interaction. The saved NPC is retained");
}

export async function market(h:Harness,t:Table,{god,player,api,mine,shot}:Game){
  const {fixture:f,pool,complete}=h;
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const scope={campaign:f.campaignId,session:t.session,scene:t.first,playRevision:0};
  const get=async(p:Page,url:string):Promise<Board>=>{
    const r=await p.request.get(url);assert.equal(r.status(),200);
    const data=await r.json();assert.equal(data.kind,"map");return data;
  };
  const owner=(operation:Command)=>executeCommand(f.godId,{...scope,request:randomUUID(),action:{kind:"interact",operation}});
  const panel=god.locator(".tt-actions"),tools=player.locator(".tt-actions");
  const click=async(p:typeof panel|Page,name:string)=>p.getByRole("button",{name,exact:true}).first().click();
  await god.getByRole("button",{name:/^Assisted ·/}).click();
  await configureInteractions(god,"automatic");
  await click(panel,"Quick Add");
  await panel.locator("select[name=type]").selectOption("person");
  await panel.locator("input[name=title]").fill("Seafarer");
  await panel.locator("input[name=role]").fill("Merchant");
  await click(panel,"Add to Scene");await panel.waitFor({state:"detached"});
  await click(god,"Select Seafarer");
  await panel.getByText("Make a merchant").click();
  await click(panel,"Attach shop");
  const storeDetails=panel.getByText(/Seafarer · Closed/);
  await storeDetails.waitFor();
  if(!await panel.getByText("Add merchandise").isVisible())await storeDetails.click();
  await panel.getByText("Add merchandise").click();
  await panel.locator("select[name=item]").selectOption(String(t.item));
  const add=panel.locator("form").filter({hasText:"Add item"});
  await add.locator("[name=count]").fill("2");await add.locator("[name=sell]").fill("5");
  await click(add,"Add item");
  await panel.getByText(/Tidal chart · 2/).waitFor();
  const settings=panel.locator("form").filter({hasText:"Update shop"});
  await settings.locator("[name=open]").check();await settings.locator("[name=review]").uncheck();
  await click(settings,"Update shop");
  await panel.getByText(/Seafarer · Open/).waitFor();
  const info=async()=>{
    const data=(await get(god,api)).activity.manager!,merchant=data.targets.find(o=>o.name==="Seafarer")!;
    const store=data.markets.find(s=>s.id===merchant.merchant!.id)!;return {merchant,store};
  };
  const {store,merchant}=await info();
  assert.equal(store.stock[0].sell,5);assert.equal(store.review,false);assert.equal(store.open,true);
  await shot(god,"04-market");
  complete("Created an improvised NPC shop, listed an actual Campaign item and set price, stock and automatic access through active controls");
  const before=(await get(player,mine));
  assert.doesNotMatch(JSON.stringify(before),/Tidal chart|storefront_state|Merchant selected/);
  await click(player,"Select Seafarer");
  await click(tools,"Trade");
  await click(player,"In Seafarer");
  await click(player,"Buy");
  const buy=player.getByRole("dialog").filter({hasText:"Buy from Seafarer"});
  await buy.getByLabel(/Tidal chart/).fill("1");
  const bounds=await buy.boundingBox(),viewport=player.viewportSize();
  assert.ok(bounds&&viewport&&Math.abs(2*bounds.x+bounds.width-viewport.width)<3&&
    Math.abs(2*bounds.y+bounds.height-viewport.height)<3,"Center the open shop dialog within the viewport");
  await player.screenshot({path:(await import("node:path")).join(h.out,"05-checkout.png")});
  await click(buy,"Complete Purchase");
  await player.getByText(/Receipt #.*purchase|Purchase completed. Receipt/).first().waitFor();
  const after=await info();
  assert.equal(after.store.stock[0].count,1);assert.equal(after.store.balance,5);
  assert.equal(Number((await pool.query("select credits_remaining from campaign_character_profile where character_id=$1",[f.heroId])).rows[0].credits_remaining),95);
  assert.equal((await pool.query("select quantity from campaign_character_item where character_id=$1 and item_id=$2",[f.heroId,t.item])).rows[0].quantity,1);
  complete("Real Trade and Buy with receipt, exact quantity, both balances and persistent stock");
  const listing=store.stock[0];
  await assert.rejects(owner({op:"stock",id:merchant.id,version:merchant.version,item:t.item,offering:listing.id,expected:listing.version,
    count:99,sell:1,buy:1,enabled:true,reason:"Stale window"}),/Stock or terms changed/);
  await owner({op:"mode",expected:1,mode:"review"});
  const {db}=await import("../src/db");
  const {submitPlayerPurchaseInTransaction}=await import("../src/features/tabletop-operations/shop-commerce-service");
  const visitId=(await pool.query("select id from campaign_session_scene_shop_visit where shop_id=$1 and status='active'",[store.id])).rows[0].id;
  const request={visitId,characterId:f.heroId,submissionKey:randomUUID(),lines:[{offeringId:listing.id,quantity:1,
    expectedOfferingVersion:after.store.stock[0].version,quotedUnitPriceCredits:5,quotedFulfillmentKind:"inventory-transfer" as const}]};
  const purchase=()=>db.transaction(tx=>submitPlayerPurchaseInTransaction(tx,request,f.playerId));
  const pending=await purchase();assert.equal(pending.status,"pending");
  assert.deepEqual(await purchase(),pending);
  await owner({op:"storefront",id:merchant.id,version:merchant.version,expected:after.store.version,open:false,review:false,retain:true,reason:"Pause for inventory"});
  const final=await info();
  assert.equal(final.store.balance,5);assert.equal(final.store.stock[0].count,1);assert.equal(final.merchant.merchant?.temporary,false);
  assert.equal((await pool.query("select status from shop_transaction_request where id=$1",[pending.requestId])).rows[0].status,"cancelled");
  await assert.rejects(purchase());
  complete("Stale stock refused, G.O.D. control during purchase, same request repeated once, suspension cancels pending purchase and preserves first receipt");
}

export async function configureInteractions(god:Page,mode:"automatic"|"review",passive=false,campaign=false){
  const settings=god.locator(".tt-actions details").filter({has:god.locator("form [name=mode]")}).last();
  if(!await settings.locator("select[name=mode]").isVisible())await settings.locator("summary").first().click();
  await settings.locator("select[name=mode]").selectOption(mode);
  await settings.locator("[name=passive]").setChecked(passive);
  await settings.locator("[name=campaign]").setChecked(campaign);
  await settings.getByRole("button",{name:"Save interaction settings"}).click();
  await god.getByRole("button",{name:mode==="review"?/^Assisted ·/:/^Automatic ·/}).waitFor();
}
