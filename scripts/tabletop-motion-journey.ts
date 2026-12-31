import assert from "node:assert/strict";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import type { Page } from "playwright-core";
import type { RestorationHarness as Harness } from "./atlas-convergence-journey";
import type { TableView } from "../src/features/tabletop-map/read";
type Board=Extract<TableView,{kind:"map"}>;
type Visit={player:Page;peer:Page;god:Page;gear:{remove:()=>Promise<unknown>;equip:()=>Promise<unknown>};get:()=>Promise<Board>};
const label=(id:number)=>'.tt-token[data-actor="'+id+'"]';

export async function observe(page:Page,id:number){
  await page.locator(label(id)+"[data-painted]").waitFor();
  await page.evaluate(`{
    const actor=document.querySelector('${label(id)}'), canvas=document.querySelector(".tt-actors");
    const ctx=canvas.getContext("2d");
    const start=performance.now(), images=[], pixels=new Set(), intervals=[];
    let last=start, samples=0, letters=0, blanks=0, moving=0, hidden=0, stopped=false;
    window.motionResult=()=>{
      stopped=true;
      intervals.sort((a,b)=>a-b);
      return {ms:performance.now()-start,samples,letters,blanks,moving,hidden,poses:pixels.size,
        p95:intervals[Math.floor(.95*samples)],images};
    };
    requestAnimationFrame(function check(now){
      if(stopped)return;
      intervals.push(now-last);last=now;samples++;
      if(!actor.isConnected||!canvas.isConnected)hidden++;
      if(getComputedStyle(actor.querySelector("b")).visibility!=="hidden")letters++;
      const a=actor.getBoundingClientRect(),c=canvas.getBoundingClientRect();
      const x=Math.round(a.x-c.x+a.width/2),y=Math.round(a.y-c.y+a.height/2);
      const w=Math.round(a.width*.96),h=Math.round(a.height*1.38);
      const raw=ctx.getImageData(x-Math.floor(w/2),y-Math.floor(h*.65),w,h).data;
      let count=0,hash=0;
      for(let i=3;i<raw.length;i+=4)if(raw[i]){count++;hash=(31*hash+raw[i-1]+raw[i-2])|0;}
      if(!count)blanks++;
      pixels.add(hash);
      const offset=getComputedStyle(actor).translate;
      if(offset!=="none"&&offset!=="0px"&&offset!=="0px 0px"){
        moving++;
        if(images.length<32&&moving%4===1){
          const snap=document.createElement("canvas");
          snap.width=snap.height=160;
          snap.getContext("2d").drawImage(canvas,80-x,80-y+20);
          images.push(snap.toDataURL().split(",")[1]);
        }
      }
      requestAnimationFrame(check);
    });
  }`);
}
export async function result(page:Page,out:string,file:string){
  const {images,...summary}=await page.evaluate(()=>Reflect.get(window,"motionResult")());
  console.log(file,summary);
  await writeFile(path.join(out,file+".json"),JSON.stringify(summary));
  if(file==="walking")for(const [i,data] of (images as string[]).entries()){
    await writeFile(path.join(out,"stride-"+String(i).padStart(2,"0")+".png"),Buffer.from(data,"base64"));
  }
  assert.equal(summary.hidden+summary.letters+summary.blanks,0);
  assert.ok(summary.moving>0&&summary.poses>1,"Check actual movement and pixel changes");
  return summary;
}

