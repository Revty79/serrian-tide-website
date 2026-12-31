import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Locator,Page,Request } from "playwright-core";
import type { RestorationHarness as Harness } from "./atlas-convergence-journey";

export async function seedTable(pool:Harness["pool"],f:Harness["fixture"],peer:number,actors:Map<string,string>,hash:string,scale:boolean|number|"split"){
  const campaign=f.campaignId;
  const id=async(s:string,values:unknown[])=>Number((await pool.query(s,values)).rows[0].id);
  const characters=new Map([["player",f.heroId],["admin-player",peer]]);
  if(scale)for(let i=3;i<=(typeof scale==="number"?scale:scale==="split"?3:11);i++){
    const name="extra-"+i,user="table-"+name;
    actors.set(name,user);
    await pool.query('insert into "user"(id,name,email,email_verified,username,display_username) values($1,$1,$2,true,$1,$1)',[user,user+"@example.invalid"]);
    await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())",[user+"-credential",user,hash]);
    await pool.query("insert into user_role(user_id,role) values($1,'player')",[user]);
    await pool.query("insert into campaign_player(campaign_id,user_id) values($1,$2)",[campaign,user]);
    const char=await id("insert into campaign_character(campaign_id,player_user_id,name) values($1,$2,$3) returning id",[campaign,user,"Wayfarer "+i]);
    await pool.query("insert into campaign_character_profile(character_id,race_id,hp_multiplier_steps,base_magic_steps,credits_remaining) select $1,race_id,hp_multiplier_steps,base_magic_steps,100 from campaign_character_profile where character_id=$2",[char,f.heroId]);
    await pool.query("insert into campaign_character_attribute(character_id,attribute_key,value) select $1,attribute_key,value from campaign_character_attribute where character_id=$2",[char,f.heroId]);
    await pool.query("insert into campaign_character_active_health(character_id,total_damage) values($1,0)",[char]);
    characters.set(name,char);
  }
  const shop=await id("insert into shop(campaign_id,name,category,description,storefront_state,balance_credits,character_purchase_mode) values($1,'Quay Market','Goods','One copy','open',100,'immediate') returning id",[campaign]);
  const item=await id("insert into items(canonical_id,name,catalog_scope,record_type,family,category,description,credits,price_basis,created_by_user_id) values('FOUR-CHART','Tidal chart','inventory','misc','Supplies','Travel','Hydrography',7,'Each',$1) returning id",[f.godId]);
  await pool.query("insert into campaign_inventory_item(campaign_id,item_id,sort_order) values($1,$2,90)",[campaign,item]);
  await pool.query("insert into shop_offering(shop_id,campaign_id,item_id,fulfillment_kind,enabled,unlimited_stock,limited_quantity,sort_order) values($1,$2,$3,'inventory-transfer',true,false,1,0)",[shop,campaign,item]);
  if(typeof scale==="number")return {session:0,first:0,second:0,characters,shop,item};
  const session=await id("insert into campaign_session(campaign_id,title,sequence_number,status,started_at) select $1,'Lantern watch',max(sequence_number)+1,'active',now() from campaign_session where campaign_id=$1 returning id",[campaign]);
  const scene=(seq:number,title:string)=>id("insert into campaign_session_scene(campaign_id,session_id,title,sequence_number,status,started_at) values($1,$2,$3,$4,'active',now()) returning id",[campaign,session,title,seq]);
  const first=await scene(1,"Harbor market"),second=await scene(2,"Lighthouse");
  let n=0;
  for(const char of characters.values()){
    await pool.query("insert into campaign_session_roster(session_id,campaign_id,character_id,sort_order) values($1,$2,$3,$4)",[session,campaign,char,n]);
    await pool.query("insert into campaign_session_scene_member(scene_id,session_id,campaign_id,character_id,sort_order) values($1,$2,$3,$4,$5)",[scale==="split"&&n===2?second:first,session,campaign,char,n++]);
  }
  await pool.query("insert into campaign_session_prepared_shop(session_id,campaign_id,shop_id) values($1,$2,$3)",[session,campaign,shop]);
  await pool.query("insert into campaign_session_scene_shop(scene_id,session_id,campaign_id,shop_id,revealed) values($1,$2,$3,$4,true)",[first,session,campaign,shop]);
  await pool.query("insert into tabletop_preparation(campaign_id,actor,session_id,scene_id,kind,title,body) values($1,$2,$3,$4,'handout','Private shipping list','Lantern-only secret')",[campaign,f.godId,session,first]);
  return {session,first,second,characters,shop,item};
}
type Table=Awaited<ReturnType<typeof seedTable>>;
type Root=Page|Locator;
const button=(p:Root,name:string)=>p.getByRole("button",{name,exact:true});
const tool=(p:Page,id:string)=>p.locator('[data-tool="'+id+'"]');
const click=(p:Root,name:string)=>button(p,name).first().click();
const text=(p:Root,value:string)=>p.getByText(value,{exact:true}).first().waitFor();
const action=(p:Page,needle:string)=>p.waitForRequest(r=>r.method()==="POST" && !!r.headers()["next-action"] && !!r.postData()?.includes(needle));
async function open(p:Page,url:string){
  await p.goto(url);
  await p.locator(".tabletop-live-status--live").first().waitFor();
}
async function replay(page:Page,request:Request){
  const headers:Record<string,string>={...await request.allHeaders(),"x-nextjs-request-id":randomBytes(4).toString("hex")};
  headers.cookie=(await page.context().cookies()).map(c=>c.name+"="+c.value).join("; ");
  return page.request.fetch(request,{headers});
}

