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
export async function environmentJourney(h:Harness,t:Table,restart:()=>Promise<void>){
  const {fixture:f,base,out,complete}=h;
  const {session,first}=t;
  const pages:Page[]=[];
  const create=async(name:string)=>{
    const p=await h.contexts.get(name)!.newPage();pages.push(p);
    p.on("console",m=>{if(m.type()==="error"&&m.text().includes("Each child in a list"))h.errors.push(m.text());});
    p.setDefaultTimeout(26000);p.setDefaultNavigationTimeout(95000);
    return p;
  };
  const shot=(p:Page,name:string)=>p.screenshot({path:path.join(out,name+".png")});
  const scope="?campaign="+f.campaignId+"&session="+session+"&scene="+first;
  const run=base+"/convergence/god/run-active"+scope+"&workspace=live";
  const play=(id:number)=>base+"/convergence/play?campaign="+f.campaignId+"&character="+id+"&tab=rolls";
  const api=base+"/api/tabletop/atlas"+scope;
  const peer=h.peerCharacterId!;
  const field=await tacticalField(f.godId,h.worldId,f.campaignId,session,first);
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
    if(h.stage.startsWith("ASSIST")){
      await (await import("./tabletop-assisted-journey")).assisted(h,{session,scene:first,field,god,a,b,run,play,enter,read,restart});
      return;
    }
    if(h.stage.startsWith("QUEST")){
      const {passage}=await import("./tabletop-adventure");
      await passage(h,{god,field,origin:{x:16,y:12},scope:{campaign:f.campaignId,session,scene:first,playRevision:0},
        clients:[{p:a,id:f.heroId,user:f.playerId},{p:b,id:peer,user:"restoration-admin-player"}],run,play,table:enter,shot});
      return;
    }
    if(h.stage.startsWith("TRAP")){
      await god.getByRole("button",{name:/^Assisted ·/}).click();
      const panel=god.locator(".tt-hazards");
      await panel.locator("summary").first().click();
      async function add(x:number,name:string,damage:boolean){
        await panel.getByText("Add a hazard",{exact:true}).click();
        const form=panel.locator("form").filter({hasText:"Private source"});
        await form.locator("select[name=control]").selectOption("automatic");
        await form.getByLabel("Private source").fill("Secret "+name);
        await form.getByLabel("Name after discovery").fill(name);
        await form.getByLabel("What examination reveals").fill("There is a retaining pin");
        await form.getByLabel("Square x").fill(String(x));
        await form.getByLabel("Square y").fill("12");
        await form.getByLabel("When to trigger").selectOption("entry");
        if(damage){
          await form.getByLabel("Apply final damage").check();
          await form.getByLabel("Damage after defenses").fill("3");
        }
        await form.getByText("Repeated effects, tools and actions").click();
        await form.getByLabel("Detect",{exact:true}).check();
        await form.getByLabel("Disarm",{exact:true}).check();
        await form.getByLabel("Rule or ruling").fill("Source specifies the result");
        await click(form,"Place hazard");
        await panel.locator("summary").filter({hasText:"Secret "+name}).waitFor();
      }
      await add(15,"Grate",false);
      await add(14,"Hot stone",true);
      const hp=async()=>Number((await h.pool.query("select total_damage from campaign_character_active_health where character_id=$1",[f.heroId])).rows[0].total_damage);
      const initial=await hp();
      const {db}=await import("../src/db");
      const {readActiveHealthInTransaction}=await import("../src/features/active-state/active-health-service");
      const anatomy=await db.transaction(tx=>readActiveHealthInTransaction(tx,f.heroId,"race"));
      const keys=[...new Set(anatomy.anatomy.pools.map(p=>p.key))];
      assert.ok(keys.length>1);
      const damage=3*keys.length;
      const health=Number((await a.locator(".ct-hp").first().innerText()).match(/\d+/)?.[0]);
      assert.ok(!JSON.stringify(await read(a,f.heroId)).match(/Secret Grate|retaining pin|Hot stone/));
      await a.getByRole("button",{name:/^Nearby/}).click();
      const menu=a.locator(".tt-actions");
      await click(menu,"Search the area");
      await click(menu,"Examine");
      await menu.getByText("There is a retaining pin").waitFor();
      await shot(a,"01-examine");
      await click(menu,"Disarm");
      await menu.getByText(/Grate · Disarmed/).waitFor();
      await click(menu,"Close panel");
      complete("Private trap placement and detection, examination and disarm with the website controls");
      const move=async(x:number)=>{
        await a.locator(".tt-viewport").focus();
        await a.keyboard.press("ArrowLeft");
        await a.getByText(new RegExp(x+", 12 ·")).waitFor();
      };
      await move(15);assert.equal(await hp(),initial);
      await move(14);assert.equal(await hp(),initial+damage);
      await a.locator(".ct-hp").filter({hasText:"HP "+Math.max(0,health-damage)+" /"}).first().waitFor();
      const actual=(await db.transaction(tx=>readActiveHealthInTransaction(tx,f.heroId,"race"))).state;
      for(const key of keys)assert.equal(actual.pools.find(p=>p.poolKey===key)?.damage,(anatomy.state.pools.find(p=>p.poolKey===key)?.damage??0)+3);
      await shot(a,"02-stopped");
      await enter(a,play(f.heroId));assert.equal(await hp(),initial+damage);
      const records=await h.pool.query("select body from tabletop_moment where session_id=$1 and caption='Trap · Secret Hot stone'",[session]);
      assert.equal(records.rowCount,1);
      assert.match(records.rows[0].body,/3 damage/);
      assert.ok(!JSON.stringify(await read(b,peer)).includes("Secret Hot stone"));
      await shot(god,"03-traps");
      const {room}=await import("../src/features/tabletop-map/records");
      const {interactions}=await import("../src/features/tabletop-interaction/records");
      const host={campaign:f.campaignId,session,scene:first,user:f.godId};
      const hold=await db.transaction(async tx=>(await interactions(tx,host)).data.events![0]);
      assert.equal(hold.trigger,"applied");
      assert.ok((await read(a,f.heroId)).play.paused);
      const {executeCommand}=await import("../src/features/tabletop-session/service");
      await executeCommand(f.godId,{campaign:f.campaignId,session,scene:first,request:crypto.randomUUID(),playRevision:0,
        action:{kind:"hazard",order:{op:"adjudicate",event:hold.id,choice:"resume",reason:"Check the affected area"}}});
      assert.equal(await hp(),initial+damage);
      assert.equal((await read(a,f.heroId)).play.paused,false);
      const {enterHazards}=await import("../src/features/tabletop-environment/danger");
      await db.transaction(async tx=>{
        const c={user:f.godId,campaign:f.campaignId,scene:first,session};
        const board=(await room(tx,c))!.data;
        const scene=(await interactions(tx,c)).data;
        const trap=scene.hazards!.find(item=>item.name==="Secret Hot stone")!;
        const party=[f.heroId,peer].map(id=>({id,owner:board.locations[id].owner}));
        const location=board.locations[f.heroId];
        const source=trap.field!;
        // Exercise a repeatable area with two simultaneous entrants and one
        // large NPC whose footprint overlaps the edge. No browser bypasses.
        trap.field={...source,from:{x:location.x,y:0},to:{x:31,y:23}};
        Object.assign(trap,{state:"Armed",hits:0,once:false,damage:1});
        scene.hazards=[trap];
        scene.targets.push({type:"person",id:crypto.randomUUID(),version:1,name:"Sentry",saved:f.defenderId,
          description:"",contents:"",notes:"",visibility:"public",control:"default",width:2,height:1,
          where:{map:source.map,pin:source.pin,x:location.x-1,y:location.y},automatic:false,locked:false,open:false,
          deposit:false,take:false,readers:[],inspected:[],learned:[],lots:[]});
        const ids=[f.heroId,peer,f.defenderId];
        const totals=async()=>{
          const result=[];
          for(const id of ids){
            const hp=await readActiveHealthInTransaction(tx,id,"race");
            result.push({damage:hp.state.totalDamage,parts:new Set(hp.anatomy.pools.map(pool=>pool.key)).size});
          }
          return result;
        };
        const before=await totals(),triggered=new Set<string>();
        for(const member of party){
          const arrived=await enterHazards(tx,c,scene,member,source.map,board.locations[member.id],
            undefined,undefined,undefined,{party,room:board},triggered);
          assert.equal(arrived.stop,true);
        }
        assert.equal(trap.hits,1);
        assert.equal(scene.events?.filter(e=>e.trigger==="applied").length,2);
        const after=await totals();
        before.forEach((prev,i)=>assert.equal(after[i].damage,prev.damage+prev.parts));
      });
      complete("One repeatable area activation for two simultaneous entries plus a placed two-cell NPC, one application per body part");
      complete("Entering an armed area once causes three damage per part with source in the private Chronicle. The disarmed trap stays inert");
      return;
    }
    if(h.stage.startsWith("VEIL")){
      const {executeCommand}=await import("../src/features/tabletop-session/service");
      const {createNpcDefinitionInTransaction}=await import("../src/features/campaigns/definition-constructor-service");
      const {db}=await import("../src/db");
      const actor=await db.transaction(tx=>createNpcDefinitionInTransaction(tx,f.godId,{campaignId:f.campaignId,origin:"creature",
        buildMode:"detailed",sourceId:f.templateId,name:"Veiled lookout",roleLabel:"Guardian"}));
      const send=(action:object)=>executeCommand(f.godId,{campaign:f.campaignId,session,scene:first,playRevision:0,request:crypto.randomUUID(),action});
      const at={x:16,y:11};
      await send({kind:"interact",operation:{op:"configure",type:"person",where:{...field,...at},
        name:"Veiled lookout",person:{npc:actor,role:"Guardian",relationships:"",choices:[]},
        description:"",contents:"",notes:"Secret password",visibility:"discoverable",readers:[],control:"default",
        width:1,height:1,automatic:false,locked:false,open:false,deposit:false,take:false}});
      const manager:Board=await (await god.request.get(api)).json();
      const target=manager.activity.manager!.targets.find(t=>t.person?.npc===actor)!.id;
      await send({kind:"interact",operation:{op:"discovery",order:{act:"set",trigger:"search",label:"Secret password",
        policy:"grant",clue:"A lookout at the gate",field:{...field,at,radius:3},share:false,target,
        room:{from:{x:15,y:9},to:{x:17,y:10}}}}});
      const secret=15+32*10;
      assert.ok(!(await read(a,f.heroId)).terrain.known.includes(secret));
      await a.getByRole("button",{name:/^Nearby/}).click();
      await click(a.locator(".tt-actions"),"Search the area");
      await a.getByText(/Discovery · A lookout/).waitFor();
      await click(a.locator(".tt-actions"),"Close panel");
      assert.ok((await read(a,f.heroId)).terrain.personal.includes(secret));
      assert.ok(!(await read(b,peer)).terrain.known.includes(secret));
      complete("An individual discovery unlocks a private room without revealing it to the other observer");
      await send({kind:"battle",order:{op:"start",...field,title:"The watch",people:[
        ...[f.heroId,peer].map(character=>({character,side:"ally",width:1,height:1,hidden:false})),
        {character:actor,side:"enemy",width:1,height:1,hidden:true}]}});
      const firstView=await read(a,f.heroId),second=await read(b,peer);
      assert.ok(firstView.battle?.kind==="battle"&&firstView.battle.participants.some(p=>p.id===actor));
      assert.ok(second.battle?.kind==="battle"&&!JSON.stringify(second).includes("Veiled lookout"));
      assert.ok(!JSON.stringify(firstView).includes("Secret password"));
      await a.locator(".tt-token").filter({hasText:"Veiled lookout"}).waitFor();
      await shot(a,"01-aware");
      await shot(b,"02-unaware");
      complete("Hidden Creature keeps individual discovery through entry into combat. No duplicate interaction marker or private NPC name");
      const {getPixelMap,changePixelMap}=await import("../src/features/worlds/pixel-map-service");
      const {document,bodies}=await getPixelMap(f.godId,h.worldId,field.map);
      await changePixelMap(f.godId,h.worldId,{action:"save",revision:1,mapId:field.map,requestId:crypto.randomUUID(),
        name:"Harbor crossing",description:"After the tide",geographyId:null,protected:false,document,bodies});
      const record=async(subject:string)=>(await h.pool.query("select details from tabletop_map_state where campaign_id=$1 and subject=$2",[f.campaignId,subject])).rows[0].details;
      const {current}=await import("../src/features/tabletop-battle/records");
      const battle=async()=> (await db.transaction(tx=>current(tx,{user:f.godId,campaign:f.campaignId,session,scene:first})))!.data;
      const before=await battle();
      const approve={kind:"atlas",operation:{op:"approve",expected:1,confirm:true,settings:{map:field.map,world:h.worldId,revision:2,
        entry:{x:16,y:12},sight:8,floor:"open",camera:"explore",label:"Harbor crossing"}}};
      await executeCommand(f.godId,{campaign:f.campaignId,request:crypto.randomUUID(),action:approve});
      const after=await battle();
      assert.notEqual(after.token,before.token);
      assert.equal(after.field?.pin,2);
      assert.deepEqual(after.engine,before.engine);
      const retained=await record("scene:"+first+":interactions");
      assert.equal(retained.targets[0].where.pin,2);
      assert.equal(retained.secrets[0].field.pin,2);
      await assert.rejects(send({kind:"battle",token:before.token,order:{op:"pause",paused:true}}));
      await enter(a,play(f.heroId));
      const updated=await read(a,f.heroId);
      assert.equal(updated.atlasRevision,2);
      assert.ok(updated.terrain.known.includes(secret)&&updated.battle?.kind==="battle"&&updated.battle.participants.some(p=>p.id===actor));
      assert.ok(!JSON.stringify(await read(b,peer)).includes("Veiled lookout"));
      complete("Republishing compatible geometry retains memory, private discovery and combat, rotates stale orders and updates the interaction pins");
      const scope={campaign:f.campaignId,session,scene:first,playRevision:0};
      const context={...scope,user:f.godId,status:"active" as const,sceneStatus:"active" as const};
      const reason="A blinding flash";
      const light=async(order:object)=>{
        const next:Board=await (await god.request.get(api)).json();
        await send({kind:"environment",map:field.map,pin:2,revision:next.environment!.state.revision,order});
      };
      await light({op:"fog",share:true,mode:"automatic",markers:true});
      await light({op:"senses",character:f.heroId,range:0,night:0,reason});
      const shared=await read(a,f.heroId),guard=at.y*32+at.x;
      assert.ok(shared.terrain.known.includes(guard)&&!shared.terrain.personal.includes(guard));
      assert.ok(shared.battle?.kind==="battle"&&!shared.battle.participants.some(p=>p.id===actor));
      const {list,inspectSource}=await import("../src/features/tabletop-battle/source");
      const {withBattleRules}=await import("../src/features/tabletop-battle/authority");
      const player={...context,user:f.playerId,player:f.heroId};
      const live=await battle();
      const blade=(await db.transaction(tx=>list(tx,player,live,f.heroId))).options.find(o=>o.name==="Fixture Shortsword")!;
      const inspect=async()=>{
        const s=await battle();
        return db.transaction(tx=>withBattleRules(tx,player,s,()=>inspectSource(tx,player,s,f.heroId,{target:actor,key:blade.key})));
      };
      await assert.rejects(inspect(),/visible target/);
      await light({op:"ordinary",character:f.heroId});
      assert.equal((await inspect()).review?.name,"Fixture Shortsword");
      complete("Even an identified target on shared terrain cannot be attacked without personal sight. Restoring vision permits review");
      await light({op:"senses",character:actor,range:0,night:0,reason});
      const issue=async(order:object,id?:number)=>executeCommand(id===peer?"restoration-admin-player":id?f.playerId:f.godId,
        {...scope,player:id,request:crypto.randomUUID(),action:{kind:"battle",token:(await battle()).token,order}});
      await issue({op:"assign",actors:[actor],behavior:"approach",reaction:"decline",foes:[f.heroId],overrides:{},reason});
      for(const id of [f.heroId,peer])await issue({op:"choose",actor:id,pick:{source:"hold"}},id);
      await issue({op:"step"});
      const {proposal}=await import("../src/features/tabletop-battle/automation");
      const prior=await battle();
      await assert.rejects(db.transaction(tx=>proposal(tx,context,prior,0)),/No known opponent is in sight/);
      assert.deepEqual(await battle(),prior);
      complete("Automatic pursuit cannot use the party’s knowledge or a hidden coordinate to move the sentry");
      return;
    }
    if(h.stage.startsWith("CLUE")){
      const menu=god.locator(".tt-actions");
      await god.getByRole("button",{name:/^Assisted ·/}).click();
      await (await import("./tabletop-living-journey")).configureInteractions(god,"review",true);
      await menu.getByText("Discoveries and sounds",{exact:true}).click();
      await menu.getByText("New discovery",{exact:true}).click();
      const form=menu.locator("form").filter({hasText:"Save discovery"});
      async function add(title:string,trigger:string,clue:string,policy:string){
        await form.getByLabel("Private name").fill(title);
        await form.getByLabel("Clue to share").fill(clue);
        await form.getByLabel("When to check").selectOption(trigger);
        await form.getByLabel("Origin x").fill("16");
        await form.getByLabel("Origin y").fill("12");
        await form.getByLabel("Range in squares").fill("0");
        await form.getByLabel("Decision").selectOption(policy);
        if(policy==="check")await form.getByLabel("Attribute or Skill").selectOption("WIS");
        await click(form,"Save discovery");
        await menu.locator("summary").filter({hasText:title}).waitFor();
      }
      const count=async(title:string)=>Number((await h.pool.query(`select count(*) n from campaign_session_called_check_batch b
        join campaign_session_called_check_request r on r.batch_id=b.id where b.session_id=$1 and b.purpose=$2 and b.visibility='god-only' and r.roll_id is not null`,[session,title])).rows[0].n);
      await add("Private floor test","passive","The floor is uneven","check");
      assert.equal(await count("Private floor test"),1);
      await add("Boots of the lookout","sound","You hear boots on stone","grant");
      await add("Heraldry test","search","A faint crest","check");
      assert.equal(await count("Heraldry test"),0);
      const own=await read(a,f.heroId);
      assert.ok(own.activity.clues.includes("You hear boots on stone"));
      for(const v of [own,await read(b,peer),await read(god,f.heroId)]){
        assert.ok(!JSON.stringify(v).match(/Heraldry test|Boots of the lookout|Private floor test/));
      }
      assert.deepEqual((await read(b,peer)).activity.clues,[]);
      await shot(god,"01-hidden");
      complete("Private passive Called Check and one-character sound reveal no source identity to Players");
      const search=async()=>{
        await a.getByRole("button",{name:/^Nearby/}).click();
        const menu=a.locator(".tt-actions");
        await menu.getByText(/You hear boots/).waitFor();
        await click(menu,"Search the area");
        await menu.getByText(/You search the area/).waitFor();
        await shot(a,"02-find");
        await click(menu,"Close panel");
      };
      await search();
      await enter(a,play(f.heroId));await search();
      assert.equal(await count("Heraldry test"),1);
      const {readPlayerCalledCheckSessionWorkspaceInTransaction:checks}=await import("../src/features/tabletop-operations/called-check-service");
      const {db}=await import("../src/db");
      const history=await db.transaction(tx=>checks(tx,session,f.heroId,f.playerId));
      assert.ok(history&&!JSON.stringify(history).match(/Heraldry test|Private floor test/));
      complete("Search, reconnect, no second percentile check and no secret in recipient check history");
      return;
    }
    const panel=god.locator(".tt-sight");
    await click(god,"Visibility");
    const send=async(label:string)=>{
      const rev=Number(await panel.getAttribute("data-version"));
      await click(panel,label);
      await god.locator('.tt-sight[data-version="'+(rev+1)+'"]').waitFor();
    };
    if(h.stage.startsWith("LIGHT")){
      await click(panel,"Lighting");
      await send("Make surroundings dark");
      assert.deepEqual((await read(a,f.heroId)).terrain.personal,[400]);
      await panel.getByText("Character and Creature sight",{exact:true}).click();
      await panel.getByLabel("Observer").selectOption(String(peer));
      await panel.getByLabel("Sight in darkness").fill("3");
      await panel.getByLabel("Sense or ruling").fill("The lookout can see in the passage");
      await send("Set sight");
      const sight=await read(b,peer);
      assert.ok(sight.dim.includes(400)&&sight.tokens.some(t=>t.id===f.heroId));
      assert.ok(!(await read(a,f.heroId)).tokens.some(t=>t.id===peer));
      complete("Personal dark sight is independent and follows only the configured range");
      await panel.getByText("Add a light or darkness",{exact:true}).click();
      await panel.locator('select[name="source"]').selectOption("Lantern");
      await panel.getByLabel("Name for the carrier").fill("Harbor lamp");
      await panel.getByLabel("Radius in squares").fill("3");
      await panel.locator('select[name="carrier"]').selectOption(String(f.heroId));
      await panel.getByLabel("Effect or ruling").fill("PRIVATE light ruling");
      await panel.getByLabel("Active",{exact:true}).uncheck();
      await send("Add source");
      assert.equal((await read(b,peer)).lights.length,0);
      assert.ok(!JSON.stringify(await read(a,f.heroId)).includes("PRIVATE light ruling"));
      await click(a,"Activate Harbor lamp");
      await a.getByRole("button",{name:"Extinguish Harbor lamp"}).waitFor();
      const lit=await read(a,f.heroId);
      assert.ok(lit.terrain.personal.includes(403)&&!lit.terrain.personal.includes(396));
      await shot(a,"01-lantern");
      await a.locator(".tt-viewport").focus();
      await a.keyboard.press("ArrowLeft");
      await a.getByText(/15, 12 ·/).waitFor();
      const moved=await read(a,f.heroId);
      assert.ok(!moved.terrain.personal.includes(403)&&moved.terrain.personal.includes(396));
      assert.ok(moved.terrain.known.includes(403));
      await shot(a,"02-moving");
      complete("Carried light illuminates the new location. The old edge becomes memory");
      await click(a,"Extinguish Harbor lamp");
      await a.getByRole("button",{name:"Activate Harbor lamp"}).waitFor();
      assert.deepEqual((await read(a,f.heroId)).terrain.personal,[399]);
      assert.deepEqual((await read(god,f.heroId)).terrain.personal,[399]);
      await shot(god,"03-settings");
      complete("Only the carrier gets controls. Extinguishing restores personal sight in the preview too");
      return;
    }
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
    await god.getByLabel("Map focus").selectOption("");
    const {executeCommand}=await import("../src/features/tabletop-session/service");
    const act=(action:object)=>executeCommand(f.godId,{campaign:f.campaignId,session,scene:first,playRevision:0,request:crypto.randomUUID(),action});
    const manage=async():Promise<Board>=>(await god.request.get(api)).json();
    const fog=async(mode:"manual"|"automatic")=>act({kind:"environment",...field,revision:(await manage()).environment!.state.revision,
      order:{op:"fog",character:f.heroId,mode,share:false,markers:true}});
    const move=(x:number,prior?:{id:string;version:number})=>act({kind:"interact",operation:{op:"configure",prior,
      name:"Lamp keeper",type:"person",description:"",notes:"Secret identity",contents:"",where:{...field,x,y:11},
      width:1,height:1,visibility:"public",readers:[],person:{role:"Guide",choices:[],relationships:""},
      control:"default",automatic:false,locked:false,open:false,take:false,deposit:false}});
    await fog("automatic");
    await move(15);
    const keeper=(await manage()).activity.manager!.targets.find(m=>m.name==="Lamp keeper")!;
    assert.ok((await read(a,f.heroId)).activity.markers.some(t=>t.name===keeper.name));
    await fog("manual");
    const last=(await read(a,f.heroId)).lastSeen;
    assert.equal(last.length,1);
    assert.deepEqual([last[0].x,last[0].y,last[0].label],[15,11,keeper.name]);
    assert.ok(Number.isFinite(Date.parse(last[0].observed)));
    await move(14,{id:keeper.id,version:keeper.version});
    await enter(a,play(f.heroId));
    await a.locator(".tt-last").filter({hasText:/Lamp keeper.*last seen/}).waitFor();
    await shot(a,"04-memory");
    const moved=await read(a,f.heroId);
    assert.deepEqual(moved.lastSeen,last);
    assert.ok(!moved.activity.markers.some(m=>m.id===keeper.id));
    assert.equal((await read(b,peer)).activity.markers.find(m=>m.name===keeper.name)?.x,14);
    await fog("automatic");
    assert.deepEqual((await read(a,f.heroId)).lastSeen,[]);
    complete("A dated NPC marker stays at the observed square through hidden movement and reconnect, then clears in sight");
  }catch(error){
    for(const [i,p] of pages.entries())if(!p.isClosed()){
      await shot(p,"failed-"+i).catch(()=>{});
      console.log(i,await p.locator(".tt-sight").innerText({timeout:800}).catch(()=>"no panel"));
    }
    throw error;
  }finally{for(const p of pages)await p.close();}
}
