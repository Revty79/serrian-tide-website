import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import type {Page,Locator} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {Board} from "../src/features/tabletop-map/roaming";
import type {Battle} from "../src/features/tabletop-battle/state";

type Scope={campaign:number;session:number;scene:number;playRevision:number};
type Client={p:Page;id:number;user:string};
type Point={x:number;y:number};
type Setup={scope:Scope;god:Page;clients:Client[];field:{map:string;pin:number};origin:Point;
  run:string;play:(id:number)=>string;table:(p:Page,url:string)=>Promise<void>;shot:(p:Page,name:string)=>Promise<unknown>};
const click=(p:Page|Locator,name:string)=>p.getByRole("button",{name,exact:true}).first().click();
const panel=(p:Page)=>p.locator(".tb-panel");

export async function passage(h:Harness,{scope,god,clients,field,origin,run,play,table,shot}:Setup){
  const {fixture:f,base,complete,pool}=h;
  const {campaign,session,scene}=scope;
  const {db}=await import("../src/db");
  const {executeCommand}=await import("../src/features/tabletop-session/service");
  const {createNpcDefinitionInTransaction}=await import("../src/features/campaigns/definition-constructor-service");
  const {addScreenSpell}=await import("./fixtures/combat-screens-browser-fixture");
  const {windows}=await import("../src/features/tabletop-battle/response");
  const {ordinary,unresolved}=await import("../src/features/tabletop-battle/state");
  const {decisions}=await import("../src/features/tabletop-battle/resolve");
  const {current}=await import("../src/features/tabletop-battle/records");
  const {proposal}=await import("../src/features/tabletop-battle/automation");
  const {readActiveManaInTransaction}=await import("../src/features/active-state/active-mana-service");
  const parent={...scope,user:f.godId,status:"active" as const,sceneStatus:"active" as const};
  const api=base+"/api/tabletop/atlas?campaign="+campaign+"&session="+session+"&scene="+scene;
  const hero=clients.find(v=>v.id===f.heroId)!,peer=clients.find(v=>v.id===h.peerCharacterId)!;
  const a=hero.p,b=peer.p;
  const read=async(v:Client,preview=false):Promise<Board>=>{
    const res=await (preview?god:v.p).request.get(api+(preview?"&preview=":"&player=")+v.id);
    assert.equal(res.status(),200);
    return res.json();
  };
  const send=(action:object,v?:Client)=>executeCommand(v?.user??f.godId,{...scope,player:v?.id,request:randomUUID(),action});
  const manager=async():Promise<Board>=>(await god.request.get(api+"&focus="+hero.id)).json();
  const offset=(dx:number,dy:number)=>({x:origin.x+dx,y:origin.y+dy});
  const at=offset(0,-1);
  const npc=await db.transaction(tx=>createNpcDefinitionInTransaction(tx,f.godId,{campaignId:campaign,origin:"creature",
    buildMode:"detailed",sourceId:f.templateId,name:"Veiled lookout",roleLabel:"Guardian"}));
  await db.transaction(tx=>addScreenSpell(tx,f));
  const mana=()=>db.transaction(async tx=>(await readActiveManaInTransaction(tx,hero.id)).pools[0].currentMana);
  const initial=await mana();
  const reason="Watch the passage";
  const light=async(order:object)=>send({kind:"environment",...field,revision:(await manager()).environment!.state.revision,order});
  await light({op:"ambient",dark:true});
  await light({op:"lamp",carrier:peer.id,source:"Torch",label:"Passage torch",range:4,on:false,reason});
  const setup={op:"configure",width:1,height:1,control:"default",automatic:false,locked:false,open:false,deposit:false,take:false,
    description:"",contents:"",notes:"Secret password",readers:[]};
  await send({kind:"interact",operation:{...setup,type:"person",where:{...field,...at},name:"Veiled lookout",
    person:{npc,role:"Guardian",relationships:"",choices:[]},visibility:"discoverable"}});
  const target=(await manager()).activity.manager!.targets.find(t=>t.person?.npc===npc)!.id;
  await send({kind:"interact",operation:{op:"discovery",order:{act:"set",trigger:"search",label:"Sentry",
    policy:"grant",clue:"Someone is guarding the passage",field:{...field,at,radius:1},share:false,target}}});
  const trap={op:"add",kind:"Trap",name:"Tension spring",publicName:"Tripwire",detail:"Pull the retaining pin",
    reason,field:{...field,from:offset(1,1),to:offset(1,1)},trigger:"entry",once:true,hidden:true,stop:true,blocked:false,
    reveal:true,automatic:["Detect","Disarm","Examine"]};
  await send({kind:"hazard",order:trap});
  await send({kind:"hazard",order:{...trap,name:"Loose rock",publicName:"Falling stone",kind:"Collapse",detail:"A cracked beam",
    trigger:"round",stop:false,damage:1,location:0,automatic:[],field:{...field,from:at,to:at}}});
  await Promise.all(clients.map(v=>table(v.p,play(v.id))));
  const dark=await read(hero);
  assert.equal(dark.selection.map,field.map);
  assert.ok(dark.dark);
  await shot(a,"20-dark");
  await click(b,"Activate Passage torch");
  await b.getByRole("button",{name:"Extinguish Passage torch"}).waitFor();
  assert.ok((await read(hero)).terrain.personal.length>dark.terrain.personal.length);
  const search=async(p:Page)=>{
    await p.getByRole("button",{name:/^Nearby/}).click();
    await click(p.locator(".tt-actions"),"Search the area");
  };
  await search(b);
  const menu=b.locator(".tt-actions");
  await click(menu,"Examine");await menu.getByText("Pull the retaining pin").waitFor();
  await shot(b,"21-wire");
  await click(menu,"Disarm");await menu.getByText(/Tripwire · Disarmed/).waitFor();
  await click(menu,"Close panel");
  await search(a);await a.getByText(/Discovery · Someone/).waitFor();
  await click(a.locator(".tt-actions"),"Close panel");
  assert.doesNotMatch(JSON.stringify(await read(peer)),/Veiled lookout|Secret password/);
  await shot(a,"22-guard");
  complete("The party lights the dark passage. One Player finds and disarms the wire. Only the other discovers the sentry");
  const state=async()=> (await db.transaction(tx=>current(tx,parent)))!.data;
  const until=async(fn:(s:Battle)=>boolean)=>{
    for(let i=0;i<124;i++){
      const s=await state();
      if(fn(s))return s;
      await new Promise(r=>setTimeout(r,125));
    }
    throw Error("No committed change for "+fn.toString());
  };
  await send({kind:"battle",order:{op:"start",title:"The watch",...field,people:[
    ...clients.map(v=>({character:v.id,side:"ally",width:1,height:1,hidden:false})),
    {character:npc,side:"enemy",width:1,height:1,hidden:true}]}});
  const order=async(o:object,v?:Client)=>send({kind:"battle",token:(await state()).token,order:o},v);
  await order({op:"assign",actors:[npc],behavior:"hold",reaction:"decline",foes:[],overrides:{actors:"automatic"},reason});
  const watch=async()=>{
    await table(god,run);
    if(h.stage.startsWith("TOWNLIVE")){
      await click(god,"Return to combat");
      await god.locator(".tt-bar strong").filter({hasText:"Vault"}).waitFor();
    }else await god.getByLabel("Map focus").selectOption("g"+hero.id);
    await panel(god).getByRole("heading",{name:"The watch"}).or(panel(god).getByText("The watch",{exact:true})).first().waitFor();
  };
  await watch();
  await Promise.all(clients.map(v=>table(v.p,play(v.id))));
  const known=await read(hero),unknown=await read(peer);
  assert.ok(known.battle?.kind==="battle"&&known.battle.participants.some(p=>p.id===npc));
  assert.doesNotMatch(JSON.stringify(unknown),/Veiled lookout|Secret password/);
  assert.deepEqual((await read(peer,true)).battle,unknown.battle);
  let spell=false,sword=false,moved=false,automated=false,windowsSeen=0;
  for(let i=0;i<55;i++){
    const s=await state();
    if(s.engine.runtime.roundNumber===2)break;
    const window=(await db.transaction(tx=>windows(tx,s,parent)))[0];
    if(window){
      windowsSeen++;
      if(window.requiresReview)await order({op:"awareness",opportunity:window.id,allow:false,reason:"The guard is unknown"});
      else await order({op:"respond",opportunity:window.id,actor:window.responder,choice:"decline"},clients.find(v=>v.id===window.responder));
      continue;
    }
    if(unresolved(s).length){
      const row=(await db.transaction(tx=>decisions(tx,s)))[0];
      if(!row.plan)await order({op:"resolve"});
      else{
        const effect=row.effects.find(e=>e.status==="requires-god-ruling");
        const ruling={work:row.work,effect:effect?.id,location:0,reason:"The sole defined hit location on this Creature is Head"};
        if(effect?.ordinary)await order({...ruling,op:"ruleHit",defeated:false});
        else if(effect?.original)await order({...ruling,op:"incoming",decision:"location"});
        else await order({op:"ruleEffect",work:row.work,decision:"approve",reason:"Reviewed the resolved effects"});
      }
      continue;
    }
    const actor=ordinary(s)[0];
    console.log("Passage",s.engine.runtime.timelineInitiative,actor??"advance",s.sealed.length);
    if(!actor){
      if(s.engine.participants.every(p=>p.participationStatus!=="active"))await order({op:"round"});
      else await order({op:"step"});
      continue;
    }
    if(actor===npc){
      const p=await db.transaction(async tx=>proposal(tx,parent,s,(await current(tx,parent))!.revision));
      assert.ok(p.kind==="ready"&&p.level==="automatic",JSON.stringify(p));
      await order({op:"assist",fingerprint:p.fingerprint,automatic:true});
      automated=true;
      continue;
    }
    const v=clients.find(v=>v.id===actor)!;
    const controls=panel(v.p);
    if(actor===hero.id&&!sword){
      await click(controls,"Weapons, items & powers");
      await controls.getByRole("combobox",{name:"Action source"}).selectOption({label:spell?"Fixture Shortsword":"Screen Arc Bolt"});
      if(!spell)await controls.getByRole("radio",{name:"Veiled lookout"}).check();
      else await controls.getByRole("combobox",{name:"Target",exact:true}).selectOption(String(npc));
      await click(controls,"Review action");
      await controls.getByRole("button",{name:"Commit action"}).waitFor();
      await shot(a,spell?"25-strike":"23-spell");
      await click(controls,"Commit action");
      if(spell)sword=true;
      spell=true;
    }else if(actor===peer.id&&!moved){
      await click(controls,"Move");await click(controls,"→");
      await shot(b,"24-path");
      await click(controls,"Confirm move");
      moved=true;
    }else{
      await click(controls,"Hold");await click(controls,"Confirm Hold");
    }
    await until(after=>after.token!==s.token||after.sealed.some(row=>row.actor===actor));
  }
  const ended=await state();
  assert.equal(ended.engine.runtime.roundNumber,2);
  assert.ok(spell&&sword&&moved&&automated&&windowsSeen>0);
  assert.ok(ended.work.length>=3&&ended.work.every(w=>!w.declaration||w.settled));
  assert.equal(initial-await mana(),3);
  assert.deepEqual(ended.actors.find(a=>a.id===peer.id)?.at,offset(2,0));
  const injury=async()=> (await pool.query("select hit_location_number,damage_amount from campaign_character_injury where character_id=$1 and name='Falling stone'",[npc])).rows;
  assert.deepEqual(await injury(),[{hit_location_number:0,damage_amount:1}]);
  complete("One cast, one move, a sword attack, "+windowsSeen+" response windows, automatic sentry and one sourced head injury at the Round boundary");
  await panel(god).getByText(/^Round 2 · Initiative/).waitFor();
  await click(panel(god),"Pause fight");
  await until(s=>s.paused);
  await order({op:"take",actors:[npc],manual:true,reason});
  const paused=await state();
  assert.ok(paused.control?.actors[npc].manual);
  await watch();
  await panel(god).getByRole("button",{name:"Resume fight"}).waitFor();
  await shot(god,"26-paused");
  await b.goto("about:blank");
  await table(b,play(peer.id));
  assert.deepEqual(await state(),paused);
  assert.doesNotMatch(JSON.stringify(await read(peer)),/Secret password/);
  await order({op:"take",actors:[npc],manual:false,reason});
  await watch();
  await click(panel(god),"Resume fight");
  assert.equal((await until(s=>!s.paused)).control?.actors[npc].manual,false);
  complete("G.O.D. takes control while paused, the torch bearer reconnects, then the sentry returns to automation without changing the saved timeline");
  const close=async(title:string,button:string)=>{
    const form=panel(god).locator("details").filter({has:god.locator("summary",{hasText:title})}).first();
    await form.locator("summary").first().click();
    await form.locator("[name=reason]").fill("The guard yields. Leave the passage peacefully.");
    await click(form,button);
  };
  await panel(god).getByRole("button",{name:"Pause fight"}).waitFor();
  await close("End encounter","End combat");
  await click(panel(god),"Review rewards and loot");
  await panel(god).locator("summary",{hasText:"Loot in this Scene"}).click();
  await shot(god,"27-loot");
  await close("Reconcile and return to exploration","Resume exploration");
  await until(s=>s.reconciled);
  await table(a,play(hero.id));
  assert.deepEqual(await injury(),[{hit_location_number:0,damage_amount:1}]);
  assert.match(JSON.stringify(await read(hero)),/Veiled lookout/);
  await shot(a,"28-return");
  complete("Review loot, reconcile, reload and verify the named injury and personal discovery after combat");
  return injury;
}