export async function multiJourney(h:Harness,t:Table,restart:()=>Promise<void>){
  const {fixture:f,base,pool,out}=h;
  const {session,first,second}=t;
  const godUrl=(scene:number,tab="live")=>base+"/convergence/god/run-active?campaign="+f.campaignId+"&session="+session+"&scene="+scene+"&workspace="+tab;
  const play=(id:number,tab="rolls")=>base+"/convergence/play?campaign="+f.campaignId+"&character="+id+"&tab="+tab;
  const pages:Page[]=[];
  const page=async(key:string)=>{
    const p=await h.contexts.get(key)!.newPage();pages.push(p);
    p.setDefaultTimeout(h.production?18000:32000);
    p.setDefaultNavigationTimeout(95000);
    p.on("response",r=>{if(r.status()>=500)console.log("SERVER",r.status(),new URL(r.url()).pathname);});
    return p;
  };
  const snap=async(p:Page,n:string)=>p.screenshot({path:path.join(out,"p4-"+n+".png")});
  const count=async(s:string,params:unknown[]=[])=>(await pool.query(s,params)).rowCount;
  const connections=()=>count("select 1 from pg_stat_activity where application_name like 'serrian-tide-live-sse%'");
  const checks=async(p:Page,id:number)=>open(p,play(id));
  const log:string[]=[];
  try{
    const god=await page("god"),a=await page("player"),b=await page("admin-player");
    const peer=h.peerCharacterId!;
    await open(god,godUrl(first));
    const controls=tool(god,"live");
    await text(controls,"Session controls");
    await checks(a,f.heroId);await checks(b,peer);
    await controls.getByText("Connected",{exact:true}).nth(1).waitFor();
    await snap(god,"online");
    const outsider=h.contexts.get("outsider")!;
    assert.equal((await outsider.request.get(base+"/api/tabletop/live?mode=player&characterId="+peer)).status(),403);
    for(const p of [a,b])assert.doesNotMatch(await p.content(),/Private shipping list|Lantern-only secret/);
    h.complete("two independent Players and owner connected, scoped presence, nonmember refusal, private material absent");
    if(["R","N"].includes(h.stage)){
      await exerciseRecovery(h,t,{a,b,god,play,godUrl,restart,page,snap});
      if(h.stage==="R")return;
      await open(god,godUrl(first));
      await checks(a,f.heroId);await checks(b,peer);
    }
    const transfer=async(dest:number)=>{
      await controls.getByLabel("From this Scene").selectOption(String(peer));
      await controls.getByLabel("Destination").selectOption(String(dest));
      await controls.getByRole("checkbox",{name:/Move this participant/}).check();
      await click(controls,"Transfer participant");
      if(dest===second)await text(controls,"Participant transferred. Your focus stays here.");
    };
    // Keep a read open across the actual website transfer, reproducing
    // a refresh which already began reading the departing Scene.
    const {db}=await import("../src/db");
    const {readPlayerTabletopStateInTransaction:runtime}=await import("../src/features/tabletop-operations/player-tabletop-console-service");
    const {playerMaterialsInTransaction:materials}=await import("../src/features/tabletop-session/read");
    const prior={campaign:f.campaignId,session,scene:first,player:peer,user:"restoration-admin-player"};
    const snapshot={isolationLevel:"repeatable read",accessMode:"read only"} as const;
    await db.transaction(async tx=>{
      assert.equal((await runtime(tx,peer,prior.user)).hierarchy.scene?.id,first);
      await transfer(second);
      assert.ok((await materials(tx,prior)).live);
    },snapshot);
    await assert.rejects(db.transaction(tx=>materials(tx,prior),snapshot),/selection has changed/);
    await db.transaction(async tx=>{
      assert.equal((await runtime(tx,peer,prior.user)).hierarchy.scene?.id,second);
      assert.ok((await materials(tx,{...prior,scene:second})).live);
    },snapshot);
    await text(b,"Lighthouse");
    h.complete("Overlapping transfer retains a coherent in-flight read. Fresh access to the old Scene fails and the Player moves to Lighthouse");
    await open(god,godUrl(second));
    await b.reload();await text(b,"Lighthouse");
    await open(a,play(f.heroId,"conversation"));await open(b,play(peer,"conversation"));
    const speak=async(p:Page,line:string)=>{
      const chat=tool(p,"conversation");
      await chat.getByRole("textbox",{name:"Message to Scene",exact:true}).fill(line);
      await click(chat,"Send to Scene");
      await text(chat,line);
    };
    await Promise.all([speak(a,"Harbor message only."),speak(b,"Beacon message only.")]);
    await open(god,godUrl(second,"conversation"));
    await text(tool(god,"conversation"),"Beacon message only.");
    assert.doesNotMatch(await tool(god,"conversation").innerText(),/Harbor message/);
    assert.doesNotMatch(await (await a.request.get(a.url())).text(),/Beacon message/);
    assert.doesNotMatch(await (await b.request.get(b.url())).text(),/Harbor message/);
    await open(god,godUrl(second));
    assert.equal(await count("select 1 from campaign_session_scene_member where scene_id=$1 and character_id=$2",[first,f.heroId]),1);
    await transfer(first);
    await text(b,"Harbor market");
    await open(a,play(f.heroId));await open(b,play(peer));
    await open(god,godUrl(first));
    h.complete("deliberate split, G.O.D. focus leaves Rowan in place, independent reload and return");
    const setting=controls.locator("form").filter({hasText:"Session default"});
    await setting.getByRole("combobox").selectOption("confirm");
    await click(setting,"Save Session setting");
    await text(a,"Confirm physical rolls first");
    const tray=tool(a,"rolls");
    const dice=tray.locator(".ct-free");
    await dice.getByLabel("Method").selectOption("entered");
    await dice.getByLabel("Visibility").selectOption("private");
    await dice.getByLabel("Label",{exact:true}).fill("Do not share the private label");
    await dice.getByLabel(/Physical Roll/).fill("47");
    const posted=action(a,"Do not share");
    await click(dice,"Roll percentile");
    const rollRequest=await posted;
    await text(dice,"Awaiting G.O.D. confirmation.");
    assert.equal(await count("select 1 from campaign_session_roll where session_id=$1",[session]),h.stage==="N" ? 3 : 0);
    await button(controls,"Confirm result").first().waitFor();
    await button(controls,"Confirm result").first().scrollIntoViewIfNeeded();
    await snap(god,"confirmation");
    await click(controls,"Confirm result");
    await tray.locator("summary").filter({hasText:"Physical entry"}).first().waitFor();
    assert.equal((await replay(a,rollRequest)).status(),200);
    assert.equal(await count("select 1 from campaign_session_roll where session_id=$1 and result_total=47 and recorded_by_user_id=$2",[session,f.playerId]),1);
    const companion=await page("admin-player");
    await open(companion,play(peer)+"&companion=ledger");
    await tray.locator("summary").filter({hasText:"Physical entry"}).first().click();
    await tray.getByRole("checkbox",{name:"Second Voyager"}).check();
    await click(tray,"Update result access");
    for(const p of [b,companion]){
      await text(p,"Results shared with you");
      assert.doesNotMatch(await p.content(),/Do not share the private label/);
    }
    await open(god,godUrl(first,"rolls"));
    const dialogs=["Private comparison","46","50","Private governing witness","","Private ruling"];
    const answer=async(d:import("playwright-core").Dialog)=>{
      const v=dialogs.shift();if(d.type()!=="prompt" || v===undefined){console.log("Unexpected prompt",d.message().slice(0,100));await d.dismiss();}
      else await d.accept(v);
    };
    god.on("dialog",answer);
    const amendment=action(god,"Private governing witness");
    await click(god.locator(".roll-ledger-card").filter({hasText:"Do not share the private label"}),"Correct Interpretation");
    const correction=await amendment;
    await companion.locator(".ct-dice strong").getByText("46",{exact:true}).or(companion.locator(".ct-dice strong").filter({hasText:/^46$/})).first().waitFor();
    god.off("dialog",answer);
    assert.equal(dialogs.length,0);
    assert.equal((await replay(god,correction)).status(),200);
    assert.equal(await count("select 1 from campaign_session_roll_amendment where session_id=$1 and kind='correction'",[session]),1);
    assert.equal(await count("select 1 from campaign_session_roll where session_id=$1 and result_total=47 and visibility='private'",[session]),1);
    assert.doesNotMatch(await companion.content(),/Private ruling|Private governing witness|Do not share the private label/);
    assert.match(await companion.locator("main").innerText(),/47\s*→\s*46/);
    await snap(companion,"shared");
    await open(god,godUrl(first));
    const detail=tray.locator("details").filter({hasText:"Physical entry"}).first();
    if(!await detail.evaluate(d=>(d as HTMLDetailsElement).open))await detail.locator("summary").first().click();
    await click(tray,"Clear selection");
    await click(tray,"Update result access");
    for(const p of [b,companion])await p.getByText("Results shared with you").waitFor({state:"detached"});
    await companion.close();
    h.complete("private 47 pending then confirmed once, correction to 46, retries, two-window result only, withdrawal");
    await click(controls,"Pause play");
    await text(b,"Play paused · Chat and inspection available");
    assert.ok(await button(tool(b,"rolls"),"Roll percentile").first().isDisabled());
    await snap(god,"pause");
    await click(controls,"Resume play");
    await b.getByText("Play paused · Chat and inspection available").waitFor({state:"detached"});
    h.complete("authoritative pause and resume visible to both players");
    await open(god,godUrl(first,"shops"));
    await click(god.locator(".tabletop-shop-entry-list article").filter({hasText:"Quay Market"}),"Enter Shop");
    const entry=god.getByRole("dialog",{name:"Enter Quay Market",exact:true});
    for(const name of ["Rowan","Second Voyager"])await entry.getByText(name,{exact:true}).click();
    await click(entry,"Confirm Entry");
    await entry.waitFor({state:"hidden"});
    const duo=[a,b];
    const buys=await Promise.all(duo.map(async(p,i)=>{
      await open(p,play(i?peer:f.heroId,"shop"));
      await click(p,"Buy");
      const buy=p.getByRole("dialog").filter({hasText:"Buy from Quay Market"});
      await buy.getByLabel(/Tidal chart/).fill("1");
      return buy;
    }));
    const sent=duo.map(p=>action(p,"submissionKey"));
    await Promise.all(buys.map(buy=>click(buy,"Complete Purchase")));
    const requests=await Promise.all(sent);
    const outcomes=await Promise.all(duo.map(async(p,i)=>{
      await Promise.race([buys[i].getByRole("alert").waitFor(),p.getByText(/Receipt #.*purchase/).first().waitFor()]);
      return !await buys[i].isVisible();
    }));
    assert.equal(outcomes.filter(Boolean).length,1);
    const winner=outcomes.indexOf(true);
    assert.match(await buys[1-winner].getByRole("alert").innerText(),/stock|available|quantity/i);
    await snap(duo[1-winner],"stock");
    assert.equal((await replay(duo[winner],requests[winner])).status(),200);
    const funds=(await pool.query("select character_id,credits_remaining from campaign_character_profile where character_id=any($1::int[]) order by character_id",[[f.heroId,peer]])).rows;
    assert.deepEqual(funds.map(r=>Number(r.credits_remaining)),winner===0?[93,100]:[100,93]);
    assert.deepEqual((await pool.query("select character_id,quantity from campaign_character_item where item_id=$1",[t.item])).rows,[{character_id:winner===0?f.heroId:peer,quantity:1}]);
    assert.equal((await pool.query("select limited_quantity from shop_offering where shop_id=$1",[t.shop])).rows[0].limited_quantity,0);
    assert.equal(Number((await pool.query("select balance_credits from shop where id=$1",[t.shop])).rows[0].balance_credits),107);
    h.complete("two signed-in shoppers contend for last copy, one visible stock refusal, one debit, one item, retry changes nothing");
    if(h.stage==="N"){
      // Include a real played-session sample in the extraction proof. Nothing derived
      // from a buyer, check result or current state belongs in a new draft.
      await pool.query("insert into campaign_character_active_health(character_id,total_damage) values($1,3) on conflict (character_id) do update set total_damage=excluded.total_damage",[f.heroId]);
      const {adventureCommand}=await import("../src/features/tabletop-adventure/service");
      const campaign=f.campaignId;
      const source=await adventureCommand(f.godId,{campaign,action:{op:"sources",session}});
      assert(source.kind==="sources");
      const selected=source.entries.filter(p=>p.kind==="Shop"&&p.title==="Quay Market"||p.kind==="Scene"&&p.scene===first);
      assert.equal(selected.length,2);
      const imported=await adventureCommand(f.godId,{campaign,action:{op:"import",session,title:"Market encounter",select:selected.map(p=>p.key),proof:source.proof}});
      assert(imported.kind==="open");
      const d=imported.saved.document;
      assert.deepEqual(d.scenes[0].cards.map(c=>[c.title,c.body]),[["Quay Market","Goods · One copy"]]);
      assert.doesNotMatch(JSON.stringify(d),/Do not share|Rowan|Second Voyager|receipt|balance|total.damage|purchase|history|limited.quantity|private label/i);
      assert.equal((await pool.query("select total_damage from campaign_character_active_health where character_id=$1",[f.heroId])).rows[0].total_damage,3);
      const ref={id:imported.saved.id,revision:imported.saved.revision};
      const result=await adventureCommand(f.godId,{campaign,action:{op:"review",...ref}});
      assert(result.kind==="review"&&!result.review.blockers.length);
      const request=crypto.randomUUID(),key=d.scenes[0].cards[0].id;
      const applyShop=(id:number)=>adventureCommand(f.godId,{campaign,action:{op:"apply",...ref,request,again:false,confirm:true,stamp:result.review.stamp,links:{[key]:id}}});
      await assert.rejects(applyShop(t.shop+10000));
      const staged=await applyShop(t.shop);
      assert(staged.kind==="applied");
      assert.equal(await count("select 1 from campaign_session_prepared_shop where session_id=$1 and shop_id=$2",[staged.session,t.shop]),1);
      assert.equal((await pool.query("select limited_quantity from shop_offering where shop_id=$1",[t.shop])).rows[0].limited_quantity,0);
      assert.equal(Number((await pool.query("select balance_credits from shop where id=$1",[t.shop])).rows[0].balance_credits),107);
      h.complete("Local shop selection refuses an unavailable shop, stages an eligible one and leaves stock and credits intact");
      h.complete("Played Session extraction after private rolls, a recorded injury and checkout contains only selected authored setup");
    }
    log.push("Open streams at checkout "+await connections());
  }catch(error){
    for(const [i,p] of pages.entries())if(!p.isClosed()){
      await snap(p,"failure-"+i).catch(()=>{});
      await writeFile(path.join(out,"visible-"+i+".txt"),await p.locator("body").innerText({timeout:1800}).catch(()=>"closed"));
    }
    throw error;
  }finally{
    await Promise.all(pages.map(p=>p.close()));
    for(let i=0;i<35 && (await connections());i++)await new Promise(resolve=>setTimeout(resolve,300));
    const left=await connections();
    log.push("Open streams after closure "+left);
    await writeFile(path.join(out,"observations.json"),JSON.stringify(log));
    assert.equal(left,0);
  }
}

type Sides={a:Page;b:Page;god:Page;play:(id:number,tab?:string)=>string;godUrl:(scene:number,tab?:string)=>string;
  restart:()=>Promise<void>;page:(name:string)=>Promise<Page>;snap:(p:Page,n:string)=>Promise<Buffer>};
async function exerciseRecovery(h:Harness,t:Table,{a,b,god,play,godUrl,restart,page,snap}:Sides) {
  const {fixture:f,pool}=h,peer=h.peerCharacterId!;
  const {first,session}=t;
  const group="Read the changing tide";
  const checks=async(label:string,visibility:"table"|"god-only")=>{
    await open(god,godUrl(first,"checks"));
    const compose=god.locator(".called-check-compose--check");
    await compose.getByLabel("Purpose",{exact:true}).fill(label);
    await compose.getByRole("combobox",{name:/^Visibility/}).selectOption(visibility);
    if(visibility==="table")await compose.getByRole("combobox",{name:/^Recipient scope/}).selectOption("selected");
    for(const name of visibility==="table"?["Rowan","Second Voyager"]:["Rowan"])
      await compose.locator("fieldset label").filter({hasText:name}).locator("input").check();
    await click(compose,"Issue Called Check");
    await text(god,"Called Check issued with frozen per-recipient mechanics.");
  };
  const receipt=async()=>Number((await pool.query("select count(*) n from campaign_session_roll where session_id=$1",[session])).rows[0].n);
  const host=tool(god,"live");
  await host.locator("summary").filter({hasText:"Individual permissions"}).click();
  const setting=host.locator("form").filter({hasText:"restoration-admin-player"});
  await setting.getByRole("combobox").selectOption("website");
  await click(setting,"Save player setting");
  await text(tool(b,"rolls"),"Website rolls only");
  assert.equal(await tool(b,"rolls").locator('.ct-free option[value="entered"]').evaluate(o=>(o as HTMLOptionElement).disabled),true);
  await text(tool(a,"rolls"),"Accept physical rolls");
  await checks(group,"table");
  const answer=(p:Page)=>p.locator("article").filter({has:p.getByRole("heading",{name:group,exact:true})}).filter({has:p.getByRole("combobox")}).first();
  await answer(a).getByLabel("Percentile result",{exact:true}).fill("31");
  let lost:Request|undefined;
  await a.route("**/convergence/play**",async route=>{
    const req=route.request();
    if(!lost && req.method()==="POST" && req.postData()?.includes('"enteredTotal":31')){
      const response=await route.fetch();
      assert.ok(response.ok());
      lost=req;
      await route.abort("failed");
    } else await route.continue();
  });
  await click(answer(a),"Record Physical Result");
  for(let i=0;i<150 && !lost;i++)await a.waitForTimeout(100);
  await a.unroute("**/convergence/play**");
  assert.ok(lost);
  assert.equal((await replay(a,lost)).status(),200);
  assert.equal(await receipt(),1);
  await snap(a,"group");
  const unresolved="select id from campaign_session_called_check_request where session_id=$1 and status='pending'";
  assert.equal((await pool.query(unresolved,[session])).rowCount,1);
  h.complete("group check, player-specific website restriction, lost physical response acknowledgement and exact retry");
  const before=Date.now();
  await restart();
  await Promise.all([a,b,god].map(p=>p.locator(".tabletop-live-status--live").first().waitFor({timeout:90000})));
  await open(b,play(peer));
  assert.equal((await pool.query(unresolved,[session])).rowCount,1);
  const pending=answer(b);
  await pending.waitFor();
  await snap(b,"restart");
  console.log("RECOVERED after isolated replacement",Date.now()-before,"ms");
  await pending.getByRole("combobox").first().selectOption("digital");
  const digital=action(b,'"method":"random"');
  await click(pending,"Roll Percentile");
  const peerAction=await digital;
  const attempts=god.locator(".called-check-batch").filter({hasText:group}).locator(".called-check-attempt.is-resolved");
  await attempts.nth(1).waitFor();
  assert.equal(await attempts.count(),2);
  assert.equal(await receipt(),2);
  assert.equal((await pool.query(unresolved,[session])).rowCount,0);
  h.complete("pending second response and first receipt survive isolated server replacement, no invented result");
  const wire:string[]=[];
  const listeners=await Promise.all([a,b].map(async p=>{
    const session=await p.context().newCDPSession(p);
    await session.send("Network.enable");
    session.on("Network.eventSourceMessageReceived",event=>{if(event.eventName==="invalidation")wire.push(event.data);});
    return session;
  }));
  const hidden="PRIVATE undertow witness";
  await checks(hidden,"god-only");
  const secret=god.locator(".called-check-batch").filter({hasText:hidden});
  await secret.getByLabel("Percentile result",{exact:true}).fill("72");
  await click(secret,"Record Physical Result");
  await text(secret,"RESOLVED");
  await b.waitForTimeout(400);
  assert.deepEqual(wire,[]);
  for(const p of [a,b]){
    assert.ok(!(await p.content()).includes(hidden));
    assert.ok(!(await (await p.request.get(p.url())).text()).includes(hidden));
  }
  await open(god,godUrl(first));
  const old=tool(a,"rolls").locator(".ct-free");
  const label="Across pause";
  await old.getByLabel("Label",{exact:true}).fill(label);
  let delayed:Request|undefined;
  let release!:()=>void;
  const hold=new Promise<void>(resolve=>{release=resolve;});
  await a.route("**/convergence/play**",async route=>{
    const req=route.request();
    if(!delayed && req.method()==="POST" && req.postData()?.includes(label)){
      delayed=req;
      await hold;
      await route.continue();
    }else await route.continue();
  });
  const intercepted=action(a,label);
  await click(old,"Roll percentile");
  await intercepted;
  try{
    await click(host,"Pause play");
    await text(b,"Play paused · Chat and inspection available");
    assert.ok(wire.length>0,"positive control for secret-event capture");
    for(const data of wire)assert.deepEqual(JSON.parse(data),{});
    await click(host,"Resume play");
    await b.getByText("Play paused · Chat and inspection available").waitFor({state:"detached"});
  } finally {release();}
  await old.getByRole("alert").filter({hasText:"Play changed"}).waitFor();
  await a.unroute("**/convergence/play**");
  assert.equal(await old.getByLabel("Label",{exact:true}).inputValue(),label);
  assert.equal(await receipt(),3);
  await Promise.all(listeners.map(listener=>listener.detach()));
  h.complete("opaque events with positive control, no hidden-check event or response, delayed pre-pause command refused on resume and draft retained");
  await open(a,play(f.heroId,"conversation"));await open(b,play(peer,"conversation"));
  const transcript=(p:Page)=>tool(p,"conversation").getByRole("log",{name:"Session conversation",exact:true});
  const input=(p:Page)=>tool(p,"conversation").getByRole("textbox",{name:"Message to Scene",exact:true});
  await input(b).fill("Private draft remains");
  await b.context().setOffline(true);
  await b.locator(".tabletop-live-status--reconnecting").first().waitFor();
  assert.equal(await input(b).inputValue(),"Private draft remains","offline draft");
  const line="I see a light on the far shore.";
  await input(a).fill(line);await click(tool(a,"conversation"),"Send to Scene");
  await text(transcript(a),line);
  // An invalidation can deliver the transcript before the send is acknowledged.
  await a.waitForFunction(()=>document.querySelector<HTMLTextAreaElement>('[data-tool="conversation"] textarea[name="body"]:enabled')?.value==="");
  assert.equal(await input(a).inputValue(),"","confirmed message clears only its sender’s draft");
  assert.equal(await input(b).inputValue(),"Private draft remains","a peer’s message cannot clear an offline draft");
  await b.context().setOffline(false);
  await text(transcript(b),line);
  assert.equal(await input(b).inputValue(),"Private draft remains");
  await snap(b,"reconnect");
  // Hold a genuine older Server Component response as a new chat line commits.
  let held=false;
  let resume!:()=>void;
  const released=new Promise<void>(resolve=>{resume=resolve;});
  await b.route("**/convergence/play**",async route=>{
    const req=route.request();
    if(!held && req.method()==="GET" && req.headers().rsc==="1"){
      held=true;
      const response=await route.fetch();
      await released;
      await route.fulfill({response}).catch(()=>{});
    }else await route.continue();
  });
  await b.evaluate(()=>window.dispatchEvent(new Event("focus")));
  for(let i=0;i<100 && !held;i++)await b.waitForTimeout(80);
  assert.ok(held,"An earlier refresh was captured");
  const newer="A second light follows.";
  try{
    await a.waitForTimeout(1450);
    await input(a).fill(newer);await click(tool(a,"conversation"),"Send to Scene");
    await text(transcript(a),newer);
    await b.waitForTimeout(900);
  }finally{resume();}
  await text(transcript(b),newer);
  await b.waitForTimeout(700);
  assert.equal(await transcript(b).getByText(newer,{exact:true}).count(),1);
  assert.equal(await input(b).inputValue(),"Private draft remains");
  await b.unroute("**/convergence/play**");
  h.complete("older refresh arriving after a newer commit does not replace the last message or unsent draft");
  const popup=await page("admin-player");
  await open(popup,play(peer)+"&companion=ledger");
  // A normal owner cannot remove a member who still controls a Character.
  // Inject a missed role-revocation notification into this owned fixture only.
  await pool.query("delete from user_role where user_id='restoration-admin-player' and role='player'");
  try{
    await Promise.all([b,popup].map(p=>text(p,"Player access is not assigned")));
    assert.equal((await b.request.get(h.base+"/api/tabletop/live?mode=player&scope=console&characterId="+peer)).status(),403);
    assert.equal(await popup.locator(".ct-companion").count(),0);
    assert.ok(!(await b.content()).includes(line));
    const denied=await replay(b,peerAction);
    assert.ok(!denied.ok() || !(await denied.text()).includes('"status":"recorded"'));
    assert.equal(await receipt(),3);
  }finally{
    await popup.close();
    await pool.query("insert into user_role(user_id,role) values('restoration-admin-player','player')");
  }
  h.complete("offline gap reconciliation preserves a private draft, silent role loss clears two live windows and denies stale writes and subscriptions");
}
