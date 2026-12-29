import "server-only";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { initialize, requireFact, transition, type Intent, type Scenario } from "./encounter";

export type Request={ encounter:number; key:string; revision:number; command:Intent };
type Entry={request:Request; actor:string};
export type Checkpoint={spec:Scenario; log:Entry[]};

// Synthetic credentials and tokens never enter an encounter checkpoint. The
// store is created by the CLI with no URL, pool, disk or application sessions.
export async function laboratory(accounts:ReadonlyMap<string,string>){
  const users=new Map<string,string>();
  const sessions=new Map<string,string>();
  for(const [id,password] of accounts)users.set(id,await hashPassword(password));
  return {
    async login(id:string,password:string){
      const hash=users.get(id);
      requireFact(hash&&await verifyPassword({hash,password}),"Sign-in refused.");
      const token=randomUUID();
      sessions.set(token,id);
      return token;
    },
    disconnect(token:string){sessions.delete(token);},
    // The harness controls setup and restore. Never accept client checkpoints.
    open(input:Scenario,saved?:Checkpoint){
      const spec=structuredClone(input);
      let current=initialize(spec);
      let revision=0;
      const log:Entry[]=[];
      function authenticate(token:string){
        const user=sessions.get(token);
        requireFact(user&&(user===spec.referee||current.continuity.scenes.some(w=>w.locations.some(loc=>spec.reserves?.some(a=>a.id===loc.actor&&a.owner===user&&!current.revoked.includes(a.id))))||current.actors.some(a=>a.owner===user&&!current.revoked.includes(a.id))),"Access refused.");
        return user;
      }
      // No await between current authority, version check, staged clone and
      // swap. Concurrent submissions can only join the same sealed point.
      function apply(actor:string,request:Request){
        const {key,command}=request;
        requireFact(request.encounter===spec.id&&key.trim()&&key.length<=100,"Wrong encounter or request.");
        if(command.kind==="choose"||command.kind==="respond"||command.kind==="escape"||command.kind==="disposition"){
          const id=command.kind==="choose"?command.choice.actor:command.actor;
          requireFact(!current.revoked.includes(id)&&current.actors.some(a=>a.id===id&&a.owner===actor),"Control denied.");
        }
        const prior=log.findIndex(e=>e.actor===actor&&e.request.key===key);
        if(prior>=0){
          requireFact(isDeepStrictEqual(log[prior].request,request),"Retry differs.");
          return prior+1;
        }
        requireFact(revision===request.revision,"Stale decision.");
        const next=transition(spec,current,actor,command);
        if(!next.sealed.length)revision++;
        current=next;
        return log.push(structuredClone({actor,request}));
      }
      if(saved){
        requireFact(isDeepStrictEqual(spec,saved.spec),"Wrong scenario.");
        for(const e of saved.log)apply(e.actor,e.request);
        requireFact(saved.log.length===log.length,"Checkpoint contains duplicate receipts.");
      }
      return {
        async submit(token:string,request:Request){
          const user=authenticate(token);
          const receipt=apply(user,request);
          return {accepted:true,...(user===spec.referee?{receipt}:{key:request.key})};
        },
        save(token:string){
          requireFact(authenticate(token)===spec.referee,"Referee only.");
          return structuredClone({spec,log});
        },
        review(token:string){
          requireFact(authenticate(token)===spec.referee,"Referee only.");
          return structuredClone(current);
        },
        read(token:string){
          const user=authenticate(token);
          const mine=current.actors.filter(a=>a.owner===user&&!current.revoked.includes(a.id)).map(a=>a.id);
          const actors=current.actors.filter(a=>!current.absent.includes(a.id)&&(mine.includes(a.id)||!a.hidden));
          const rolls=current.rolls.flatMap((r,i)=>{
            if(!mine.includes(r.actor)&&(r.private||!actors.some(a=>a.id===r.actor)))return [];
            return [{actor:r.actor,faces:r.faces,corrections:current.amendments.filter(a=>a.roll===i).map(a=>a.faces)}];
          });
          const question=current.decision;
          const scene=current.continuity.scenes.find(w=>w.locations.some(loc=>spec.reserves?.some(a=>a.id===loc.actor&&a.owner===user)));
          if(scene&&!mine.length)return {revision:0,sceneStatus:scene.status==="paused"?"Exploration paused. Chat and sheets remain available.":scene.status,
            decision:false,actors:[] as number[],rolls:[],own:[],waitingForResponse:false,locked:[]};
          return structuredClone({revision,sceneStatus:scene?.status==="paused"?"Exploration paused. Chat and sheets remain available.":scene?.status,
            decision:current.continuity.choices.some(a=>mine.includes(a.actor)),actors:actors.map(a=>a.id),rolls,
            own:current.engine.participants.filter(a=>mine.includes(a.characterId)),
            waitingForResponse:!!question&&mine.includes(question.actor),
            locked:current.sealed.filter(c=>mine.includes(c.actor))});
        },
      };
    },
  };
}