export async function walk(h:Harness,{player,peer,god,get,gear}:Visit){
  const {out,fixture:f}=h;
  const field=player.locator(".tt-viewport");
  const id=f.heroId,who=label(id);
  const at=async(x:number,y:number)=>player.locator(".tt-map footer").filter({hasText:x+", "+y+" ·"}).waitFor({timeout:6000});
  const saved=(await get()).tokens.find(t=>t.mine)!;
  assert.ok(saved.art&&saved.sprite);
  console.log("South clips",saved.art.sheet.clips.south);
  const count=async()=>Number((await h.pool.query("select count(*) n from sprite_appearance_target where character_id=$1",[h.peerCharacterId])).rows[0].n);
  assert.equal(await count(),0);
  await peer.locator(label(h.peerCharacterId!)+"[data-painted]").waitFor();
  await player.locator(who+"[data-painted]").waitFor();
  await player.screenshot({path:path.join(out,"04-armed.png")});
  const requests:string[]=[];
  player.on("request",req=>{if(req.url().includes("resource=pose-"+id+"-"))requests.push(req.url());});
  await observe(player,id);
  for(let i=0;i<8;i++){
    await field.press(i%2?"d":"ArrowLeft");
    await at(i%2?16:15,12);
    await player.waitForTimeout(290);
  }
  await result(player,out,"eight-moves");
  assert.equal(requests.length,0);
  h.complete("Eight actual steps with no replacement downloads, blank sprites or fallback initials");
  await player.waitForTimeout(400);
  await Promise.all([player,peer,god].map(p=>observe(p,id)));
  await field.press("s");await at(16,13);
  await field.press("s");await at(16,14);
  const directions=new Set<string>();
  const circuit=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  let x=16,y=14,moves=0;
  const start=Date.now();
  while(Date.now()-start<30500||moves%8){
    const [dx,dy]=circuit[moves%8];
    const node=player.locator(".tt-viewport [data-map-camera]");
    // Position commits before the sprite's camera has finished following it.
    // Aim at the square shown on the settled map, including after zoom.
    await player.waitForFunction(({x,y})=>{
      const camera=document.querySelector<HTMLElement>(".tt-viewport [data-map-camera]")?.dataset.mapCamera;
      if(!camera)return false;
      const at=JSON.parse(camera);
      return Math.abs(at.x-x-.5)<.025&&Math.abs(at.y-y-.5)<.025;
    },{x,y},{timeout:6000});
    const box=await node.boundingBox();assert.ok(box);
    const camera=JSON.parse((await node.getAttribute("data-map-camera"))!);
    x+=dx;y+=dy;
    await player.mouse.click(box.x+box.width/2+(x+.5-camera.x)*camera.zoom*64,box.y+box.height/2+(y+.5-camera.y)*camera.zoom*64);
    await at(x,y);
    if(moves<8)directions.add((await get()).tokens.find(t=>t.mine)!.facing);
    if(moves===8||moves===20)await player.getByRole("button",{name:"Zoom in",exact:true}).first().click();
    if(moves===16||moves===28)await player.getByRole("button",{name:"Zoom out",exact:true}).first().click();
    moves++;
  }
  await player.waitForTimeout(500);
  const elapsed=Date.now()-start;
  console.log({moves,elapsed,directions:[...directions],requests:requests.length});
  assert.equal(directions.size,8);
  assert.ok(elapsed>=30000&&moves>=32);
  assert.equal(requests.length,0);
  await result(player,out,"walking");
  await result(peer,out,"observer");
  await result(god,out,"director");
  await player.screenshot({path:path.join(out,"05-stopped.png")});
  assert.equal(await count(),0);
  h.complete("Saved and racial sprites, 30s of calibrated eight-way travel, zoom, two independent observers and idle");
  await player.route("**/api/tabletop/atlas?**resource=pose-"+id+"-*",async route=>{
    const response=await route.fetch();
    await new Promise(resolve=>setTimeout(resolve,950));
    await route.fulfill({response});
  });
  await gear.remove();
  await player.getByRole("button",{name:"Refresh map"}).click();
  await player.locator(who+'[data-painted][data-art="replacing"]').waitFor();
  await gear.equip();
  await player.getByRole("button",{name:"Refresh map"}).click();
  await player.locator(who+'[data-painted][data-art="ready"]').waitFor();
  await player.waitForTimeout(1100);
  assert.equal((await get()).tokens.find(t=>t.mine)?.art?.identity,saved.art.identity);
  await player.reload();
  await player.locator(who+'[data-painted]').waitFor();
  h.complete("Equipped replacement overtakes a delayed response, then reloads");
  const press=(name:string)=>player.getByRole("button",{name,exact:true}).first().click();
  await press("Manage Character favorites");
  const options=player.locator('[data-tool="shortcuts"]');
  await options.getByLabel("Review injuries",{exact:true}).check();
  await options.getByLabel("Tide blade",{exact:true}).check();
  await press("Close Character favorites");
  await press("★ Tide blade");
  await player.locator('[data-tool="equipment"] [id^="action-item:"]').filter({hasText:"Tide blade"}).first().waitFor();
  await player.screenshot({path:path.join(out,"06-inventory.png")});
  await press("Close Equipment");
  await player.reload();
  await press("★ Review injuries");
  const popup=player.waitForEvent("popup");
  await press("Pop out Character sheet");
  const sheet=await popup;
  await sheet.getByRole("heading",{name:"Character sheet · Rowan"}).waitFor();
  await sheet.getByText(/Tide blade/).first().waitFor();
  await sheet.screenshot({path:path.join(out,"06-companion.png")});
  await player.screenshot({path:path.join(out,"07-favorites.png")});
  h.complete("Real owned equipment shortcut, persisted Character favorite, fresh authorized read-only sheet");
  if(h.stage==="WALKOPT"){
    const open=async(p:Page,name:string)=>{
      await p.getByRole("button",{name:"Tools",exact:true}).click();
      await p.getByRole("group",{name:"All tools"}).getByRole("button",{name,exact:true}).click();
    };
    await open(god,"Live controls");
    const host=(name:string)=>god.locator('[data-tool="live"]').getByRole("button",{name,exact:true}).click();
    await host("Allow sheet sharing");
    const consent=player.locator('[data-tool="status"] details').filter({hasText:"Share my Character sheet"});
    await consent.locator("summary").first().click();
    await consent.getByLabel("Second Voyager",{exact:true}).check();
    await consent.getByLabel("Health and Mana",{exact:true}).check();
    const update=()=>consent.getByRole("button",{name:"Save sheet access"}).click();
    await update();
    await consent.locator("summary").filter({hasText:"1 selected"}).waitFor();
    await open(peer,"Status");
    const received=peer.locator('[data-tool="status"] details').filter({hasText:"Shared with you · Rowan"});
    await received.locator("summary").first().click();
    await received.getByRole("heading",{name:"Health and Mana"}).waitFor();
    assert.doesNotMatch(await received.innerText(),/Tide blade|Inventory and equipment/);
    const response=async()=>{const res=await peer.request.get(peer.url());assert.ok(res.ok());return res.text();};
    assert.doesNotMatch(await response(),/Tide blade/);
    await consent.getByRole("button",{name:"Select full sheet"}).click();
    await update();
    await received.getByText(/Tide blade/).first().waitFor();
    await peer.screenshot({path:path.join(out,"08-voluntary.png")});
    await consent.getByRole("button",{name:"Stop sharing my sheet"}).click();
    await received.waitFor({state:"detached"});
    assert.doesNotMatch(await response(),/Tide blade/);
    await consent.getByLabel("Second Voyager",{exact:true}).check();
    await consent.getByRole("button",{name:"Select full sheet"}).click();
    await update();
    await received.waitFor();
    await host("Turn off sheet sharing");
    await received.waitFor({state:"detached"});
    await host("Allow sheet sharing");
    await consent.waitFor();
    assert.doesNotMatch(await response(),/Tide blade/);
    h.complete("Voluntary sharing includes only chosen sections. Both withdrawal and G.O.D. reset end access without revival");
  }
  await h.pool.query("delete from user_role where user_id=$1 and role='player'",[f.playerId]);
  try{
    for(const p of [sheet,player]){
      await p.getByText("Player access is not assigned",{exact:true}).first().waitFor({timeout:40000});
      assert.equal(await p.locator(".tt-actors,.tt-token").count(),0);
      assert.doesNotMatch(await p.locator("body").innerText(),/Tide blade/);
    }
    assert.equal((await player.request.get(h.base+saved.sprite)).status(),404);
    h.complete("Player role revoked. Both windows clear and the former media URL is denied");
  }finally{
    await h.pool.query("insert into user_role(user_id,role) values($1,'player')",[f.playerId]);
    await sheet.close();
  }
}
