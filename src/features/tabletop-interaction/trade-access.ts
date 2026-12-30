import "server-only";
import {sql} from "drizzle-orm";
import {mapsReady,room} from "@/features/tabletop-map/records";
import {authorize,ensure,one,type Tx} from "@/features/tabletop-session/authority";
import {selected} from "@/features/tabletop-map/binding";
import {reaches} from "./access";
import {needsReview} from "./model";
import {interactions,access} from "./records";

type Placement={campaignId:number;sessionId:number;sceneId:number;shopId:number};
// A configured merchant is an alternative to revealing an entire placement.
// Once bound, even an old revealed placement cannot bypass the audience or
// distance policy. Normal standalone visits keep their existing authorization.
export async function merchantGate(tx:Tx,placement:Placement,character:number,visit?:number){
  if(!await mapsReady(tx))return;
  const {campaignId:campaign,sessionId:session,sceneId:scene,shopId}=placement;
  const scope={campaign,session,scene};
  const {data}=await interactions(tx,scope);
  const t=data.targets.find(o=>o.merchant?.id===shopId);
  if(!t)return;
  const gate=t.merchant;ensure(gate&&!t.locked);
  const {owner}=await one<{owner:string}>(tx,sql`select player_user_id as owner from campaign_character
    where id=${character} and campaign_id=${campaign} and not is_npc and archived_at is null`);
  const c=await authorize(tx,{...scope,player:character,user:owner},"player");
  ensure(c.status==="active"&&c.sceneStatus==="active");
  if(visit)ensure(gate.visitors.some(v=>v.id===character&&v.owner===owner&&v.visit===visit));
  const board=await room(tx,c),pos=board?.data.locations[character];
  const field=t.where?await selected(tx,c,t.where,data):undefined;
  ensure(!!board===!!t.where&&reaches(t,{id:character,owner},pos,field?.area,pos&&field?.vision(pos,{id:character,owner})),"Move closer to the merchant.");
  await one(tx,sql`select 1 from campaign_session_scene_shop p join shop s on s.id=p.shop_id and s.campaign_id=p.campaign_id
    where p.session_id=${session} and p.scene_id=${scene} and p.campaign_id=${campaign} and p.shop_id=${shopId}
    and s.archived_at is null and s.storefront_state='open'`);
  return {owner,review:needsReview(t,(await access(tx,c)).mode)};
}
