import { rollAudience, eventMatchesPlayerSubscription, eventMatchesGodSubscription } from "@/features/tabletop-operations/tabletop-live-events";
import test from "node:test";
import assert from "node:assert/strict";
import { defaultLayout, initialPlacement, raise, safeLayout, snap, visibleBox } from "./layout";
import { percentileFaces } from "./percentile";
import { calculate } from "./utilities";
import { parsePhysicalPercentileInput } from "@/features/tabletop-operations/roll-runtime";

test("layout decoder drops unknown fields and never restores unauthorized shortcuts or records",()=>{
  const data={open:["rolls","notes","checks","rolls"],view:"Secret",motion:"random",content:"Secret",
    minimized:["checks","ledger","rolls"],shortcuts:["rolls","unknown","checks"],boxes:{
      rolls:{pinned:true,folded:false,x:Infinity,y:1e8,opacity:0,width:-42,notes:"Secret"},checks:{label:"Secret"}}};
  const valid=safeLayout(data,"player",["notes","rolls","ledger"]);
  assert.deepEqual(valid.open,["rolls","notes"]);
  assert.deepEqual(valid.minimized,["rolls"]);
  assert.deepEqual(valid.shortcuts,["rolls"]);
  assert.equal(valid.boxes.rolls.opacity,76);
  assert.equal(valid.boxes.rolls.pinned,true);
  assert.doesNotMatch(JSON.stringify(valid),/Secret|checks|unknown|random/);
  assert.deepEqual(safeLayout(null,"player",[]),defaultLayout("player"));
  assert.notDeepEqual(defaultLayout("player").shortcuts,defaultLayout("god").shortcuts);
});

test("windows stay reachable across resize, fold, off-screen drags and dock changes",()=>{
  for(const width of [200,390,1080,4000]) for(const height of [99,700,1100]) for(const folded of [false,true]) {
    const area={width,height};
    for(const dock of ["left","right","bottom","free"] as const) {
      const box=visibleBox({...initialPlacement(4),x:5000,y:-9,folded,dock},area);
      assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height);
      if(dock==="bottom")assert.equal(box.y+box.height,height);
      if(dock==="right")assert.equal(box.x+box.width,width);
    }
  }
  const area={width:1200,height:850}, box=initialPlacement(0);
  assert.equal(snap({...box,x:4},area),"left");
  assert.equal(snap({...box,x:655},area),"right");
  assert.equal(snap({...box,y:371},area),"bottom");
  assert.equal(snap(box,area),"free");
});

test("stacking restores one window without duplicating it or overwriting another",()=>{
  const initial=raise(raise(defaultLayout("player"),"rolls"),"chat");
  const restored=raise({...initial,minimized:["rolls"]},"rolls");
  assert.deepEqual(restored.open,["chat","rolls"]);
  assert.deepEqual(restored.minimized,[]);
  assert.deepEqual(restored.boxes.chat,initial.boxes.chat);
  assert.equal(restored.boxes.rolls.dock,"bottom");
});

test("all committed percentile totals preserve their two faces, including double-ott",()=>{
  for(let n=1;n<=100;n++){
    const [tens,ones]=percentileFaces(n);
    assert.equal((Number(tens)+Number(ones))||100,n);
    assert.match(tens,/^[0-9]0$/);
    assert.match(ones,/^[0-9]$/);
  }
  assert.deepEqual(percentileFaces(parsePhysicalPercentileInput("00")),["00","0"]);
  assert.deepEqual(percentileFaces(1),["00","1"]);
  assert.deepEqual(percentileFaces(47),["40","7"]);
  for (const invalid of [0,101,NaN,-1,.5])assert.throws(()=>percentileFaces(invalid));
});

test("table calculator uses bounded literal operations only",()=>{
  assert.equal(calculate("-2.5 * -4"),"10");
  assert.equal(calculate("21 / 2"),"10.5");
  assert.match(calculate("3 / 0"),/undefined/);
  assert.equal(calculate(".5 + 3.5"),"4");
  assert.equal(calculate("5 - -4"),"9");
  for (const invalid of ["2 ** 4","1 + alert(2)","1+2+3","1e50*1e80"])assert.match(calculate(invalid),/two numbers/);
});

test("creating, correcting or voiding a hidden roll cannot signal the target",()=>{
  const base={campaignId:2, sessionId:5, sceneId:9, encounterId:null,category:"roll" as const};
  for (const visibility of ["private","god-only"] as const) {
    const event={...base,...rollAudience({visibility,rollerCharacterId:41,targetCharacterId:42})};
    for (const characterId of [41,42,43]) {
      assert.equal(eventMatchesPlayerSubscription(event,{campaignId:2,characterId,encounterId:null}),visibility==="private" && characterId===41);
    }
    assert.equal(eventMatchesGodSubscription(event,2),true);
    assert.equal(eventMatchesGodSubscription(event,3),false);
  }
  assert.equal(rollAudience({visibility:"god-only",rollerCharacterId:null,targetCharacterId:null}).audience,"god-only");
});
