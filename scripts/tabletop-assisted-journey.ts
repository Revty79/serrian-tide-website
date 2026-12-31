import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import path from "node:path";
import type {Page} from "playwright-core";
import type {RestorationHarness} from "./atlas-convergence-journey";
import type {Board} from "../src/features/tabletop-map/roaming";
type Setup={session:number;scene:number;field:{map:string;pin:number};god:Page;a:Page;b:Page;run:string;
  play:(id:number)=>string;enter:(p:Page,url:string)=>Promise<void>;read:(p:Page,id:number)=>Promise<Board>;restart:()=>Promise<void>};
export async function assisted(h:RestorationHarness,setup:Setup){
  const {session,scene,field,a,b,god,run,read,restart,play,enter}=setup;
  const {fixture:f,complete}=h;
  const peer=h.peerCharacterId!;
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const {db}=await import("../src/db");
  const {interactions,access}=await import("../src/features/tabletop-interaction/records");
  const {room}=await import("../src/features/tabletop-map/records");
  const scope={campaign:f.campaignId,scene,session};
  const host={...scope,user:f.godId};
  const game=()=>db.transaction(async tx=>({data:(await interactions(tx,host)).data,control:await access(tx,host),board:(await room(tx,host))!.data}));
  const me=f.heroId;
  let revision=0;
  const godAct=(action:object)=>executeCommand(f.godId,{...scope,request:randomUUID(),playRevision:revision,action});
  const player=(action:object,request=randomUUID())=>executeCommand(f.playerId,{...scope,request,player:me,playRevision:revision,action});
  const position=async()=> (await game()).board.locations[me];
  const move=async(x:number)=>{
    const pos=await position();
    return {kind:"atlas",operation:{op:"move",...field,step:pos.step,from:{x:pos.x,y:pos.y},to:{x,y:12},destination:{x:12,y:12}}};
  };
  const place=async(x:number,name:string,control="default",automatic:string[]=[],y=12)=>
    godAct({kind:"hazard",order:{op:"add",kind:"Pressure plate",control,name,publicName:"Uneven stone "+x,
      reason:"Read the private inscription",detail:"Two copper contacts",trigger:"entry",hidden:true,once:true,stop:true,blocked:false,reveal:false,automatic,
      field:{...field,from:{x,y},to:{x,y}}}});
  const search=async(x:number,y=12)=>{
    const pos=await position();
    return player({kind:"interact",operation:{op:"discovery",order:{act:"search",pin:field.pin,step:pos.step,ahead:{x,y}}}});
  };
  const policy=async(mode:string,passive=false)=>{
    const {control}=await game();
    await godAct({kind:"interact",operation:{op:"mode",mode,expected:control.version,policy:control.policy,campaign:true,passive}});
    const stored=(await game()).control;
    assert.equal(stored.mode,mode);assert.equal(stored.passive,passive);
    assert.equal((await db.transaction(tx=>access(tx,{...host,session:session+10000}))).mode,mode);
  };
  const pause=async(target:string,paused:boolean)=>{
    await godAct({kind:"pause",target,paused,revision,character:target==="character"?me:undefined});
    revision++;
  };
  await godAct({kind:"interact",operation:{op:"configure",type:"chest",where:{...field,x:13,y:12},width:1,height:1,
    name:"Oak chest",description:"Oak",contents:"Gold inside",notes:"Hidden from players",readers:[],visibility:"public",control:"default",
    automatic:false,locked:false,open:false,deposit:false,take:true}});
  const chest=(await game()).data.targets.find(t=>t.name==="Oak chest")!;
  const openChest=async()=>({kind:"interact",operation:{op:"act",action:"Open",id:chest.id,version:chest.version,pin:field.pin,step:(await position()).step}});
  assert.equal((await game()).control.mode,"review");
  await place(15,"SEALED-PLATE");
  const view=a.locator(".tt-viewport [data-map-camera]");
  await view.waitFor();
  const rect=await view.boundingBox();assert(rect);
  const camera=JSON.parse((await view.getAttribute("data-map-camera"))!);
  await a.mouse.click(rect.x+rect.width/2+(12.5-camera.x)*camera.zoom*64,rect.y+rect.height/2+(12.5-camera.y)*camera.zoom*64);
  await a.locator(".tt-map footer").filter({hasText:"15, 12 ·"}).waitFor();
  const first=await game(),pending=first.data.events![0];
  await god.getByRole("button",{name:/^Assisted · 1 request · Movement on hold/}).waitFor();
  for(const page of [a,b])assert.equal(await page.getByText("Movement on hold",{exact:false}).count(),0);
  assert.equal(first.data.events?.length,1);
  await a.locator(".tt-map").getByText("Play paused",{exact:true}).waitFor();
  const stopped=JSON.parse((await view.getAttribute("data-map-camera"))!);
  for(let n=0;n<3;n++)
    await a.mouse.click(rect.x+rect.width/2+(12.5-stopped.x)*stopped.zoom*64,rect.y+rect.height/2+(12.5-stopped.y)*stopped.zoom*64);
  await a.locator(".tt-viewport").press("ArrowLeft");
  await enter(a,play(me));
  assert.ok((await read(a,me)).play.paused);
  assert.equal((await position()).x,15);
  assert.equal(first.board.locations[me].x,15);
  const {assertNoActiveCombatCharacters}=await import("../src/features/convergence/noncombat-service");
  await assert.rejects(db.transaction(tx=>assertNoActiveCombatCharacters(tx,[me])),/on hold/);
  await db.transaction(tx=>assertNoActiveCombatCharacters(tx,[peer]));
  const next=await move(14);
  for(const action of [next,await openChest()])await assert.rejects(player(action),/on hold/);
  await assert.rejects(player({kind:"hazard",order:{op:"adjudicate",choice:"resume",event:pending.id,reason:"Not permitted"}}));
  for(const [page,id] of [[a,me],[b,peer],[god,me]] as const)
    assert.doesNotMatch(JSON.stringify(await read(page,id)),/SEALED-PLATE|Read the private inscription|Gold inside|Two copper contacts/);
  assert.equal((await game()).data.targets[0].open,false);
  complete("Click past a concealed plate stopped on the entry square. Queued movement and chest actions refused. Neither player nor preview received private details.");
  await pause("character",true);await pause("scene",true);await pause("table",true);
  for(const page of [a,b,god])await page.goto("about:blank");
  await restart();
  await enter(god,run);await enter(a,play(me));await enter(b,play(peer));
  assert.equal((await game()).data.events![0].id,pending.id);
  assert.ok((await read(b,peer)).play.paused);
  await assert.rejects(db.transaction(tx=>assertNoActiveCombatCharacters(tx,[peer])),/on hold/);
  await pause("table",false);assert.ok((await read(b,peer)).play.paused);
  await pause("scene",false);assert.ok(!(await read(b,peer)).play.paused);
  assert.ok((await read(a,me)).play.paused);
  await enter(god,run);
  await god.getByRole("button",{name:/^Assisted · 1 request/}).click();
  const decision=god.locator(".tt-actions section").filter({hasText:"SEALED-PLATE"}).first();
  await decision.getByText(/Read the private inscription/).waitFor();
  await god.screenshot({path:path.join(h.out,"decision.png")});
  await decision.getByLabel(/Ruling or message/).fill("Resolve this plate once");
  await decision.getByRole("button",{name:"Record decision"}).click();
  await decision.waitFor({state:"hidden"});
  assert.equal((await game()).data.hazards![0].hits,1);
  await assert.rejects(player(await move(14)),/on hold/);
  await pause("character",false);
  await assert.rejects(player(next),/position changed/);
  await enter(a,play(me));
  await a.getByRole("button",{name:"Continue route"}).waitFor();
  await player(await move(14));
  await player(await openChest());
  const request=(await game()).data.requests[0];
  assert.ok(request);assert.equal((await game()).data.targets[0].open,false);
  await godAct({kind:"interact",operation:{op:"rule",request:request.id,result:"allow",note:"Open now"}});
  assert.equal((await game()).data.targets[0].open,true);
  complete("Pending decision and all three pause scopes survived restart. The owner resolved through the browser. An old click failed and the chest opened only after approval.");
  const passive=async()=>Number((await h.pool.query("select count(*) n from campaign_session_called_check_batch where session_id=$1 and purpose='Passive detection' and visibility='god-only'",[session])).rows[0].n);
  assert.equal(await passive(),0);
  await place(13,"CAUTIOUS","default",["Detect"]);
  const empty=await search(14,11);
  const found=await search(13);
  assert.deepEqual(empty,found);
  assert.equal((await game()).data.hazards![1].hits,0);
  assert.ok((await read(a,me)).activity.risks.some(r=>r.name==="Uneven stone 13"));
  assert.doesNotMatch(JSON.stringify(await read(b,peer)),/Uneven stone 13|CAUTIOUS/);
  const cautious=(await game()).data.hazards![1];
  await player({kind:"hazard",order:{op:"share",id:cautious.id,version:cautious.version,activate:false,mark:true}});
  assert.equal((await read(a,me)).activity.warnings.length,1);
  assert.equal((await read(b,peer)).activity.warnings.length,0);
  const again=(await game()).data.hazards![1];
  await player({kind:"hazard",order:{op:"share",id:again.id,version:again.version,activate:false,with:peer}});
  assert.ok((await game()).data.hazards![1].readers.some(r=>r.id===peer));
  assert.equal((await read(b,peer)).activity.warnings.length,0);
  await policy("manual");
  await player(await move(13));
  assert.equal((await game()).data.hazards![1].hits,0);
  complete("Deliberate path search granted individual knowledge without disarming or moving. Manual resolution left the consequence to the G.O.D.");
  await policy("automatic");
  await place(12,"AUTOMATIC");
  const id=randomUUID(),step=await move(12);
  await Promise.all([player(step,id),player(step,id)]);
  assert.equal((await game()).data.hazards![2].hits,1);
  const automatic=(await game()).data.events![0];
  assert.equal(automatic.trigger,"applied");
  await assert.rejects(player(await move(11)),/on hold/);
  await assert.rejects(player(await openChest()),/on hold/);
  const release=(event:string,choice:string)=>godAct({kind:"hazard",order:{op:"adjudicate",event,choice,reason:"Proceed carefully"}});
  await assert.rejects(release(automatic.id,"resolve"));
  await release(automatic.id,"resume");
  assert.equal((await game()).data.hazards![2].hits,1);
  complete("Automatic stop held a second click and another chest action until release. Duplicate submission and reapplication did not cause another hit.");
  await policy("review",true);
  let warned=false;
  for(let n=1;n<=30&&!warned;n++){
    await place(11,"PASSIVE "+n);
    const click=await move(11);
    await player(click);
    assert.equal(await passive(),n);
    const event=(await game()).data.events![0];
    assert.ok(event);
    if(event.trigger==="warning"){
      assert.ok(event.roll);
      const receipt=await h.pool.query("select resolution_json->>'succeeded' as success from campaign_session_called_check_request where roll_id=$1",[event.roll]);
      assert.equal(receipt.rows[0].success,"true");
      assert.equal((await position()).x,12);
      await assert.rejects(player(click),/on hold/);
      await enter(a,play(me));
      assert.equal((await position()).x,12);
      assert.ok((await read(a,me)).play.paused);
      await assert.rejects(player(await move(11)),/on hold/);
      await release(event.id,"resume");
      await assert.rejects(player(click),/position changed/);
      await player(await move(11));
      warned=true;
    }
    assert.equal((await position()).x,11);
    assert.equal(await passive(),n);
    const last=(await game()).data.events![0];
    assert.equal(last.trigger,"entry");
    assert.doesNotMatch(JSON.stringify(await read(a,me)),/PASSIVE|PRIVATE-TABLETOP-BATTLE/);
    await release(last.id,"resolve");
    if(!warned)await player(await move(12));
  }
  assert.ok(warned,"A genuine successful passive roll is required");
  complete("Successful private passive roll stopped before entry. Refresh and a repeated click stayed held, then release allowed a fresh movement without a second roll.");
  await policy("review");
  const quiet=await search(11,11);
  // Each source gets one real percentile attempt. Never forge dice or
  // change the Character to arrange a success or failure.
  let missed=false;
  for(let n=0;n<30&&!missed;n++){
    await place(11,"PRIVATE-SEARCH-"+n,"default",[],11);
    const reply=await search(11,11);
    assert.deepEqual(reply,quiet);
    const hazard=(await game()).data.hazards!.at(-1)!;
    const outcome=hazard.attempts[0];
    assert.ok(outcome?.roll);
    if(outcome.status==="Failed"){
      missed=true;
      const response=await read(a,me);
      assert.ok(!JSON.stringify(response).includes(hazard.id));
      assert.doesNotMatch(JSON.stringify(response),/PRIVATE-SEARCH/);
    }
  }
  assert.ok(missed,"No genuine miss in the trial. Rerun to exercise both outcomes.");
  complete("Personal map mark stayed private after warning a peer. A real missed percentile check and an empty location had identical replies and no hidden source.");
  complete("Automatic activation and duplicate delivery apply once. Passive checks are off by default, then roll privately once. Assisted entry still requires review.");
}
