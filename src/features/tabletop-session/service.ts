import "server-only";
import {changeEnvironment} from "@/features/tabletop-environment/commands";
import {interact} from "@/features/tabletop-interaction/commands";
import {changeBoard} from "@/features/tabletop-map/binding";
import { runBattle } from "@/features/tabletop-battle/commands";
import {manageHazards} from "@/features/tabletop-environment/hazards";
import { requireExploration } from "@/features/tabletop-battle/records";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { supplementAward } from "@/features/tabletop-operations/closeout-award-service";
import { envelope, type Result, type Operation } from "./commands";
import { authorize, ensure, notify, rows, type Context, type Tx } from "./authority";
import { answer, assign, invite } from "./membership";
import { admit, duplicate, launch, opening } from "./launch";
import { readImage, saveMaterial, share } from "./materials";
import { speak } from "./conversation";
import { control } from "@/features/tabletop-multiplayer/control";
import { guardPlay,held,heldMessage } from "@/features/tabletop-multiplayer/state";
import { bookmark } from "./chronicle";

async function perform(tx:Tx,c:Context,a:Operation,art?:string):Promise<Result>{
  switch(a.kind){
    case "hazard":return manageHazards(tx,c,a.order);
    case "environment":return changeEnvironment(tx,c,a);
    case "battle":return runBattle(tx,c,a);
    case "interact":return interact(tx,c,a.operation);
    case "atlas":return changeBoard(tx,c,a.operation);
    case "sheetPolicy":case "sheetAccess":case "pause":case "physical":case "review":case "result":case "transfer":
      return control(tx,c,a);
    case "invite":return invite(tx,c,{username:a.username});
    case "invitation":return answer(tx,c,a);
    case "assign":return assign(tx,c,a);
    case "quick":case "start":return launch(tx,c,a);
    case "opening":return opening(tx,c,a);
    case "admit":return admit(tx,c,a.characters);
    case "duplicate":return duplicate(tx,c,a);
    case "material":return saveMaterial(tx,c,a,art);
    case "share":return share(tx,c,a);
    case "say":return speak(tx,c,a);
    case "moment":return bookmark(tx,c,a);
    case "award":{
      ensure(c.session && c.status==="completed");
      await supplementAward(tx,c.session,{roles:["god"],userId:c.user},{note:a.reason,awards:[
        {characterId:a.character,experience:a.experience,fame:a.fame,quintessence:a.quintessence}]});
      await notify(tx,c,[a.character]);
      return {message:"Correction recorded. The original award is unchanged."};
    }
  }
}

export async function executeCommand(user:string,raw:unknown,file?:File){
  const parsed=envelope.safeParse(raw);
  ensure(parsed.success,"Check the selected records, required fields and amounts.");
  const {action,request,...scope}=parsed.data;
  const recipient=action.kind==="invitation" && ["accept","decline"].includes(action.answer);
  ensure(!scope.player || action.kind==="battle" || (action.kind==="hazard"&&["attempt","share"].includes(action.order.op)) || (action.kind==="environment"&&action.order.op==="toggle") || (action.kind==="interact"&&(["act","drop"].includes(action.operation.op)||action.operation.op==="discovery"&&action.operation.order.act==="search")) || action.kind==="say" || action.kind==="result" || action.kind==="sheetAccess" || (action.kind==="atlas"&&["arrive","move","cross"].includes(action.operation.op)));
  ensure(!file || action.kind==="material" && action.type==="handout");
  const mode=recipient?"recipient":scope.player?"player":"owner";
  if(file)await db.transaction(tx=>authorize(tx,{user,...scope},mode));
  const art=file?await readImage(file):undefined;
  const fingerprint=createHash("sha256").update(JSON.stringify(parsed.data)).update(art??"").digest("hex");
  return db.transaction(async tx=>{
    const context=await authorize(tx,{user,...scope},mode,true);
    const [prior]=await rows<{fingerprint:string;result:Result}>(tx,sql`select fingerprint,result from tabletop_receipt where actor=${user} and request=${request}`);
    if(prior){
      ensure(prior.fingerprint===fingerprint,"This request was used for another change. Refresh the table.");
      return prior.result;
    }
    if(context.session && context.status==="active" && ["admit","review","transfer"].includes(action.kind)){
      await guardPlay(tx,context.session,{session:context.session,revision:scope.playRevision??0});
    }
    if(context.session&&context.status==="active"&&action.kind==="transfer")await requireExploration(tx,context.session);
    if(context.player&&context.session&&action.kind!=="say"&&action.kind!=="sheetAccess"&&action.kind!=="result")ensure(!await held(tx,context.session,context.player),heldMessage);
    const result=await perform(tx,context,action,art);
    await tx.execute(sql`insert into tabletop_receipt(campaign_id,actor,request,fingerprint,result)
      values(${scope.campaign},${user},${request},${fingerprint},${JSON.stringify(result)}::jsonb)`);
    return result;
  });
}
