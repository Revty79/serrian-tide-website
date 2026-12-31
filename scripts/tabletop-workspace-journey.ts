import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import type { Page, Locator } from "playwright-core";
import { APPEARANCE_PRESETS, getAppearanceCssVariables, contrastRatio, parseSiteAppearance } from "../src/features/appearance/appearance";
import type { RestorationHarness } from "./atlas-convergence-journey";

const button = (page: Page | Locator,name:string)=>page.getByRole("button",{name,exact:true});
const panel = (page:Page,id:string)=>page.locator(`[data-tool="${id}"]`);
async function capture(h:RestorationHarness, page:Page, name:string) {
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await page.screenshot({path:path.join(h.out,name+".png"),caret:"initial"});
  if (await page.locator(".ct-frame").count()) {
    assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1 && scrollY===0),name);
  }
}
async function open(page:Page,name:string,id:string) {
  await button(page,"Tools").click();
  const choice=page.getByRole("group",{name:"All tools"}).getByRole("button",{name:new RegExp("^"+name+"(?:\\s*\\d+)?$")});
  await choice.click();
  await panel(page,id).waitFor({state:"visible"});
}
async function drag(page:Page,handle:Locator,dx:number,dy:number) {
  const box = await handle.boundingBox();assert.ok(box);
  await page.mouse.move(box.x+9,box.y+10);await page.mouse.down();
  await page.mouse.move(box.x+9+dx,box.y+10+dy,{steps:10});await page.mouse.up();
}

