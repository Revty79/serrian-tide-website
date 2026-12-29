import { assertCampaignCreature } from "@/features/campaigns/campaign-creature-service";
import "server-only";
import {bind} from "@/features/tabletop-map/binding";
import { recordParticipation, recordTransition } from "@/features/tabletop-session/chronicle";
import { eq, sql } from "drizzle-orm";
import { campaignSession, campaignSessionScene } from "@/db/tabletop-operations-schema";
import { prepareTabletopLifecycleMutationInTransaction } from "@/features/lifecycle/tabletop-lifecycle-service";
import { assertCampaignRuntimeOperator } from "@/features/active-state/authorization";
import { assertNoOtherActiveSession, normalizeSessionMetadata, transitionSession } from "@/features/tabletop-operations/session-foundation";
import { assertSceneIsEditable, assertSceneMayStart, normalizeSceneMetadata, transitionScene } from "@/features/tabletop-operations/scene-foundation";
import { assertNoActiveSceneMemberOverlapInTransaction } from "@/features/tabletop-operations/scene-membership-service";
import { authorize, ensure, launchVersion, members, notify, one, rows, type Context, type Tx } from "./authority";
import type { Operation, Result } from "./commands";

export async function admit(tx:Tx,c:Context,characters:number[]) {
  const {session,scene,campaign}=c;
  ensure(session && scene && c.sceneStatus && c.status && characters.length,"Choose a Scene and at least one eligible participant.");
  assertSceneIsEditable(c.sceneStatus,c.status);
  const valid=await rows(tx,sql`${members(campaign)} and c.id=any(${sql.param(characters)}::int[]) for share of c`);
  ensure(valid.length===characters.length,"One of these Characters is no longer available.");
  if(c.sceneStatus==="active") await assertNoActiveSceneMemberOverlapInTransaction(tx,{campaignId:campaign,sessionId:session,sceneId:scene},characters);
  for(const character of characters){
    await tx.execute(sql`insert into campaign_session_roster(session_id,campaign_id,character_id,sort_order)
      select ${session},${campaign},${character},coalesce(max(sort_order),-1)+1 from campaign_session_roster where session_id=${session}
      on conflict do nothing`);
    const added=await rows(tx,sql`insert into campaign_session_scene_member(scene_id,session_id,campaign_id,character_id,sort_order)
      select ${scene},${session},${campaign},${character},coalesce(max(sort_order),-1)+1 from campaign_session_scene_member where scene_id=${scene}
      on conflict do nothing returning character_id`);
    if(added.length) await recordParticipation(tx,campaign,session,c.user,character,"Added to Scene",scene);
  }
  await notify(tx,c,characters);
  return {message:"Participants are on the roster and in this Scene."};
}

export async function opening(tx:Tx,c:Context,a:Extract<Operation,{kind:"opening"}>){
  ensure(c.session && c.status==="planned");
  if(a.opening) await one(tx,sql`select 1 from campaign_session_scene where id=${a.opening} and session_id=${c.session} and status='planned' for update`);
  const [prior]=await rows<{revision:number}>(tx,sql`select revision from tabletop_preparation where kind='opening' and session_id=${c.session} for update`);
  ensure(a.revision===(prior?.revision??0));
  if(!a.opening) await tx.execute(sql`delete from tabletop_preparation where kind='opening' and session_id=${c.session}`);
  else await tx.execute(sql`insert into tabletop_preparation(campaign_id,session_id,scene_id,kind,title,actor)
    values(${c.campaign},${c.session},${a.opening},'opening','Opening Scene',${c.user})
    on conflict (session_id) where kind='opening' do update set scene_id=excluded.scene_id,updated_at=now(),revision=tabletop_preparation.revision+1`);
  await tx.execute(sql`update campaign_session set updated_at=now() where id=${c.session}`);
  return {message:a.opening?"Opening Scene saved.":"Start without activating a Scene."};
}

