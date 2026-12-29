import { assertCampaignCreature } from "@/features/campaigns/campaign-creature-service";
import "server-only";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { assertNewCatalogReferences } from "@/features/catalog-visibility/catalog-access";
import type { Operation, Result } from "./commands";
import { ensure, members, notify, one, rows, roster, type Context, type Member, type Tx } from "./authority";

type Draft=Extract<Operation,{kind:"material"}>;
export type Material={id:number; session:number|null; scene:number|null; kind:Draft["type"]; title:string; body:string;
  instructions:string; details:Omit<Draft,"body"|"instructions">; picture:boolean; audience:number[]; revision:number};
export type Handout=Pick<Material,"id"|"title"|"body"|"picture"|"revision">;
type Viewer={id:number; owner:string};
const projection=sql`id,title,body,artwork is not null as picture,revision`;
export function library(tx:Tx,c:Context) {
  ensure(!c.player);
  return rows<Material>(tx,sql`select ${projection},session_id as session,scene_id as scene,kind,instructions,details,
    array(select (a->>'id')::int from jsonb_array_elements(audience) a) as audience from tabletop_preparation
    where campaign_id=${c.campaign} and (session_id is null or session_id=${c.session??null}) and kind<>'opening' order by id desc`);
}
function access(c:Context){
  ensure(c.session);
  if(!c.player)return sql`true`;
  ensure(c.status==="active" && c.sceneStatus==="active" && c.scene);
  return sql`(scene_id is null or scene_id=${c.scene}) and audience @> ${JSON.stringify([{id:c.player,owner:c.user}])}::jsonb`;
}
export async function shared(tx:Tx,c:Context){
  if(!c.session || !c.player || c.status!=="active" || c.sceneStatus!=="active")return [];
  return rows<Handout>(tx,sql`select ${projection} from tabletop_preparation where session_id=${c.session} and kind='handout' and ${access(c)} order by updated_at desc,id desc`);
}
export async function illustration(tx:Tx,c:Context,id:number,revision:number){
  const row=await one<{artwork:string}>(tx,sql`select artwork from tabletop_preparation where session_id=${c.session}
    and id=${id} and revision=${revision} and kind='handout' and artwork is not null and ${access(c)}`);
  return Buffer.from(row.artwork,"base64");
}

// Same bounded Sharp decoder as the site's image pipeline. Only a flattened,
// metadata-free private derivative is retained and included in database backup.
export async function readImage(file:File) {
  ensure(file instanceof File && file.size>0 && file.size<=800000,"Choose a PNG, JPEG or WebP up to 800 KB.");
  const bytes=Buffer.from(await file.arrayBuffer());
  const magic=bytes.toString("hex",0,12);
  ensure(magic.startsWith("89504e470d0a1a0a")||magic.startsWith("ffd8ff")||/^52494646.{8}57454250$/.test(magic),"Choose a PNG, JPEG or WebP.");
  const image=sharp(bytes,{limitInputPixels:8388608,failOn:"warning"});
  const info=await image.metadata();
  ensure(info.format && ["png","jpeg","webp"].includes(info.format) && (info.pages??1)===1,"Use a single still image.");
  const encoded=await image.rotate().resize({width:1600,height:1600,fit:"inside",withoutEnlargement:true}).webp({quality:84}).toBuffer();
  ensure(encoded.length<=900000,"Please choose a smaller illustration.");
  return encoded.toString("base64");
}

export async function saveMaterial(tx:Tx,c:Context,a:Draft,art?:string):Promise<Result>{
  ensure(!c.player && c.status!=="completed" && (c.session || a.type==="note") && (!art || a.type==="handout"));
  const {body,instructions,...details}=a;
  if(a.characters.length){
    const valid=await rows<Member>(tx,sql`${members(c.campaign)} and c.id=any(${sql.param(a.characters)}::int[]) for share of c`);
    ensure(valid.length===a.characters.length);
  }
  if(a.encounter)await one(tx,sql`select 1 from campaign_session_encounter where id=${a.encounter} and session_id=${c.session} and scene_id=${c.scene??null} for share`);
  const actor={userId:c.user,roles:["god" as const]};
  if(a.item){
    await one(tx,sql`select 1 from campaign_inventory_item where campaign_id=${c.campaign} and item_id=${a.item} for share`);
    await assertNewCatalogReferences(tx,actor,"item",[a.item]);
  }
  if(a.creature){
    await assertCampaignCreature(tx,c.campaign,a.creature);
    await assertNewCatalogReferences(tx,actor,"creature",[a.creature]);
  }
  if(a.type==="group")ensure(a.characters.length || a.creature,"Select participants or a Creature definition.");
  if(a.type==="reinforcement")ensure(a.encounter && (a.creature || a.characters.length),"Choose an Encounter and its reinforcements.");
  if(a.type==="reward")ensure(a.item || a.credits || a.experience || a.fame || a.quintessence || body,"Describe the proposed reward.");
  if(a.picture){
    ensure(a.type==="handout" && !art);
    art=(await one<{artwork:string}>(tx,sql`select artwork from tabletop_preparation where id=${a.picture}
      and campaign_id=${c.campaign} and actor=${c.user} and kind='handout' and artwork is not null for share`)).artwork;
  }
  if(a.edit){
    ensure(a.revision && a.type==="handout");
    await one(tx,sql`update tabletop_preparation set title=${a.title},body=${body},instructions=${instructions},
      artwork=coalesce(${art??null},artwork),revision=revision+1,updated_at=now()
      where id=${a.edit} and session_id=${c.session} and revision=${a.revision} and kind='handout' and audience='[]'::jsonb returning id`);
  } else {
    if(a.type==="handout")ensure(body||art,"Write something to share or choose an illustration.");
    await tx.execute(sql`insert into tabletop_preparation(campaign_id,session_id,scene_id,actor,kind,title,body,instructions,details,artwork)
      values(${c.campaign},${c.session??null},${c.scene??null},${c.user},${a.type},${a.title},${body},${instructions},${JSON.stringify(details)}::jsonb,${art??null})`);
  }
  await notify(tx,c,[],true);
  return {message:"Saved privately. Nothing has been shared or awarded."};
}

export async function share(tx:Tx,c:Context,a:Extract<Operation,{kind:"share"}>){
  ensure(!c.player && c.session && (!a.characters.length || c.status==="active"),"Start the Session before sharing.");
  const item=await one<{scene:number|null;audience:Viewer[]}>(tx,sql`select scene_id as scene,audience from tabletop_preparation
    where id=${a.handout} and kind='handout' and session_id=${c.session} and revision=${a.revision} for update`);
  if(item.scene && a.characters.length)ensure(item.scene===c.scene && c.sceneStatus==="active","Choose the handout’s active Scene.");
  const party=await roster(tx,c,item.scene??undefined);
  const audience=party.filter(m=>!m.npc && a.characters.includes(m.id)).map(({id,owner})=>({id,owner}));
  ensure(audience.length===a.characters.length,"The audience changed. Review the current roster.");
  await tx.execute(sql`update tabletop_preparation set audience=${JSON.stringify(audience)}::jsonb,revision=revision+1,updated_at=now() where id=${a.handout}`);
  const affected=[...item.audience,...audience].map(m=>m.id);
  await notify(tx,c,affected,!affected.length);
  return {message:audience.length?"Shared with the reviewed audience.":"Withdrawn from future access."};
}
