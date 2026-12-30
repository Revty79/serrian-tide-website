import assert from "node:assert/strict";
import path from "node:path";
import type {Page,Locator} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {Board} from "../src/features/tabletop-map/roaming";
import {tacticalField} from "./tabletop-battle-map";

type Table=Awaited<ReturnType<typeof import("./tabletop-multiplayer-journey").seedTable>>;
const click=(p:Page|Locator,name:string)=>p.getByRole("button",{name,exact:true}).first().click();
async function enter(p:Page,url:string){
  await p.goto(url);
  await p.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>Object.keys(b).some(k=>k.startsWith("__reactProps$"))));
  await p.locator(".tabletop-live-status--live").first().waitFor();
  const close=p.locator('.ct-tool:visible > header > button[aria-label^="Close "]');
  for(let count=await close.count();count>0;count--)await close.first().press("Enter");
  await click(p,"Map");
  await p.locator(".tt-viewport canvas").first().waitFor();
}
export async function environmentJourney(h:Harness,t:Table){
  const {fixture:f,base,out,complete}=h;
  const {session,first}=t;
  const pages:Page[]=[];
  const create=async(name:string)=>{
    const p=await h.contexts.get(name)!.newPage();pages.push(p);
    p.setDefaultTimeout(26000);p.setDefaultNavigationTimeout(95000);
    return p;
  };
  const shot=(p:Page,name:string)=>p.screenshot({path:path.join(out,name+".png")});
  const scope="?campaign="+f.campaignId+"&session="+session+"&scene="+first;
  const run=base+"/convergence/god/run-active"+scope+"&workspace=live";
  const play=(id:number)=>base+"/convergence/play?campaign="+f.campaignId+"&character="+id+"&tab=rolls";
  const api=base+"/api/tabletop/atlas"+scope;
  const peer=h.peerCharacterId!;
  await tacticalField(f.godId,h.worldId,f.campaignId,session,first);
  try{
    const god=await create("god"),a=await create("player"),b=await create("admin-player");
    await enter(god,run);await enter(a,play(f.heroId));await enter(b,play(peer));
    async function read(p:Page,id:number){
      const res=await p.request.get(api+(p===god?"&preview=":"&player=")+id);
      assert.ok(res.ok(),String(res.status()));
      const data:Board=await res.json();
      assert.equal(data.kind,"map");
      assert.equal(data.environment,undefined);
      assert.ok(!JSON.stringify(data).includes("PRIVATE-TABLETOP-BATTLE"));
      return data;
    }
    const panel=god.locator(".tt-sight");
    await click(god,"Visibility");
    const send=async(label:string)=>{
      const rev=Number(await panel.getAttribute("data-version"));
      await click(panel,label);
      await god.locator('.tt-sight[data-version="'+(rev+1)+'"]').waitFor();
    };
    const actor=panel.getByLabel("Who sees this?");
    const square=async(x:number,y:number,action:string)=>{
      const area=panel.getByLabel("Area action");
      if(!await area.isVisible())await panel.locator("summary").click();
      for(const pt of ["A","B"]){
        await panel.getByLabel(pt+" x",{exact:true}).fill(String(x));
        await panel.getByLabel(pt+" y",{exact:true}).fill(String(y));
      }
      await area.selectOption(action);await send("Apply area");
    };
    const start=await read(a,f.heroId);
    assert.ok(start.tokens.some(t=>t.id===peer));
    await actor.selectOption(String(f.heroId));
    await panel.locator('[name="mode"]').selectOption("manual");
    await send("Save visibility");
    const one=await read(a,f.heroId);
    assert.deepEqual(one.terrain.current,[400]);
    assert.ok(one.terrain.known.includes(401));
    assert.ok(!one.tokens.some(t=>t.id===peer));
    assert.ok((await read(b,peer)).tokens.some(t=>t.id===f.heroId));
    assert.deepEqual((await read(god,f.heroId)).terrain.personal,one.terrain.personal);
    await a.locator(".tt-token").nth(1).waitFor({state:"detached"});
    await shot(a,"01-remembered");
    complete("One Player on manual fog sees the last terrain without the occupant. Personal preview and independent automatic sight");
    await square(17,12,"show");
    assert.ok((await read(a,f.heroId)).tokens.some(t=>t.id===peer));
    await square(17,12,"hide");
    const hidden=await read(a,f.heroId);
    assert.ok(!hidden.terrain.known.includes(401));
    assert.ok(hidden.terrain.layers.every(l=>!l.tiles[401]));
    await square(20,12,"show");
    const wall=await read(a,f.heroId);
    assert.ok(wall.terrain.current.includes(404)&&!wall.terrain.personal.includes(404));
    await shot(god,"02-area");
    await enter(a,play(f.heroId));
    assert.deepEqual((await read(a,f.heroId)).terrain,wall.terrain);
    complete("Reveal, hide, wall, remembered ground and reconnect");
    await send("Use Scene fog and clear personal areas");
    await actor.selectOption("0");
    await panel.getByLabel("Share visible ground").check();
    await send("Save visibility");
    const shared=await read(a,f.heroId);
    assert.ok(shared.sharing&&shared.terrain.current.some(k=>!shared.terrain.personal.includes(k)));
    await click(panel,"Close");
    await god.getByLabel("Map focus").selectOption("p"+f.heroId);
    await god.getByText(/Party terrain/).waitFor();
    assert.equal(await god.getByRole("button",{name:"Visibility",exact:true}).count(),0);
    await shot(god,"03-preview");
    complete("Shared terrain, distinct direct masks and read-only Player perspective");
  }catch(error){
    for(const [i,p] of pages.entries())if(!p.isClosed()){
      await shot(p,"failed-"+i).catch(()=>{});
      console.log(i,await p.locator(".tt-sight").innerText({timeout:800}).catch(()=>"no panel"));
    }
    throw error;
  }finally{for(const p of pages)await p.close();}
}
