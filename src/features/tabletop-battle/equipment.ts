import "server-only";
import {createHash} from "node:crypto";
import {readFirearmWorkspaceInTransaction,previewFirearmPreparationInTransaction,type StartFirearmPreparationCommand} from "@/features/tabletop-operations/firearm-readiness-service";
import type {ActionDeclarationActor} from "@/features/tabletop-operations/action-declaration-service";
import type {OwnedEncounterRuntimeContext} from "@/features/tabletop-operations/runtime-integration-service";
import {ensure,type Tx} from "@/features/tabletop-session/authority";
import type {Review,Battle} from "./state";
import type {Selection} from "./model";
import type {Option} from "./catalog";

type Handling=Pick<StartFirearmPreparationCommand,"operation"|"combineFollowUp"|"targetFiringModeId"|"magazineInstanceId"|"partialLoadDisposition">;
export type Preparation={input:Handling;single?:number;stock:string};

export async function handling(tx:Tx,context:OwnedEncounterRuntimeContext,who:ActionDeclarationActor,id:number){
  if(id<0)return [];
  const {firearms}=await readFirearmWorkspaceInTransaction(tx,context,id,null,who);
  const options:Option[]=[];
  for(const f of firearms){
    const state=f.state;
    if(!state)continue;
    const stock=state.loadedRounds+" loaded · "+f.inventoryAmmunitionQuantity+" loose";
    function add(label:string,input:Handling,single?:number){
      const key=createHash("sha256").update(JSON.stringify([context.encounterId,id,f.itemInstanceId,state?.version,input])).digest("hex");
      options.push({name:label+" · "+f.itemName,key,ref:"instance:"+f.itemInstanceId,kind:"weapon",itemId:f.itemId,instanceId:f.itemInstanceId,
        description:stock,preparation:{input,single,stock}});
    }
    if(f.equipmentState!=="wielded")add("Draw",{operation:"draw"});
    if(state.requiresCycling||state.requiresRecoilRecovery)add("Prepare next shot",{operation:"recover-recoil",combineFollowUp:true});
    if(state.loadedRounds||f.attachedMagazineInstanceId)add("Unload",{operation:"unload",partialLoadDisposition:"retain"});
    const operation=state.loadedRounds||f.attachedMagazineInstanceId?"reload":"load";
    if(f.canonical.reloadType==="Single"&&state.capacityRounds){
      const max=Math.min(f.inventoryAmmunitionQuantity,state.capacityRounds-state.loadedRounds);
      if(max>0)add(operation==="reload"?"Reload":"Load",{operation},max);
    }
    if(f.canonical.reloadType==="Magazine")for(const m of f.magazines){
      if(!m.attachedWeaponInstanceId&&!m.containerInstanceId)add("Insert "+m.name+" #"+m.instanceId+" ("+m.loadedRounds+" rounds)",{operation,magazineInstanceId:m.instanceId});
    }
    for(const mode of f.modes)if(mode.id&&mode.id!==state.selectedFiringModeId)add("Switch to "+mode.name,{operation:"change-mode",targetFiringModeId:mode.id});
  }
  return options;
}

export async function prepare(tx:Tx,b:Battle,context:OwnedEncounterRuntimeContext,who:ActionDeclarationActor,id:number,option:Option,pick:Selection){
  const p=option.preparation;
  ensure(p&&pick.target===id&&option.instanceId);
  ensure(p.single?pick.rounds&&pick.rounds<=p.single:!pick.rounds,"Check the available rounds and capacity.");
  const input={...p.input,characterId:id,itemInstanceId:option.instanceId,requestedRounds:pick.rounds,
    idempotencyKey:"battle-"+b.token+"-"+id+"-"+option.key};
  const {cost,snapshot}=await previewFirearmPreparationInTransaction(tx,context,who,input);
  const review:Review={name:option.name,key:option.key,target:id,cost,modifiers:[],targetNumber:null,
    effects:[p.stock],resources:pick.rounds?[{name:"Rounds to load",amount:pick.rounds}]:[],
    review:createHash("sha256").update(JSON.stringify([option.key,snapshot])).digest("hex")};
  return {review,input};
}
