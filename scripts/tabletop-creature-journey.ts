import assert from "node:assert/strict";
import path from "node:path";
import {randomUUID} from "node:crypto";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
type Table=Awaited<ReturnType<typeof import("./tabletop-multiplayer-journey").seedTable>>;

export async function creatureJourney(h:Harness,t:Table,restart:()=>Promise<void>){
  const {pool,base,fixture:f,out,complete}=h;
  const {godId:owner,campaignId:campaign}=f;
  const {db}=await import("../src/db");
  const {saveCreatureSelection:save,readCreatureSelection:read}=await import("../src/features/campaigns/campaign-creature-service");
  const {createNpcDefinitionInTransaction}=await import("../src/features/campaigns/definition-constructor-service");
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const {lockOwnedEncounterRuntimeInTransaction:lock}=await import("../src/features/tabletop-operations/runtime-integration-service");
  const {spawnEncounterCreaturesInTransaction:arrive,listCreatureCatalogInTransaction:list}=await import("../src/features/tabletop-operations/creature-spawn-service");
  const one=async(s:string,...values:unknown[])=>{const r=await pool.query(s,values);assert.equal(r.rows.length,1);return r.rows[0];};
  const add=async(name:string,by=owner,family="Foxes",parent:number|null=null,canon=false)=>Number((await one(`insert into creatures
    (canonical_id,canonical_name,size,family,creature_type,parent_creature_id,created_by_user_id,description,is_system_canon,canon_marked_by_user_id,canon_marked_at)
    values ($1,$2,'Medium',$3,'Beast',$4,$5,'Tracks footprints at dusk.',$6,case when $6 then $5 else null end,case when $6 then now() else null end)
    returning id`,randomUUID().toUpperCase(),name,family,parent,by,canon)).id);
  const red=await add("Red fox",h.retained.godId,"Foxes",null,true),snow=await add("Snow fox",owner,"Foxes",red);
  const raven=await add("Raven",owner,"Birds"),privateId=await add("Private hare",h.retained.godId),old=await add("Old fox");
  await pool.query("update creatures set archived_at=now() where id=$1",[old]);
  const template=Number((await one("select min(creature_id) id from campaign_session_encounter_participant where encounter_id=$1",f.encounterId)).id);
  assert.ok(template);
  await pool.query("update creatures set created_by_user_id=$2,canonical_name='Harbor wolf',family='Wolves' where id=$1",[template,owner]);
  await pool.query("insert into skill(name,created_by_user_id,tier) values('Tracks in snow',$1,1)",[owner]);
  const page=await h.contexts.get("god")!.newPage();
  page.setDefaultTimeout(15000);
  const open=async(url:string)=>{const r=await page.goto(base+url,{timeout:90000,waitUntil:"domcontentloaded"});assert.equal(r?.status(),200);};
  const shot=async(name:string)=>{await page.screenshot({path:path.join(out,name+".png")});};
  const region=(name:string)=>page.getByRole("region",{name,exact:true});
  const all=region("All Creatures"),picked=region("Campaign Creatures"),selector=region("Creature availability");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const box=(name:string)=>all.getByRole("checkbox",{name:"Include "+name,exact:true});
  const sort=(ids:number[])=>[...ids].sort((a,b)=>a-b);
  const available=sort((await read(db,campaign))!.ids);
  assert.ok(available.includes(red)&&available.includes(template)&&available.includes(snow)&&!available.includes(old)&&!available.includes(privateId));
  const verify=async(id:number,ids:number[])=>{
    const row=await read(db,id);assert.ok(row&&row.revision>0);assert.deepEqual(sort(row.ids),sort(ids));
    const menu=await db.transaction(tx=>list(tx,owner,id));assert.deepEqual(sort(menu.map(e=>e.id)),sort(ids));
    return row;
  };
  const settings=async(id:number)=>{
    await open("/heavens/campaigns?campaign="+id);
    await page.locator(".campaign-tabs").getByRole("button",{name:"Creatures",exact:true}).click({timeout:45000});
    await all.waitFor();
  };
  const commit=async()=>{
    const submit=button("Save Campaign");
    await submit.click();
    await page.locator(".campaign-editor-header").getByText(/^Saved/).waitFor();
  };
  try{
    async function create(name:string,ids:number[],mode:"all"|"some"|"none"){
      await open("/heavens/campaigns/new");
      await all.waitFor({timeout:45000});
      await page.locator('input[name="name"]').fill(name);
      for(const field of ["attributePoints","skillPoints","maxStartingSkill","pointsToUnlockNextTier","maxPointsInSkill","startingCreditAmount","assignedFatePoints"]){
        await page.locator('input[name="'+field+'"]').fill("10");
      }
      assert.equal(await all.getByRole("checkbox",{checked:true}).count(),available.length);
      assert.doesNotMatch(await selector.innerText(),/Private hare|Old fox/);
      if(mode==="all"){
        const race=page.getByRole("checkbox",{name:/Select Screen Human restoration-main/}).first();
        await race.check();
        await selector.scrollIntoViewIfNeeded();
        await shot("01-all");
      }else{
        await button("Deselect All").click();
        if(mode==="some"){
          await all.getByLabel("Family").selectOption("Foxes");
          await all.getByLabel("Type").selectOption("Beast");
          await all.getByRole("searchbox").fill("snow");
          assert.match(await all.innerText(),/Variant of Red fox/);
          await all.getByRole("button",{name:"Preview Snow fox"}).click();
          const dialog=page.getByRole("dialog",{name:"Preview Snow fox"});
          await dialog.getByText("Tracks footprints at dusk.").waitFor();
          await shot("02-inspect");
          await dialog.getByRole("button",{name:"Add to Campaign"}).click();
          await dialog.getByRole("button",{name:"Close"}).click();
          assert.ok(await box("Snow fox").isChecked());
          await all.getByRole("searchbox").fill("");
          await all.getByRole("button",{name:"Add matches (2)"}).click();
          await picked.getByLabel("Family").selectOption("Foxes");
          await picked.getByRole("searchbox").fill("red");
          await picked.getByRole("button",{name:"Remove matches (1)"}).click();
          assert.equal(await box("Red fox").isChecked(),false);
          await picked.getByRole("button",{name:"Clear filters"}).click();
          await all.getByRole("button",{name:"Clear filters"}).click();
          await box("Raven").check();
          await selector.scrollIntoViewIfNeeded();await shot("03-selected");
        }else{
          await selector.getByText(/You can save with no Creatures/).waitFor();
          await selector.scrollIntoViewIfNeeded();await shot("04-none");
        }
      }
      await button("Create Campaign").click();
      await page.waitForURL(/\/heavens\?campaign=\d+/,{timeout:60000,waitUntil:"domcontentloaded"});
      const id=Number(new URL(page.url()).searchParams.get("campaign"));
      await verify(id,ids);
      complete("Created "+mode+" through campaign form and checked saved set and Encounter catalog");
      return id;
    }
    const full=await create("All trails",available,"all");
    const partial=await create("Snowfall",[snow,raven],"some");
    const empty=await create("Quiet coast",[],"none");
    await settings(empty);
    assert.equal(await picked.getByRole("checkbox").count(),0);
    await selector.getByRole("button",{name:/^Select All/}).click();
    assert.equal(await picked.getByRole("checkbox").count(),available.length);
    await button("Deselect All").click();
    await settings(partial);
    await picked.getByRole("checkbox",{name:"Remove Raven"}).click();
    await box("Red fox").check();
    await commit();await verify(partial,[red,snow]);await settings(partial);
    assert.ok(await box("Red fox").isChecked()&&await box("Snow fox").isChecked());
    await button("Allowed Races").click();await page.getByRole("heading",{name:/All Races/}).waitFor();
    await button("Allowed Skills").click();
    const findSkill=page.getByLabel("Find a Skill");
    await findSkill.fill("Tracks in snow");
    const skill=page.getByRole("checkbox",{name:/Tracks in snow/});
    await skill.uncheck();await commit();await settings(partial);
    await verify(partial,[red,snow]);await button("Allowed Skills").click();
    await findSkill.fill("Tracks in snow");assert.equal(await skill.isChecked(),false);
    await shot("05-skills");
    assert.equal(Number((await one("select count(*) n from campaign_race where campaign_id=$1",full)).n),1);
    await verify(full,available);await verify(empty,[]);
    complete("Reopen and edit independently, including zero, Race and Skill controls");
    const initial=await verify(partial,[red,snow]);
    await assert.rejects(db.transaction(tx=>save(tx,partial,f.playerId,false,initial)),/creator/);
    for(const id of [privateId,old])await assert.rejects(db.transaction(tx=>save(tx,partial,owner,false,{...initial,ids:[id]})),/active official/);
    await assert.rejects(db.transaction(tx=>save(tx,partial,owner,false,{...initial,revision:0})),/another tab/);
    await add("New fox",h.retained.godId,"Foxes",null,true);
    await verify(partial,[red,snow]);await verify(empty,[]);await verify(full,available);
    complete("Rejected private, archived, stale and non-manager settings. Publishing leaves explicit choices alone");
    await db.transaction(tx=>save(tx,campaign,owner,false,{revision:0,ids:available}));
    const encounter=Number((await one(`insert into campaign_session_encounter(campaign_id,session_id,scene_id,title,sequence_number)
      values($1,$2,$3,'Crossing',12) returning id`,campaign,t.session,t.first)).id);
    const npc=()=>db.transaction(tx=>createNpcDefinitionInTransaction(tx,owner,{campaignId:campaign,origin:"creature",
      buildMode:"detailed",sourceId:template,name:"Scout",roleLabel:"Guardian"}));
    const spawn=(requestKey:string)=>db.transaction(async tx=>arrive(tx,await lock(tx,encounter,owner),owner,
      {creatureId:template,quantity:1,joinInitiative:false,requestKey}));
    const group=(request:string)=>executeCommand(owner,{campaign,session:t.session,scene:t.first,request,
      action:{kind:"material",type:"group",title:"Lookout",creature:template}});
    const existing=await npc(),key=randomUUID(),arrival=await spawn(key);
    await group(randomUUID());
    const state=async()=>one(`select (select to_jsonb(p) from campaign_creature_npc_profile p where character_id=$1) individual,
      (select jsonb_agg(to_jsonb(p) order by participant_id) from campaign_session_encounter_participant p where campaign_id=$2) participants,
      (select jsonb_agg(to_jsonb(p) order by id) from tabletop_preparation p where campaign_id=$2) prepared,
      (select to_jsonb(s) from campaign_session s where id=$3) history,
      (select to_jsonb(c) from creatures c where id=$4) master`,existing,campaign,f.sessionId,template);
    const before=await state();assert.ok(before.history&&before.individual&&before.participants.length&&before.prepared.length&&before.master);
    await settings(campaign);
    // Combat's isolated fixture supplied a playable Race only. Complete the
    // existing Campaign Race requirement through the normal editor.
    await button("Allowed Races").click();
    await page.getByRole("region",{name:/^All Races/}).getByRole("checkbox",{name:/Select Screen Human restoration-main/}).check();
    await button("Creatures").click();
    await box("Harbor wolf").uncheck();
    await selector.getByText(/already in use/).waitFor();
    await selector.scrollIntoViewIfNeeded();await shot("06-preserve");
    await commit();
    await verify(campaign,available.filter(id=>id!==template));
    const denied=/unavailable for new use/;
    await assert.rejects(npc(),denied);await assert.rejects(spawn(randomUUID()),denied);await assert.rejects(group(randomUUID()),denied);
    assert.deepEqual(await spawn(key),arrival);
    assert.deepEqual(await state(),before);
    complete("Direct NPC, Encounter and preparation commands denied. Existing individual, arrivals, retries, master and completed history identical");
    const checkMenu=async(enabled:boolean)=>{
      await open("/convergence/god/prepare?campaign="+campaign+"&session="+t.session+"&scene="+t.first);
      const tool=page.getByRole("button",{name:"NPCs & Creatures"}).first();
      await tool.waitFor({timeout:45000});
      // Wait for the actual toolbar to hydrate before sending browser input.
      await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>
        b.textContent?.includes("NPCs & Creatures")&&Object.keys(b).some(k=>k.startsWith("__reactProps$"))));
      await tool.click();
      await page.waitForURL(/#workspace=npcs/);
      await page.getByText("Prepare a group or reinforcements",{exact:true}).first().click();
      const menu=page.locator('select[name="creature"]').first();
      await menu.waitFor();
      const options=await menu.textContent();assert.ok(options&&options.includes("Snow fox"));
      assert.equal(options.includes("Harbor wolf"),enabled);
      await menu.scrollIntoViewIfNeeded();
      await shot(enabled?"08-reenabled":"07-restricted");
      if(!enabled){
        const other=page.waitForEvent("popup");
        await page.getByRole("link",{name:/Choose Campaign Creatures/}).click();
        const tab=await other;
        await tab.getByRole("region",{name:"All Creatures"}).waitFor();
        assert.equal(await tab.getByRole("checkbox",{name:"Include Harbor wolf"}).isChecked(),false);
        await tab.close();
      }
    };
    await checkMenu(false);await page.goto("about:blank");await restart();
    await settings(campaign);assert.equal(await box("Harbor wolf").isChecked(),false);
    await box("Harbor wolf").check();await commit();await verify(campaign,available);
    await checkMenu(true);
    assert.deepEqual(await state(),before);
    await verify(empty,[]);await verify(partial,[red,snow]);
    complete("Native preparation selector follows exclusion and re-enable across application restart, no duplication");
    await pool.query("update creatures set archived_at=now() where id=$1",[snow]);
    await settings(partial);assert.equal(await box("Snow fox").count(),0);
    assert.match(await picked.innerText(),/Archived/);
    await page.setViewportSize({width:390,height:844});await picked.scrollIntoViewIfNeeded();await shot("09-phone");
    await picked.getByRole("checkbox",{name:"Remove Snow fox"}).click();await commit();await verify(partial,[red]);
    complete("Archived entries retain a removable reference without offering a new use");
  }catch(error){
    console.error(page.url(),(await page.locator("body").innerText().catch(()=>"")).slice(0,1800));
    await shot("interruption").catch(()=>{});throw error;
  }finally{await page.close();}
}
