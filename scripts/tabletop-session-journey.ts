import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import type {Locator,Page,Request} from "playwright-core";
import type {RestorationHarness} from "./atlas-convergence-journey";

type Root=Page|Locator;
const button=(p:Root,name:string)=>p.getByRole("button",{name,exact:true});
const field=(p:Root,name:string)=>p.getByLabel(name,{exact:true});
const tool=(p:Page,id:string)=>p.locator('[data-tool="'+id+'"]');
const detail=(p:Root,title:string)=>p.locator("summary").filter({hasText:title}).first();
const click=(p:Root,name:string)=>button(p,name).click();
const post=(p:Page)=>p.waitForRequest(req=>req.method()==="POST" && !!req.headers()["next-action"] && !!req.postData()?.includes('"request"'));
const open=async(p:Page,url:string)=>{
  await p.goto(url);
  await p.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>Object.keys(b).some(k=>k.startsWith("__reactProps$"))));
};
export async function sessionJourney(h:RestorationHarness,restart:()=>Promise<void>){
  const {pool,base,fixture:f,out}=h;
  const [god,player,peer,guest]=await Promise.all(["god","player","admin-player","god-player"].map(key=>h.contexts.get(key)!.newPage()));
  const pages=[god,player,peer,guest];
  const save=async(p:Page,name:string)=>{
    await p.screenshot({path:path.join(out,"p3-"+name+".png"),caret:"initial"});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
  };
  async function clearOtherTools(p:Page,keep:string){
    const close=p.locator('.ct-tool:visible:not([data-tool="'+keep+'"]) > header > button[aria-label^="Close "]');
    for(let count=await close.count();count>0;count--)await close.first().press("Enter");
  }
  const campaign="?campaign="+f.campaignId;
  const prepare=base+"/convergence/god/prepare"+campaign;
  const play=base+"/convergence/play"+campaign+"&character="+f.heroId;
  const peerPlay=base+"/convergence/play"+campaign+"&character="+h.peerCharacterId;
  const home=base+"/convergence";
  const replay=async(page:Page,request:Request)=>{
    const headers:Record<string,string>={...await request.allHeaders(),"x-nextjs-request-id":randomBytes(4).toString("hex")};
    headers.cookie=(await page.context().cookies(base)).map(c=>c.name+"="+c.value).join("; ");
    return page.request.fetch(request,{headers});
  };
  const membership=async()=>Number((await pool.query("select count(*) n from campaign_player where campaign_id=$1 and user_id='restoration-god-player'",[f.campaignId])).rows[0].n);
  try{
    await open(god,prepare+"&workspace=prep");
    const invite=async()=>{
      await field(god,"Registered Player username").fill("restoration-god-player");
      await click(god,"Invite Player");
      await god.getByText("restoration-god-player · pending",{exact:true}).waitFor();
      assert.equal(await membership(),0);
    };
    await invite();
    await click(god,"Revoke invitation");
    await god.getByText("restoration-god-player · revoked",{exact:true}).waitFor();
    await invite();
    await open(guest,home);
    await click(guest,"Decline invitation");
    await guest.getByRole("region",{name:"Campaign invitations"}).waitFor({state:"hidden"});
    await god.reload();await god.getByText("restoration-god-player · declined",{exact:true}).waitFor();
    await invite();await click(god,"Resend");
    await god.getByText(/Invitation renewed/).waitFor();
    await save(god,"players");
    await open(guest,home);
    await player.goto(home);
    assert.equal(await button(player,"Accept invitation").count(),0);
    assert.equal((await guest.request.get(play)).status(),404);
    // Hold the intended recipient's real submission while a second account tries the exact same request.
    let held:Request|undefined;
    await guest.route(home,async route=>{
      const req=route.request();
      if(req.method()==="POST" && req.postData()?.includes('"accept"')){
        held=req;
        const denied=await replay(player,req);
        assert.ok(denied.status()===200||denied.status()===403);
        assert.equal(await membership(),0);
      }
      await route.continue();
    });
    await click(guest,"Accept invitation");
    await guest.getByRole("region",{name:"Campaign invitations"}).waitFor({state:"hidden"});
    assert.ok(held);await replay(guest,held);
    await guest.unroute(home);
    assert.equal(await membership(),1);
    await god.reload();
    await detail(god,"Members & assignments").click();
    const member=god.locator("article").filter({hasText:"restoration-god-player · member"});
    god.once("dialog",d=>d.accept());
    await click(member,"Create assigned Character");
    await member.getByText(/New Character · available/).waitFor();
    const guestId=(await pool.query("select id from campaign_character where campaign_id=$1 and player_user_id='restoration-god-player'",[f.campaignId])).rows[0].id;
    const guestPlay=base+"/convergence/play"+campaign+"&character="+guestId;
    assert.equal((await player.request.get(guestPlay)).status(),404);
    h.complete("pending, revoke, decline, resend, wrong account refusal, acceptance replay and assigned Character access");

    await open(god,prepare);
    await click(god,"New Session");
    await field(god,"Title").fill("Private plan survives cancel");
    await field(god,"Private G.O.D. Notes").fill("Never shared with the party");
    await click(god,"Quick Start");await click(god.getByRole("dialog"),"Cancel");
    assert.equal(await god.getByRole("textbox",{name:"Private G.O.D. Notes"}).inputValue(),"Never shared with the party");
    god.once("dialog",d=>d.accept());
    await click(god,"Cancel");
    await click(god,"Quick Start");
    const dialog=god.getByRole("dialog");
    await field(dialog,"Session title (optional)").fill("Across the threshold");
    await field(dialog,"Opening description for Players (optional)").fill("A messenger arrives.");
    for(const check of await dialog.getByRole("checkbox").all()) await check.uncheck();
    await click(dialog,"Review Quick Start");
    await save(god,"quick");
    const viewport=god.viewportSize()!;
    await god.setViewportSize({width:390,height:844});
    await save(god,"quick-narrow");
    assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await god.setViewportSize(viewport);
    // Test rejected inputs only. The normal launch below must still use the visible UI.
    const {executeCommand}=await import("../src/features/tabletop-session/service");
    const {Refusal}=await import("../src/features/tabletop-session/authority");
    const invalid=async(user:string, action:unknown, extra:Record<string,number>={})=>{
      await assert.rejects(executeCommand(user,{campaign:f.campaignId,request:randomUUID(),...extra,action}),Refusal);
    };
    const sessions=async()=>(await pool.query("select id,status from campaign_session where campaign_id=$1 order by id",[f.campaignId])).rows;
    const prior=await sessions();
    await invalid(f.godId,{kind:"quick",characters:[h.retained.heroId],confirmed:"yes"});
    await invalid(f.playerId,{kind:"quick",confirmed:"yes"});
    await invalid(f.godId,{kind:"opening",opening:null,revision:0},{session:h.retained.sessionId});
    assert.deepEqual(await sessions(),prior,"failed opening must roll back the draft and the Scene");
    const launching=post(god);
    await click(dialog,"Start mapless Session");
    const start=await launching;
    const duplicateStart=await replay(god,start);
    assert.match(await duplicateStart.text(),/Session started/);
    await god.waitForURL(url=>url.pathname.endsWith("run-active")&&!!url.searchParams.get("scene"));
    const session=Number(new URL(god.url()).searchParams.get("session")),scene=Number(new URL(god.url()).searchParams.get("scene"));
    const run=god.url();
    assert.deepEqual((await pool.query("select id from campaign_session where campaign_id=$1 and status='active'",[f.campaignId])).rows,[{id:session}]);
    assert.deepEqual((await pool.query("select id from campaign_session_scene where session_id=$1 and status='active'",[session])).rows,[{id:scene}]);
    await assert.rejects(executeCommand(f.godId,{campaign:f.campaignId,request:randomUUID(),action:{kind:"quick",confirmed:"yes"}}),/already has an active Session/);
    assert.equal((await sessions()).length,prior.length+1);
    assert.equal((await pool.query("select * from campaign_session_roster where session_id=$1",[session])).rowCount,0);
    assert.equal((await pool.query("select * from campaign_session_encounter where session_id=$1",[session])).rowCount,0);
    await open(player,play);
    assert.doesNotMatch(await player.content(),/A messenger arrives/);
    async function admit(names:string[]){
      await open(god,run+"&workspace=prep");
      const panel=tool(god,"prep");
      await detail(panel,"Admit to this Scene").click();
      for(const name of names)await panel.locator(".stt-list label").filter({hasText:name}).getByRole("checkbox").check();
      await click(panel,"Admit participants");
      await panel.getByText("Participants are on the roster and in this Scene.",{exact:true}).waitFor();
    }
    await admit(["Rowan","Sentry NPC"]);
    await player.getByText("A messenger arrives.",{exact:true}).first().waitFor();
    await clearOtherTools(player,"none");
    await save(player,"entry");
    h.complete("cancel over dirty notes, mapless start alone, replay once, exactly one opening, no Encounter, late admission and live handoff");

    const say=async(p:Page,url:string,text:string,who?:string)=>{
      await open(p,url);
      const panel=tool(p,"conversation");
      if(who)await panel.getByRole("combobox",{name:"Speak as"}).selectOption(who);
      await field(panel,"Message to Scene").fill(text);await click(panel,"Send to Scene");
      await panel.getByRole("log").getByText(text,{exact:true}).waitFor();
    };
    await say(god,run+"&workspace=conversation","Only the first watch sees the lantern.","narration");
    await say(player,play+"&tab=conversation","I follow the lantern.");
    await god.waitForTimeout(1050); // Honor the shared one-second chat cooldown.
    await say(god,run+"&workspace=conversation","Keep to the path.","npc");
    await save(god,"speaker");
    await clearOtherTools(god,"none");
    await god.getByRole("region",{name:"Narrative view"}).getByText(/Keep to the path/).waitFor();
    await save(god,"narrative");
    await admit(["Second Voyager","New Character"]);
    await open(guest,guestPlay+"&tab=conversation");
    await field(tool(guest,"conversation"),"Message to Scene").waitFor();
    assert.doesNotMatch(await guest.content(),/Only the first watch|follow the lantern|Keep to the path/);
    await say(peer,peerPlay+"&tab=conversation","A second voice joins.");
    assert.doesNotMatch(await peer.content(),/Only the first watch|follow the lantern|Keep to the path/);
    await invalid(f.playerId,{kind:"say",speaker:"npc",npc:f.defenderId,body:"Denied"},{session,scene,player:f.heroId});
    await invalid(f.playerId,{kind:"say",speaker:"player",body:"Denied"},{session,scene,player:guestId});
    await invalid(f.godId,{kind:"say",speaker:"npc",npc:f.heroId,body:"Denied"},{session,scene});
    const messages=(await pool.query("select actor,kind,speaker from session_chat_message where session_id=$1 order by id",[session])).rows;
    assert.deepEqual(messages.map(m=>m.kind),["narration","player","npc","player"]);
    assert.equal(messages[2].actor,f.godId);assert.equal(messages[2].speaker,"Sentry NPC");
    assert.equal(messages[1].actor,f.playerId);
    h.complete("separate account, Character, G.O.D. narration and authorized NPC attribution with no inherited conversation for late joiners");
    await open(god,run+"&workspace=checks");
    const compose=god.locator(".called-check-compose--check");
    await field(compose,"Purpose").fill("Study the lantern");
    await compose.getByRole("combobox",{name:/^Visibility/}).selectOption("private");
    await compose.locator("fieldset label").filter({hasText:"Rowan"}).locator("input").check();
    await click(compose,"Issue Called Check");
    await god.getByText("Called Check issued with frozen per-recipient mechanics.",{exact:true}).waitFor();
    await open(player,play+"&tab=rolls");
    const check=player.locator("article").filter({has:player.getByRole("heading",{name:"Study the lantern",exact:true})});
    await field(check,"Percentile result").fill("32");
    await click(check,"Record Physical Result");
    await god.locator(".called-check-batch").filter({hasText:"Study the lantern"}).getByText("RESOLVED",{exact:true}).waitFor();
    await open(god,run+"&workspace=handouts");
    const hands=tool(god,"handouts");
    await detail(hands,"Prepare a handout").click();
    const composer=hands.locator("details").filter({has:god.locator("summary").filter({hasText:"Prepare a handout"})});
    // A synthetic seal for the real PNG file chooser. Only the PNG enters the site.
    const image=await sharp(Buffer.from(`<svg width="520" height="260" xmlns="http://www.w3.org/2000/svg">
      <rect width="520" height="260" fill="#ecd6a1"/>
      <path d="M0 260L215 95H305L520 260M0 0L260 170L520 0" stroke="#9c713f" stroke-width="4" fill="#f9e6b6"/>
      <circle cx="260" cy="148" r="57" fill="#8a2b21" stroke="#581b1a" stroke-width="6"/>
      <circle cx="260" cy="148" r="45" fill="none" stroke="#c96137" stroke-width="4"/>
      <path d="M230 157H290L277 169H244ZM256 119V151H232ZM262 119V151H286Z" fill="#f6d998"/>
    </svg>`)).png().toBuffer();
    for(const title of ["Ferry schedule","One sealed letter","Buried private chart"]){
      await field(composer,"Handout title").fill(title);
      await field(composer,"Player-facing text").fill(title+" body");
      await field(composer,"Private G.O.D. instructions").fill("Unshared referee instruction");
      if(title==="Ferry schedule"){
        const chooser=god.waitForEvent("filechooser");
        await composer.locator('input[type="file"]').click();
        await (await chooser).setFiles({name:"letter.png",mimeType:"image/png",buffer:image});
      }else await composer.getByRole("combobox",{name:/reuse your illustration/}).selectOption({label:"Ferry schedule"});
      await click(composer,"Save private handout");
      await detail(hands,title+" · G.O.D. only").waitFor();
    }
    for(const [title,count] of [["Ferry schedule",3],["One sealed letter",1]] as const){
      await detail(hands,title+" · G.O.D. only").click();
      if(count>1)await click(hands,"Select party");
      else await hands.locator(".stt-list label").filter({hasText:"Rowan"}).getByRole("checkbox").check();
      await click(hands,"Share with reviewed audience");
      await detail(hands,title+" · Shared with "+count).waitFor();
    }
    await open(player,play+"&tab=handouts");
    const shared=tool(player,"handouts");
    await shared.getByText("One sealed letter body",{exact:true}).waitFor();
    assert.doesNotMatch(await player.content(),/Buried private chart|Unshared referee instruction/);
    const src=await shared.locator("article").filter({hasText:"One sealed letter"}).locator("img").getAttribute("src");
    assert.ok(src);
    assert.equal((await player.request.get(base+src)).status(),200);
    assert.equal((await peer.request.get(base+src)).status(),404);
    assert.equal((await peer.request.get(base+src.replace("player="+f.heroId,"player="+h.peerCharacterId))).status(),404);
    await player.reload();await shared.getByText("One sealed letter body",{exact:true}).waitFor();
    await clearOtherTools(player,"handouts");
    await shared.locator("img").first().evaluate(async (node:HTMLImageElement)=>node.decode());
    await save(player,"shared-handout");
    const response=await peer.request.get(peerPlay+"&tab=handouts");
    assert.doesNotMatch(await response.text(),/One sealed letter|Buried private chart|Unshared referee instruction|Study the lantern/);
    await open(peer,peerPlay+"&tab=handouts");await tool(peer,"handouts").getByText("Ferry schedule body",{exact:true}).waitFor();
    await detail(hands,"One sealed letter · Shared").click();
    await click(hands,"Withdraw handout");
    await detail(hands,"One sealed letter · G.O.D. only").waitFor();
    assert.equal((await player.request.get(base+src)).status(),404);
    await shared.getByText("One sealed letter body",{exact:true}).waitFor({state:"hidden"});
    h.complete("private check during mapless play, three handouts, upload, reuse, reviewed party and individual audiences, reconnection, payload, asset and withdrawal denials");

    if(h.stage==="IMPROVOPT"){
      // Same Campaign, authenticated accounts, admitted Characters, Session
      // and opening Scene as the preceding handout and check.
      const battleOut=path.join(out,"encounter");
      await (await import("node:fs/promises")).mkdir(battleOut,{recursive:true});
      await (await import("./tabletop-battle-journey")).battleJourney({...h,out:battleOut},{session,first:scene},restart);
    }
    async function close(url:string,name:string){
      await open(god,url);await click(god,name);
      const modal=god.getByRole("dialog");await modal.waitFor();
      if(name==="Finalize Session")await save(god,"closeout");
      await click(modal,name);await modal.waitFor({state:"hidden"});
    }
    await close(run+"&workspace=scenes","Complete Scene");
    await close(run+"&workspace=closeout","Finalize Session");
    await god.getByText("Session finalized. Awards recorded; existing history preserved.",{exact:true}).waitFor();
    const review=prepare+"&session="+session+"&workspace=chronicle";
    await open(god,review);
    const chronicle=god.locator(".stt-flow").filter({has:god.getByRole("heading",{name:"Campaign Chronicle",exact:true})}).first();
    await field(chronicle,"Search history").fill("first watch");
    const moment=chronicle.locator("article").filter({hasText:"Only the first watch"});
    const world=async()=>(await pool.query("select to_jsonb(w) state from world w where id=$1",[h.worldId])).rows[0].state;
    const canonBefore=await world();
    await invalid(f.godId,{kind:"moment",caption:"Cross-session",body:"",category:"Campaign canon",anchor:"start:"+h.retained.sessionId},{session});
    await click(moment,"Bookmark this event");
    await chronicle.getByRole("combobox",{name:"Bookmark category"}).selectOption("Campaign canon");
    await field(chronicle,"Bookmark title").fill("The lost flame");
    await field(chronicle,"Private annotation").fill("Private hook for next week");
    await click(chronicle,"Record in Chronicle");
    await chronicle.getByText(/Added privately/).waitFor();
    await open(god,review);
    await chronicle.locator("article").getByText(/The lost flame · Private hook/).waitFor();
    assert.deepEqual(await world(),canonBefore);
    const event=await pool.query("select m.actor from tabletop_moment m join session_chat_message s on m.anchor='message:'||s.id and m.session_id=s.session_id where m.category='Campaign canon' and m.session_id=$1 and m.caption='The lost flame'",[session]);
    assert.deepEqual(event.rows,[{actor:f.godId}]);
    await save(god,"chronicle");
    const balance=async()=>Number((await pool.query("select experience from campaign_character_profile where character_id=$1",[f.heroId])).rows[0].experience);
    const before=await balance();
    await detail(chronicle,"Record missed rewards").click();
    await chronicle.getByRole("combobox",{name:"Award recipient"}).selectOption(String(f.heroId));
    await field(chronicle,"XP").fill("7");
    await field(chronicle,"Reason for adjustment").fill("Missed objective");
    await click(chronicle,"Review correction");
    const awarding=post(god);
    await click(chronicle,"Confirm additional award");
    await chronicle.getByText(/Correction recorded/).waitFor();
    assert.match(await (await replay(god,await awarding)).text(),/Correction recorded/);
    await click(chronicle,"Confirm additional award");
    await chronicle.getByText(/This award correction is already recorded/).waitFor();
    assert.equal(await balance(),before+7);
    assert.equal((await pool.query("select id from tabletop_award_supplement where session_id=$1",[session])).rowCount,1);
    const restricted=await player.request.get(review);
    assert.equal(restricted.status(),200);
    const guarded=await restricted.text();
    assert.match(guarded,/G\.O\.D\. access is not assigned/);
    assert.doesNotMatch(guarded,/The lost flame|Private hook for next week|Missed objective|Buried private chart|Only the first watch/);
    assert.equal((await guest.request.get(review)).status(),404);
    await open(player,play+"&tab=history");const history=tool(player,"history");
    await detail(history,"Across the threshold · Session Chat").click();
    await history.getByText("Only the first watch sees the lantern.",{exact:true}).waitFor();
    assert.doesNotMatch(await player.content(),/The lost flame|Private hook for next week|Missed objective|Buried private chart/);
    assert.equal((await pool.query("select status from campaign_session where id=$1",[session])).rows[0].status,"completed");
    h.complete("historical Chronicle search and private canon bookmark linked to the Session, authorized conversation and duplicate-protected retrospective XP without reopening");

    if(h.stage==="REOPENOPT"){
      const progress=async()=>({
        characters:(await pool.query("select * from campaign_character_profile where character_id in ($1,$2) order by character_id",[f.heroId,h.peerCharacterId])).rows,
        messages:(await pool.query("select * from session_chat_message where session_id=$1 order by id",[session])).rows,
        notes:(await pool.query("select * from tabletop_moment where session_id=$1 order by id",[session])).rows,
        awards:(await pool.query("select * from tabletop_award_supplement where session_id=$1",[session])).rows,
      });
      const completed=await progress();
      assert.equal(completed.characters.length,2);
      assert.equal(completed.awards.length,1);
      assert.ok(completed.notes.length && completed.messages.length);
      for(const page of pages)await page.goto("about:blank");
      await restart();
      await close(run+"&workspace=closeout","Reopen Session");
      await god.getByText(/Session reopened organizationally/).waitFor();
      await close(run+"&workspace=scenes","Reopen Scene");
      assert.deepEqual((await pool.query("select id from campaign_session where campaign_id=$1 and status='active'",[f.campaignId])).rows,[{id:session}]);
      assert.deepEqual((await pool.query("select id from campaign_session_scene where session_id=$1 and status='active'",[session])).rows,[{id:scene}]);
      await open(player,play+"&tab=conversation");
      await tool(player,"conversation").getByText("Only the first watch sees the lantern.",{exact:true}).waitFor();
      await open(peer,peerPlay+"&tab=conversation");
      await tool(peer,"conversation").getByText("A second voice joins.",{exact:true}).waitFor();
      assert.doesNotMatch(await peer.content(),/Only the first watch|follow the lantern|Keep to the path/);
      for(const page of [player,peer])assert.doesNotMatch(await page.content(),/The lost flame|Private hook for next week|Missed objective|Buried private chart|Reopen Session/);
      const restored=await progress();
      const appended=restored.notes.slice(completed.notes.length);
      assert.deepEqual({...restored,notes:restored.notes.slice(0,completed.notes.length)},completed);
      assert.deepEqual(appended.slice(0,2).map(m=>m.anchor),["start-reopen:"+session,"scene-reopen:"+scene]);
      const entries=appended.slice(2);
      assert.ok(entries.every(m=>m.anchor==="scene:"+scene && m.caption==="Entered Scene"));
      const roster=await pool.query("select character_id from campaign_session_scene_member where scene_id=$1 order by character_id",[scene]);
      assert.deepEqual(entries.map(m=>m.character_id).sort((x,y)=>x-y),roster.rows.map(m=>m.character_id));
      assert.equal(await balance(),before+7);
      await say(player,play+"&tab=conversation","Back at the table.");
      await tool(peer,"conversation").getByText("Back at the table.",{exact:true}).waitFor();
      assert.equal((await progress()).messages.length,completed.messages.length+1);
      h.complete("finalized Session and Scene reopened after server replacement, both Characters, XP, prior chat audiences, private notes and live delivery preserved");
      return;
    }

    await click(god,"New Session");
    await field(god,"Title").fill("The mountain road");
    await field(god,"Private G.O.D. Notes").fill("Protected route");
    await click(god,"Create Planned Session");
    await god.waitForURL(url=>Number(url.searchParams.get("session"))>session);
    const next=Number(new URL(god.url()).searchParams.get("session"));
    await click(god,"Players");
    await god.locator(".tabletop-available-section article").filter({hasText:"Rowan"}).getByRole("button",{name:"Add",exact:true}).click();
    await god.locator(".tabletop-roster-card").filter({hasText:"Rowan"}).waitFor();
    async function sceneDraft(title:string,prior:number){
      await god.getByRole("navigation",{name:"Session workspace"}).getByRole("button",{name:/^Scenes/}).click();
      await click(god,"New Scene");
      const editor=god.locator(".tabletop-scene-editor").filter({has:field(god,"Location / Setting")});
      await field(editor,"Title").fill(title);await field(editor,"Description").fill("An open road");
      await click(editor,"Create Planned Scene");
      await god.waitForURL(url=>Number(url.searchParams.get("scene"))>prior);
      return Number(new URL(god.url()).searchParams.get("scene"));
    }
    const opening=await sceneDraft("Trailhead",scene);
    await god.locator(".tabletop-scene-available article").filter({hasText:"Rowan"}).getByRole("button",{name:"Add to Scene",exact:true}).click();
    await god.locator(".tabletop-scene-member").filter({hasText:"Rowan"}).first().waitFor();
    const staged=await sceneDraft("Camp",opening);
    await god.getByRole("combobox",{name:"Opening Scene"}).selectOption(String(opening));
    await click(god,"Save opening");
    await god.getByText("Opening Scene saved.",{exact:true}).waitFor();
    await save(god,"scenes");
    await click(god,"NPCs & Creatures");
    await detail(god,"Prepare a group or reinforcements").click();
    await field(god,"Group name").fill("Hill patrol");
    await god.getByRole("combobox",{name:"Creature definition"}).selectOption(String(f.templateId));
    await field(god,"Group quantity").fill("3");
    await god.getByRole("checkbox",{name:/Sentry NPC/}).check();
    await field(god,"Conditions and intended behavior").fill("Only after the second watch");
    await click(god,"Save prepared group");
    await detail(god,"Hill patrol · group").click();
    await click(god,"Add group to selected Scene");
    await god.getByText("Participants are on the roster and in this Scene.",{exact:true}).waitFor();
    await click(god,"Shops & Loot");
    await detail(god,"Plan treasure or an award").click();
    await field(god,"Reward title").fill("Unclaimed supplies");
    await field(god,"XP").fill("12");
    await field(god,"Credits").fill("21");
    await click(god,"Save reward proposal");
    await detail(god,"Unclaimed supplies · reward").waitFor();
    assert.equal(await balance(),before+7);
    await click(god,"Notes");
    await detail(god,"Add private note or secret").click();
    await god.getByRole("combobox",{name:"Attach to"}).selectOption("scene");
    await field(god,"Note title").fill("Private trail");
    await field(god,"Private text").fill("Hidden crest beyond the camp");
    const notePage=god.url().split("#")[0];
    let committed=false;
    await god.route(notePage,async route=>{
      const req=route.request();
      if(!committed && req.method()==="POST" && req.postData()?.includes("Hidden crest")){
        const response=await route.fetch();
        assert.ok(response.ok());
        committed=true;
        await route.abort("failed");
      }else await route.continue();
    });
    await click(god,"Save private note");
    await god.getByText(/No confirmation received/).waitFor();
    await god.unroute(notePage);
    assert.ok(committed);
    assert.equal(await god.getByRole("textbox",{name:"Private text"}).inputValue(),"Hidden crest beyond the camp");
    await click(god,"Save private note");
    await detail(god,"Private trail").waitFor();
    await field(god,"Search notes and secrets").fill("crest");
    await detail(god,"Private trail").click();
    await god.getByText("Hidden crest beyond the camp",{exact:true}).waitFor();
    await save(god,"notes");
    await god.reload();
    assert.deepEqual((await pool.query("select kind from tabletop_preparation where session_id=$1 order by kind",[next])).rows.map(x=>x.kind),["group","note","opening","reward"]);
    assert.equal((await pool.query("select character_id from campaign_session_scene_member where scene_id=$1",[staged])).rows[0].character_id,f.defenderId);
    h.complete("prepared group referencing real NPC and Creature definition, staged XP and credits without distribution, scoped secret and search");

    await open(god,prepare+"&session="+next);
    await save(god,"overview");
    await click(god,"Start Session");await click(god,"Confirm start");
    await god.waitForURL(url=>url.pathname.endsWith("run-active")&&Number(url.searchParams.get("scene"))===opening);
    assert.deepEqual((await pool.query("select id,status from campaign_session_scene where session_id=$1 order by id",[next])).rows,[{id:opening,status:"active"},{id:staged,status:"planned"}]);
    await say(god,god.url()+"&workspace=conversation","Fresh snow on the summit.","narration");
    await open(player,play+"&tab=conversation");
    await tool(player,"conversation").getByText("Fresh snow on the summit.",{exact:true}).waitFor();
    assert.doesNotMatch(await tool(player,"conversation").innerText(),/first watch/);
    assert.doesNotMatch(await player.content(),/Private trail|Hidden crest|Unclaimed supplies|Hill patrol|Only after the second watch/);
    assert.equal((await pool.query("select count(distinct session_id)::int n from session_chat_message where campaign_id=$1",[f.campaignId])).rows[0].n,2);
    assert.equal((await pool.query("select id from chat_message where content in ('Fresh snow on the summit.','Only the first watch sees the lantern.')")).rowCount,0);
    h.complete("second saved Session, private notes and explicit opening selection survive navigation, unrelated Scene remains planned, distinct conversations and Campaign channel");
  }catch(error){
    for(const [index,page] of pages.entries())if(!page.isClosed())await page.screenshot({path:path.join(out,"p3-failure-"+index+".png"),caret:"initial"}).catch(()=>{});
    throw error;
  }finally{for(const p of pages)await p.close();}
}
