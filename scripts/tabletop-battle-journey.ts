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

export async function battleJourney(h:Harness,t:Table|Pick<Table,"session"|"first">,restart:()=>Promise<void>){
  const {pool,fixture:f,base,out,complete}=h;
  const {session,first}=t;
  const reward=h.stage.startsWith("AWARD")||h.stage==="IMPROVOPT";
  if(h.stage.startsWith("TACTIC")){
    await (await import("./tabletop-map-journey")).wardrobe(h);
    await pool.query("update items set weight=1,weight_unit='lb' where canonical_id='MAP-SWORD'");
  }
  const pace=h.stage.startsWith("PACE");
  const sentry=h.stage.startsWith("SENTRY");
  const automation=sentry||pace||h.stage.startsWith("AUTO");
  const swing=h.stage.startsWith("SWING");
  const injury=h.stage.startsWith("ARMOR");
  const claim=h.stage.startsWith("CLAIM");
  if(claim||injury)await pool.query("update items set weight=1,weight_unit='lb' where id=$1",[f.weaponId]);
  const pack=h.stage==="PACKOPT";
  if(pack){
    const {executeCommand}=await import("../src/features/tabletop-session/service");
    await executeCommand(f.godId,{campaign:f.campaignId,session,scene:first,request:crypto.randomUUID(),
      action:{kind:"material",type:"group",title:"Harbor watch",creature:f.templateId,quantity:4}});
  }
  const mapped=pack||sentry||claim||injury||swing||h.stage.startsWith("TACTIC");
  if(mapped){
    const {tacticalField}=await import("./tabletop-battle-map");
    const field=await tacticalField(f.godId,h.worldId,f.campaignId,session,first);
    if(claim){
      const {executeCommand}=await import("../src/features/tabletop-session/service");
      await executeCommand(f.godId,{campaign:f.campaignId,session,scene:first,playRevision:0,request:crypto.randomUUID(),
        action:{kind:"atlas",operation:{op:"place",...field,expected:1,character:h.peerCharacterId!,at:{x:18,y:12}}}});
      assert.ok("second" in t);
      await tacticalField(f.godId,h.worldId,f.campaignId,session,t.second);
    }
  }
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
  if(sentry){
    const {creatureAttack}=await import("../src/db/creature-schema");
    const {eq}=await import("drizzle-orm");
    const {emptyAttackAuthoring}=await import("../src/features/attacks/attack-authoring");
    await db.update(creatureAttack).set({authoring:{...emptyAttackAuthoring(),initiativeCost:4,mode:"melee",
      range:{unit:"feet",reach:5,short:null,medium:null,long:null},magical:false}}).where(eq(creatureAttack.creatureId,f.templateId));
  }
  const mask=h.stage.startsWith("MASK")?await (async()=>{
  const {createNpcDefinitionInTransaction}=await import("../src/features/campaigns/definition-constructor-service");
  const npc=await db.transaction(tx=>createNpcDefinitionInTransaction(tx,f.godId,{campaignId:f.campaignId,origin:"creature",
    buildMode:"detailed",sourceId:f.templateId,name:"Veiled lookout",roleLabel:"Guardian"}));
  const planned=Number((await pool.query("insert into campaign_session_encounter(campaign_id,session_id,scene_id,title,sequence_number,encounter_type,status,god_notes) values($1,$2,$3,'At the gate',12,'combat','planned','Secret passphrase') returning id",[f.campaignId,session,first])).rows[0].id);
  for(const [order,id] of [f.heroId,h.peerCharacterId!,npc].entries()){
    await pool.query("insert into campaign_session_encounter_participant(campaign_id,session_id,scene_id,encounter_id,character_id,sort_order) values($1,$2,$3,$4,$5,$6)",[f.campaignId,session,first,planned,id,order]);
  }
  return {npc,planned};
  })():undefined;
  const crossing=h.stage.startsWith("CROSS");
  if(crossing){
    const {campaignCharacterItem,campaignCharacterItemEquipmentState}=await import("../src/db/realm-schema");
    const characterId=h.peerCharacterId!,itemId=f.weaponId;
    await db.insert(campaignCharacterItem).values({characterId,itemId,quantity:1,unitCostCredits:0});
    await db.insert(campaignCharacterItemEquipmentState).values({characterId,itemId,state:"wielded",quantity:1});
  }
  const delayed=h.stage.startsWith("DELAY");
  if(injury)await db.transaction(async tx=>{
    const characterId=h.peerCharacterId!;
    const {armorLocation,armorLocationReference,armorProfile,item}=await import("../src/db/item-schema");
    const {campaignCharacterItem,campaignCharacterItemEquipmentState}=await import("../src/db/realm-schema");
    const [armor]=await tx.insert(item).values({canonicalId:"GREAVE-"+crypto.randomUUID().toUpperCase(),name:"Brass greave",catalogScope:"equipment",weight:1,weightUnit:"lb",
      equipmentGroup:"armor",recordType:"Armor",family:"Armor",category:"Armor",priceBasis:"unit"}).returning();
    const itemId=armor.id;
    await tx.insert(armorProfile).values({itemId,baseSoak:3,coverage:"Left Lower Leg"});
    await tx.insert(armorLocationReference).values({locationCode:"5",locationName:"Left Lower Leg",sortOrder:5}).onConflictDoNothing();
    await tx.insert(armorLocation).values({itemId,locationCode:"5"});
    await tx.insert(campaignCharacterItem).values({characterId,itemId,quantity:1,unitCostCredits:0});
    await tx.insert(campaignCharacterItemEquipmentState).values({characterId,itemId,state:"worn",quantity:1});
  });
  const power=injury||delayed||h.stage.startsWith("POWER");
  const suspend=h.stage.startsWith("CAST");
  if(delayed){
    const {campaignCharacterActiveHealthPool}=await import("../src/db/realm-schema");
    await db.insert(campaignCharacterActiveHealthPool).values({characterId:h.peerCharacterId!,poolKey:"torso",poolNameSnapshot:"Torso",damage:5});
  }
  if(power){
    const {itemPower,itemPowerEffect}=await import("../src/db/item-schema");
    const [smoke]=await db.insert(itemPower).values({itemId:f.weaponId,name:"Smoke",description:"A veil of smoke",trigger:"activated",
      activationLabel:"Release smoke",resourceCostKind:"none",resolutionMode:"automatic",initiativeCost:null,sortOrder:0}).returning();
    await db.insert(itemPowerEffect).values({itemPowerId:smoke.id,sortOrder:0,schemaVersion:2,
      effectJson:injury?{kind:"health.damage",amount:19,application:"localized"}:delayed?
        {kind:"health.heal",amount:1,scope:"full-body",timing:{mode:"over-time",frequency:"combat-rounds",applications:2,firstApplication:"next-interval"}}:
        {kind:"condition.apply",name:"Marked",description:"Marked by smoke",duration:{kind:"scene"}}});
  }
  const circle=h.stage.includes("CIRCLE");
  const adjustments=h.stage.startsWith("ADJUST");
  const magic=adjustments||suspend||circle||h.stage.startsWith("SPELL");
  if(magic){
    const {addScreenSpell}=await import("./fixtures/combat-screens-browser-fixture");
    await db.transaction(tx=>addScreenSpell(tx,f,circle));
  }
  const loading=h.stage.startsWith("LOAD");
  const abandon=h.stage.startsWith("ABANDON");
  const sustain=abandon||h.stage.startsWith("BURST");
  const fire=sustain||loading||h.stage.startsWith("FIRE")?await db.transaction(async tx=>{
    const {addScreenFirearm}=await import("./fixtures/combat-screens-browser-fixture");
    const added=await addScreenFirearm(tx,f);
    const {weaponProfile,weaponFiringMode}=await import("../src/db/item-schema");
    const {eq}=await import("drizzle-orm");
    await tx.update(weaponProfile).set({reloadType:"Single"}).where(eq(weaponProfile.itemId,added.gun.id));
    if(sustain){
      const [profile]=await tx.select({id:weaponProfile.id}).from(weaponProfile).where(eq(weaponProfile.itemId,added.gun.id));
      await tx.update(weaponFiringMode).set({name:"Bursts",normalizedName:"bursts",deliveryCadence:"sustained-per-initiative"})
        .where(eq(weaponFiringMode.weaponProfileId,profile.id));
    }
    return added;
  }):undefined;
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
    if(h.stage.startsWith("RULINGS")){
      await pool.query("insert into campaign_race(campaign_id,race_id,sort_order) select campaign_id,race_id,sort_order from campaign_allowed_race where campaign_id=$1 on conflict do nothing",[f.campaignId]);
      await pool.query("update campaign_character_profile set creation_completed_at=null,fate_points=null where character_id=$1",[f.heroId]);
      const settings=base+"/heavens/campaigns?campaign="+f.campaignId;
      const setPolicy=async (policy:string)=>{
        await god.goto(settings);
        const rules=god.locator(".campaign-editor");
        await rules.locator("select").filter({has:god.locator('option[value=Rolled],option:text-is("Rolled")')}).selectOption({label:"Rolled"});
        await rules.locator("select").filter({has:god.locator('option[value=half-up]')}).selectOption(policy);
        await click(god,"Save Campaign");
        await god.getByText(/was saved\./).first().waitFor();
        const receipt=await pool.query("select policy from campaign_fate_policy where campaign_id=$1",[f.campaignId]);
        assert.equal(receipt.rows[0].policy,policy);
      };
      await setPolicy("half-up");
      const character=base+"/realms/characters/"+f.heroId;
      await a.goto(character);
      await click(a,"Roll 1d10");
      await a.getByText(/on 1d10\. Saved/).first().waitFor();
      const readFate=async()=>(await pool.query("select r.face,r.award,r.policy,p.fate_points from character_fate_roll r join campaign_character_profile p using(character_id) where character_id=$1",[f.heroId])).rows;
      const result=await readFate();
      assert.equal(result.length,1);
      assert.equal(result[0].policy,"half-up");
      assert.equal(result[0].award,Math.ceil(result[0].face/2));
      assert.equal(result[0].fate_points,result[0].award);
      await setPolicy("full");
      await a.reload();
      await a.locator(".character-editor input").first().waitFor();
      assert.equal(await a.getByRole("button",{name:"Roll 1d10"}).count(),0);
      assert.deepEqual(await readFate(),result);
      complete("Campaign owner changed the award policy. Actual player d10, points and original policy survived reload.");
      await pool.query("update campaign_character_profile set creation_completed_at=now() where character_id=$1",[f.heroId]);
      await pool.query("insert into campaign_character_active_health(character_id,total_damage) values($1,9999) on conflict(character_id) do update set total_damage=9999",[peer]);
    }
    await enter(god,run);
    await click(god,"Start a fight");
    if(mask){
      await panel(god).getByLabel("Start from").selectOption(String(mask.planned));
      assert.equal(await panel(god).getByLabel("Encounter name").inputValue(),"At the gate");
      assert.ok(await panel(god).getByRole("checkbox",{name:"Veiled lookout",exact:true}).isChecked());
      assert.ok(await panel(god).getByRole("checkbox",{name:"Rowan",exact:true}).isChecked());
      await panel(god).getByRole("checkbox",{name:"Hidden",exact:true}).check();
    }
    await panel(god).getByRole("checkbox",{name:"Rowan",exact:true}).check();
    await panel(god).getByRole("checkbox",{name:"Second Voyager",exact:true}).check();
    if(automation||reward)await panel(god).locator('input[value="creature'+f.templateId+'"]').check();
    if(pack){
      const menu=panel(god);
      await click(menu,"Use Harbor watch × 4");
      const key="creature"+f.templateId;
      const amount=menu.locator('input[name="'+key+'quantity"]');
      assert.equal(await amount.inputValue(),"4");
      await amount.fill("2");
      assert.equal(await menu.locator('input[name="'+key+'-3-x"]').count(),0);
      await amount.fill("4");
      await menu.getByLabel("Find a participant").fill("Rowan");
      for(let i=0;i<4;i++){
        const prefix=i?key+"-"+i+"-":key;
        await menu.locator('input[name="'+prefix+'x"]').fill(String(14+i));
        await menu.locator('input[name="'+prefix+'y"]').fill("10");
      }
      await menu.getByLabel("Find a participant").fill("");
    }
    if(swing||sentry){
      const key="creature"+f.templateId;
      await panel(god).locator('input[value="'+key+'"]').check();
      await panel(god).locator('input[name="'+key+'x"]').fill("16");
      await panel(god).locator('input[name="'+key+'y"]').fill("11");
    }
    await shot(god,"01-start");
    await click(panel(god),"Start combat");
    const saved=await until(s=>s.actors.length===(pack?6:swing||automation||reward||mask?3:2));
    const [r1,r2]=saved.engine.participants.filter(p=>p.characterId>0);
    if(h.stage.startsWith("RULINGS")){
      assert.equal(saved.actors.find(p=>p.id===peer)?.unable,"dead");
      assert.equal(saved.engine.participants.find(p=>p.characterId===peer)?.participationStatus,"suspended");
      assert.equal((await pool.query("select total_damage from campaign_character_active_health where character_id=$1",[peer])).rows[0].total_damage,9999);
      complete("Existing lethal damage blocks combat at entry without deducting it again");
      return;
    }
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
    const response=await a.request.get(api+"&player="+f.heroId);
    if(response.status()!==200){
      // Repeat the same authorized read against this isolated fixture so
      // failures surface with the underlying error instead of a blank 404.
      const {mapRequest}=await import("../src/features/tabletop-map/read");
      const login=await pool.query("select id from session where user_id=$1 order by created_at desc limit 1",[f.playerId]);
      await mapRequest(f.playerId,login.rows[0].id,new URL(api+"&player="+f.heroId).searchParams);
    }
    assert.equal(response.status(),200);
    const view=await response.json();
    assert.equal(view.battle.setup,undefined);
    assert.equal(view.battle.participants.find((p:{id:number})=>p.id===peer).detail,undefined);
    complete((mapped?"Mapped":"Mapless")+" fight and authenticated participant isolation");
    if(h.stage.startsWith("EXPOSURE")){
      const pg=panel(god);
      const participant=pg.getByRole("button",{name:/Second Voyager/}).first();
      await participant.click();
      await pg.getByText("Manage participant",{exact:true}).click();
      await pg.locator('select').filter({has:god.locator('option[value="exposure"]')}).selectOption("exposure");
      const dose=pg.locator('form').filter({has:god.locator('select[name=substance]')});
      for(const [field,value] of Object.entries({source:String(f.heroId),substance:"venom",interval:"combat-rounds"}))
        await dose.locator('select[name="'+field+'"]').selectOption(value);
      for(const [field,value] of Object.entries({name:"Owned test dose",damage:"1",count:"3",reason:"Synthetic venom ruling"}))
        await dose.locator('[name="'+field+'"]').fill(value);
      await dose.locator('[name="immediate"]').check();
      await click(dose,"Record change");
      await until(s=>s.token!==saved.token);
      const after=await pool.query("select * from campaign_session_periodic_health_effect where encounter_id=$1",[saved.encounter]);
      assert.equal(after.rowCount,1);
      assert.equal(after.rows[0].source_kind,"venom");
      assert.equal(after.rows[0].remaining_applications,2);
      await enter(b,play(peer));
      const exposed=await (await b.request.get(api+"&player="+peer)).json();
      assert.doesNotMatch(JSON.stringify(exposed),/Owned test dose|Synthetic venom ruling/);
      complete("G.O.D. venom ruling for an exact participant, remaining applications and private player reconnect");
      return;
    }
    if(pack){
      const creatures=saved.actors.filter(p=>p.id<0);
      assert.equal(new Set(creatures.map(p=>p.id)).size,4);
      assert.deepEqual(creatures.map(p=>p.at?.x).sort(),[14,15,16,17]);
      assert.ok(creatures.every(p=>p.at?.y===10));
      assert.doesNotMatch(JSON.stringify(await (await a.request.get(api+"&player="+f.heroId)).json()),/Harbor watch/);
      await shot(god,"02-group");
      complete("Four distinct occurrences at four explicit squares from one prepared group. Quantity edits, search and private setup");
      return;
    }
    const closeStep=async(title:string,button:string)=>{
      const form=panel(god).locator("details").filter({has:god.locator("summary",{hasText:title})}).first();
      await form.locator("summary").first().click();
      assert.equal(await form.locator("[name=reason]").inputValue(),"");
      await form.locator("[name=reason]").fill("One shared period. All clear.");
      await click(form,button);
    };
    if(mask){
      assert.equal(saved.prepared,mask.planned);
      assert.notEqual(saved.encounter,mask.planned);
      const spy=saved.actors.find(a=>a.id===mask.npc);
      assert.ok(spy?.hidden&&spy.name==="Veiled lookout");
      const concealed=/Veiled lookout|Secret passphrase/;
      for(const [p,id] of [[a,f.heroId],[b,peer]] as const){
        const body=await (await p.request.get(api+"&player="+id)).json();
        assert.doesNotMatch(JSON.stringify(body),concealed);
        assert.equal(body.battle.participants.length,2);
        assert.equal((await p.request.get(api+"&preview="+id)).status(),404);
        assert.equal((await p.request.get(api+"&player="+id+"&focus="+mask.npc)).status(),404);
        assert.doesNotMatch(await p.locator("body").innerText(),concealed);
      }
      await panel(god).locator(".tb-list button").filter({hasText:"Veiled lookout"}).click();
      await god.getByLabel("Map focus").selectOption("p"+f.heroId);
      await panel(god).getByText(/^Rowan · active$/).waitFor();
      assert.doesNotMatch(await panel(god).innerText(),concealed);
      const preview=await (await god.request.get(api+"&preview="+f.heroId)).json();
      assert.deepEqual(preview.battle,view.battle);
      assert.deepEqual(await state(),saved);
      await shot(god,"02-preview");
      await god.getByLabel("Map focus").selectOption("");
      await panel(god).locator(".tb-list button").filter({hasText:"Veiled lookout"}).click();
      const detail=panel(god).locator("details").filter({has:god.locator("summary",{hasText:"Manage participant"})}).last();
      await detail.locator("summary").first().click();
      await click(detail,"Reveal");
      await until(s=>s.actors.some(a=>a.id===mask.npc&&!a.hidden));
      await panel(a).locator(".tb-list button").filter({hasText:"Veiled lookout"}).waitFor();
      await enter(b,play(peer));
      const visible=await (await b.request.get(api+"&player="+peer)).json();
      assert.ok(visible.battle.participants.some((p:{id:number})=>p.id===mask.npc));
      assert.doesNotMatch(JSON.stringify(visible),/Secret passphrase/);
      complete("Prepared roster and existing NPC. Two filtered Player payloads, denied alternate scopes, exact G.O.D. preview, reveal and reconnect");
      await closeStep("End encounter","End combat");
      await closeStep("Reconcile and return to exploration","Resume exploration");
      await until(s=>s.reconciled);
      assert.equal((await pool.query("select status from campaign_session_encounter where id=$1",[mask.planned])).rows[0].status,"planned");
      complete("Prepared source remains available after the separate fight closes");
      return;
    }
    if(reward){
      const pg=panel(god);
      const npc=saved.actors.find(a=>a.id<0)!;
      await pg.locator(".tb-list button").filter({hasText:npc.name}).click();
      const detail=pg.locator("details").filter({has:god.locator("summary",{hasText:"Manage participant"})}).last();
      await detail.locator("summary").first().click();
      await detail.getByRole("combobox",{name:"Change",exact:true}).selectOption("condition");
      await detail.locator("select[name=condition]").selectOption("incapacitated");
      await detail.locator("select[name=treatment]").selectOption("preserve");
      await detail.getByLabel("Reason for the record").fill("Taken alive at the gate.");
      await click(detail,"Record change");
      await pg.getByText(npc.name+" · incapacitated",{exact:true}).first().waitFor();
      const close=async(title:string,submit:string)=>{
        const wrap=pg.locator("details").filter({has:god.locator("summary",{hasText:title})}).first();
        await wrap.locator("summary").first().click();
        await wrap.locator("[name=reason]").fill("All clear in the market.");
        await click(wrap,submit);
      };
      await close("End encounter","End combat");
      await click(pg,"Review rewards and loot");
      await pg.getByLabel("Reward source").selectOption("creature:"+npc.id);
      await pg.getByRole("spinbutton",{name:"Creature XP"}).fill("5");
      await pg.getByRole("combobox",{name:"Credited Character",exact:true}).selectOption(String(f.heroId));
      for(const name of ["Rowan","Second Voyager"])await pg.getByRole("checkbox",{name,exact:true}).check();
      await pg.getByText("Rowan · 3 XP · 0 Fame",{exact:true}).first().waitFor();
      await pg.getByLabel("Reason for award").fill("Took the guard alive and protected the market.");
      await shot(god,"02-split");
      await click(pg,"Confirm award");
      await pg.getByRole("button",{name:"Review rewards and loot"}).waitFor();
      await enter(god,run);
      await click(pg,"Review rewards and loot");
      await pg.getByText("Rowan received 3 XP.",{exact:true}).waitFor();
      await pg.getByText("Second Voyager received 2 XP.",{exact:true}).waitFor();
      const paid=pg.locator('option[value="creature:'+npc.id+'"]');
      assert.ok(await paid.evaluate(option=>option instanceof HTMLOptionElement&&option.disabled&&option.matches(":disabled")));
      assert.match(await paid.innerText(),/Awarded/);
      await shot(god,"03-receipt");
      await enter(a,play(f.heroId));
      const response=await (await a.request.get(api+"&player="+f.heroId)).json();
      assert.ok(response.battle.events.some((e:{summary:string})=>e.summary==="Rowan · 3 XP · 0 Fame"));
      assert.ok(!JSON.stringify(response).includes("Took the guard alive"));
      assert.equal(await panel(a).getByRole("button",{name:"Review rewards and loot"}).count(),0);
      await close("Reconcile and return to exploration","Resume exploration");
      await until(s=>s.reconciled);
      const {readEncounterCloseoutInTransaction,lockEncounterCloseoutContextInTransaction}=await import("../src/features/tabletop-operations/encounter-closeout-service");
      const result=await db.transaction(async tx=>readEncounterCloseoutInTransaction(tx,await lockEncounterCloseoutContextInTransaction(tx,saved.encounter,f.godId)));
      assert.equal(result.encounter.status,"completed");
      assert.equal(result.rewards.length,2);
      complete("Explicit split, exact credit, immutable XP and private recipient receipt through reload and closeout");
      for(const [page,url] of [[god,run],[a,play(f.heroId)]] as const){
        await enter(page,url);
        await page.getByRole("heading",{name:"Playing without a map"}).waitFor();
        await click(page,"Past fights");
        const past=page.getByLabel("Past fights",{exact:true});
        await click(past,saved.title);
        const find=past.getByRole("searchbox");
        await find.fill("Rowan");
        await past.locator("summary").filter({hasText:"Rowan · 3 XP"}).first().click();
        await shot(page,page===god?"04-owner-history":"05-private-history");
        await find.fill("");
        if(page===a){
          assert.equal(await past.getByText("Full record",{exact:true}).count(),0);
          assert.ok(!(await past.textContent())?.includes("Second Voyager"));
          assert.ok(!(await past.textContent())?.includes("protected the market"));
        }else assert.ok((await past.textContent())?.includes("protected the market"));
      }
      const again=await db.transaction(async tx=>readEncounterCloseoutInTransaction(tx,await lockEncounterCloseoutContextInTransaction(tx,saved.encounter,f.godId)));
      assert.deepEqual(again.rewards,result.rewards);
      complete("Post-combat recall for both audiences without private evidence or new awards");
      return;
    }
    if(adjustments){
      const pg=panel(god);
      const detail=pg.locator("details").filter({has:god.locator("summary",{hasText:"Manage participant"})}).last();
      await detail.locator("summary").first().click();
      const change=detail.getByRole("combobox",{name:"Change",exact:true});
      const records=async(label:string,amount?:number)=>{
        await change.selectOption("correct");
        await click(detail,"Review saved records");
        const pick=detail.getByLabel("What needs correcting?");
        await pick.selectOption({label});
        if(amount!==undefined){
          await detail.getByRole("spinbutton").fill(String(amount));
          if(label.startsWith("Torso"))await detail.getByRole("checkbox").check();
        }else if(label==="Add condition"){
          await detail.getByLabel("Condition",{exact:true}).fill("Distracted");
          await detail.getByLabel("Description").fill("Watching the harbor.");
        }
        await detail.getByLabel("Why is this changing?").fill("G.O.D. review of notes.");
        if(amount===4)await shot(god,"02-review");
        await click(detail,"Save correction");
        await detail.locator("select:has(> option[value=correct]):has(> option:first-child:checked)").waitFor();
        assert.equal(await change.inputValue(),"");
      };
      await records("Torso damage · 0",4);
      await records("Spellcraft Mana spent · 0",2);
      await records("Add condition");
      await enter(a,play(f.heroId));
      const visible=await (await a.request.get(api+"&player="+f.heroId)).json();
      assert.ok(!JSON.stringify(visible).includes("G.O.D. review of notes."));
      await shot(a,"03-player");
      await records("Remove Distracted · G.O.D. combat adjustment");
      await records("Spellcraft Mana spent · 2",0);
      await records("Torso damage · 4",0);
      const after=(await state())!;
      assert.deepEqual(after.engine,saved.engine);
      const {history}=await import("../src/features/tabletop-battle/records");
      const changes=await db.transaction(tx=>history(tx,parent,saved.encounter));
      assert.equal(changes.flatMap(log=>log.events).filter(e=>e.private&&JSON.stringify(e.evidence).includes("G.O.D. review of notes.")).length,6);
      complete("Six attributed health, Mana and effect corrections, private reasons and unchanged action window");
      return;
    }
    if(automation){
      const pg=panel(god);
      const fold=async(p:Locator,title:string|RegExp)=>{
        const summary=p.locator("summary").filter({hasText:title}).first();
        const details=summary.locator("..");
        if(await details.getAttribute("open")===null)await summary.click();
        return details;
      };
      const save=async(parent:Locator,submit:string)=>{
        const button=parent.getByRole("button",{name:submit,exact:true});
        const form=button.locator("xpath=ancestor::form");
        await form.locator("input[name=reason]").fill("Training round");
        await button.click();
      };
      if(sentry){
        const foe=saved.actors.find(a=>a.id<0)!;
        for(const [p,id] of [[a,f.heroId],[b,peer]] as const){
          await enter(p,play(id));
          const mine=await fold(panel(p),"My standing orders");
          await mine.getByLabel("On my turn").selectOption(p===a?"hold":"pass");
          if(p===a)await mine.getByLabel("When attacked").selectOption("dodge");
          await click(mine,"Save my orders");
          await until(s=>!!s.control?.standing[id]);
        }
        await enter(god,run);
        const settings=await fold(pg,/^Automation ·/);
        const group=await fold(await fold(settings,"NPC and Creature orders"),"Give new orders");
        await group.locator('input[value="'+foe.id+'"]').check();
        await group.getByLabel("At their turn").selectOption("strike");
        await group.locator('input[name=foes][value="'+f.heroId+'"]').check();
        await save(group,"Assign orders");
        await settings.locator("summary").filter({hasText:foe.name}).waitFor();
        const modes=await fold(settings,"How much should run?");
        await modes.locator("select[name=preset]").selectOption("automatic");
        const overrides=await fold(modes,"Individual settings");
        await overrides.locator("select[name=damage]").selectOption("manual");
        await save(modes,"Save settings");
        await pg.locator("summary").filter({hasText:"Automation · Automatic"}).waitFor();
        await click(settings,"Run up to 8");
        await settings.getByText(/Manual action needed · Damage/).waitFor();
        const paid=await until(s=>s.work.some(w=>!!w.declaration));
        for(const [id,balance] of [[f.heroId,21],[peer,22],[foe.id,10]]){
          assert.equal(paid.engine.participants.find(p=>p.characterId===id)?.currentInitiative,balance);
        }
        assert.equal(paid.work.length,1);
        assert.equal(paid.work[0].plan,undefined);
        await shot(god,"02-before-damage");
        await click(pg,"Resolve actions");
        await until(s=>!!s.work[0].plan||!!s.work[0].defense?.length);
        const rolls=await pool.query("select visibility from campaign_session_roll where encounter_id=$1 order by id",[saved.encounter]);
        assert.deepEqual(rolls.rows.map(r=>r.visibility),["god-only","private"]);
        complete("Automated known melee strike, explicitly authorized held Dodge, exact balances and mandatory manual damage stop");
        return;
      }
      const add=await fold(pg,"Quick Add participant");
      await add.locator('input[value="creature'+f.templateId+'"]').check();
      await save(add,"Bring in participant");
      const added=await until(s=>s.actors.length===4);
      const enemies=added.actors.filter(a=>a.id<0);
      assert.equal(enemies.length,2);
      await pg.locator(".tb-list button").filter({hasText:enemies[1].name}).waitFor();
      const replay=(await import("./tabletop-battle-replay")).trace(added);
      if(pace){
        const inspect=async(name:string)=>pg.locator(".tb-list button").filter({hasText:name}).click();
        const holdBoth=async()=>{
          for(const npc of enemies){
            await inspect(npc.name);
            await choose(god,"Hold");
            if(npc===enemies[0])await pg.getByText(/Locked\. Waiting/).waitFor();
          }
        };
        const manage=async(name:string,change:string)=>{
          await inspect(name);
          const detail=await fold(pg,"Manage participant");
          await detail.getByRole("combobox",{name:"Change",exact:true}).selectOption(change);
          return detail;
        };
        await enter(a,play(f.heroId));
        await choose(a,"Hold");
        await panel(a).getByText(/Locked\. Waiting/).waitFor();
        await enter(b,play(peer));
        await choose(b,"Hold");
        await click(pg,"Advance Initiative");
        await pg.getByText(/^Round 1 · Initiative 14$/).waitFor();
        await holdBoth();
        await click(pg,"Next Round");
        replay.holdRound(await until(s=>s.engine.runtime.roundNumber===2));
        await pg.getByText(/^Round 2 · Initiative 44$/).waitFor();
        complete("Manual four-participant hold, Initiative carry and Round boundary match the independent replay");
        const correct=await manage("Second Voyager","balance");
        await correct.getByLabel("New balance").fill("-2");
        await save(correct,"Record change");
        const debt=await until(s=>s.engine.participants.some(p=>p.characterId===peer&&p.currentInitiative===-2));
        replay.run({kind:"adjust",actor:peer,delta:-46,reason:"Training round"});
        replay.compare(debt);
        for(const [i,label] of ["Signal","Raise flag"].entries()){
          const action=await manage("Rowan","offer");
          await action.getByLabel("What can they do?").fill(label);
          await action.getByLabel("Initiative cost").fill("4");
          await save(action,"Record change");
          await choose(a,label);
          replay.choose(f.heroId,{label,cost:4});
          const committed=await until(s=>s.engine.pendingActions.some(p=>p.label===label));
          replay.compare(committed);
          await click(pg,"Advance Initiative");
          const spent=await until(s=>s.engine.runtime.timelineInitiative===40-i*4);
          replay.run({kind:"advance"});
          replay.compare(spent);
          await pg.getByText(new RegExp("^Round 2 · Initiative "+(40-i*4)+"$")).waitFor();
        }
        await choose(a,"Hold");
        replay.choose(f.heroId,"hold");
        await click(pg,"Advance Initiative");
        replay.run({kind:"advance"});
        await pg.getByText(/^Round 2 · Initiative 28$/).waitFor();
        await holdBoth();
        for(const npc of enemies)replay.choose(npc.id,"hold");
        await click(pg,"Next Round");
        const third=await until(s=>s.engine.runtime.roundNumber===3);
        replay.run({kind:"round",closeHolds:true});
        replay.compare(third);
        await pg.getByText(/^Round 3 · Initiative 58$/).waitFor();
        assert.equal(third.engine.participants.find(p=>p.characterId===peer)?.currentInitiative,20);
        await shot(god,"02-three-rounds");
        complete("Two faster commitments, unbounded carry and recovery from minus two match the simulator at each commitment, payment and next Round");
        await closeStep("End encounter","End combat");
        await closeStep("Reconcile and return to exploration","Resume exploration");
        await until(s=>s.reconciled);
        complete("Multi-Round encounter closes with both Players and both Creature occurrences");
        return;
      }
      const settings=await fold(pg,/^Automation ·/);
      const orders=await fold(settings,"NPC and Creature orders");
      const group=await fold(orders,"Give new orders");
      for(const npc of enemies)await group.locator('input[value="'+npc.id+'"]').check();
      await group.getByLabel("At their turn").selectOption("hold");
      await save(group,"Assign orders");
      await until(s=>Object.keys(s.control?.actors??{}).length===2);
      await orders.locator("summary").filter({hasText:enemies[0].name}).waitFor();
      await click(settings,"Review next");
      await settings.getByText(/needs to choose/).waitFor();
      for(const [p,id] of [[a,f.heroId],[b,peer]] as const){
        await enter(p,play(id));
        const mine=await fold(panel(p),"My standing orders");
        await mine.getByLabel("On my turn").selectOption("hold");
        await click(mine,"Save my orders");
        await until(s=>s.control?.standing[id]?.ordinary==="hold");
        const body=await (await p.request.get(api+"&player="+id)).json();
        assert.equal(body.battle.automation,undefined);
        assert.deepEqual(body.battle.standing,{ordinary:"hold",reaction:"ask"});
      }
      await settings.getByText(/^Second Voyager · Hold/).waitFor();
      await click(settings,"Review next");
      await settings.getByText("Review before continuing.").waitFor();
      assert.equal((await state())!.sealed.length,0);
      await click(settings,"Approve one action");
      await until(s=>s.sealed.length===1);
      await settings.getByText(/^Applied · /).waitFor();
      complete("Creature group, personal standing orders, assisted preview, sealed approval and private projection");
      const modes=await fold(settings,"How much should run?");
      await modes.locator("select[name=preset]").selectOption("automatic");
      await save(modes,"Save settings");
      await until(s=>s.control?.settings.preset==="automatic");
      await pg.locator("summary").filter({hasText:"Automation · Automatic"}).waitFor();
      const who=await fold(orders,enemies[0].name);
      await save(who,"Take manual control");
      await who.getByRole("button",{name:"Restore orders"}).waitFor();
      await click(settings,"Run up to 8");
      await until(s=>s.engine.runtime.timelineInitiative===14);
      await settings.getByText(/Fixture Goblin .*needs to choose/).waitFor();
      await save(who,"Restore orders");
      await who.getByRole("button",{name:"Take manual control"}).waitFor();
      await click(settings,"Run up to 8");
      await until(s=>s.engine.participants.every(p=>p.participationStatus==="holding"));
      await settings.getByText(/Manual action needed · Next Round/).waitFor();
      await shot(god,"02-handoff");
      await click(pg,"Next Round");
      const second=await until(s=>s.engine.runtime.roundNumber===2);
      replay.holdRound(second);
      assert.ok(second.engine.participants.every(p=>p.currentInitiative===2*p.normalTotalInitiative));
      await pg.getByText(/^Round 2 · Initiative /).waitFor();
      complete("Control handoff, automatic progression and manual Round boundary with signed carry");
      await click(settings,"Run up to 8");
      await until(s=>s.sealed.length===1);
      await click(pg,"Pause fight");
      const paused=await until(s=>s.paused);
      await pg.getByRole("button",{name:"Resume fight"}).waitFor();
      await shot(god,"03-paused");
      await god.waitForTimeout(1800);
      assert.deepEqual(await state(),paused);
      await enter(a,play(f.heroId));
      const revoke=await fold(panel(a),"My standing orders");
      await revoke.getByLabel("On my turn").selectOption("ask");
      await click(revoke,"Save my orders");
      const revoked=await until(s=>!s.control?.standing[f.heroId]);
      assert.deepEqual(paused.engine,revoked.engine);
      await enter(god,run);
      await click(pg,"Resume fight");
      await until(s=>!s.paused);
      await pg.getByRole("button",{name:"Pause fight"}).waitFor();
      const restored=await fold(pg,/^Automation ·/);
      await click(restored,"Run up to 8");
      await restored.getByText(/Manual action needed · Next Round|Rowan needs to choose/).waitFor();
      complete("Facilitator pause during automatic run, revoke while paused, resume without losing or repeating actions");
      return;
    }
    const condition=async(op:"freeze"|"recover"|"condition",status="incapacitated")=>{
      const pg=panel(god);
      await pg.locator(".tb-list button").filter({hasText:"Rowan"}).click();
      const detail=pg.locator("details").filter({has:god.locator("summary",{hasText:"Manage participant"})}).last();
      if(!await detail.locator("select").first().isVisible())await detail.locator("summary").first().click();
      await detail.getByRole("combobox",{name:"Change",exact:true}).selectOption(op);
      if(sustain&&op==="freeze")await detail.getByLabel("Conscious and aware").check();
      if(op==="recover"){
        if(sustain)await detail.getByLabel("Physically able to stop").check();
      }
      if(op==="condition"){
        await detail.locator("select[name=condition]").selectOption(status);
        if(status==="incapacitated")await detail.locator("select[name=treatment]").selectOption("preserve");
      }
      await detail.getByLabel("Reason for the record").fill("The mist at the dock");
      await click(detail,"Record change");
    };
    if(power){
      const pg=panel(god),pa=panel(a);
      const detail=pg.locator("details").filter({has:god.locator("summary").filter({hasText:"Manage participant"})}).last();
      await detail.locator("summary").first().click();
      await detail.getByRole("combobox",{name:"Change",exact:true}).selectOption("sourceRule");
      await click(detail,"Check equipment and abilities");
      await detail.getByRole("combobox",{name:"What needs a ruling?",exact:true}).selectOption({label:"Fixture Shortsword · Smoke"});
      await detail.getByLabel("Missing Initiative cost").fill("3");
      await detail.getByLabel("Reason for the record").fill("Raise the blade to activate it.");
      await shot(god,"02-timing");
      await click(detail,"Record ruling");
      const ruled=await until(s=>s.token!==saved.token);
      assert.deepEqual(saved.engine,ruled.engine);
      await enter(a,play(f.heroId));
      await click(pa,"Weapons, items & powers");
      await pa.getByRole("combobox",{name:"Action source"}).selectOption({label:"Fixture Shortsword · Smoke"});
      await pa.getByRole("radio",{name:"Second Voyager"}).check();
      await click(pa,"Review action");
      await pa.getByText(/3 Initiative · 19 left/).waitFor();
      await pa.getByText(injury?"Effects · Base damage 19":delayed?"Effects · Base healing 1":"Effects · Apply Marked").waitFor();
      await shot(a,"03-preview");
      await click(pa,"Commit action");
      await pa.getByText(/Locked\. Waiting/).waitFor();
      await choose(b,"Hold");
      await until(s=>!!s.work[0]?.declaration);
      await click(panel(b),"Review responses");
      await click(panel(b),"No defense · 0 Initiative");
      await click(panel(b),"Confirm No defense");
      await click(pg,"Advance Initiative");
      await click(pg,"Resolve actions");
      if(injury){
        const ruling=pg.locator("details").filter({hasText:"Damage · Second Voyager · Needs a ruling"}).last();
        await ruling.locator("summary").first().click();
        await ruling.getByText(/Choose an authoritative hit location/).waitFor();
        await ruling.locator("select[name=decision]").selectOption("location");
        await ruling.locator("select[name=location]").selectOption("5");
        await ruling.getByLabel("Reason for the record").first().fill("A hit to the lower left leg");
        await click(ruling,"Review ruling");
        const result=pg.locator("details").filter({hasText:"Damage · Second Voyager · calculated"}).last();
        await result.locator("summary").first().waitFor();
        if(!await result.getByText(/Left Lower Leg · Damage 16/).isVisible())await result.locator("summary").first().click();
        await result.getByText(/Left Lower Leg · Damage 16 \(base 19\)/).waitFor();
        await shot(god,"04-worn-armor");
        const confirm=pg.locator("form").filter({hasText:"Remaining effects"});
        await confirm.getByRole("combobox").selectOption("approve");
        await confirm.getByLabel("Reason for the record").fill("Apply the protected hit once");
        await click(confirm,"Confirm decision");
      }
      const final=await until(s=>!!s.work[0]?.settled);
      const applied=await pool.query("select status,target_participant_id from campaign_session_encounter_effect where plan_id=$1",[final.work[0].plan]);
      assert.deepEqual(applied.rows,[{status:"applied",target_participant_id:peer}]);
      assert.equal((await pool.query("select id from campaign_session_roll where encounter_id=$1",[saved.encounter])).rowCount,0);
      if(injury){
        const health=async()=>assert.deepEqual((await pool.query("select pool_key,damage from campaign_character_active_health_pool where character_id=$1 and damage>0",[peer])).rows,[{pool_key:"leftLeg",damage:16}]);
        await health();
        await choose(a,"Pass");
        await until(s=>s.engine.participants.some(p=>p.characterId===f.heroId&&p.participationStatus==="passed"));
        await click(pg,"Next Round");
        const round=await until(s=>s.engine.runtime.roundNumber===2);
        const balance=round.engine.participants.find(p=>p.characterId===peer)!.currentInitiative;
        await enter(b,play(peer));
        const move=async()=>{
          await click(panel(b),"Move");
          await click(panel(b),"↑");
          await panel(b).getByText(new RegExp("3 ft · 3 Initiative · "+(balance-3)+" left")).waitFor();
          await panel(b).getByText(/One of two legs is incapacitated/).waitFor();
        };
        await move();
        await shot(b,"05-injured-preview");
        await click(panel(b),"Cancel");
        assert.deepEqual(await state(),round);
        await move();
        await click(panel(b),"Confirm move");
        await until(s=>s.engine.pendingActions.some(p=>p.actorCharacterId===peer&&p.status==="active"));
        await click(pg,"Advance Initiative");
        const progressed=await until(s=>s.engine.participants.some(p=>p.characterId===peer&&p.currentInitiative<balance));
        if(progressed.engine.pendingActions.some(p=>p.actorCharacterId===peer&&p.status==="active")){
          await choose(a,"Pass");
          await click(pg,"Advance Initiative");
        }
        const moved=await until(s=>s.actors.find(a=>a.id===peer)?.at?.y===11);
        assert.equal(moved.engine.participants.find(p=>p.characterId===peer)?.currentInitiative,balance-3);
        await health();
        complete("Location ruling applies worn protection once, left leg incapacity doubles raw movement before rounding, preview cancels and next Round charges three");
        return;
      }
      if(delayed){
        const check=async(round:number)=>{
          const receipt=await pool.query("select remaining_applications,status from campaign_session_periodic_health_effect where encounter_id=$1 and character_id=$2",[saved.encounter,peer]);
          assert.deepEqual(receipt.rows,[{remaining_applications:3-round,status:round===3?"completed":"active"}]);
          assert.equal((await pool.query("select damage from campaign_character_active_health_pool where character_id=$1 and pool_key='torso'",[peer])).rows[0].damage,6-round);
        };
        await condition("freeze");
        await until(s=>!!s.actors[0].frozen);
        await check(1);
        for(const round of [2,3]){
          await choose(b,"Pass");
          await until(s=>s.engine.participants.some(p=>p.characterId===peer&&p.participationStatus==="passed"));
          await enter(god,run);
          await click(pg,"Next Round");
          await pg.getByText(new RegExp("^Round "+round+" · Initiative")).waitFor();
          const current=await until(s=>s.engine.runtime.roundNumber===round);
          assert.equal(current.engine.participants.find(p=>p.characterId===f.heroId)?.currentInitiative,19);
          await check(round);
          await enter(b,play(peer));
          await check(round);
        }
        await shot(god,"04-released");
        await condition("recover");
        await until(s=>!s.actors[0].frozen);
        await condition("condition");
        const disabled=await until(s=>s.actors[0].unable==="incapacitated");
        await enter(a,play(f.heroId));
        assert.equal(await pa.getByRole("button",{name:"Hold",exact:true}).count(),0);
        await condition("condition","able");
        const recovered=await until(s=>!s.actors[0].unable);
        assert.equal(disabled.engine.participants[0].currentInitiative,recovered.engine.participants[0].currentInitiative);
        await check(3);
        complete("Independent healing across two Round boundaries, paralysis, no replay after reconnect, incapacity and return with preserved balance");
        return;
      }
      complete("G.O.D. supplies missing timing without advancing the clock. Player uses the activated item and applies one condition with no Roll");
      return;
    }
    if(magic){
      const {readActiveManaInTransaction}=await import("../src/features/active-state/active-mana-service");
      const mana=()=>db.transaction(async tx=>(await readActiveManaInTransaction(tx,f.heroId)).pools[0].currentMana);
      const pa=panel(a),pg=panel(god),amount=await mana(),cost=circle?7:3;
      let beforePreview=saved;
      if(circle&&mapped){
        await pa.getByText("Combat roll visibility",{exact:true}).click();
        const share=pa.locator("form").filter({has:a.locator('input[name="reader"]')});
        await share.locator("select[name=mode]").selectOption("selected");
        await share.locator("input[value='"+peer+"']").check();
        await click(share,"Save roll visibility");
        beforePreview=await until(s=>!!s.actors.find(member=>member.id===f.heroId)?.dice?.people.some(reader=>reader.id===peer));
        await enter(a,play(f.heroId));
      }
      const preview=async()=>{
        await click(pa,"Weapons, items & powers");
        await pa.getByRole("combobox",{name:"Action source"}).selectOption({label:"Screen Arc Bolt"});
        if(circle)await pa.getByText(/confirms who is in this area/).waitFor();
        else await pa.getByRole("radio",{name:"Second Voyager"}).check();
        await click(pa,"Review action");
        await pa.getByText("Spellcraft mana · "+cost,{exact:true}).waitFor();
      };
      await preview();
      await shot(a,"02-spell");
      await click(pa,"Cancel");assert.deepEqual(await state(),beforePreview);
      await preview();
      await click(pa,"Commit action");
      await pa.getByText(/Locked\. Waiting/).waitFor();
      assert.equal(await mana(),amount);
      assert.doesNotMatch(JSON.stringify((await (await god.request.get(api)).json()).battle),/Screen Arc Bolt|bolt-target/);
      await choose(b,"Hold");
      await until(s=>!!s.work[0]?.declaration);
      assert.equal(await mana(),amount-cost);
      const ready=await (await god.request.get(api)).json();
      for(const r of ready.battle.responses){
        if(r.review){
          const req=pg.locator("form").filter({hasText:"Record eligibility"}).first();
          await req.locator("select").selectOption("no");
          await req.getByLabel("Reason for the record").fill("Out of reach across the river");
          await click(req,"Record eligibility");
        }else{
          await click(panel(b),"Review responses");
          await click(panel(b),"No defense · 0 Initiative");
          await click(panel(b),"Confirm No defense");
        }
      }
      if(suspend){
        await pg.getByRole("button",{name:"Advance Initiative",disabled:false}).waitFor();
        await condition("freeze");
        const frozen=await until(s=>!!s.actors[0].frozen);
        assert.equal(frozen.actors[0].frozen?.action,frozen.work[0].id);
        await enter(a,play(f.heroId));
        assert.equal(await mana(),amount-cost);
        await shot(a,"03-suspended");
        await condition("recover");
        const restored=await until(s=>!s.actors[0].frozen);
        assert.equal(restored.work.length,1);
        assert.equal(restored.work[0].declaration,frozen.work[0].declaration);
      }
      await click(pg,"Advance Initiative");
      await pg.getByRole("button",{name:"Resolve actions"}).waitFor();
      if(circle&&mapped){
        const at=saved.actors.find(actor=>actor.id===peer)!.at!;
        for(const [field,value] of [["Left X",at.x],["Top Y",at.y],["Right X",at.x],["Bottom Y",at.y]] as const)
          await pg.getByLabel(field,{exact:true}).fill(String(value));
        await shot(god,"03-mapped-area");
      }else if(circle){
        const area=pg.locator("fieldset").filter({hasText:"I confirm the selection"});
        await area.getByRole("checkbox",{name:"Second Voyager"}).check();
        await area.getByRole("checkbox",{name:/I confirm/}).check();
        await shot(god,"03-area");
      }
      await click(pg,"Resolve actions");
      const final=await until(s=>!!s.work[0].plan);
      assert.equal((await pool.query("select id from campaign_session_roll where encounter_id=$1",[saved.encounter])).rowCount,1);
      assert.equal((await pool.query("select id from campaign_session_encounter_effect where plan_id=$1 and target_participant_id<>$2",[final.work[0].plan,peer])).rowCount,0);
      await enter(a,play(f.heroId));
      assert.equal(await mana(),amount-cost);
      if(circle&&mapped){
        await enter(b,play(peer));
        const fresh=await (await b.request.get(api+"&player="+peer)).json();
        assert.equal(fresh.battle.events.filter((e:{summary:string})=>/^Rowan rolled \d+\.$/.test(e.summary)).length,1);
        assert.doesNotMatch(JSON.stringify(fresh.battle.events),/readers|roller_character_id|originalTarget/);
        complete("Selected player received one spell roll on reconnect with no audience or raw targeting data");
      }
      assert.deepEqual(await state(),final);
      complete("Private "+(circle?"area":"targeted")+" spell preview and cancel, sealed choice, one Mana charge, one Roll, exact recipients and reload");
      return;
    }
    if(claim){
      assert.ok("characters" in t);
      const other=t.characters.get("extra-3")!;
      const c=await create("extra-3");
      const lighthouse=base+"/api/tabletop/atlas?campaign="+f.campaignId+"&session="+session+"&scene="+t.second+"&player="+other;
      const readOther=async()=>{
        const response=await c.request.get(lighthouse);
        assert.equal(response.status(),200);
        return response.json();
      };
      await enter(c,play(other));
      await c.getByText("Exploration is on hold. Your place is saved.").waitFor();
      const before=await readOther();
      assert.deepEqual(before.battle,{kind:"waiting"});
      assert.ok(before.play.paused);
      assert.equal(saved.actors.some(a=>a.id===other),false);
      await c.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
      await c.locator(".tt-viewport").press("ArrowRight");
      await shot(c,"02-lighthouse");
      for(const [page,direction] of [[b,"←"],[a,"→"]] as const){
        await click(panel(page),"Move");
        await click(panel(page),direction);
        await panel(page).getByText(/3 ft · 2 Initiative · 20 left/).waitFor();
        await click(panel(page),"Confirm move");
        if(page===b)await panel(b).getByText(/Locked\. Waiting/).waitFor();
      }
      await click(panel(god),"Advance Initiative");
      const at=await until(s=>s.engine.runtime.timelineInitiative===20);
      const rolls=await pool.query("select result_total,visibility from campaign_session_roll where encounter_id=$1 and label='Contested space'",[at.encounter]);
      assert.equal(rolls.rowCount,2);
      assert.equal(!!at.conflict,rolls.rows[0].result_total===rolls.rows[1].result_total);
      if(at.conflict){
        const menu=panel(god).locator("form").filter({hasText:"Tied claim"});
        await menu.getByRole("combobox").selectOption(String(peer));
        await menu.getByLabel("Reason for the record").fill("No defending occupant. Second Voyager takes the square.");
        await click(menu,"Resolve tie");
      }
      const final=await until(s=>!s.conflict&&s.actors.some(a=>a.at?.x===17));
      assert.equal(final.actors.filter(a=>a.at?.x===17).length,1);
      assert.ok(final.engine.participants.every(p=>p.currentInitiative===20));
      await shot(god,"03-contested");
      const waiting=await readOther();
      assert.deepEqual(waiting.center,before.center);
      assert.equal(waiting.step,before.step);
      assert.deepEqual(waiting.battle,before.battle);
      complete("Opposed claim with two paid steps and exactly one occupant. Lighthouse stays paused outside the encounter");
      await closeStep("End encounter","End combat");
      await closeStep("Reconcile and return to exploration","Resume exploration");
      await until(s=>s.reconciled);
      await enter(c,play(other));
      await c.locator('.tt-viewport [aria-busy="false"] canvas').waitFor();
      const after=await readOther();
      assert.equal(after.battle,undefined);
      assert.equal(after.play.paused,false);
      assert.deepEqual(after.center,before.center);
      await c.locator(".tt-viewport").press("ArrowRight");
      await c.waitForFunction(x=>document.querySelector("footer.tt-bar")?.textContent?.includes(x),String(before.center.x+1)+", "+before.center.y);
      const moved=await readOther();
      assert.equal(moved.step,before.step+1);
      complete("Separate Scene restored without movement or Initiative. One new exploration step after reconciliation");
      return;
    }
    if(fire){
      const pa=panel(a),pg=panel(god);
      const load=async()=>Number((await pool.query("select loaded_rounds from campaign_character_firearm_state where item_instance_id=$1",[fire.instance.id])).rows[0].loaded_rounds);
      if(abandon){
        await pg.locator(".tb-list button").filter({hasText:"Second Voyager"}).click();
        const menu=pg.locator("details").filter({has:god.locator("summary",{hasText:"Manage participant"})}).last();
        await menu.locator("summary").first().click();
        await menu.getByRole("combobox",{name:"Change",exact:true}).selectOption("balance");
        await menu.getByLabel("New balance").fill("21");
        await menu.getByLabel("Reason for the record").fill("Act just after Rowan");
        await click(menu,"Record change");
        await until(s=>s.engine.participants.some(p=>p.characterId===peer&&p.currentInitiative===21));
        await enter(a,play(f.heroId));
      }
      if(loading){
        for(const [i,name] of ["Unload","Load","Reload"].entries()){
          const before=await state();
          await click(pa,"Weapons, items & powers");
          const select=pa.getByRole("combobox",{name:"Action source"});
          const option=select.locator("option").filter({hasText:new RegExp("^"+name+" · Screen Pistol")});
          await select.selectOption({label:await option.innerText()});
          if(i)await pa.getByLabel("Rounds to load").fill(i===1?"2":"1");
          await click(pa,"Review action");
          await pa.getByRole("button",{name:"Commit action",exact:true}).waitFor();
          await pa.getByText(/loaded · .* loose/).waitFor();
          assert.deepEqual(await state(),before);
          await shot(a,"0"+(i+2)+"-"+name);
          await click(pa,"Commit action");
          if(!i){
            await pa.getByText(/Locked\. Waiting/).waitFor();
            await choose(b,"Hold");
          }
          await until(s=>s.work.length===i+1);
          for(let j=0;j<10;j++){
            const now=await state();
            if(now?.work[i].settled)break;
            const next=await (await god.request.get(api)).json();
            if(next.battle.responses.length){
              const req=pg.locator("form").filter({hasText:"Record eligibility"}).first();
              await req.locator("select").selectOption("no");
              await req.getByLabel("Reason for the record").fill("Cannot intervene from the opposite bank");
              await click(req,"Record eligibility");
            }else await click(pg,next.battle.next==="Resolve"?"Resolve actions":"Advance Initiative");
            await until(s=>s.token!==now?.token);
          }
          assert.equal((await state())?.work[i].settled,true);
          assert.equal(await load(),[0,2,3][i]);
          await enter(a,play(f.heroId));
        }
        complete("Three paid handling decisions through the interface with exact rounds before, during and after reloading");
        return;
      }
      await click(pa,"Weapons, items & powers");
      const options=pa.getByRole("combobox",{name:"Action source"});
      await options.selectOption(await options.locator("option").filter({hasText:/^Screen Pistol/}).innerText().then(label=>({label})));
      if(sustain)await pa.locator("input[name=duration]").fill("3");
      await pa.getByLabel("Distance (feet)").fill("10");
      await pa.getByRole("combobox",{name:"Target",exact:true}).selectOption(String(peer));
      await click(pa,"Review action");
      await click(pa,"Ask G.O.D. to confirm distance");
      await until(s=>s.distances?.length===1);
      const other=await (await b.request.get(api+"&player="+peer)).json();
      assert.doesNotMatch(JSON.stringify(other.battle),/Screen Pistol|10 feet/);
      const req=pg.locator("form").filter({hasText:"Record distance decision"});
      await req.getByRole("combobox").selectOption("yes");
      await req.getByLabel("Reason for the record").fill("Clear across the room");
      await shot(god,"02-range");
      await click(req,"Record distance decision");
      await click(pa,"Review approved shot");
      await pa.getByText(/3 loaded/).waitFor();
      assert.equal(await load(),3);
      await shot(a,"03-preview");
      await click(pa,"Commit action");
      if(abandon){
        await until(s=>s.work.some(w=>!!w.shot));
        await click(pg,"Advance Initiative");
        await until(s=>s.work.some(w=>w.portion));
        assert.equal(await load(),3);
        await enter(b,play(peer));
      }else{
        await pa.getByText(/Locked\. Waiting/).waitFor();
        await choose(b,"Hold");
      }
      await click(panel(b),"Review responses");
      await click(panel(b),"No defense · 0 Initiative");
      await click(panel(b),"Confirm No defense");
      const advance=async()=>{
        await pg.getByRole("button",{name:"Advance Initiative",disabled:false}).waitFor();
        await click(pg,"Advance Initiative");
      };
      if(abandon){
        await click(pg,"Resolve actions");
        await until(s=>s.work.some(w=>w.shot&&!w.portion));
        await choose(b,"Hold");
        await until(s=>s.engine.participants.some(p=>p.characterId===peer&&p.participationStatus==="holding"));
        await pg.getByRole("button",{name:"Advance Initiative",disabled:false}).waitFor();
        complete("First firing portion waits for a later defender, then releases the next decision");
      }else await advance();
      if(sustain){
        await until(s=>s.engine.pendingActions.some(p=>p.actorCharacterId===f.heroId&&p.initiativeSpent===1));
        assert.equal(await load(),2);
        await pg.getByText(/^Round 1 · Initiative 21$/).waitFor();
        await condition("freeze");
        await until(s=>!!s.actors.find(a=>a.id===f.heroId)?.frozen?.action);
        await enter(a,play(f.heroId));
        await pa.getByText(/1 spent · 2 left/).waitFor();
        await shot(a,"04-first-portion");
        if(abandon){
          await closeStep("End encounter","End combat");
          await until(s=>s.ended);
          await enter(god,run);
        }
        await condition("recover");
        await pa.getByRole("button",{name:"Continue",exact:true}).waitFor();
        await click(pa,abandon?"Abandon":"Continue");
        await until(s=>!s.actors.find(a=>a.id===f.heroId)?.disposition);
        if(abandon){
          await enter(a,play(f.heroId));
          assert.equal(await load(),2);
          assert.equal((await pool.query("select id from campaign_session_roll where encounter_id=$1",[saved.encounter])).rowCount,1);
          await closeStep("Reconcile and return to exploration","Resume exploration");
          await until(s=>s.reconciled);
          assert.equal(await load(),2);
          complete("Post-combat abandonment spends only the one completed firing portion and retains the Roll");
          return;
        }
        await advance();
        await until(s=>s.engine.pendingActions.some(p=>p.actorCharacterId===f.heroId&&p.initiativeSpent===2));
        assert.equal(await load(),1);
        // The recovery grant puts Rowan above the shared clock. Pay the next
        // point against his balance before the pointer can move again.
        await pg.getByText(/2 spent · 1 left/).waitFor();
        await advance();
      }
      await click(pg,"Resolve actions");
      const final=await until(s=>!!s.work[0].plan);
      assert.equal(await load(),sustain?0:2);
      assert.equal((await pool.query("select id from campaign_session_roll where encounter_id=$1",[saved.encounter])).rowCount,1);
      await enter(a,play(f.heroId));
      assert.equal(await load(),sustain?0:2);
      assert.deepEqual(await state(),final);
      complete(sustain?"Three separate firing portions around paralysis, recovery and explicit continuation retained one Roll":"Exact pistol, Player distance request, private G.O.D. confirmation, loaded ammunition preview, one cartridge fired, reload retained one Roll");
      return;
    }
    if(h.stage.startsWith("STRIKE")||swing||crossing){
      const foe=saved.actors.find(a=>a.id<0);
      const target=swing?foe!.id:peer;
      const blade=async(p=a,to=target)=>{
        await click(panel(p),"Weapons, items & powers");
        await panel(p).getByRole("combobox",{name:"Action source"}).selectOption({label:"Fixture Shortsword"});
        await panel(p).getByRole("combobox",{name:"Target",exact:true}).selectOption(String(to));
        await click(panel(p),"Review action");
        await panel(p).getByText(/4 Initiative · 18 left/).waitFor();
      };
      await blade();
      await shot(a,"02-attack-preview");
      await click(panel(a),"Cancel");assert.deepEqual(await state(),saved);
      await blade();
      await click(panel(a),"Commit action");
      await panel(a).getByText(/Locked\. Waiting/).waitFor();
      assert.deepEqual((await state())?.engine,saved.engine);
      const hidden=await (await god.request.get(api)).json();
      assert.doesNotMatch(JSON.stringify(hidden.battle),/Fixture Shortsword|stack:1/);
      if(crossing){
        await enter(b,play(peer));
        await blade(b,f.heroId);
        await click(panel(b),"Commit action");
        const both=await until(s=>s.work.length===2);
        assert.equal(both.engine.pendingActions.filter(p=>p.status==="active").length,2);
        await click(panel(god),"Advance Initiative");
        const ready=await until(s=>s.engine.runtime.timelineInitiative===18);
        assert.ok(ready.engine.participants.every(p=>p.currentInitiative===18));
        assert.ok(ready.engine.pendingActions.every(p=>p.status==="completed"));
        await click(panel(god),"Resolve actions");
        const result=await until(s=>s.work.every(w=>!!w.plan));
        assert.equal(new Set(result.work.map(w=>w.plan)).size,2);
        const plans=await pool.query("select declaration_id from campaign_session_encounter_effect_plan where encounter_id=$1",[result.encounter]);
        assert.deepEqual(new Set(plans.rows.map(r=>r.declaration_id)),new Set(result.work.map(w=>w.declaration)));
        await enter(god,run);
        await shot(god,"03-both-paid");
        assert.deepEqual(await state(),result);
        complete("Two independent attacks at one Initiative, two private commitments, both completed before consequences and retained across reload");
        return;
      }
      if(swing){
        const g=panel(god);
        const move=async(direction:string)=>{
          await click(panel(b),"Move");await click(panel(b),direction);await click(panel(b),"Confirm move");
        };
        const change=async(name:string,option:string)=>{
          await g.locator(".tb-list button").filter({hasText:name}).click();
          const detail=g.locator("details").filter({has:g.page().locator("summary",{hasText:"Manage participant"})}).last();
          if(!await detail.locator("select").first().isVisible())await detail.locator("summary").first().click();
          await detail.getByRole("combobox",{name:/Change/}).selectOption(option);
          if(option==="recover"){
            await detail.getByLabel("Physically able to stop").check();
          }
          await detail.getByLabel("Reason for the record").fill("At the river crossing");
          await click(detail,"Record change");
        };
        await move("↑");
        await until(s=>s.engine.pendingActions.length===2);
        await click(g,"Advance Initiative");
        await g.getByText("Round 1 · Initiative 20",{exact:true}).waitFor();
        await change("Rowan","freeze");
        const frozen=await until(s=>s.actors.some(a=>a.frozen?.action));
        assert.equal(frozen.engine.pendingActions.find(p=>p.actorCharacterId===f.heroId)?.initiativeSpent,2);
        await enter(god,run);
        await change(foe!.name,"leave");
        await until(s=>!!s.actors.find(a=>a.id===target)?.absent);
        await enter(b,play(peer));
        await move("←");
        await until(s=>s.engine.pendingActions.length===3);
        await click(g,"Advance Initiative");
        await g.getByText("Round 1 · Initiative 18",{exact:true}).waitFor();
        await choose(b,"Hold");
        await until(s=>s.engine.participants.some(p=>p.characterId===peer&&p.participationStatus==="holding"));
        await enter(god,run);
        await change("Rowan","recover");
        const awake=await until(s=>!s.actors.some(a=>a.frozen));
        assert.equal(awake.grants[0].amount,11);assert.ok(!awake.actors.some(a=>a.disposition));
        await click(g,"Advance Initiative");
        const contact=await until(s=>s.work[0].contact===peer);
        assert.equal(contact.work[0].review?.target,target);
        assert.equal(contact.engine.pendingActions.find(p=>p.actorCharacterId===f.heroId)?.initiativeSpent,4);
        await g.locator('select[name="answer"]').scrollIntoViewIfNeeded();
        await shot(god,"03-contact");
        await g.locator('select[name="answer"]').selectOption("yes");
        await g.locator(".tb-inspect input[name=reason]:visible").first().fill("Saw the swing");
        await click(g,"Record eligibility");
        await panel(b).getByRole("button",{name:"Review responses"}).waitFor();
        await enter(b,play(peer));
        await click(panel(b),"Review responses");
        await click(panel(b),"Dodge · 1 Initiative");
        await shot(b,"04-ally-defense");
        await click(panel(b),"Confirm Dodge");
        await until(s=>s.engine.participants.find(p=>p.characterId===peer)?.currentInitiative===17);
        await click(g,"Resolve actions");
        const resolved=await until(s=>!!s.work[0].plan);
        const effects=await pool.query("select target_participant_id target from campaign_session_encounter_effect where plan_id=$1",[resolved.work[0].plan]);
        assert.ok(effects.rows.length&&effects.rows.every(row=>row.target===peer));
        const rolls=await pool.query("select visibility from campaign_session_roll where encounter_id=$1",[saved.encounter]);
        assert.deepEqual(rolls.rows.map(r=>r.visibility),["private","private"]);
        complete("Paralysis, departure and an ally entering the original path, retained costs, one half-Round grant, confirmed awareness, reconnected Dodge and exact recipient");
        return;
      }
      await choose(b,"Hold");
      const waiting=await until(s=>s.work.some(w=>!!w.declaration));
      await panel(b).getByRole("button",{name:"Review responses"}).waitFor();
      await panel(god).getByText("Waiting for the Player.",{exact:true}).waitFor();
      assert.ok(await panel(god).getByRole("button",{name:"Advance Initiative"}).isDisabled());
      await enter(b,play(peer));assert.deepEqual(await state(),waiting);
      await click(panel(b),"Review responses");
      await panel(b).getByText(/No defense · 0 Initiative/).waitFor();
      await shot(b,"03-defense");
      await click(panel(b),"Dodge · 1 Initiative");
      await click(panel(b),"Confirm Dodge");
      await until(s=>s.engine.participants.find(p=>p.characterId===peer)?.currentInitiative===21);
      complete("Equipped weapon, private cancellation, sealed hold, reconnected defense and one-point Dodge");
      await click(panel(god),"Advance Initiative");
      await until(s=>s.engine.runtime.timelineInitiative===18);
      await click(panel(god),"Resolve actions");
      const settled=await until(s=>!!s.work[0].plan||!!s.work[0].defense?.length);
      await shot(god,"04-outcome");
      const rolls=await pool.query("select visibility from campaign_session_roll where encounter_id=$1",[saved.encounter]);
      assert.equal(rolls.rowCount,2);assert.ok(rolls.rows.every(p=>p.visibility==="private"));
      const outcome=settled.work[0];
      complete("Two private rolls with "+(outcome.settled?"settled effects":outcome.plan?"effect review":"exceptional defense review"));
      return;
    }
    if(mapped){
      await panel(a).getByText(/missing weights or partial increments/).waitFor();
      assert.equal(await panel(a).getByRole("button",{name:"Move",exact:true}).count(),0);
      await panel(god).getByRole("button",{name:/Rowan/}).first().click();
      await panel(god).getByText("Manage participant",{exact:true}).click();
      await panel(god).getByText(/Use Manage participant → Review uncertain carried weight/).waitFor();
      const loadPanel=panel(god).locator("details").filter({has:god.locator('option[value="load"]')}).last();
      await loadPanel.locator("select").filter({has:god.locator('option[value="load"]')}).selectOption("load");
      await loadPanel.locator('[name="value"]').fill("100");
      await loadPanel.locator('[name="reason"]').fill("Checked the complete synthetic load at the table");
      await click(loadPanel,"Record change");
      const permitted=await until(s=>s.actors.find(member=>member.id===f.heroId)?.load?.percent===100);
      await enter(a,play(f.heroId));
      await panel(a).getByText(/100% Movement/).waitFor();
      complete("Missing weights require an explicit G.O.D. ruling and the reviewed rate survives reconnect");
      const field=a.locator(".tt-viewport");
      await field.locator('[aria-busy="false"] canvas').waitFor();
      assert.doesNotMatch(JSON.stringify(view),/PRIVATE-TABLETOP|mechanics/);
      const diagonal=async()=>{
        await click(panel(a),"Move");
        const own=field.locator('.tt-token[data-own="true"]');
        const box=await own.boundingBox();
        const other=await field.locator('.tt-token[data-own="false"]').first().boundingBox();
        assert.ok(box&&other);
        const size=Math.abs(other.x-box.x);
        assert.ok(size>10);
        await a.mouse.click(box.x+box.width/2-2*size,box.y+box.height/2-2*size);
        await panel(a).getByText(/6 Initiative · 16 left/).waitFor();
      };
      const motion=await import("./tabletop-motion-journey");
      await motion.observe(b,peer);
      await diagonal();
      await shot(a,"02-map-preview");
      await click(panel(a),"Cancel");
      assert.deepEqual(await state(),permitted);
      await diagonal();
      await click(panel(a),"Confirm move");
      await panel(a).getByText(/Locked\. Waiting/).waitFor();
      await click(panel(b),"Move");await click(panel(b),"↑");
      await panel(b).getByText(/2 Initiative · 20 left/).waitFor();
      await click(panel(b),"Confirm move");
      await until(s=>s.engine.pendingActions.length===2);
      await click(panel(god),"Advance Initiative");
      const between=await until(s=>s.engine.runtime.timelineInitiative===20);
      assert.deepEqual(between.actors.find(x=>x.id===f.heroId)?.at,{x:16,y:12});
      assert.deepEqual(between.actors.find(x=>x.id===peer)?.at,{x:17,y:11});
      await panel(god).getByText("Round 1 · Initiative 20",{exact:true}).waitFor();
      await panel(god).getByRole("button",{name:/Rowan/}).click();
      await panel(god).getByText(/2 spent · 4 left/).waitFor();
      assert.deepEqual(await state(),between);
      const stop=panel(god).locator("details").filter({hasText:"Interrupt movement"}).first();
      await stop.locator("summary").first().click();
      await stop.locator("[name=reason]").fill("The bell rings.");
      await click(stop,"Stop movement");
      const stopped=await until(s=>s.engine.pendingActions.some(x=>x.status==="ended"));
      assert.equal(stopped.engine.participants.find(x=>x.characterId===f.heroId)?.currentInitiative,19);
      assert.deepEqual(stopped.actors.find(x=>x.id===f.heroId)?.at,{x:16,y:12});
      const live=await (await b.request.get(api+"&player="+peer)).json();
      assert.deepEqual(live.center,{x:17,y:11});
      await b.locator('.tt-map footer').filter({hasText:"17, 11 ·"}).waitFor();
      await b.waitForTimeout(350);
      await motion.result(b,out,"initiative-step");
      assert.deepEqual(live.tokens.find((person:{id:number})=>person.id===f.heroId).x,16);
      await a.locator('.tt-token[data-own=true][data-painted]').waitFor();
      await shot(god,"03-interrupted");
      complete("Mapped preview cancellation, two committed paths, real occupancy, diagonal interruption and exact remaining balance");
      await panel(b).getByRole("button",{name:/Rowan.*19/}).waitFor();
      await click(panel(b),"Grapple");
      await panel(b).getByLabel("Choose a target").selectOption(String(f.heroId));
      await click(panel(b),"Confirm Grapple");
      const step=async()=>click(panel(god),"Advance Initiative");
      await until(s=>s.work.some(w=>w.contest?.kind==="Grapple"));
      await step();
      await until(s=>s.engine.runtime.timelineInitiative===19);
      await choose(a,"Pass");
      await step();
      await panel(god).getByRole("combobox",{name:"Outcome"}).selectOption("yes");
      const rule=panel(god).locator("form").filter({hasText:"Record outcome"}).first();
      await rule.locator("[name=reason]").fill("Confirmed contact at the table.");
      await click(rule,"Record outcome");
      await until(s=>s.actors.some(p=>p.heldBy===peer));
      await panel(b).getByText("Round 1 · Initiative 18",{exact:true}).waitFor();
      await panel(b).getByText("Second Voyager established a hold.",{exact:false}).first().waitFor({state:"attached"});
      await choose(b,"Pass");
      await click(panel(god),"Next Round");
      await panel(a).getByText(/Round 2 · Initiative 41/).waitFor();
      await shot(a,"04-grappled");
      await choose(a,"Escape · Strength");
      await step();
      await until(s=>s.engine.runtime.timelineInitiative===40);
      await choose(b,"Pass");
      await step();
      const escaped=await until(s=>s.engine.runtime.timelineInitiative===39);
      assert.equal(escaped.engine.participants.find(p=>p.characterId===f.heroId)?.currentInitiative,39);
      const results=await pool.query("select roller_character_id,visibility from campaign_session_roll where encounter_id=$1 and label='Opposed Strength'",[saved.encounter]);
      assert.equal(results.rowCount,2);
      assert.ok(results.rows.every(p=>p.visibility==="private"));
      complete("Grapple reviewed on contact, opposed Strength escape charges two Initiative with two private ledger rolls");
      return;
    }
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
    await closeStep("End encounter","End combat");
    await closeStep("Reconcile and return to exploration","Resume exploration");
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
