import type {PendingInitiativeActionState} from "./initiative-runtime";
import {resolvePercentileCheck} from "./percentile-resolution";
import {PRACTITIONER_LEVELS} from "@/features/spell-construction/models/rules";

export function blocksResponse(actions:readonly PendingInitiativeActionState[],id:number){
  return actions.some(p=>p.actorCharacterId===id&&(p.status==="interrupted"||p.status==="active"&&p.actionKind!=="spell-cast"));
}

export function castingDefense(level:string,target?:number,face?:number){
  const rank=PRACTITIONER_LEVELS.findIndex(tier=>tier===level);
  if(rank<0)throw new Error("Review the caster’s saved practitioner level.");
  const master=rank>=PRACTITIONER_LEVELS.indexOf("Master");
  const check=target!==undefined&&face!==undefined?resolvePercentileCheck({originalTarget:target,resultTotal:face}):null;
  const needsCheck=target!==undefined&&!check;
  const allowed=!needsCheck&&(master||!!check?.succeeded);
  const bonus=master&&check?.succeeded?Math.max(0,100-target!):0;
  return {master,needsCheck,allowed,bonus,canAbandon:!master&&!allowed&&!needsCheck,check};
}
