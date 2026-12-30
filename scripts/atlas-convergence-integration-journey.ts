import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {writeFile} from "node:fs/promises";
import path from "node:path";
import type {Page} from "playwright-core";
import type {RestorationHarness} from "./atlas-convergence-journey";

async function transition(page:Page,name:string) {
  await page.getByRole("button",{name,exact:true}).click();
  const dialog=page.getByRole("dialog");await dialog.waitFor();
  await dialog.getByRole("button",{name,exact:true}).click();await dialog.waitFor({state:"hidden"});
}

export async function activeIntegrationJourney(h:RestorationHarness,c:{god:Page;player:Page;sessionId:number;sceneIds:number[];shopId:number;itemId:number;active:string;play:string}) {
  const {pool,base,fixture:f}=h, {god,player,sessionId,sceneIds,shopId,itemId,active,play}=c;
  assert.ok(h.peerCharacterId);
  const peer=await h.contexts.get("admin-player")!.newPage();
  try {
    await god.goto(`${base}/convergence/god/run-active?campaign=${f.campaignId}&session=${sessionId}&scene=${sceneIds[1]}&workspace=scenes`);
    await transition(god,"Start Scene");
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_scene WHERE session_id=$1 AND status='active'",[sessionId])).rows[0].n),2);
    const membership=async()=> (await pool.query("SELECT scene_id,character_id FROM campaign_session_scene_member WHERE scene_id=ANY($1::integer[]) ORDER BY scene_id,character_id",[sceneIds])).rows;
    const beforeFocus=await membership();
    for(const [index,title] of [[0,"Market arrival"],[1,"NPC conversation"]] as const) {
      await god.getByRole("combobox",{name:/^Scene focus/}).selectOption(String(sceneIds[index]));
      await god.waitForURL(url=>url.searchParams.get("scene")===String(sceneIds[index]));
      await god.locator(".ct-story").getByRole("heading",{name:title,exact:true}).waitFor();
      assert.deepEqual(await membership(),beforeFocus);
    }
    await god.goto(`${base}/convergence/god/run-active?campaign=${f.campaignId}&session=${sessionId}&scene=${sceneIds[1]}&workspace=scenes`);
    h.complete("switching G.O.D. focus through the selector preserves both independent Scene rosters");
    const peerPlay=`${base}/convergence/play?campaign=${f.campaignId}&character=${h.peerCharacterId}&tab=table`;
    await peer.goto(peerPlay);await peer.locator('[data-tool="table"]').getByRole("heading",{name:"NPC conversation",exact:true}).waitFor();
    assert.doesNotMatch(await peer.content(),/Restoration private perception|UNREVEALED SECRET RESTORATION CHECK|Private preparation witness|Unrevealed Scene witness/);
    await god.locator(".tabletop-scene-member").filter({hasText:"Second Voyager"}).getByRole("button",{name:"Remove",exact:true}).click();
    await god.getByText("Second Voyager was removed from this Scene.",{exact:true}).waitFor();
    await god.goto(`${active}&workspace=scenes`);
    await god.locator(".tabletop-scene-available article").filter({hasText:"Second Voyager"}).getByRole("button",{name:"Add to Scene",exact:true}).click();
    await peer.locator('[data-tool="table"]').getByRole("heading",{name:"Market arrival",exact:true}).waitFor({timeout:30000});
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_scene_member WHERE character_id=$1 AND scene_id=$2",[h.peerCharacterId,sceneIds[0]])).rows[0].n),1);
    h.complete("two simultaneous mapless Scenes, exact second Player identity, private/secret isolation and live nonspatial participation transfer");

    await pool.query("UPDATE shop_offering SET buying_price_override_credits=2 WHERE shop_id=$1 AND item_id=$2",[shopId,itemId]);
    await god.goto(`${active}&workspace=shops`);
    await god.locator(".tabletop-shop-visit-list article").filter({hasText:"Restoration Market"}).getByRole("button",{name:"View Visit",exact:true}).click();
    await player.goto(`${play}&tab=shop`);await player.getByRole("button",{name:"Sell",exact:true}).click();
    const sale=player.getByRole("dialog").filter({hasText:"Offer owned Items"});
    await sale.getByLabel(/Restoration Chart/).fill("1");
    await sale.getByLabel("Narrative note (optional)").fill("Existing sale policy fixture.");
    await sale.getByRole("button",{name:"Submit Sale Request",exact:true}).click();await sale.waitFor({state:"hidden"});
    const review=god.locator(".tabletop-shop-commerce-card").filter({hasText:"Rowan"}).locator("section").filter({hasText:"sale"}).first();
    await review.getByRole("button",{name:"Approve Current Terms",exact:true}).click();
    await god.getByText("Sale request reviewed.",{exact:true}).waitFor();
    await player.reload();await player.getByText(/Receipt #.*sale/).waitFor();
    assert.equal(Number((await pool.query("SELECT credits_remaining FROM campaign_character_profile WHERE character_id=$1",[f.heroId])).rows[0].credits_remaining),95);
    assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_character_item WHERE character_id=$1 AND item_id=$2",[f.heroId,itemId])).rows[0].n),0);
    h.complete("original sale request, explicit G.O.D. terms approval, receipt and exact reverse inventory/currency accounting");
    await god.goto(`${base}/convergence/god/run-active?campaign=${f.campaignId}&session=${sessionId}&scene=${sceneIds[1]}&workspace=scenes`);
    await transition(god,"Complete Scene");
  } finally {await peer.close();}
}

export async function integrationJourney(h:RestorationHarness, resumeWorlds = false) {
 const {base,pool,contexts,fixture:f,out}=h;
 const god=await contexts.get("god")!.newPage(), player=await contexts.get("player")!.newPage(), all=await contexts.get("all")!.newPage();
 try {
  if (!resumeWorlds) {
  await all.goto(base+"/access");
  assert.deepEqual((await all.locator("[data-card-count] > article > a").evaluateAll(links=>links.map(a=>a.getAttribute("href")))).sort(),["/admin","/heavens","/realms","/worlds","/commons","/convergence"].sort());
  for(const route of ["/heavens","/heavens/campaigns","/heavens/races","/heavens/skills","/heavens/equipment","/heavens/creatures","/realms","/worlds","/commons","/convergence"]) {
    const result=await all.goto(base+route);assert.equal(result?.status(),200,route);
    assert.ok(!(await all.locator("body").innerText()).includes("This page could not be found."),route);
  }
  for(const actor of ["admin","god","player","all","roleless","god-player","admin-player","admin-god"]) {
    const page=await contexts.get(actor)!.newPage();
    await page.goto(base+"/convergence");await page.getByRole("heading",{name:"Convergence",exact:true,level:1}).waitFor();
    for(const mode of ["play","god/run-active"]) {
      const response=await page.goto(base+"/convergence/"+mode);assert.equal(response?.status(),200);
      if(mode==="play"&&!['player','all','god-player','admin-player'].includes(actor)) await page.getByRole("heading",{name:"Player access is not assigned",exact:true}).waitFor();
      if(mode!=="play"&&!['god','all','god-player','admin-god'].includes(actor)) await page.getByRole("heading",{name:"G.O.D. access is not assigned",exact:true}).waitFor();
    }
    await page.close();
  }
  for(const query of [`campaign=${f.campaignId}&character=${h.retained.heroId}`,`campaign=${h.retained.campaignId}&character=${f.heroId}`]) assert.equal((await contexts.get("player")!.request.get(`${base}/convergence/play?${query}`)).status(),404);
  for(const route of ["/convergence/god/run-active","/convergence/play","/worlds"]) {
    const response=await contexts.get("anonymous")!.request.get(base+route,{maxRedirects:0});assert.ok([303,307,308].includes(response.status()));assert.match(response.headers().location,/login|access/);
  }
  for(const route of ["/heavens/tabletop?combat=2","/realms/tabletop?combat=2",`/realms/characters/${f.heroId}/encounter`]) {
    await all.goto(base+route);assert.equal(new URL(all.url()).pathname,"/access");
  }
  h.complete("six-destination navigation, original management/catalog pages, all eight assigned-role permutations, roleless/anonymous states and forged Player contexts");

  await god.goto(`${base}/convergence/god/run-active?campaign=${f.campaignId}&session=${f.sessionId}&workspace=rolls`);
  const history=god.getByLabel("Read-only Encounter roll history",{exact:true});await history.locator("summary").click();
  await history.getByText("Synthetic retained attack roll",{exact:true}).waitFor();
  await history.getByText("HIDDEN HISTORICAL COMBAT RESULT",{exact:true}).waitFor();
  assert.equal(await history.getByRole("button",{name:/Correct Interpretation|Add Ruling|Void Roll/}).count(),0);
  await player.goto(`${base}/convergence/play?campaign=${f.campaignId}&character=${f.heroId}&tab=history`);
  await player.locator('[data-tool="history"]').getByText(/Synthetic retained attack roll/).waitFor();assert.doesNotMatch(await player.content(),/HIDDEN HISTORICAL COMBAT RESULT/);
  // A real hydrated tab interaction, followed by browser history, retains exact identity.
  await player.getByRole("button",{name:"Tools",exact:true}).click();
  await player.getByRole("group",{name:"All tools"}).getByRole("button",{name:"Table",exact:true}).click();
  await player.locator('[data-tool="table"]').waitFor({state:"visible"});
  assert.equal(new URL(player.url()).searchParams.get("character"),String(f.heroId));
  await player.goBack();await player.locator('[data-tool="history"]').waitFor({state:"visible"});
  await player.waitForFunction(()=>document.activeElement?.getAttribute("data-tool")==="history");
  await player.goForward();
  await player.waitForFunction(()=>document.activeElement?.getAttribute("data-tool")==="table");
  await player.goBack();
  await player.waitForFunction(()=>document.activeElement?.getAttribute("data-tool")==="history");
  assert.equal(new URL(player.url()).searchParams.get("character"),String(f.heroId));
  await player.setViewportSize({width:390,height:844});assert.ok(await player.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await player.screenshot({path:path.join(out,"player-production-phone.png"),fullPage:true,caret:"initial"});
  h.complete("stored combat rolls/interpretations remain read-only, secret historical results stay server-filtered, and hydrated Player tabs/Back/mobile navigation preserve context");

  }
  const owner=contexts.get("god")!;
  for(const [actor,role] of [["god-player","viewer"],["admin-god","editor"]] as const) {
    const username=`restoration-${actor}`;
    const existing=(await pool.query("SELECT role,state FROM world_access_participant WHERE world_id=$1 AND user_id=$2",[h.worldId,username])).rows[0];
    if (!existing) {
    const invited=await owner.request.post(`${base}/api/worlds/${h.worldId}/access`,{headers:{Origin:base},data:{action:"invite",requestId:randomUUID(),username,role,scopes:["overview","history","atlas"],protectedContent:false}});
    assert.equal(invited.status(),200,await invited.text());
    const invitation=(await pool.query("SELECT id,revision FROM world_access_invitation WHERE world_id=$1 AND invitee_id=$2",[h.worldId,username])).rows[0];
    const accepted=await contexts.get(actor)!.request.post(`${base}/api/worlds/invitations`,{headers:{Origin:base},data:{action:"accept",requestId:randomUUID(),invitationId:invitation.id,revision:invitation.revision}});assert.equal(accepted.status(),200,await accepted.text());
    } else {assert.equal(existing.role,role);assert.equal(existing.state,"active");}
    const context=contexts.get(actor)!;assert.equal((await context.request.get(`${base}/api/worlds/${h.worldId}`)).status(),200);
    assert.equal((await context.request.post(`${base}/api/worlds/${h.worldId}/terrain`,{headers:{Origin:base},data:{action:"stale"}})).status(),role==="viewer"?403:410);
  }
  assert.equal((await contexts.get("outsider")!.request.get(`${base}/api/worlds/${h.worldId}`)).status(),404);
  const created=await owner.request.post(base+"/api/worlds",{headers:{Origin:base},data:{name:"Empty mapless recovery World"}});assert.equal(created.status(),200,await created.text());
  const emptyId=(await created.json()).id;
  await god.goto(`${base}/worlds/${emptyId}?tab=overview`);await god.getByRole("navigation",{name:"World workspace",exact:true}).waitFor();
  await god.goto(`${base}/worlds/${emptyId}?tab=atlas&terrainMap=absent-before-restoration&townMap=absent`);await god.getByRole("region",{name:"Atlas V2 mapmaker",exact:true}).waitFor();
  assert.equal(Number((await pool.query("SELECT count(*) n FROM world_terrain WHERE world_id=$1",[emptyId])).rows[0].n),0);
  h.complete("real World owner/viewer/editor/outsider authorization, server-side retired mutations, World creation and missing-map bookmarks without Earth or replacement geometry");

  const {db}=await import("../src/db"), chat=await import("../src/features/chat/chat-service");
  const direct=await chat.getOrCreateDirectConversation(f.playerId,f.godId);
  await god.goto(`${base}/commons?room=${direct.slug}`);await player.goto(`${base}/commons?room=${direct.slug}`);
  await player.getByRole("textbox",{name:/^Message/}).fill("Restoration private account message");await player.getByRole("button",{name:"Send",exact:true}).click();
  await god.getByText("Restoration private account message",{exact:true}).waitFor({timeout:30000});
  const scoped=await import("../src/features/chat/scoped-chat-service");
  const outsiderId="restoration-outsider";
  await assert.rejects(scoped.scopedChatHistory(outsiderId,{kind:"commons"},{roomSlug:direct.slug}));
  const directory=await scoped.scopedChatDirectory(f.playerId,{kind:"commons"});assert.equal(directory.campaignRooms.length,0);assert.ok(directory.directConversations.some(room=>room.slug===direct.slug));
  const global=directory.globalRooms[0];assert.ok(global);
  await player.goto(`${base}/commons?room=${global.slug}`);await player.getByRole("textbox",{name:/^Message/}).fill("Restoration global community message");await player.getByRole("button",{name:"Send",exact:true}).click();await player.getByText("Restoration global community message",{exact:true}).waitFor();
  const campaignUrl=`${base}/convergence/communication?campaign=${f.campaignId}&room=campaign-${f.campaignId}-general`;
  await god.goto(campaignUrl);await player.goto(campaignUrl);
  await player.context().setOffline(true);
  try {await god.getByRole("textbox",{name:/^Message/}).fill("Restoration reconnect message");await god.getByRole("button",{name:"Send",exact:true}).click();await god.getByText("Restoration reconnect message",{exact:true}).waitFor();}
  finally {await player.context().setOffline(false);}
  await player.getByText("Restoration reconnect message",{exact:true}).waitFor({timeout:30000});
  assert.equal(Number((await pool.query("SELECT count(*) n FROM chat_message WHERE content='Restoration reconnect message'")).rows[0].n),1);
  h.complete("global chat and private account DMs stay in Commons, Campaign chat stays scoped, outsiders cannot read a DM, and reconnect fills the communication gap exactly once");

  const {tabletopToolsFixture}=await import("./fixtures/tabletop-tools-fixture");
  const tools=await db.transaction(tx=>tabletopToolsFixture(tx,"restoration-noncombat-tools"));
  const sourceUse=await import("../src/features/tabletop-operations/source-use-service");
  const social=(await pool.query("INSERT INTO campaign_session_encounter(scene_id,session_id,campaign_id,sequence_number,title,encounter_type,status,started_at) VALUES($1,$2,$3,2,'Independent noncombat source use','social','active',now()) RETURNING id",[tools.sceneId,tools.sessionId,tools.campaignId])).rows[0].id;
  await pool.query("INSERT INTO campaign_session_encounter_participant(encounter_id,scene_id,session_id,campaign_id,character_id,participant_kind,sort_order) VALUES($1,$2,$3,$4,$5,'campaign-character',0)",[social,tools.sceneId,tools.sessionId,tools.campaignId,tools.heroId]);
  const actor={userId:tools.playerId,role:"player" as const}, ruler={userId:tools.godId,role:"god" as const};
  const source={kind:"item" as const,request:{sourceCharacterId:tools.heroId,itemId:tools.manualItem.id,itemInstanceId:null,targetCharacterId:null,effectSelections:{}}};
  const key=randomUUID(), input={sessionId:tools.sessionId,source,intent:"Existing manual noncombat route ruling",idempotencyKey:key};
  const requestId=await db.transaction(tx=>sourceUse.requestSourceUseInTransaction(tx,actor,input));assert.equal(await db.transaction(tx=>sourceUse.requestSourceUseInTransaction(tx,actor,input)),requestId);
  await assert.rejects(db.transaction(tx=>sourceUse.completeSourceUseInTransaction(tx,actor,requestId)),/approve/);
  await db.transaction(tx=>sourceUse.ruleSourceUseInTransaction(tx,ruler,{requestId,decision:"approved",ruling:"Existing manual fixture route approved."}));
  await Promise.all([db.transaction(tx=>sourceUse.completeSourceUseInTransaction(tx,actor,requestId)),db.transaction(tx=>sourceUse.completeSourceUseInTransaction(tx,actor,requestId))]);
  assert.equal(Number((await pool.query("SELECT quantity FROM campaign_character_item WHERE character_id=$1 AND item_id=$2",[tools.heroId,tools.manualItem.id])).rows[0].quantity),2);
  const spell={kind:"spell" as const,request:{casterCharacterId:tools.heroId,source:{kind:"catalog" as const,allocationId:tools.learned.allocation.id},selections:{targetGroups:{},applications:{}}}};
  const manaBefore=Number((await pool.query("SELECT coalesce(sum(mana_spent),0) n FROM campaign_character_active_mana WHERE character_id=$1",[tools.heroId])).rows[0].n);
  const spellId=await db.transaction(tx=>sourceUse.requestSourceUseInTransaction(tx,actor,{...input,source:spell,idempotencyKey:randomUUID()}));
  await db.transaction(tx=>sourceUse.ruleSourceUseInTransaction(tx,ruler,{requestId:spellId,decision:"approved",ruling:"Existing authored noncombat passage allowed."}));
  const cast=await db.transaction(tx=>sourceUse.completeSourceUseInTransaction(tx,actor,spellId));assert.equal(cast.kind,"spell");
  await db.transaction(tx=>sourceUse.completeSourceUseInTransaction(tx,actor,spellId));
  assert.equal(Number((await pool.query("SELECT coalesce(sum(mana_spent),0) n FROM campaign_character_active_mana WHERE character_id=$1",[tools.heroId])).rows[0].n),manaBefore+(cast.kind==="spell"?cast.result.finalManaCost:NaN));
  await assert.rejects(db.transaction(tx=>sourceUse.readSourceUseRequestsInTransaction(tx,{userId:f.playerId,role:"player"},{characterId:tools.heroId})));
  assert.equal(Number((await pool.query("SELECT count(*) n FROM campaign_session_encounter_initiative WHERE encounter_id=$1",[social])).rows[0].n),0);
  h.complete("original manual Item/Spell noncombat source requests, owner rulings, concurrent/replayed confirmation, exact one-time stack/Mana costs and foreign-Character refusal without Initiative");
  await writeFile(path.join(out,"integration.json"),JSON.stringify({passed:true,production:h.production,ownerDatabaseRestored:false,exactOlderBackupVerified:false,newMigrations:0,syntheticSourceRequestIds:[requestId,spellId]},null,2));
 } catch(error) {await writeFile(path.join(out,"integration-failure.json"),JSON.stringify({error:String(error),god:god.url(),player:player.url(),all:all.url(),godText:await god.locator("body").innerText().catch(()=>""),playerText:await player.locator("body").innerText().catch(()=>"")},null,2));throw error;}
 finally {await god.close();await player.close();await all.close();}
}
