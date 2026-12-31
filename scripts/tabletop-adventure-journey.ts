import assert from "node:assert/strict";
import path from "node:path";
import {randomUUID} from "node:crypto";
import type {Page,Locator} from "playwright-core";
import type {RestorationHarness} from "./atlas-convergence-journey";
import {emptyMap} from "../src/features/map-rendering/map-document";
import type {Action} from "../src/features/tabletop-adventure/service";

type Root=Page|Locator;
const button=(p:Root,name:string)=>p.getByRole("button",{name,exact:true}).first();
const click=(p:Root,name:string)=>button(p,name).click();
const summary=(p:Root,title:string)=>p.locator("summary").filter({hasText:title}).first().click();
const field=(p:Root,name:string)=>p.getByLabel(name,{exact:false}).first();
const open=async(p:Page,url:string)=>{
  await p.goto(url);
  await p.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>Object.keys(b).some(k=>k.startsWith("__reactProps$"))));
};
export async function adventureJourney(h:RestorationHarness){
  const {base,pool,fixture:f,complete,worldId,out}=h;
  const {adventureCommand}=await import("../src/features/tabletop-adventure/service");
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const {changePixelMap}=await import("../src/features/worlds/pixel-map-service");
  const campaign=f.campaignId,user=f.godId;
  const act=(action:Action,c=campaign,who=user)=>adventureCommand(who,{campaign:c,action});
  const second=Number((await pool.query(`insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,
    starting_credit_amount,currency_system,fate_point_method,created_by_user_id)
    select 'Green water',attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,created_by_user_id
    from campaign where id=$1 returning id`,[campaign])).rows[0].id);
  const map=randomUUID(),board=emptyMap(randomUUID(),"tactical",24,18);
  board.layers[0].background={artwork:"starter",frame:1};
  await changePixelMap(user,worldId,{name:"Wagon track",description:"Private location",geographyId:null,protected:false,
    mapId:map,action:"create",requestId:randomUUID(),document:board,bodies:{}});
  const publish=(c:number)=>executeCommand(user,{campaign:c,request:randomUUID(),action:{kind:"atlas",operation:{op:"approve",expected:0,confirm:true,
    settings:{world:worldId,map,revision:1,entry:{x:3,y:3},sight:6,floor:"open",camera:"explore",label:"Wagon track"}}}});
  await publish(campaign);
  const [god,player]=await Promise.all(["god","player"].map(x=>h.contexts.get(x)!.newPage()));
  const shot=async(name:string)=>{
    await god.screenshot({path:path.join(out,name+".png")});
    assert(await god.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
  };
  const prepare=base+"/convergence/god/prepare?campaign="+campaign;
  const root=god.locator(".ad-workspace:visible");
  const press=(name:string)=>click(root,name);
  const fill=(name:string,value:string)=>field(root,name).fill(value);
  const save=async(n:number)=>{await press("Save draft");await root.getByText("Saved · revision "+n,{exact:true}).waitFor()};
  const addScene=async(name:string)=>{await fill("New Scene name",name);await press("Add Scene")};
  const selectScene=(name:string)=>root.locator("button.ad-scene").filter({hasText:name}).click();
  const choose=async(name:string)=>root.getByRole("checkbox",{name,exact:true}).check();
  const detail=(name:string)=>summary(root,name);
  god.on("dialog",d=>void d.accept());
  god.setDefaultTimeout(20000);god.setDefaultNavigationTimeout(90000);
  try{
    await open(god,prepare+"&workspace=adventures");
    await fill("Adventure title","The Missing Merchant");await press("New Adventure");
    await root.getByText("Saved · revision 1").waitFor();
    await root.getByLabel("Player introduction").fill("A merchant is missing. Will you help?");
    await addScene("The inn");await fill("Scene description","There is a letter by the fire.");
    await fill("G.O.D. only · Scene notes","SEALED-SECRET-813");
    await fill("New preparation title","Bram’s letter");await press("Add Handout");await detail("Bram’s letter");
    await fill("Handout text","Follow the river at dawn.");await save(2);
    await press("Library");await god.reload();await press("Open Draft");
    await selectScene("The inn");assert.equal(await field(root,"G.O.D. only · Scene notes").inputValue(),"SEALED-SECRET-813");
    complete("Title alone, mapless inn, private note and letter persisted through reload");
    await press("Story & facts");await detail("Recurring cast");await fill("New recurring character","Bram");await press("Add to cast");
    await detail("Adventure facts");await root.getByLabel("Fact name").fill("merchantRescued");await press("Add fact");
    await addScene("Forest wagon");await field(root,"Published map").selectOption(map);
    await fill("New preparation title","Tracking");await field(root,"What are you adding?").selectOption("check");
    await press("Add Check");await detail("Check · Tracking");await root.getByLabel("Skill or attribute").fill("Tracking along the wagon trail");
    await addScene("Undiscovered camp");await detail("Routes and cast");await choose("Bram");
    await addScene("Forest shrine");await choose("Optional side Scene");await detail("Routes and cast");await choose("Route to The inn");
    await choose("Route to Undiscovered camp");await selectScene("Forest wagon");await detail("Routes and cast");
    await choose("Route to Forest shrine");await choose("Route to Undiscovered camp");
    await selectScene("The inn");await detail("Routes and cast");await choose("Bram");await choose("Route to Forest wagon");
    await fill("New preparation title","Bandit ambush");await press("Add Encounter");await save(3);
    await shot("outline");
    for(const [width,height] of [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,720],[1024,768],[768,1024]]){
      await god.setViewportSize({width,height});
      await selectScene("Forest shrine");
      await field(root,"Scene title").scrollIntoViewIfNeeded();
      assert.equal(await field(root,"Scene title").inputValue(),"Forest shrine");
      await shot("outline-"+width);
    }
    complete("Scene selection at wide desktop, laptop and tablet sizes, without horizontal page overflow");
    await god.setViewportSize({width:390,height:844});await selectScene("Forest shrine");await shot("phone");
    await god.setViewportSize({width:1440,height:1000});
    let raw="";
    const previewUrl="**/convergence/god/prepare*";
    await god.route(previewUrl,async route=>{
      const req=route.request();
      if(!req.headers()["next-action"]||!req.postData()?.includes('"player"'))return route.continue();
      const result=await route.fetch();raw=await result.text();await route.fulfill({response:result});
    });
    await press("Preview as player");await root.getByText("Player preview",{exact:true}).waitFor();
    await god.unroute(previewUrl);
    assert.match(raw,/A merchant is missing/);
    assert.doesNotMatch(raw,/Undiscovered camp|SEALED-SECRET-813|merchantRescued|Follow the river/);
    complete("Two routes, shared role, check, optional return and public-only serialized preview");

    const getSource=async()=>{const r=await act({op:"library"});assert(r.kind==="library");return r.library.find(l=>l.title==="The Missing Merchant")!};
    const initial=await getSource(),key={id:initial.id,revision:initial.revision};
    const read=await act({op:"open",...key});assert(read.kind==="open");
    const d=read.saved.document;
    assert.equal(d.scenes.filter(s=>s.people.includes(d.cast[0].id)).length,2);
    assert.equal(d.facts[0].value,false);
    assert.equal(d.scenes[1].routes.length,2);
    for(const who of [f.playerId,"restoration-outsider"]){
      for(const op of ["open","review","player"] as const)await assert.rejects(act({op,...key},campaign,who));
      await assert.rejects(act({op:"apply",...key,stamp:"0".repeat(64),request:randomUUID(),again:false,confirm:true},campaign,who));
    }
    await assert.rejects(act({op:"save",existing:{...key,revision:2},draft:d}));
    await assert.rejects(act({op:"save",existing:key,draft:{...d,activeRolls:[]} as typeof d}));
    const check=await act({op:"review",...key},second);
    assert(check.kind==="review"&&check.review.blockers.some(b=>b.includes("Wagon track")));
    await publish(second);
    const valid=await act({op:"review",...key},second);assert(valid.kind==="review"&&!valid.review.blockers.length);
    const install:Action={op:"apply",...key,request:randomUUID(),stamp:valid.review.stamp,again:false,confirm:true};
    await pool.query("delete from user_role where user_id=$1 and role='god'",[user]);
    try{await assert.rejects(act(install,second));await assert.rejects(act({op:"open",...key}))}
    finally{await pool.query("insert into user_role(user_id,role) values($1,'god')",[user])}
    complete("Unauthorized and revoked reads and writes, stale save, disallowed field, missing published map");
    const before=async()=>JSON.stringify((await pool.query("select id,title,status from campaign_session where campaign_id=$1 order by id",[second])).rows);
    const old=await before();
    await pool.query(`create function test_adventure_refusal() returns trigger language plpgsql as $$begin raise exception 'owned late refusal'; end;$$;
      create trigger test_adventure_refusal before insert on tabletop_adventure_instance for each row execute function test_adventure_refusal()`);
    try{await assert.rejects(act(install,second),(e:unknown)=>e instanceof Error&&/owned late refusal/.test(String(e.cause??e)))}finally{
      await pool.query("drop trigger test_adventure_refusal on tabletop_adventure_instance;drop function test_adventure_refusal()");
    }
    assert.equal(await before(),old);complete("An intentional refusal after writing preparation rolled the transaction back");
    async function prepareCopy(target:number){
      await field(root,"Destination Campaign").selectOption(String(target));
      await press("Use in Campaign");await button(root,"Confirm preparation").waitFor();
      if(target===campaign)await shot("review");
      await press("Confirm preparation");await root.getByText("Prepared. Nothing has started.").waitFor();
      const res=await pool.query("select * from tabletop_adventure_instance where campaign_id=$1",[target]);
      assert.equal(res.rowCount,1);return res.rows[0];
    }
    const a=await prepareCopy(campaign),b=await prepareCopy(second);
    assert.equal(a.revision,b.revision);assert.notEqual(a.session_id,b.session_id);
    assert.notDeepEqual(a.manifest.people,b.manifest.people);
    const replay=await act({...install,request:b.request},second);
    assert.equal(replay.kind,"applied");await assert.rejects(act(install,second));
    for(const instance of [a,b]){
      const count=await pool.query("select count(*)::int n from campaign_session_scene where session_id=$1 and status='planned'",[instance.session_id]);
      assert.equal(count.rows[0].n,4);
      assert.equal((await pool.query("select * from campaign_session_roster where session_id=$1",[instance.session_id])).rowCount,0);
      assert.equal((await pool.query("select * from campaign_session_encounter where session_id=$1 and status='planned'",[instance.session_id])).rowCount,1);
    }
    complete("Same revision into two independently mapped planned Sessions. Lost response and repeated destination cannot duplicate");
    await press("Library");await press("Review facts & routes");await root.getByRole("checkbox",{name:/merchantRescued/}).check();
    await press("Save Campaign facts");await root.getByText("Campaign facts saved.").waitFor();
    await shot("campaign");await god.reload();await press("Review facts & routes");
    assert(await root.getByRole("checkbox",{name:/merchantRescued/}).isChecked());
    assert.equal((await pool.query("select facts from tabletop_adventure_instance where session_id=$1",[b.session_id])).rows[0].facts[0].value,false);
    await press("Library");await press("Duplicate");await root.getByText("Saved · revision 1").waitFor();
    const list=await act({op:"library"});assert(list.kind==="library");
    const clone=list.library.find(x=>x.id!==key.id)!;
    const dup=await act({op:"open",id:clone.id,revision:clone.revision});assert(dup.kind==="open");
    const copy=dup.saved.document;
    assert.notEqual(copy.start,d.start);assert.equal(copy.start,copy.scenes[0].id);
    assert(copy.scenes[0].people.includes(copy.cast[0].id));assert(!JSON.stringify(copy).includes(d.cast[0].id));
    await press("Library");const row=root.locator(".stt-entry").filter({has:god.getByText("The Missing Merchant",{exact:true})});
    await click(row,"Open Draft");await fill("Adventure title","The Missing Merchant · revised");
    await save(4);await press("Library");
    await click(root.locator(".stt-entry").filter({hasText:"revised"}),"Archive");
    await root.getByText("Archived",{exact:true}).getByRole("checkbox").check();
    await press("Restore");await root.getByText("Archived",{exact:true}).getByRole("checkbox").uncheck();
    await root.getByText("The Missing Merchant · revised",{exact:true}).waitFor();
    complete("Manual fact isolated, retained after reload. Duplication remapped cast, opening and routes. Edit, archive and restore");
    const session=a.session_id,first=a.manifest.scenes[d.start!],encounter=a.manifest.encounters[d.scenes[0].encounters[0].id];
    await open(god,prepare+"&session="+session+"&scene="+first+"&workspace=scenes");
    const editor=god.locator(".tabletop-scene-editor:visible").first();
    await field(editor,"Title").fill("The inn at midnight");await click(editor,"Save Scene");
    await god.waitForFunction(()=>!!document.body.innerText.includes("The inn at midnight"));
    await click(god,"Start Session");await click(god.getByRole("dialog",{name:"Start prepared Session"}),"Confirm start");
    await god.waitForURL(/run-active/);
    const run=base+"/convergence/god/run-active?campaign="+campaign+"&session="+session+"&scene="+first;
    await open(god,run+"&workspace=prep");
    const admissions=god.locator('[data-tool="prep"]');
    await summary(admissions,"Admit to this Scene");
    for(const name of ["Rowan","Second Voyager"])await admissions.locator(".stt-list label").filter({hasText:name}).getByRole("checkbox").check();
    await click(admissions,"Admit participants");await admissions.getByText("Participants are on the roster and in this Scene.").waitFor();
    await open(god,run+"&workspace=handouts");
    const hands=god.locator('[data-tool="handouts"]');
    await summary(hands,"Bram’s letter · G.O.D. only");
    await hands.locator(".stt-list label").filter({hasText:"Rowan"}).getByRole("checkbox").check();
    await click(hands,"Share with reviewed audience");await hands.getByText(/Bram’s letter · Shared with/).first().waitFor();
    const play=base+"/convergence/play?campaign="+campaign+"&character="+f.heroId+"&tab=handouts";
    const delivered:string[]=[];
    player.on("response",r=>{if(r.url().startsWith(base)&&/text\/html|text\/x-component|application\/json/.test(r.headers()["content-type"]??""))void r.text().then(x=>delivered.push(x)).catch(()=>{})});
    await open(player,play);await player.getByText("Follow the river at dawn.",{exact:true}).first().waitFor();
    await player.reload();await player.getByText("Follow the river at dawn.",{exact:true}).first().waitFor();
    assert.match(delivered.join(""),/Follow the river/);assert.doesNotMatch(delivered.join(""),/Undiscovered camp|merchantRescued|SEALED-SECRET-813/);
    complete("Native launch, admissions and explicit handout release. Separate player response and reconnect omit unrevealed content");

    await open(god,run+"&workspace=live");
    await god.locator(".tabletop-live-status--live").first().waitFor();
    const close=god.locator('.ct-tool:visible > header > button[aria-label^="Close "]');
    for(let count=await close.count();count>0;count--)await close.first().press("Enter");
    await click(god,"Map");await click(god,"Start a fight");
    const panel=god.locator(".tb-panel");
    await panel.getByLabel("Start from").selectOption(String(encounter));
    assert.equal(await panel.getByLabel("Encounter name").inputValue(),"Bandit ambush");
    for(const name of ["Rowan","Second Voyager"])await panel.getByRole("checkbox",{name,exact:true}).check();
    await click(panel,"Start combat");
    await button(panel,"Start combat").waitFor({state:"hidden"});
    for(let spin=0;spin<80;spin++){
      if((await pool.query("select id from campaign_session_encounter where session_id=$1 and status='active'",[session])).rowCount)break;
      await god.waitForTimeout(125);
    }
    const unique=await pool.query("select session_id from campaign_session_encounter where session_id=any($1) and status='active'",[[session,b.session_id]]);
    assert.deepEqual(unique.rows,[{session_id:session}]);
    const unchanged=await pool.query("select title from campaign_session_scene where session_id=$1 order by sequence_number",[b.session_id]);
    assert.equal(unchanged.rows[0].title,"The inn");
    const checkSource=await act({op:"guide",session});assert(checkSource.kind==="guide");assert.deepEqual(checkSource.guide.guide,d);
    assert.equal((await pool.query("select title from campaign_session_scene where id=$1",[first])).rows[0].title,"The inn at midnight");
    complete("Local Scene renamed. Prepared Encounter starts only in A. B and exact immutable source remain untouched");
    await open(god,prepare+"&session="+session+"&workspace=adventures");
    await press("Create from Prep");await root.getByText("Preview fields",{exact:true}).first().waitFor();
    await fill("New adventure title","Road stories");
    await root.getByRole("checkbox",{name:/Scene · The inn at midnight/}).check();
    await root.getByRole("checkbox",{name:/Material · Bram/}).check();
    await press("Copy selected (2)");await root.getByText("Saved · revision 1").waitFor();
    const projected=(await pool.query("select v.document from tabletop_adventure_revision v join tabletop_adventure a on a.id=v.adventure where a.title='Road stories'")).rows[0].document;
    assert.doesNotMatch(JSON.stringify(projected),/SEALED-SECRET-813|Undiscovered camp|Rowan|Voyager|merchantRescued|player_user|credits_remaining|rollId|audience|purchase|active_health/);
    assert.equal(projected.document.scenes.length,1);
    assert.equal(projected.document.scenes[0].cards[0].body,"Follow the river at dawn.");
    complete("Reviewed extraction projects two selected items, no roster, secrets in play or prior outcomes");
    const a1=await act({op:"review",id:clone.id,revision:1});
    assert(a1.kind==="review"&&!a1.review.blockers.length);
    const competing=await Promise.allSettled([1,2].map(()=>act({op:"apply",id:clone.id,revision:1,request:randomUUID(),stamp:a1.review.stamp,again:false,confirm:true})));
    assert.equal(competing.filter(x=>x.status==="fulfilled").length,1);
    assert.equal((await pool.query("select count(*)::int as n from tabletop_adventure_instance where adventure=$1",[clone.id])).rows[0].n,1);
    assert.equal((await pool.query("select id from campaign_session where campaign_id=$1 and status='active'",[campaign])).rows[0].id,session);
    const next=await act({op:"review",id:clone.id,revision:1});
    assert(next.kind==="review"&&next.review.previous.length===1);
    const replayPlan={op:"apply" as const,id:clone.id,revision:1,request:randomUUID(),stamp:next.review.stamp,confirm:true as const};
    const role=next.review.roles[0].id;
    await assert.rejects(act({...replayPlan,again:true,links:{[role]:f.heroId}}));
    await assert.rejects(act({...replayPlan,again:false}));
    const npc=next.review.localPeople[0];assert(npc);
    const added=await act({...replayPlan,again:true,links:{[role]:npc.id}});
    assert(added.kind==="applied");
    const local=await act({op:"guide",session:added.session});
    assert(local.kind==="guide"&&local.guide.manifest.matches[role]===npc.name);
    assert.equal((await pool.query("select * from campaign_session_roster where session_id=$1",[added.session])).rowCount,0);
    complete("A deliberate second playthrough can use a local NPC for a recurring role, refuses a player and leaves admission manual");
    await assert.rejects(pool.query("update tabletop_adventure_revision set document='{}'::jsonb where adventure=$1",[clone.id]),/immutable/);
    complete("Racing confirmations produce a single copy while a running Session stays active. Immutable revision refuses an update");
    await press("Library");
    const other=await h.contexts.get("god")!.newPage();
    await open(other,prepare+"&workspace=adventures");
    const otherRoot=other.locator(".ad-workspace:visible");
    await click(otherRoot,"Open Draft");await field(otherRoot,"Adventure title").fill("Saved in another tab");
    await press("Open Draft");await fill("Adventure title","Local amendments");await click(otherRoot,"Save draft");
    await otherRoot.getByText("Saved · revision 2").waitFor();
    await press("Save draft");await root.getByText(/This draft changed in another tab/).waitFor();
    assert.equal(await field(root,"Adventure title").inputValue(),"Local amendments");await press("Save as separate copy");
    await root.getByText("Saved · revision 1").waitFor();await other.close();
    for(let i=1;i<=10;i++)await act({op:"duplicate",id:clone.id,revision:1,title:("Trade voyage "+i+" · ").padEnd(150,"W")});
    await press("Library");await root.getByText(/Trade voyage 10/).first().waitFor();await shot("populated");
    await god.setViewportSize({width:390,height:844});await root.getByPlaceholder("Search by title").fill("Trade voyage 10");
    await root.getByText(/Trade voyage 10/).first().scrollIntoViewIfNeeded();await shot("long-title");
    complete("Real tab conflict recovered as a new draft, plus populated search and a 150-character title at phone width");
  }catch(error){
    await god.screenshot({path:path.join(out,"failure.png")}).catch(()=>{});
    console.error((await god.locator("body").innerText()).slice(-900));throw error;
  }finally{await god.close();await player.close()}
}
