import "server-only";
import {and,eq} from "drizzle-orm";
import {attributeScoreReference} from "@/db/attribute-reference-schema";
import {campaignCharacterAttribute,campaignCharacterProfile} from "@/db/realm-schema";
import {readInventoryPhysicsInTransaction} from "@/features/items/inventory-physical-service";
import {readCombatParticipantModifiersInTransaction} from "@/features/tabletop-operations/combat-modifier-timing-service";
import type {Context,Tx} from "@/features/tabletop-session/authority";
import type {Actor,Battle} from "./state";
import {movementPercent} from "./encumbrance";

export async function loadReview(tx:Tx,c:Context,a:Actor,b:Battle,mode:"locked"|"snapshot"="locked"){
  let weight=0;
  const captives=b.actors.filter(other=>other.heldBy===a.id&&!other.absent);
  let incomplete=false;
  for(const member of [a,...captives]){
    if(member.id<0){if(member!==a)incomplete=true;continue;}
    const {carriedWeight}=await readInventoryPhysicsInTransaction(tx,member.id,mode);
    weight+=carriedWeight.known;
    incomplete||=!!carriedWeight.unknown.length;
    if(member!==a){
      const [body]=await tx.select({weight:campaignCharacterProfile.weight}).from(campaignCharacterProfile)
        .where(eq(campaignCharacterProfile.characterId,member.id));
      if(body?.weight==null)incomplete=true;
      else weight+=body.weight;
    }
  }
  if(!weight&&!incomplete)return {percent:100,notice:"",key:"",manual:false};
  const [base]=await tx.select({value:campaignCharacterAttribute.value}).from(campaignCharacterAttribute)
    .where(and(eq(campaignCharacterAttribute.characterId,a.id),eq(campaignCharacterAttribute.attributeKey,"STR")));
  const mods=base?await readCombatParticipantModifiersInTransaction(tx,a.id,c.campaign):[];
  const strength=base?.value+mods.filter(m=>m.channel==="attribute"&&m.targetKey==="STR").reduce((v,m)=>v+m.amount,0);
  const [reference]=Number.isSafeInteger(strength)?await tx.select().from(attributeScoreReference)
    .where(and(eq(attributeScoreReference.attributeKey,"STR"),eq(attributeScoreReference.score,strength))):[];
  const capacity=reference?.maxCarry;
  const percent=capacity==null||incomplete?null:movementPercent(weight,capacity);
  const key=JSON.stringify([weight,capacity,incomplete,captives.map(p=>p.id),b.engine.runtime.roundNumber]);
  const granted=percent===null&&a.load?.key===key?a.load.percent:undefined;
  const description=(incomplete?"At least ":"")+Number(weight.toFixed(4))+" lb carried"+(capacity==null?"":" of "+capacity+" lb")+". ";
  const applied=percent??granted;
  return {key,manual:percent===null,percent:applied,
    notice:description+(applied===undefined?"Ask the G.O.D. to review missing weights or partial increments.":applied+"% Movement.")};
}
