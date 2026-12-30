import {emptyRaceNaturalAttack,type RaceNaturalAttack} from "@/features/races/race-natural-attacks";
import {createHumanoidRaceAnatomy,type RaceAnatomy} from "@/features/races/race-anatomy";
import {getUniversalNaturalActionInitiativeCost} from "@/features/tabletop-operations/runtime-integration";

// Initiative contract `35. These are runtime options, never writes to Race.
// No skill, reach or automatic permission to use an injured limb is supplied.
export function unarmed(anatomy:RaceAnatomy|null,authored:readonly RaceNaturalAttack[]){
  const body=anatomy??createHumanoidRaceAnatomy();
  if(!createHumanoidRaceAnatomy().hitLocations.every(h=>body.hitLocations.some(l=>
    l.hitLocationNumber===h.hitLocationNumber&&l.hpPoolCanonicalId===h.hpPoolCanonicalId)))return [];
  const defaults:RaceNaturalAttack[]=[];
  for(const name of ["Punch","Kick"] as const){
    const arm=name==="Punch";
    if(authored.some(a=>(arm?/^(punch|fist)$/i:/^kick$/i).test(a.attackName.trim())))continue;
    for(const side of ["left","right"]){
      const pool=side+(arm?"Arm":"Leg");
      const key="unarmed-"+pool;
      if(!body.hpPools.some(p=>p.canonicalId===pool)||authored.some(a=>a.key===key))continue;
      const action=emptyRaceNaturalAttack(key);
      action.attackName=name+" · "+side;
      action.damage=arm?"2":"3";
      action.damageType="Blunt";
      action.authoring.mode="melee";
      action.authoring.initiativeCost=getUniversalNaturalActionInitiativeCost(name);
      action.anatomy.hpPoolIds=[pool];
      defaults.push(action);
    }
  }
  return defaults;
}
