import {configureInteractions} from "./tabletop-living-journey";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import type {Locator,Page,Request} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {TableView} from "../src/features/tabletop-map/read";
import type {Command} from "../src/features/tabletop-interaction/model";
type Table=Awaited<ReturnType<typeof import("./tabletop-multiplayer-journey").seedTable>>;
type Setup={god:Page;players:Page[];map:string;inn:string;smith:string;archive:string;prepare:string;play:(id:number)=>string;
  themes:(reopen:()=>Promise<void>)=>Promise<void>;shot:(p:Page,name:string)=>Promise<void>;table:(p:Page,url:string)=>Promise<void>;restart:()=>Promise<void>};
type Board=Extract<TableView,{kind:"map"}>;
const click=(p:Page|Locator,name:string)=>p.getByRole("button",{name,exact:true}).first().click();
const panel=(p:Page)=>p.locator(".tt-actions");
export async function townJourney(h:Harness,t:Table,{god,players,map,inn,smith,archive,prepare,play,table,shot,restart,themes}:Setup){
  const {fixture:f,complete,pool,base}=h;
  // Restart after the acknowledged save has finished rendering on all
  // clients. Keep the live subscriptions and the normal map polling open.
  const pending=new Set<Request>();
  let latest=0;
  for(const page of [god,...players]){
    page.on("request",r=>{
      if(r.headers().rsc==="1"||r.method()==="POST"){pending.add(r);latest=Date.now();}
    });
    const settled=(r:Request)=>{if(pending.delete(r))latest=Date.now();};
    page.on("requestfinished",settled);page.on("requestfailed",settled);
  }
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const chars=[...t.characters.values()],campaign=f.campaignId;
  assert.equal(chars.length,4);
  const start=async(mapped:boolean)=>{
    await god.goto(prepare);
    await god.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>Object.keys(b).some(k=>k.startsWith("__reactProps$"))));
    await click(god,"Quick Start");
    const d=god.getByRole("dialog",{name:"Quick Start"});
    await d.getByLabel("Session title (optional)").fill(mapped?"The missing cargo":"Drifting at sea");
    for(const checked of await d.locator('input[name="characters"]').all())await checked.uncheck();
    for(const id of mapped?chars:[chars[0]])await d.locator('input[name="characters"][value="'+id+'"]').check();
    await click(d,"Review Quick Start");
    if(mapped)await d.locator("select").selectOption(map);
    await shot(god,mapped?"02-town":"15-mapless");
    await click(d,mapped?"Start mapped Session":"Start mapless Session");
    await god.waitForURL(url=>url.pathname.endsWith("/run-active")&&!!url.searchParams.get("scene"));
    const q=new URL(god.url()).searchParams;
    const session=Number(q.get("session")),scene=Number(q.get("scene"));
    assert.ok(scene&&session);
    return {session,scene,campaign,playRevision:0};
  };
  const scope=await start(true),{session,scene}=scope;
  const run=god.url();
  const api=base+"/api/tabletop/atlas?campaign="+campaign+"&session="+session+"&scene="+scene;
  const get=async(p:Page,suffix=""):Promise<Board>=>{
    const response=await p.request.get(api+suffix);
    assert.equal(response.status(),200);assert.match(response.headers()["cache-control"],/no-store/);
    const data=await response.json();assert.equal(data.kind,"map");return data;
  };
  const owner=(operation:Command)=>executeCommand(f.godId,{...scope,request:randomUUID(),action:{kind:"interact",operation}});
  const manager=async(id?:number)=>(await get(god,id?"&focus="+id:"")).activity.manager!;
  const config:Extract<Command,{op:"configure"}>={op:"configure",type:"search",name:"Loose cobbles",where:{map,pin:1,x:16,y:15},
    description:"An uneven paving stone",contents:"",notes:"PRIVATE-ALLEY",visibility:"public",readers:[],width:1,height:1,control:"review",
    locked:false,open:false,automatic:false,take:false,deposit:false};
  await owner(config);
  const opening=await manager(),edge=opening.edges.find(e=>e.y===16)!;
  await owner({...config,type:"entrance",name:"Concealed stair",visibility:"discoverable",edge:edge.id,
    where:{map,pin:1,x:16,y:16},discoverAt:opening.targets.find(o=>o.name===config.name)!.id});
  await owner({...config,type:"chest",name:"Strongbox",where:{map:inn,pin:1,x:3,y:4},control:"default",take:true,deposit:true});
  await table(god,run);
  // Enable direct travel before the first party member reaches an entrance.
  await god.getByRole("button",{name:/^Assisted ·/}).click();
  await configureInteractions(god,"automatic",false,true);
  await click(panel(god),"Close panel");
  const clients=await Promise.all(players.map(async (p,i)=>{
    const id=chars[i],user=(await pool.query("select player_user_id u from campaign_character where id=$1",[id])).rows[0].u;
    const read=()=>get(p,"&player="+id);
    await table(p,play(id));
    await p.locator(".tt-token").first().waitFor();
    const entry=await read();
    assert.equal(entry.selection.map,map);
    assert.doesNotMatch(JSON.stringify(entry),/PRIVATE-|Concealed stair|Vault/);
    const act=(operation:Command)=>executeCommand(user,{...scope,player:id,request:randomUUID(),action:{kind:"interact",operation}});
    const travel=async(x?:number,y?:number)=>{
      const now=await read(),common={...now.selection,step:now.step!,from:now.center};
      const operation=x===undefined?{...common,op:"cross",edge:now.doors[0].id,targetPin:now.doors[0].targetPin}:
        {...common,op:"move",to:{x,y}};
      await executeCommand(user,{...scope,player:id,request:randomUUID(),action:{kind:"atlas",operation}});
    };
    return {p,id,user,read,act,entry,travel};
  }));
  assert.equal(new Set(clients.map(c=>c.user)).size,4);
  await shot(god,"03-arrivals");
  complete("1–2 · Mapped Quick Start, town and three approved interiors, independent accounts, undisclosed restricted entrance");
  const at=(x:number,y:number)=>clients.find(c=>c.entry.center.x===x&&c.entry.center.y===y)!;
  const a=at(15,12),b=at(16,12),c=at(17,12),d=at(16,13);
  await a.travel(14,12);await a.travel(13,12);await a.travel();await a.travel(4,3);
  await b.travel(15,12);await b.travel(14,12);await b.travel(13,12);await b.travel();
  await c.travel(18,12);await c.travel(19,12);await c.travel();
  await d.travel(16,14);await d.travel(16,15);
  const group=[a,b,c,d];
  const positions=async()=>Promise.all(group.map(async v=>{const r=await v.read();return [r.selection.map,r.center,r.step];}));
  const split=await positions();
  assert.deepEqual(split.map(row=>row[0]),[inn,inn,smith,map]);
  const focus=async(id:number,title:string)=>{
    await god.getByLabel("Map focus").selectOption("g"+id);
    await god.locator(".tt-bar strong").filter({hasText:title}).waitFor();
    await god.locator(".tt-viewport").waitFor();
  };
  await focus(a.id,"Lantern Room");
  // Wait for each browser to render its own arrival. A late poll may
  // still show Rowan's sprite on the old map while the smith is loading.
  for(const [v,title,at] of [[a,"Lantern Room","4, 3"],[b,"Lantern Room","3, 3"],[c,"Blacksmith","3, 3"],[d,"Harbor walk","16, 15"]] as const){
    await v.p.locator(".tt-bar strong").filter({hasText:title}).waitFor();
    await v.p.locator(".tt-map footer").filter({hasText:at+" ·"}).waitFor();
    await v.p.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
  }
  await shot(god,"04-tavern");await shot(c.p,"05-smith");await shot(d.p,"06-alley");
  complete("3–5 · Two tavern arrivals, one smith, one alley. Independent legal steps, stairs, focus and preserved positions");
  const hero=clients[0];
  const inspect=async()=>{await click(hero.p,"Select Strongbox");await panel(hero.p).getByRole("button",{name:"Open",exact:true}).waitFor();};
  await inspect();
  await themes(async()=>{await table(hero.p,play(hero.id));await inspect();});
  await click(panel(hero.p),"Close panel");
  const person={role:"Merchant",relationships:"",choices:[]};
  const attach=async(name:string,location:string,id:number,shop?:number)=>{
    await owner({...config,type:"person",name,person,where:{map:location,pin:1,x:3,y:3},control:"default"});
    const find=async()=> (await manager(id)).targets.find(o=>o.name===name)!;
    const original=await find();
    await owner({op:"merchant",name,id:original.id,version:original.version,shop});
    const linked=await find();
    if(!shop){
      await owner({op:"stock",id:linked.id,version:linked.version,item:t.item,count:1,enabled:true,sell:7,buy:null,expected:0,reason:"Last chart"});
      const store=(await manager(id)).markets.find(o=>o.id===linked.merchant!.id)!;
      await owner({op:"storefront",id:linked.id,version:linked.version,open:true,review:false,retain:false,expected:store.version,reason:"Market hour"});
    }
    return find();
  };
  await attach("Smith",smith,c.id,t.shop);
  await god.getByRole("button",{name:/^Automatic ·/}).click();
  const tools=panel(god);
  await click(tools,"Quick Add");
  await tools.locator('select[name="type"]').selectOption("person");
  await tools.getByLabel("Name",{exact:true}).fill("Suspicious stranger");
  await tools.getByLabel("Opening line (optional)").fill("Keep your voice down.");
  await shot(god,"06-new-npc");
  await click(tools,"Add to Scene");await tools.waitFor({state:"detached"});
  await click(a.p,"Select Suspicious stranger");
  await click(panel(a.p),"Talk");
  await panel(a.p).getByText(/Keep your voice down/).waitFor();
  await click(god,"Select Suspicious stranger");
  await tools.getByLabel("Reply or leave blank to speak aloud").fill("Ask for a blue lantern.");
  await click(tools,"Speak as Suspicious stranger");
  await panel(a.p).getByText(/Ask for a blue lantern/).waitFor();
  await shot(a.p,"07-private");
  assert.doesNotMatch(JSON.stringify(await b.read()),/blue lantern|voice down/);
  complete("6–8 · Improvised stranger, player conversation and private G.O.D. takeover beside a second Player");
  const checkout=async(v:typeof a,who:string,shop:string)=>{
    await click(v.p,"Select "+who);await click(panel(v.p),"Trade");
    await click(v.p,"In "+shop);await click(v.p,"Buy");
    const buy=v.p.getByRole("dialog").filter({hasText:"Buy from "+shop});
    await buy.getByLabel(/Tidal chart/).fill("1");return buy;
  };
  const buy=await checkout(c,"Smith","Quay Market");
  await shot(c.p,"07-offer");
  await click(buy,"Complete Purchase");
  await c.p.getByText(/Receipt #.*purchase/).first().waitFor();
  await panel(a.p).getByText(/blue lantern/).waitFor();
  await shot(c.p,"08-receipt");
  complete("9 · Real paid transfer and receipt in the smithy while the tavern conversation remains open");
  await click(tools,"Close panel");
  await click(d.p,"Select Loose cobbles");await click(panel(d.p),"Request Search");
  const review=async()=>{
    await god.getByRole("button",{name:/· 1 request$/}).first().click();
    await click(tools,"Approve");await god.getByRole("button",{name:/· 0 requests$/}).first().waitFor();
  };
  await review();
  assert.match(JSON.stringify(await d.read()),/Concealed stair/);
  assert.doesNotMatch(JSON.stringify(await get(god,"&preview="+a.id)),/Concealed stair|PRIVATE-/);
  assert.doesNotMatch(JSON.stringify(await b.read()),/Concealed stair/);
  await d.p.getByRole("button",{name:"Select Concealed stair"}).waitFor();
  await shot(d.p,"09-stair");
  complete("10–11 · Search by ruling and scoped discovery. No secret in another Player response or preview");
  await configureInteractions(god,"review");
  await god.getByRole("button",{name:/^Assisted · 0/}).waitFor();
  await click(tools,"Close panel");
  await click(b.p,"Select Strongbox");await click(panel(b.p),"Request Open");
  await review();
  await panel(b.p).getByRole("button",{name:"Request Close",exact:true}).waitFor();
  await configureInteractions(god,"automatic");await god.getByRole("button",{name:/^Automatic · 0/}).waitFor();
  await click(tools,"Close panel");
  await click(panel(b.p),"Close panel");await click(panel(a.p),"Close panel");
  complete("12–14 · Session-wide control, request to open chest, approval and return to free exploration");
  const merchant=await attach("Chart seller",inn,a.id);
  const duo=[a,b];
  const buys=await Promise.all(duo.map(v=>checkout(v,"Chart seller","Chart seller")));
  await Promise.all(buys.map(modal=>click(modal,"Complete Purchase")));
  const outcomes=await Promise.all(duo.map(async(v,i)=>{
    await Promise.race([buys[i].getByRole("alert").waitFor(),v.p.getByText(/Receipt #.*purchase/).first().waitFor()]);
    return !await buys[i].isVisible();
  }));
  assert.equal(outcomes.filter(Boolean).length,1);
  const lost=outcomes.indexOf(false);
  assert.match(await buys[lost].getByRole("alert").innerText(),/stock|available|quantity/i);
  await shot(duo[lost].p,"10-contention");
  const records=async()=> (await pool.query("select character_id,quantity from campaign_character_item where item_id=$1 order by character_id",[t.item])).rows;
  const items=await records();
  assert.deepEqual(items.map(r=>r.quantity),[1,1]);
  assert.ok(items.some(r=>r.character_id===duo[1-lost].id)&&items.some(r=>r.character_id===c.id));
  complete("15 · Only one of two independently authenticated buyers receives the final chart");
  await d.p.goto("about:blank");
  await table(d.p,play(d.id));
  await click(d.p,"Select Loose cobbles");await click(panel(d.p),"Request Search");
  await god.getByRole("button",{name:/· 1 request$/}).first().waitFor();
  await d.p.goto("about:blank");
  await review();
  await table(d.p,play(d.id));
  assert.match(JSON.stringify(await d.read()),/Concealed stair/);
  assert.equal((await d.read()).activity.pending,undefined);
  await click(tools,"Close panel");
  await click(god,"Select Suspicious stranger");await click(tools,"Save NPC to Prep");
  await tools.getByRole("link",{name:/Edit Campaign NPC/}).waitFor();
  complete("16–18 · Player disconnected during a pending interaction, recovered the ruling, G.O.D. retained the new NPC");
  const {db}=await import("../src/db");
  const visits=await import("../src/features/tabletop-operations/shop-visit-service");
  const facts=async()=>({
    ledger:(await pool.query("select id,total_credits,request_id from shop_transaction order by id")).rows,
    shops:(await pool.query("select s.id,balance_credits,limited_quantity from shop s join shop_offering o on o.shop_id=s.id where s.id=any($1) order by s.id",[[merchant.merchant!.id,t.shop]])).rows,
    conversations:(await pool.query("select id,content,audience from session_chat_message where session_id=$1 order by id",[session])).rows,
    moments:(await pool.query("select id,category,caption from tabletop_moment where session_id=$1 order by id",[session])).rows,
    money:(await pool.query("select character_id,credits_remaining from campaign_character_profile where character_id=any($1) order by character_id",[chars])).rows,
    state:(await pool.query("select revision,subject,details from tabletop_map_state where session_id=$1 order by id",[session])).rows,
    items:await records()
  });
  const before=await facts();
  assert.equal(before.ledger.length,2);assert.equal(before.shops.length,2);
  assert.ok(before.shops.every(s=>s.limited_quantity===0));
  assert.deepEqual(before.money.map(m=>Number(m.credits_remaining)).sort((x,y)=>x-y),[93,93,100,100]);
  assert.ok(before.moments.length>0&&before.conversations.length>0);
  const deadline=Date.now()+45000;
  while((pending.size||Date.now()-latest<1200)&&Date.now()<deadline)await god.waitForTimeout(100);
  assert.equal(pending.size,0,"Client still rendering the last command");
  const began=Date.now();
  await restart();
  await Promise.all([god,...players].map(p=>p.locator(".tabletop-live-status--live").first().waitFor({timeout:90000})));
  assert.deepEqual(await facts(),before);
  assert.deepEqual(await positions(),split);
  assert.match(JSON.stringify(await d.read()),/Concealed stair/);
  assert.doesNotMatch(JSON.stringify(await b.read()),/blue lantern|Concealed stair/);
  await table(a.p,play(a.id));await click(a.p,"Select Suspicious stranger");
  await panel(a.p).getByText(/blue lantern/).waitFor();
  await shot(a.p,"11-return");
  complete("19–20 · Owned application restart and rejoin in "+(Date.now()-began)+" ms. Positions, private messages, audience, inventory, balances, receipts, stock and history unchanged");
  const inside=()=>db.transaction(tx=>visits.readPlayerShopVisitInTransaction(tx,c.id,c.user));
  assert.equal((await inside())?.shop.id,t.shop);
  await assert.rejects(c.travel(4,3),/Finish open checks, confirmations or shop visits/);
  await c.p.goto(play(c.id).replace("tab=rolls","tab=shop"));
  await c.p.locator(".tabletop-live-status--live").first().waitFor();
  await click(c.p,"Leave Shop");
  await c.p.locator("#player-shop-visit-title").waitFor({state:"detached"});
  assert.equal(await inside(),null);
  await c.travel(4,3);await c.travel(5,3);
  const away=await c.read(),vendor=away.activity.markers.find(m=>m.name==="Smith")!;
  assert.equal(vendor.near,false);
  await assert.rejects(c.act({op:"act",id:vendor.id,version:vendor.version,action:"Trade",step:away.step!,pin:away.selection.pin}));
  await c.travel(4,3);
  assert.ok((await c.read()).activity.markers.find(m=>m.id===vendor.id)?.actions.includes("Trade"));
  assert.equal(await inside(),null);
  complete("Movement blocked during visit. Explicit Leave Shop releases movement. Out-of-reach Trade denied and no automatic revisit");
  for(const v of (await pool.query("select id from campaign_session_scene_shop_visit where session_id=$1 and status='active'",[session])).rows)
    await db.transaction(tx=>visits.endShopVisitInTransaction(tx,v.id,"End of market",{userId:f.godId,roles:["god"]}));
  if(h.stage.startsWith("TOWNLIVE")){
    const {passage}=await import("./tabletop-adventure");
    const equipment=async()=> (await pool.query("select * from campaign_character_item_equipment_state where character_id=any($1) order by character_id,item_id",[chars])).rows;
    const equipped=await equipment();
    await d.travel(16,16);
    await table(d.p,play(d.id));await table(god,run);
    await click(d.p,"Select Concealed stair");await click(panel(d.p),"Request Enter");
    await review();
    await d.p.getByText("Vault",{exact:true}).first().waitFor();
    assert.equal((await d.read()).selection.map,archive);
    const place=async(character:number,destination:string,x:number,y:number)=>{
      await executeCommand(f.godId,{...scope,request:randomUUID(),action:{kind:"atlas",operation:{op:"place",map:destination,
        pin:1,character,expected:(await get(god)).revision,at:{x,y}}}});
    };
    for(const v of clients)if(v!==d){
      const [x,y]=v.id===f.heroId?[4,3]:v.id===h.peerCharacterId?[5,3]:[4,4];
      await place(v.id,archive,x,y);
    }
    assert.ok((await positions()).every(row=>row[0]===archive));
    complete("Private stair used by its discoverer. The G.O.D. brings the others into the same Vault");
    const stash=await c.read();
    const chart=stash.activity.bag!.choices.find(i=>i.item===t.item)!;
    await c.act({op:"drop",item:t.item,amount:1,instance:chart.instance,inventory:stash.activity.bag!.version,
      step:stash.step!,pin:stash.selection.pin});
    const injury=await passage(h,{scope,god,clients,field:{map:archive,pin:1},origin:{x:4,y:3},run,play,table,shot});
    await click(hero.p,"Select Dropped items");
    await panel(hero.p).getByText(/Tidal chart × 1/).waitFor();
    await shot(hero.p,"29-recovered");
    await table(c.p,play(c.id));
    await click(c.p,"Select Dropped items");await click(panel(c.p),"Take");
    await panel(c.p).getByRole("button",{name:"Take",exact:true}).waitFor({state:"detached"});
    for(let i=0;i<40;i++){
      const snapshot=(await c.read()).activity;
      if(snapshot.bag?.choices.some(i=>i.item===t.item)&&!snapshot.markers.some(m=>m.lots.some(l=>l.label==="Tidal chart")))break;
      if(i===39)throw Error("Chart still missing after pickup "+JSON.stringify({character:c.id,bag:snapshot.bag,markers:snapshot.markers}));
      await new Promise(r=>setTimeout(r,200));
    }
    assert.equal((await pool.query("select 1 from inventory_stack_custody where character_id=$1 and item_id=$2",[c.id,t.item])).rowCount,0);
    assert.ok((await c.read()).activity.bag?.choices.some(i=>i.item===t.item),"Chart back in the owner's loose pack");
    complete("Players inspect the dropped chart in the Vault. Its original owner picks it back up");
    await d.travel();
    for(const v of clients)if(v!==d)await place(v.id,map,v.entry.center.x,v.entry.center.y);
    await Promise.all(clients.map(v=>table(v.p,play(v.id))));
    await table(god,run);
    const home=await positions();
    assert.ok(home.every(row=>row[0]===map));
    const checkpoint=await facts();
    assert.deepEqual(checkpoint.ledger,before.ledger);assert.deepEqual(checkpoint.money,before.money);
    assert.deepEqual(checkpoint.items,before.items);assert.deepEqual(await equipment(),equipped);
    await shot(d.p,"30-home");
    await restart();
    await Promise.all([god,...players].map(p=>p.locator(".tabletop-live-status--live").first().waitFor({timeout:90000})));
    assert.deepEqual(await positions(),home);
    assert.deepEqual(await facts(),checkpoint);
    assert.deepEqual(await equipment(),equipped);
    assert.deepEqual(await injury(),[{hit_location_number:0,damage_amount:1}]);
    assert.match(JSON.stringify(await d.read()),/Concealed stair/);
    complete("Returned to town and resumed after a second application restart. Equipment, money, purchases, stock, injuries, secrets, chat and map history retained");
  }
  await god.goto(run);
  const finish=async(label:string,action:string)=>{
    await click(god,label);
    await click(god,action);
    const dialog=god.getByRole("dialog");await click(dialog,action);await dialog.waitFor({state:"hidden"});
  };
  await finish("Scenes","Complete Scene");
  await finish("Session Closeout","Finalize Session");
  await god.getByText(/Session finalized/).first().waitFor();
  await god.goto(prepare+"&session="+session+"&workspace=chronicle");
  const history=god.locator(".stt-flow").filter({has:god.getByRole("heading",{name:"Campaign Chronicle",exact:true})}).first();
  await history.getByLabel("Search history").fill("Tidal chart");
  await history.locator("article").filter({hasText:/purchase.*Tidal chart/i}).nth(1).waitFor();
  await shot(god,"12-purchases");
  await history.getByLabel("Search history").fill("blue lantern");
  await history.locator("article").filter({hasText:/blue lantern/}).first().waitFor();
  await shot(god,"13-chronicle");
  assert.ok((await pool.query("select archived_at from shop where id=$1",[merchant.merchant!.id])).rows[0].archived_at);
  assert.equal((await pool.query("select archived_at from shop where id=$1",[t.shop])).rows[0].archived_at,null);
  assert.deepEqual(await records(),items);
  complete("21–22 · Completed Scene and Session, retired temporary merchant, retained original shop, reviewed transactions and private dialogue in Campaign Chronicle");
  const preserved=await facts();
  const retained=async()=>({
    equipment:(await pool.query("select * from campaign_character_item_equipment_state where character_id=any($1) order by character_id,item_id",[chars])).rows,
    injury:(await pool.query("select character_id,hit_location_number,damage_amount from campaign_character_injury where name='Falling stone' order by character_id")).rows,
    pins:(await pool.query("select subject,revision,details from tabletop_map_state where campaign_id=$1 and session_id is null and subject not like 'publication:memory:%' order by id",[campaign])).rows
  });
  const afterTown=await retained();
  const fresh=await start(false);
  await click(god,"Narrative");await click(god,"NPCs and interactions");
  await click(tools,"Quick Add");
  await tools.getByLabel("Name",{exact:true}).fill("Ferryman");
  await tools.getByLabel("Opening line (optional)").fill("Where are you bound?");
  await click(tools,"Add to Scene");await tools.waitFor({state:"detached"});
  const url=api.replace("session="+session,"session="+fresh.session).replace("scene="+scene,"scene="+fresh.scene);
  const data=await (await god.request.get(url)).json();
  assert.equal(data.kind,"mapless");assert.equal(data.activity.manager.targets.length,1);
  assert.equal(data.activity.manager.control.mode,"automatic","The next Session inherits the Campaign default.");
  const ferryman=data.activity.manager.targets[0];
  const change=(operation:Command)=>executeCommand(f.godId,{...fresh,request:randomUUID(),action:{kind:"interact",operation}});
  await change({op:"merchant",id:ferryman.id,version:ferryman.version,shop:t.shop,name:""});
  const only=clients[0],p=only.p;
  await p.goto(play(only.id));await p.locator(".tabletop-live-status--live").first().waitFor();
  await click(p,"Table");await click(p,"Talk or trade");await click(panel(p),"Ferryman");await click(panel(p),"Talk");
  await panel(p).getByText(/Where are you bound/).waitFor();
  await shot(p,"16-boat");
  await click(panel(p),"Trade");await click(p,"In Quay Market");
  await p.getByRole("button",{name:"Buy",exact:true}).first().waitFor();
  assert.equal((await (await p.request.get(url+"&player="+only.id)).json()).activity.markers[0].talk.reply,"Where are you bound?");
  complete("Mapless session with a single Player, no prepared NPC, explicit conversation and trade through Narrative and Table");
  await pool.query("delete from user_role where user_id=$1 and role='player'",[only.user]);
  try{
    assert.equal((await p.request.get(url+"&player="+only.id)).status(),404);
    await assert.rejects(executeCommand(only.user,{...fresh,player:only.id,request:randomUUID(),action:{kind:"interact",
      operation:{op:"act",id:ferryman.id,version:ferryman.version+1,step:0,pin:0,action:"Talk"}}}));
    await p.getByText("Player access is not assigned",{exact:true}).first().waitFor();
    assert.doesNotMatch(await p.locator("body").innerText(),/Ferryman|Quay Market|Where are you bound/);
    complete("Active role withdrawn · no response to replay, no markers and no stale dialogue or shop");
  }finally{
    await pool.query("insert into user_role(user_id,role) values($1,'player')",[only.user]);
  }
  if(h.stage.startsWith("TOWNLIVE")){
    await p.goto(play(only.id));
    await p.locator(".tabletop-live-status--live").first().waitFor();
    if(await p.getByRole("button",{name:"In Quay Market",exact:true}).count()){
      await click(p,"In Quay Market");
      await click(p,"Leave Shop");
      await p.locator("#player-shop-visit-title").waitFor({state:"detached"});
    }
    await god.reload();
    await god.locator(".tabletop-live-status--live").first().waitFor();
    await finish("Scenes","Complete Scene");
    await finish("Session Closeout","Finalize Session");
    await god.getByText(/Session finalized/).first().waitFor();
    const third=await start(true);
    assert.equal(new Set([session,fresh.session,third.session]).size,3);
    await table(p,play(only.id));
    const thirdUrl=api.replace("session="+session,"session="+third.session).replace("scene="+scene,"scene="+third.scene);
    const next:Board=await (await p.request.get(thirdUrl+"&player="+only.id)).json();
    assert.equal(next.kind,"map");
    assert.equal(next.selection.map,map);
    assert.equal(next.selection.pin,1);
    assert.ok(next.tokens.some(row=>row.mine&&row.id===only.id));
    assert.doesNotMatch(JSON.stringify(next),/Ferryman|Where are you bound/);
    assert.equal((await p.request.get(url+"&player="+only.id)).status(),404);
    assert.deepEqual((await pool.query("select id,status from campaign_session where id=any($1) order by id",[[session,fresh.session,third.session]])).rows,
      [{id:session,status:"completed"},{id:fresh.session,status:"completed"},{id:third.session,status:"active"}]);
    assert.deepEqual(await retained(),afterTown);
    assert.deepEqual(await facts(),preserved);
    assert.ok(afterTown.injury.length&&afterTown.pins.length);
    await shot(p,"30-return-town");
    complete("Third Session returns to the approved town. Stable Characters, balances, stock, inventory, equipment, injury, pins, first Scene records and audiences. Closed Session and temporary ferryman inaccessible.");
  }
}
