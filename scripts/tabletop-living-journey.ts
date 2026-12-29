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
  await god.getByRole("button",{name:/^Automatic ·/}).click();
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
  await owner({op:"mode",expected:0,mode:"review"});
  const intent={...common,action:"Search" as const,id:search.id,version:search.version},request=randomUUID();
  await act(intent,request);await act(intent,request);
  assert.equal((await get(god,api)).activity.manager!.requests.length,1);
  await god.getByRole("button",{name:/^G.O.D. control · 1/}).click();
  await shot(god,"06-pending");
  await panel.getByRole("button",{name:"Approve",exact:true}).click();
  await god.getByRole("button",{name:/^G.O.D. control · 0/}).waitFor();
  assert.match(JSON.stringify(await get()),/Moon stair/);
  assert.doesNotMatch(JSON.stringify(await other()),/Moon stair|Keeper only/);
  assert.doesNotMatch(JSON.stringify(await get(god,api+"&preview="+h.peerCharacterId)),/Moon stair|Keeper only/);
  complete("Approved discovery, repeated request consumed once, hidden from peer and preview");
  await owner({op:"mode",expected:1,mode:"automatic"});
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
  await owner({op:"mode",mode:"review",expected:2});
  await act(intent);
  const pending=(await get(god,api)).activity.manager!.requests[0];
  const walk=async(x:number,y:number)=>{
    const now=await get();
    return executeCommand(f.playerId,{...scope,player:f.heroId,request:randomUUID(),
      action:{kind:"atlas",operation:{...now.selection,op:"move",from:now.center,to:{x,y},step:now.step}}});
  };
  await walk(15,12);
  await assert.rejects(owner({op:"rule",request:pending.id,result:"allow",note:""}),/Position changed/);
  await owner({op:"rule",request:pending.id,result:"deny",note:"Too far away."});
  assert.match((await get()).activity.reply!,/Too far/);
  await owner({op:"mode",mode:"automatic",expected:3});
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
