import assert from "node:assert/strict";
import path from "node:path";
import type {Page,Locator} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {Battle} from "../src/features/tabletop-battle/state";

type Table=Awaited<ReturnType<typeof import("./tabletop-multiplayer-journey").seedTable>>;
const click=(p:Page|Locator,name:string)=>p.getByRole("button",{name,exact:true}).first().click();
const panel=(p:Page)=>p.locator(".tb-panel");

async function enter(p:Page,url:string){
  await p.goto(url);
  await p.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>Object.keys(b).some(k=>k.startsWith("__reactProps$"))));
  await p.locator(".tabletop-live-status--live").first().waitFor();
  const close=p.locator('.ct-tool:visible > header > button[aria-label^="Close "]');
  for(let count=await close.count();count>0;count--)await close.first().press("Enter");
  await click(p,"Map");
}

export async function battleJourney(h:Harness,t:Table,restart:()=>Promise<void>){
  const {pool,fixture:f,base,out,complete}=h;
  const {session,first}=t;
  const pages:Page[]=[];
  const create=async(name:string)=>{
    const p=await h.contexts.get(name)!.newPage();pages.push(p);
    p.setDefaultTimeout(26000);p.setDefaultNavigationTimeout(95000);
    p.on("response",r=>{if(r.status()>=500)console.log("SERVER",r.status(),new URL(r.url()).pathname);});
    return p;
  };
  const shot=(p:Page,name:string)=>p.screenshot({path:path.join(out,name+".png")});
  const {db}=await import("../src/db");
  const {current}=await import("../src/features/tabletop-battle/records");
  const state=()=>db.transaction(async tx=>(await current(tx,{user:f.godId,session,campaign:f.campaignId,scene:first}))?.data,
    {isolationLevel:"repeatable read",accessMode:"read only"});
  const until=async(fn:(b:Battle)=>boolean)=>{
    for(let i=0;i<120;i++){
      const b=await state();
      if(b&&fn(b))return b;
      await new Promise(r=>setTimeout(r,125));
    }
    throw Error("Missing committed state "+fn.toString());
  };
  const scope="?campaign="+f.campaignId+"&session="+session+"&scene="+first;
  const run=base+"/convergence/god/run-active"+scope+"&workspace=live";
  const play=(id:number)=>base+"/convergence/play?campaign="+f.campaignId+"&character="+id+"&tab=rolls";
  const api=base+"/api/tabletop/atlas"+scope;
  const peer=h.peerCharacterId!;
  const choose=async(p:Page,label:string)=>{
    await click(panel(p),label);
    await click(panel(p),"Confirm "+label);
  };
  try{
    const god=await create("god"),a=await create("player"),b=await create("admin-player");
    await enter(god,run);
    await click(god,"Start a fight");
    await panel(god).getByRole("checkbox",{name:"Rowan",exact:true}).check();
    await panel(god).getByRole("checkbox",{name:"Second Voyager",exact:true}).check();
    await shot(god,"01-start");
    await click(panel(god),"Start combat");
    const saved=await until(s=>s.actors.length===2);
    const [r1,r2]=saved.engine.participants;
    assert.equal(r1.currentInitiative,r2.currentInitiative);
    assert.equal(r1.currentInitiative,r1.normalTotalInitiative);
    const {assertCharacterCombatWritableInTransaction}=await import("../src/features/tabletop-operations/combat-freeze-service");
    const {assertNoActiveCombatCharacters}=await import("../src/features/convergence/noncombat-service");
    const {assertMechanicalWrite,withBattleRules}=await import("../src/features/tabletop-battle/authority");
    await assert.rejects(db.transaction(tx=>assertCharacterCombatWritableInTransaction(tx,f.heroId)),/Coming Soon/);
    await assert.rejects(db.transaction(tx=>assertNoActiveCombatCharacters(tx,[f.heroId])),/Coming Soon/);
    const parent={user:f.godId,session,campaign:f.campaignId,scene:first,status:"active" as const,sceneStatus:"active" as const};
    await db.transaction(async tx=>{
      const actual=await current(tx,parent,true);
      assert.ok(actual);
      await withBattleRules(tx,parent,actual.data,async()=>{
        await assertMechanicalWrite(tx,[f.heroId]);
        await assert.rejects(assertMechanicalWrite(tx,[f.defenderId]));
        await assert.rejects(db.transaction(other=>assertMechanicalWrite(other,[f.heroId])));
        await assert.rejects(assertNoActiveCombatCharacters(tx,[f.heroId]),/Coming Soon/);
      });
      await assert.rejects(assertMechanicalWrite(tx,[f.heroId]),/Coming Soon/);
      await assert.rejects(withBattleRules(tx,parent,{...actual.data,token:"foreign"},async()=>{}));
    });
    complete("Rebuilt resource scope excludes other transactions, other characters, stale authority and ordinary sheets");
    await enter(a,play(f.heroId));await enter(b,play(peer));
    assert.equal((await a.request.get(api+"&player="+peer)).status(),404);
    assert.equal((await a.request.get(api)).status(),404);
    const view=await (await a.request.get(api+"&player="+f.heroId)).json();
    assert.equal(view.battle.setup,undefined);
    assert.equal(view.battle.participants.find((p:{id:number})=>p.id===peer).detail,undefined);
    complete("Mapless fight and authenticated participant isolation");
    await choose(a,"Hold");
    const locked=await until(s=>s.sealed.length===1);
    assert.deepEqual(locked.engine,saved.engine);
    await enter(a,play(f.heroId));
    await panel(a).getByText(/Locked\. Waiting/).waitFor();
    await shot(a,"02-locked");
    await choose(b,"Pass");
    const result=await until(s=>s.engine.participants.every(p=>p.participationStatus!=="active"));
    assert.equal(result.engine.runtime.timelineInitiative,saved.engine.runtime.timelineInitiative);
    await click(panel(god),"Next Round");
    const second=await until(s=>s.engine.runtime.roundNumber===2);
    assert.ok(second.engine.participants.every(p=>p.currentInitiative===p.normalTotalInitiative*2));
    complete("Tied private decisions survive reload and bank both balances");
    await panel(god).getByText(/^Round 2 · Initiative /).waitFor();
    await click(panel(god),"Pause fight");
    const paused=await until(s=>s.paused);
    await panel(a).getByText("Paused",{exact:true}).first().waitFor();
    await shot(god,"03-paused");
    await Promise.all(pages.map(p=>p.waitForTimeout(1000)));
    await restart();
    assert.deepEqual(await state(),paused);
    await enter(god,run);
    await click(panel(god),"Resume fight");
    await until(s=>!s.paused);
    complete("Pause and owned restart preserve the complete combat record");
    for(const [title,button] of [["End encounter","End combat"],["Reconcile and return to exploration","Resume exploration"]]){
      const form=panel(god).locator("details").filter({has:god.locator("summary",{hasText:title})}).first();
      assert.equal(await form.getAttribute("open"),null);
      await form.locator("summary").first().click();
      assert.equal(await form.locator("[name=reason]").inputValue(),"");
      await form.locator("[name=reason]").fill("One shared period. All clear.");
      await click(form,button);
    }
    await until(s=>s.reconciled);
    assert.equal((await pool.query("select status from campaign_session_encounter where id=$1",[saved.encounter])).rows[0].status,"completed");
    await god.getByRole("button",{name:"Start a fight"}).waitFor();
    complete("Deliberate finish, reconciliation and return to exploration");
  }catch(error){
    for(const [i,p] of pages.entries())if(!p.isClosed()){
      await shot(p,"failed-"+i).catch(()=>{});
      console.log(i,await panel(p).innerText({timeout:1000}).catch(()=>"no panel"));
    }
    throw error;
  }finally{
    for(const p of pages)await p.close();
  }
}
