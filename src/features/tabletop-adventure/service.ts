import "server-only";
import {z} from "zod";
import {sql} from "drizzle-orm";
import {db} from "@/db";
import {authorize,ensure,one,rows,type Tx} from "@/features/tabletop-session/authority";
import {documentSchema,duplicate,facts,id,playerPreview,type Draft,type Fact} from "./model";
import {apply,review,type Source} from "./install";
import {catalog,extract,signature,sources,type Pictures} from "./sources";

const ref={id:z.uuid(),revision:id},title=z.string().trim().min(1).max(150);
const op=z.discriminatedUnion("op",[
  z.strictObject({op:z.literal("library")}),
  z.strictObject({op:z.literal("sources"),session:id.optional()}),
  z.strictObject({op:z.literal("import"),session:id.optional(),select:z.array(z.string().max(80)).min(1).max(300),proof:z.string().length(64),title}),
  z.strictObject({op:z.literal("open"),...ref}),
  z.strictObject({op:z.literal("save"),existing:z.strictObject(ref).optional(),copy:z.boolean().optional(),draft:documentSchema}),
  z.strictObject({op:z.literal("archive"),...ref,archived:z.boolean()}),
  z.strictObject({op:z.literal("duplicate"),...ref,title}),
  z.strictObject({op:z.literal("player"),...ref}),
  z.strictObject({op:z.literal("review"),...ref}),
  z.strictObject({op:z.literal("apply"),...ref,request:z.uuid(),stamp:z.string().length(64),links:z.record(z.uuid(),id).optional(),again:z.boolean(),confirm:z.literal(true)}),
  z.strictObject({op:z.literal("guide"),session:id}),
  z.strictObject({op:z.literal("facts"),session:id,version:id,facts}),
]);
const input=z.strictObject({campaign:id,action:op});
const stale="This draft changed in another tab. Reopen it or save your edits as a separate copy.";
type Ref={id:string;revision:number};
async function load(tx:Tx,user:string,r:Ref,archived=false,old=false){
  const [result]=await rows<{data:Pick<Source,"document"|"pictures">;current:number;archived:boolean}>(tx,sql`
    select v.document as data,a.revision as current,a.archived from tabletop_adventure a
    join tabletop_adventure_revision v on v.adventure=a.id and v.revision=${r.revision}
    where a.owner=${user} and a.id=${r.id} for update of a`);
  ensure(result,"This private adventure is unavailable.");
  ensure(old||result.current===r.revision&&result.archived===archived,stale);
  return {id:r.id,revision:r.revision,document:documentSchema.parse(result.data.document),pictures:result.data.pictures};
}
async function save(tx:Tx,user:string,d:Draft,available:Pictures,existing?:Ref,archived=false){
  const id=existing?.id??crypto.randomUUID(),revision=(existing?.revision??0)+1;
  const document=documentSchema.parse(d),pictures:Pictures={};
  for(const s of document.scenes)for(const card of s.cards)if(card.image){
    ensure(available[card.image],"This illustration is unavailable. Import the handout again.");
    pictures[card.image]=available[card.image];
  }
  const data=JSON.stringify({document,pictures});
  ensure(data.length<=12000000,"Split this adventure or use fewer large illustrations.");
  if(existing)await one(tx,sql`update tabletop_adventure set title=${document.title},revision=${revision},archived=${archived},updated_at=now()
    where owner=${user} and id=${id} and revision=${existing.revision} returning id`);
  else await tx.execute(sql`insert into tabletop_adventure(id,owner,title,revision) values(${id},${user},${document.title},1)`);
  await tx.execute(sql`insert into tabletop_adventure_revision(adventure,revision,document) values(${id},${revision},${data}::jsonb)`);
  return {id,revision,document};
}

type Instance={session:number;title:string;version:number;revision:number;facts:Fact[];guide:Draft;
  manifest:{matches:Record<string,string>;scenes:Record<string,number>;encounters:Record<string,number>;people:Record<string,string>;pins:Record<string,number>}};