export async function tableJourney(h:RestorationHarness, god:Page, player:Page, active:string, play:string, sessionId:number) {
  await god.goto(active);
  await god.getByRole("heading",{name:"Market arrival",exact:true}).first().waitFor();
  await button(god,"Customize tools").click();
  await button(god,"Reset layout").click();
  await button(god,"+ Quick Add").click();
  await capture(h,god,"04-active");
  await button(god,"+ Quick Add").click();
  await player.goto(h.base+"/convergence/play");
  await player.waitForFunction(()=>Array.from(document.querySelectorAll("select")).some(control=>Object.keys(control).some(key=>key.startsWith("__reactProps$"))));
  await player.locator('select[name="campaign"]').selectOption(String(h.fixture.campaignId));
  await player.locator('select[name="character"]').selectOption(String(h.fixture.heroId));
  await player.waitForURL(play);
  await player.locator(".ct-story").getByText("Market arrival",{exact:true}).waitFor();
  await player.locator(".tabletop-live-status--live").waitFor();
  await button(player,"Customize tools").click();
  await button(player,"Reset layout").click();
  await capture(h,player,"05-player");
  await button(player,"Fullscreen").focus();
  await player.keyboard.press("Enter");
  await player.waitForFunction(()=>!!document.fullscreenElement);
  await button(player,"Exit fullscreen").click();
  await player.waitForFunction(()=>!document.fullscreenElement);
  await button(player.locator(".ct-modes"),"Table").click();
  await player.getByRole("region",{name:"Table view"}).waitFor();
  await button(player,"Map").click();
  await player.getByRole("heading",{name:"Playing without a map",exact:true}).waitFor();
  assert.equal(await player.locator(".tt-viewport canvas").count(),0);
  if(h.stage==="F"&&process.env.SERRIAN_TABLETOP_PASS_EIGHT==="1"){
    await player.getByRole("button",{name:/^Scene interactions/}).click();
    const menu=player.locator(".tt-actions");
    await menu.getByText(/Gust · Triggered/).waitFor();
    assert.doesNotMatch(await menu.innerText(),/Wind from the pier|squall/);
    await capture(h,player,"05-mapless-weather");
    await button(menu,"Close panel").click();
  }
  await button(player,"Return to Narrative").click();
  await open(player,"Equipment","equipment");
  await player.getByRole("heading",{name:"Items & equipment",exact:true}).waitFor();
  await button(player,"Close Equipment").click();
  await open(player,"Skills","skills");
  await button(player,"Close Skills").click();
  await open(player,"Status","status");
  await panel(player,"status").getByText("Health, Mana & effects",{exact:true}).waitFor();
  await button(player,"Close Status").click();
  await open(player,"Calculator","calculator");
  const calc=panel(player,"calculator");
  await calc.getByLabel("Calculation",{exact:true}).fill("18*2");
  await button(calc,"Calculate").click();
  await calc.getByText("36",{exact:true}).waitFor();
  const initial=await calc.boundingBox();assert.ok(initial);
  await drag(player,calc.locator(".ct-grab"),280,32);
  const moved=await calc.boundingBox();assert.ok(moved && moved.x>initial.x+100);
  await drag(player,calc.locator(".ct-size"),-70,-65);
  const resized=await calc.boundingBox();assert.ok(resized && resized.width<moved.width && resized.height<moved.height);
  await button(calc,"Arrange Calculator").click();
  await button(calc,"Dock right").click();
  await button(calc,"Pin in place").click();
  assert.ok(await button(calc,"Dock left").isDisabled());
  const opacity=calc.getByRole("slider",{name:/Opacity/});
  await opacity.focus();await opacity.press("ArrowLeft");
  assert.equal(await opacity.inputValue(),"95");
  await button(calc,"Done").click();
  await button(calc,"Collapse Calculator").click();
  await button(calc,"Expand Calculator").click();
  await button(calc,"Minimize Calculator").click();
  await button(player,"Restore Calculator").click();
  await calc.getByText("36",{exact:true}).waitFor();
  await open(player,"Rules reference","reference");
  await capture(h,player,"07-tools");
  await button(player,"Close Rules reference").click();
  await button(player,"Customize tools").click();
  const settings=panel(player,"settings");
  await settings.getByRole("checkbox",{name:"Calculator"}).check();
  await button(settings,"Move Calculator earlier").click();
  await button(settings,"Close Settings").click();
  await player.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith("serrian.table.layout.") && JSON.parse(localStorage.getItem(k)!).shortcuts.includes("calculator")));
  const stored=await player.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("serrian.table.layout.")).map(k=>localStorage.getItem(k)).join(""));
  assert.doesNotMatch(stored,/Rowan|Market arrival|Mapless|Restoration|18\*2/);
  await player.reload();
  await calc.getByText(/Calculator · pinned/).waitFor();
  await button(player,"Customize tools").click();
  await button(settings,"Reset layout").click();
  await calc.waitFor({state:"hidden"});
  await button(player,"Hide favorites").click();
  await button(player,"Show favorites").click();
  await player.setViewportSize({width:390,height:844});
  await open(player,"Status","status");
  await capture(h,player,"08-narrow");
  const phone=await panel(player,"status").boundingBox();assert.ok(phone && phone.width>355 && phone.x>=0 && phone.x+phone.width<=390);
  await button(player,"Close Status").click();
  await player.setViewportSize({width:1440,height:1000});
  h.complete("real Character tools, fullscreen/keyboard, mapless views, drag/resize/dock/pin, opacity, minimize, collapse, shortcuts, restore, reset and phone drawer");

  await open(player,"Dice tray","rolls");
  const tray=panel(player,"rolls");
  const popupPromise=player.waitForEvent("popup");
  await button(tray,"Pop out results").click();
  const popup=await popupPromise;
  await popup.locator(".ct-companion .tabletop-live-status--live").waitFor();
  assert.equal(await button(popup,"Roll percentile").count(),0);
  await tray.getByRole("combobox",{name:/^Visibility/}).selectOption("private");
  await tray.getByRole("combobox",{name:/^Method/}).selectOption("entered");
  await tray.getByLabel("Physical Roll (1–100)",{exact:true}).fill("00");
  const witness="Private voyage witness";
  await tray.getByLabel("Label",{exact:true}).fill(witness);
  const request = player.waitForRequest(req=>req.method()==="POST" && !!req.postData()?.includes(witness));
  await button(tray,"Roll percentile").click();
  const sent = await request;
  await tray.getByText("Roll recorded: 100.",{exact:true}).waitFor();
  await popup.locator(".ct-dice").getByText(witness).waitFor();
  await tray.locator(".ct-dice").getByText(witness).waitFor();
  assert.equal(await tray.locator(".ct-dice strong").innerText(),"100");
  assert.deepEqual(await tray.locator(".ct-dice text").allTextContents(),["00","0"]);
  // Replay the exact observed owned request. Its existing service key must deduplicate it.
  // Next's development-only debug stream needs a fresh per-transport id,
  // independent of the unchanged action body and gameplay idempotency key.
  const repeat=await player.request.fetch(sent,h.production ? {} : {
    headers:{"x-nextjs-request-id":randomBytes(4).toString("hex")},
  });
  assert.equal(repeat.status(),200);
  const checkOnce=async()=>assert.equal(Number((await h.pool.query("SELECT count(*) n FROM campaign_session_roll WHERE session_id=$1 AND label=$2 AND result_total=100",[sessionId,witness])).rows[0].n),1);
  await checkOnce();
  await popup.reload(); await popup.locator(".ct-dice").getByText(witness).waitFor();
  await capture(h,popup,"06-companion");
  await popup.close();
  await player.reload();await tray.locator(".ct-dice").getByText(witness).waitFor();
  await capture(h,player,"06-dice");
  await open(god,"Roll history","ledger");
  await panel(god,"ledger").locator(".ct-dice").getByText(witness).waitFor();
  await button(god,"Close Roll history").click();
  for (const mode of ["Instant","3D","2D"]) {
    await button(player,"Customize tools").click();
    await settings.getByRole("combobox",{name:/^Dice animation/}).selectOption(mode);
    await button(settings,"Close Settings").click();
    await tray.locator(`[data-motion="${mode}"] strong`).filter({hasText:"100"}).waitFor();
    if(mode==="3D"){ await tray.locator(".ct-solid").first().waitFor(); await tray.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations===1).map(a=>a.finished.catch(()=>null))).then(()=>true)); await capture(h,player,"06-3d"); }
  }
  await player.emulateMedia({reducedMotion:"reduce"});
  assert.equal(await tray.locator(".ct-dice figure").first().evaluate(el=>getComputedStyle(el).animationName),"none");
  await player.emulateMedia({reducedMotion:"no-preference"});
  await player.evaluate(()=>{window.open=()=>null;});
  await button(tray,"Pop out results").click();
  await player.getByRole("status").filter({hasText:"Your browser blocked the pop-out. Keep using this panel or allow pop-ups for this site."}).getByRole("button",{name:"Dismiss",exact:true}).waitFor();
  await panel(player,"ledger").locator(".ct-dice").getByText(witness).waitFor();
  await button(player,"Close Roll history").click();
  await button(tray,"Close Dice tray").click();
  await checkOnce();
  const peer=h.contexts.get("admin-player")!;
  const url=`${h.base}/convergence/play?campaign=${h.fixture.campaignId}&character=${h.peerCharacterId}`;
  const forbidden=/Private voyage witness|Restoration private perception|UNREVEALED SECRET RESTORATION CHECK|Private preparation witness|Unrevealed Scene witness|Prepared encounter private witness/;
  for (const suffix of ["&tab=history","&companion=ledger"]) {
    const response=await peer.request.get(url+suffix);assert.equal(response.status(),200);assert.doesNotMatch(await response.text(),forbidden);
    assert.equal((await peer.request.get(play+suffix)).status(),404);
  }
  const peerWindow=await peer.newPage();
  await peerWindow.goto(url+"&companion=ledger");
  await peerWindow.locator(".ct-companion .tabletop-live-status--live").waitFor();
  const refreshResult=peerWindow.waitForResponse(r=>r.request().method()==="GET" && r.url().includes("companion=ledger") &&
    !!r.headers()["content-type"]?.includes("text/x-component") && r.ok());
  await button(peerWindow,"Refresh results").click();
  await refreshResult;
  await h.pool.query("DELETE FROM user_role WHERE user_id='restoration-admin-player' AND role='player'");
  try{
    const denied=peerWindow.getByText("Player access is not assigned",{exact:true});
    // A live revocation can already have unmounted the entire pop-out.
    // Require the denial itself before accepting an interrupted click.
    try { await button(peerWindow,"Refresh results").click({timeout:5000}); }
    catch(error){if(!await denied.isVisible())throw error;}
    await denied.waitFor();
    assert.equal(await peerWindow.locator(".ct-companion").count(),0);
    assert.doesNotMatch(await peerWindow.content(),forbidden);
    await peerWindow.reload();
    assert.equal(await peerWindow.locator(".ct-companion").count(),0);
    assert.doesNotMatch(await peerWindow.content(),forbidden);
  }finally{
    await peerWindow.close();
    await h.pool.query("INSERT INTO user_role(user_id,role) VALUES('restoration-admin-player','player')");
  }
  h.complete("two Players and authorized G.O.D., exact private double-ott replay, three modes, reduced motion, independent read-only pop-out, blocked fallback, role loss and stale navigation");
}

