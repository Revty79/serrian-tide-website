import assert from "node:assert/strict";
import {test} from "node:test";
import {effective,initial,keys,settings,type Routine,type Settings} from "./policy";
import {order} from "./model";

test("each automation control is independent and combined steps honor the least delegated part",()=>{
  assert.equal(keys.length,17);
  assert.equal(effective(initial,["path"]),"automatic");
  assert.equal(effective(initial,["flow"]),"assisted");
  assert.equal(effective(initial,["round"]),"manual");
  assert.equal(effective(initial,[]),"manual");
  for(const key of keys){
    const rule:Settings={preset:"automatic",overrides:{[key]:"manual"}};
    assert.equal(effective(rule,keys),"manual");
    assert.equal(effective(rule,keys.filter(k=>k!==key)),"automatic");
    rule.overrides[key]="assisted";
    assert.equal(effective(rule,keys),"assisted");
  }
  assert.equal(settings.safeParse({preset:"manual",overrides:{typo:"automatic"}}).success,false);
});

test("actor overrides survive a temporary handoff, policy never carries a choice or a fabricated grant",()=>{
  const rule:Routine={behavior:"hold",reaction:"ask",manual:false,foes:[],overrides:{actors:"automatic"}};
  assert.equal(effective(initial,["actors"],rule),"automatic");
  rule.manual=true;
  assert.equal(effective(initial,["actors"],rule),"manual");
  rule.manual=false;
  assert.equal(effective(initial,["actors","attack"],rule),"assisted");
  const assist={op:"assist",automatic:true,fingerprint:"0".repeat(64)};
  assert.ok(order.safeParse(assist).success);
  assert.equal(order.safeParse({...assist,order:{op:"finish",reason:"ignore"}}).success,false);
  const pref={op:"standing",actor:1,ordinary:"hold",reaction:"dodge"};
  assert.ok(order.safeParse(pref).success);
  assert.equal(order.safeParse({...pref,owner:"other"}).success,false);
  assert.equal(order.safeParse({...pref,ordinary:"strike"}).success,false);
});