export async function adventureCommand(user:string,request:unknown){
  const parsed=input.safeParse(request);
  ensure(parsed.success,"Review the titles, unique fact names, links and field lengths, then try again.");
  const {campaign,action:a}=parsed.data;
  return db.transaction(async tx=>{
    const c=await authorize(tx,{user,campaign},"owner",true);
    const [ready]=await rows(tx,sql`select 1 where to_regclass('public.tabletop_adventure_instance') is not null`);
    ensure(ready,"Adventures need a database update. Other preparation is still available.");
    switch(a.op){
      case "library":{
        const library=await rows<{id:string;revision:number;title:string;archived:boolean;count:number}>(tx,sql`
          select a.id,a.title,a.revision,a.archived,jsonb_array_length(v.document->'document'->'scenes') as count
          from tabletop_adventure a join tabletop_adventure_revision v on v.adventure=a.id and v.revision=a.revision
          where a.owner=${user} order by a.updated_at desc,a.id`);
        const campaigns=await rows<{id:number;name:string}>(tx,sql`select id,name from campaign where created_by_user_id=${user} and archived_at is null order by name,id`);
        const sessions=await rows<{id:number;title:string}>(tx,sql`select id,title from campaign_session where campaign_id=${campaign} order by sequence_number desc`);
        const instances=await rows<Omit<Instance,"guide"|"manifest">>(tx,sql`select i.session_id as session,s.title,i.version,i.revision,i.facts
          from tabletop_adventure_instance i join campaign_session s on s.id=i.session_id join tabletop_adventure a on a.id=i.adventure
          where i.campaign_id=${campaign} and a.owner=${user} order by s.sequence_number desc`);
        return {kind:"library" as const,library,instances,sessions,campaigns,choices:await catalog(tx,c)};
      }
﻿      case "guide":{
        const guide=await one<Instance>(tx,sql`select i.session_id as session,s.title,i.version,i.revision,i.facts,i.manifest,v.document->'document' as guide
          from tabletop_adventure_instance i join campaign_session s on s.id=i.session_id
          join tabletop_adventure a on a.id=i.adventure join tabletop_adventure_revision v on v.adventure=a.id and v.revision=i.revision
          where i.campaign_id=${campaign} and i.session_id=${a.session} and a.owner=${user}`);
        return {kind:"guide" as const,guide};
      }
      case "facts":{
        const inst=await one<{facts:Fact[]}>(tx,sql`select i.facts from tabletop_adventure_instance i join tabletop_adventure d on i.adventure=d.id
          where i.campaign_id=${campaign} and i.session_id=${a.session} and d.owner=${user} and i.version=${a.version} for update of i`);
        ensure(a.facts.length===inst.facts.length&&a.facts.every((f,i)=>f.id===inst.facts[i].id&&f.name===inst.facts[i].name&&typeof f.value===typeof inst.facts[i].value));
        await tx.execute(sql`update tabletop_adventure_instance set facts=${JSON.stringify(a.facts)}::jsonb,version=version+1
          where session_id=${a.session} and version=${a.version}`);
        return {kind:"facts" as const,version:a.version+1};
      }
      case "sources":{
        const {entries}=await sources(tx,{...c,session:a.session});
        return {kind:"sources" as const,entries,proof:signature(entries)};
      }
      case "import":{
        const ctx={...c,session:a.session};
        await authorize(tx,ctx,"owner",true);
        const {entries,pictures}=await sources(tx,ctx);
        ensure(a.proof===signature(entries),"The source changed. Review Prep again.");
        const selected=entries.filter(p=>a.select.includes(p.key));
        ensure(a.select.length===selected.length);
        return {kind:"open" as const,saved:await save(tx,user,extract(a.title,selected),pictures)};
      }
      case "save":{
        const source=a.existing?await load(tx,user,a.existing,false,!!a.copy):undefined;
        return {kind:"open" as const,saved:await save(tx,user,a.copy?duplicate(a.draft,a.draft.title):a.draft,source?.pictures??{},a.copy?undefined:a.existing)};
      }
      case "archive":{
        const source=await load(tx,user,a,!a.archived);
        await save(tx,user,source.document,source.pictures,a,a.archived);
        return {kind:"archive" as const};
      }
      case "duplicate":{
        const source=await load(tx,user,a);
        return {kind:"open" as const,saved:await save(tx,user,duplicate(source.document,a.title),source.pictures)};
      }
      case "open":{
        const {id,revision,document}=await load(tx,user,a);
        return {kind:"open" as const,saved:{id,revision,document}};
      }
      case "player":return {kind:"player" as const,preview:playerPreview((await load(tx,user,a)).document)};
      case "review":return {kind:"review" as const,review:await review(tx,c,await load(tx,user,a))};
      case "apply":return {kind:"applied" as const,session:await apply(tx,c,await load(tx,user,a),a)};
    }
  },{isolationLevel:"serializable"});
}
export type Answer=Awaited<ReturnType<typeof adventureCommand>>;
export type Action=z.infer<typeof op>;
export type Library=Extract<Answer,{kind:"library"}>;
export type Guide=Extract<Answer,{kind:"guide"}>["guide"];
export type Saved=Extract<Answer,{kind:"open"}>["saved"];