// The same transition rules, lifecycle locks and overlapping-member checks as
// Run Active. No network hop or intermediate commit between creation and start.
export async function launch(tx:Tx,c:Context,a:Extract<Operation,{kind:"quick"|"start"}>):Promise<Result>{
  const {campaign,user}=c;
  const actor={userId:user,roles:["god" as const]};
  assertCampaignRuntimeOperator(actor,user,"Session");
  const active=await rows<{id:number}>(tx,sql`select id from campaign_session where campaign_id=${campaign} and status='active' for update`);
  assertNoOtherActiveSession(active.map(x=>x.id),-1);
  let session=c.session, scene:number|undefined;
  if(a.kind==="quick"){
    ensure(!session && !c.scene);
    const {n}=await one<{n:number}>(tx,sql`select coalesce(max(sequence_number),0)+1 as n from campaign_session where campaign_id=${campaign}`);
    const [draft]=await tx.insert(campaignSession).values({campaignId:campaign,...normalizeSessionMetadata({
      title:a.title||"Session "+n,sequenceNumber:n,godNotes:"",plannedFor:null})}).returning();
    session=draft.id;
    const [first]=await tx.insert(campaignSessionScene).values({campaignId:campaign,sessionId:session,...normalizeSceneMetadata({
      title:"Opening Scene",description:a.body,sequenceNumber:1,locationLabel:"",godNotes:""})}).returning();
    scene=first.id;
    if(a.characters.length) await admit(tx,{user,campaign,session,scene,status:"planned",sceneStatus:"planned"},a.characters);
  } else {
    ensure(session && c.status==="planned" && await launchVersion(tx,c)===a.version,"The Session changed. Review it again before starting.");
    const [chosen]=await rows<{id:number}>(tx,sql`select scene_id as id from tabletop_preparation where kind='opening' and session_id=${session}`);
    ensure((chosen?.id??null)===a.opening);
    scene=chosen?.id;
  }
  await prepareTabletopLifecycleMutationInTransaction(tx,{entityKind:"campaign-session",entityId:session},actor);
  const [current]=await tx.select().from(campaignSession).where(eq(campaignSession.id,session)).for("update");
  ensure(current && current.campaignId===campaign && current.status==="planned");
  const now=new Date();
  const next=transitionSession(current,"start",now);
  await recordTransition(tx,campaign,session,user,"Session",session,current.title,"start");
  await tx.update(campaignSession).set({...next,updatedAt:now}).where(eq(campaignSession.id,session));
  if(scene){
    await authorize(tx,{campaign,user,session,scene},"owner",true);
    await prepareTabletopLifecycleMutationInTransaction(tx,{entityKind:"scene",entityId:scene},actor);
    const [first]=await tx.select().from(campaignSessionScene).where(eq(campaignSessionScene.id,scene)).for("update");
    ensure(first?.status==="planned" && first.sessionId===session);
    assertSceneMayStart(next.status);
    await recordTransition(tx,campaign,session,user,"Scene",scene,first.title,"start");
    await assertNoActiveSceneMemberOverlapInTransaction(tx,{campaignId:campaign,sessionId:session,sceneId:scene});
    await tx.update(campaignSessionScene).set({...transitionScene(first,"start",now),updatedAt:now}).where(eq(campaignSessionScene.id,scene));
  }
  if(a.map){
    ensure(scene,"Choose an opening Scene or start mapless.");
    await bind(tx,{campaign,user,session,scene,status:"active",sceneStatus:"active"},a.map);
  }
  await notify(tx,{campaign,session,scene});
  return {message:"Session started.",session,scene};
}

export async function duplicate(tx:Tx,c:Context,a:Extract<Operation,{kind:"duplicate"}>):Promise<Result>{
  const {session,scene}=c;
  ensure(session && scene && c.status!=="completed" && c.sceneStatus==="planned","Choose a planned Scene to copy preparation.");
  if(a.encounter){
    const copied=await one<{id:number}>(tx,sql`insert into campaign_session_encounter
      (campaign_id,session_id,scene_id,title,sequence_number,encounter_type,description,god_notes)
      select campaign_id,session_id,scene_id,${a.title},(select max(sequence_number)+1 from campaign_session_encounter where scene_id=${scene}),
      encounter_type,description,god_notes from campaign_session_encounter where id=${a.encounter} and scene_id=${scene} and status='planned'
      and frozen_at is null returning id`);
    await tx.execute(sql`insert into campaign_session_encounter_participant
      (campaign_id,session_id,scene_id,encounter_id,character_id,sort_order,prep_notes)
      select campaign_id,session_id,scene_id,${copied.id},character_id,sort_order,prep_notes
      from campaign_session_encounter_participant where encounter_id=${a.encounter} and participant_kind='campaign-character'`);
    const reserves=await rows<{id:number}>(tx,sql`select distinct (details->>'creature')::int id
      from tabletop_preparation where session_id=${session} and kind='reinforcement' and details->>'encounter'=${String(a.encounter)}
      and jsonb_typeof(details->'creature')='number' order by id`);
    for(const reserve of reserves)await assertCampaignCreature(tx,c.campaign,reserve.id);
    await tx.execute(sql`insert into tabletop_preparation(campaign_id,session_id,scene_id,actor,kind,title,body,instructions,details)
      select campaign_id,session_id,scene_id,${c.user},kind,title,body,instructions,jsonb_set(details,'{encounter}',to_jsonb(${copied.id}::int))
      from tabletop_preparation where session_id=${session} and kind='reinforcement' and details->>'encounter'=${String(a.encounter)}`);
    return {message:"Copied preparation and Character references. Choose any Creature quantities separately.",session,scene,encounter:copied.id};
  }
  const copied=await one<{id:number}>(tx,sql`insert into campaign_session_scene
    (campaign_id,session_id,title,sequence_number,location_label,description,god_notes)
    select campaign_id,session_id,${a.title},(select max(sequence_number)+1 from campaign_session_scene where session_id=${session}),
    location_label,description,god_notes from campaign_session_scene where id=${scene} and status='planned' returning id`);
  await tx.execute(sql`insert into campaign_session_scene_member(campaign_id,session_id,scene_id,character_id,sort_order)
    select campaign_id,session_id,${copied.id},character_id,sort_order from campaign_session_scene_member where scene_id=${scene}`);
  return {message:"Scene text and participants copied.",session,scene:copied.id};
}