export async function themeJourney(h:RestorationHarness, sessionId:number) {
  const god=await h.contexts.get("god")!.newPage(),admin=await h.contexts.get("admin")!.newPage();
  const prepare=`${h.base}/convergence/god/prepare?campaign=${h.fixture.campaignId}&session=${sessionId}`;
  const receipts:unknown[]=[];
  async function sample(page:Page,name:string, expected:string) {
    const result=await page.locator("main").first().evaluate(el=>{
      const css=getComputedStyle(el), control=el.querySelector("select"), option=control?.querySelector("option");
      return {primary:css.getPropertyValue("--st-primary").trim(),surface:css.getPropertyValue("--st-surface").trim(),
        text:css.getPropertyValue("--st-text").trim(), muted:css.getPropertyValue("--st-muted").trim(),
        input:control && getComputedStyle(control).backgroundColor, option:option && getComputedStyle(option).backgroundColor};
    });
    assert.equal(result.primary.toUpperCase(),expected);
    if(result.option) assert.equal(result.input,result.option);
    assert.ok(contrastRatio(result.text,result.surface)>=4.5 && contrastRatio(result.muted,result.surface)>=4.5);
    receipts.push({name,...result});
    await capture(h,page,name);
  }
  async function publish(label:string) {
    await button(admin,label).click();
    await button(admin,"Save appearance").click();
    await admin.getByText(/Site appearance saved/).waitFor();
  }
  try {
    await admin.goto(h.base+"/admin/appearance");
    await button(admin,"Classic").waitFor();
    for(const preset of ["serrian-tide","classic"] as const) {
      if(preset==="classic") await publish("Classic");
      const primary=APPEARANCE_PRESETS[preset].primaryAccent;
      for(const [label,url] of [["pathways",h.base+"/access"],["convergence",h.base+"/convergence"],["prepare",prepare],
        ["run",prepare.replace("/prepare","/run-active")],["play",`${h.base}/convergence/play?campaign=${h.fixture.campaignId}&character=${h.fixture.heroId}`]]) {
        const page=label==="play" ? await h.contexts.get("player")!.newPage() : god;
        await page.goto(url);
        if(["prepare","play","run"].includes(label))await page.locator(".tabletop-live-status--live").waitFor();
        await sample(page,`09-${preset}-${label}`,primary);
        if(label==="play") await page.close();
      }
    }
    await god.goto(prepare);
    await god.locator(".tabletop-live-status--live").waitFor();
    const custom=parseSiteAppearance({...APPEARANCE_PRESETS.classic,primaryAccent:"#68B8D4",surfaceBackground:"#161627"});
    await god.locator("main").evaluate((el,variables)=>{
      el.setAttribute("data-appearance-theme-scope","");
      for(const [name,value] of Object.entries(variables)) el.style.setProperty(name,value);
    },getAppearanceCssVariables(custom));
    const control=button(god,"New Session");
    await control.focus();await god.keyboard.press("Tab");
    assert.ok(await god.locator(":focus-visible").count());
    await control.hover();
    await sample(god,"09-custom-scope",custom.primaryAccent);
    assert.equal((await god.locator("html").evaluate(el=>getComputedStyle(el).getPropertyValue("--st-primary").trim())).toUpperCase(),APPEARANCE_PRESETS.classic.primaryAccent);
    await admin.reload();await publish("Serrian Tide");
    await god.reload();await sample(god,"09-restored",APPEARANCE_PRESETS["serrian-tide"].primaryAccent);
    await writeFile(path.join(h.out,"theme.json"),JSON.stringify(receipts,null,2));
    h.complete("owned published presets on five routes, scoped unpublished appearance, root isolation, native options, contrast, keyboard focus and original preset restored");
  } finally {await admin.close();await god.close();}
}
