import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";

async function main() {
  const groups: string[] = [];
  await withAtlasV2Database(async ({ pool, migrateCurrent }) => {
    for (const [id, role] of [["creator", "god"], ["god-a", "god"], ["god-b", "god"], ["admin", "admin"], ["player", "player"]]) {
      await pool.query('insert into "user"(id,name,email,username) values($1,$1,$2,$1)', [id, `${id}@example.invalid`]);
      await pool.query("insert into user_role(user_id,role) values($1,$2)", [id, role]);
      await pool.query("insert into session(id,token,user_id,expires_at,updated_at) values($1,$1,$2,(clock_timestamp() at time zone 'UTC')+interval '1 hour',now())", [`session-${id}`, id]);
    }
    const { db } = await import("../src/db"), worlds = await import("../src/features/worlds/world-service");
    const access = await import("../src/features/worlds/world-access-service"), usage = await import("../src/features/worlds/world-usage-service");
    const { withWorldRequestAuthority } = await import("../src/features/worlds/world-authorization-context");
    const as = <T>(userId: string, run: () => Promise<T>) => withWorldRequestAuthority({ userId, sessionId: `session-${userId}`, proof: null, review: false, operationId: randomUUID(), reads: new Map() }, run);
    const worldId = await worlds.createWorld("creator", { name: "Synthetic Source World" });
    assert.equal((await access.authorizeWorldRead("creator", worldId)).ownerId, "creator");
    assert.equal(await usage.worldUsageAvailable(), false);
    await assert.rejects(as("creator", () => usage.worldUsageGrants("creator", worldId)), /migration 0168/i);
    const before = (await pool.query('select to_jsonb(w) value from world w where id=$1', [worldId])).rows[0].value;
    const ledger = (await pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;
    await migrateCurrent();
    assert.deepEqual((await pool.query("select * from drizzle.__drizzle_migrations order by id limit 168")).rows, ledger);
    assert.deepEqual((await pool.query('select to_jsonb(w) value from world w where id=$1', [worldId])).rows[0].value, before);
    assert.equal((await pool.query("select count(*)::int n from world_usage_grant")).rows[0].n, 0);
    groups.push("populated 0167 upgrade retains World bytes, full old ledger and private defaults; old original paths work before migration");

    const command = { requestId: randomUUID(), username: "god-a", revision: 0, state: "active", note: "Synthetic authorized private Campaign usage" };
    assert.equal((await usage.assertWorldUsage(db, "creator", worldId)).source, "owner");
    await assert.rejects(usage.assertWorldUsage(db, "god-a", worldId), /not authorized/);
    await assert.rejects(as("god-a", () => usage.changeWorldUsageGrant("god-a", worldId, command)), /unavailable/);
    await assert.rejects(as("creator", () => usage.changeWorldUsageGrant("god-a", worldId, command)), /unavailable/);
    await assert.rejects(as("creator", () => usage.changeWorldUsageGrant("creator", randomUUID(), command)), /unavailable/);
    await assert.rejects(as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { ...command, issuerId: "creator" })));
    groups.push("own usage, unrelated refusal, forged actor/World/authority and strict grant payloads");

    const collab = await import("../src/features/worlds/world-collaboration-service");
    await as("creator", () => collab.changeWorldCollaboration("creator", worldId, { action: "invite", requestId: randomUUID(), username: "god-a", role: "editor", scopes: ["overview"], protectedContent: false }));
    const invitationId = (await pool.query("select id from world_access_invitation where world_id=$1 and invitee_id='god-a'", [worldId])).rows[0].id;
    await as("god-a", () => collab.decideWorldInvitation("god-a", { action: "accept", requestId: randomUUID(), invitationId, revision: 1 }));
    assert.equal((await as("god-a", () => access.authorizeWorldRead("god-a", worldId, false, "overview"))).permission.role, "editor");
    await assert.rejects(as("god-a", () => usage.assertWorldUsage(db, "god-a", worldId)), /not authorized/);
    await assert.rejects(as("god-a", () => usage.worldUsageGrants("god-a", worldId)), /unavailable/);
    groups.push("real invitation and editor access preserved, neither grants usage or grant-management authority");

    const first = await as("creator", () => usage.changeWorldUsageGrant("creator", worldId, command)) as { id: string; revision: number };
    assert.equal(first.revision, 1);
    const retried = await as("creator", () => usage.changeWorldUsageGrant("creator", worldId, command)) as { id: string };
    assert.equal(retried.id, first.id);
    assert.equal((await pool.query("select count(*)::int n from world_usage_change")).rows[0].n, 1);
    await assert.rejects(as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { ...command, note: "Forged retry" })), /different original/);
    await assert.rejects(as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { ...command, requestId: randomUUID() })), /changed/);
    const decision = await as("god-a", () => usage.assertWorldUsage(db, "god-a", worldId));
    assert.equal(decision.sourceOwnerId, "creator"); assert.equal(decision.source, "manual-owner");
    assert.equal(decision.publishedOnly, true); assert.equal(decision.protectedContent, false);
    await assert.rejects(as("god-a", () => usage.assertWorldUsage(db, "god-a", worldId, { protectedContent: true })), /not authorized/);
    groups.push("manual grant, retained exact retry, immutable one-receipt audit, stale/hash refusal and attribution");

    await as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { ...command, requestId: randomUUID(), revision: 1, state: "revoked", note: "Stop new use" }));
    await assert.rejects(as("god-a", () => usage.assertWorldUsage(db, "god-a", worldId)), /not authorized/);
    assert.equal((await pool.query("select owner_id from world where id=$1", [worldId])).rows[0].owner_id, "creator");
    const restore = { ...command, requestId: randomUUID(), revision: 2, protectedContent: true };
    const competing = await Promise.allSettled([as("creator", () => usage.changeWorldUsageGrant("creator", worldId, restore)), as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { ...restore, requestId: randomUUID() }))]);
    assert.equal(competing.filter(r => r.status === "fulfilled").length, 1); assert.equal(competing.filter(r => r.status === "rejected").length, 1);
    assert.equal((await as("god-a", () => usage.assertWorldUsage(db, "god-a", worldId, { protectedContent: true }))).protectedContent, true);
    groups.push("revocation, retained source/ownership, protected restoration and competing revision serialization");

    const canon = await import("../src/features/worlds/world-canon-service");
    const canonCommand = { requestId: randomUUID(), revision: 0, isCanon: true, confirm: true, note: "Synthetic administrator Canon publication" };
    await assert.rejects(as("creator", () => canon.changeWorldCanon("creator", worldId, canonCommand)), /Only an Administrator/);
    await as("admin", () => canon.changeWorldCanon("admin", worldId, canonCommand));
    assert.equal((await as("god-b", () => usage.assertWorldUsage(db, "god-b", worldId))).source, "system-canon");
    await assert.rejects(as("player", () => usage.assertWorldUsage(db, "player", worldId)), /not authorized/);
    await assert.rejects(worlds.changeWorld("creator", worldId, { action: "save", revision: 1, draft: { name: "Illegal Canon write" } }), /canon World is locked/);
    await as("admin", () => canon.changeWorldCanon("admin", worldId, { ...canonCommand, requestId: randomUUID(), revision: 1, isCanon: false }));
    await assert.rejects(as("god-b", () => usage.assertWorldUsage(db, "god-b", worldId)), /not authorized/);
    groups.push("existing administrator-only Canon publication/withdrawal, free usage, Player denial and original lock");

    const { checkWorldUsageDependencies, assertWorldUsageDependencies } = await import("../src/features/worlds/world-usage-dependencies");
    const ids: number[] = [];
    for (const [owner, isCanon] of [["creator", false], ["god-a", false], ["creator", true]] as const) ids.push((await pool.query("insert into races(name,created_by_user_id,is_system_canon,canon_marked_by_user_id,canon_marked_at) values('Synthetic dependency',$1,$2,case when $2 then 'admin' else null end,case when $2 then now() else null end) returning id", [owner, isCanon])).rows[0].id);
    const dependencies = await db.transaction(tx => checkWorldUsageDependencies(tx, "god-a", null, ids.map(id => ({ kind: "race" as const, id }))));
    assert.deepEqual(dependencies.map(d => d.rights), ["restricted", "owned", "system-canon"]);
    assert.equal(dependencies[0].sourceOwnerId, null); assert.ok(dependencies[0].problem); assert.ok(dependencies[1].version);
    await assert.rejects(db.transaction(tx => assertWorldUsageDependencies(tx, "god-a", null, [{ kind: "race", id: ids[0] }])), /blocked/);
    await assert.rejects(db.transaction(tx => checkWorldUsageDependencies(tx, "god-a", 2147483647, [])), /unavailable/);
    assert.equal((await db.transaction(tx => checkWorldUsageDependencies(tx, "god-a", null, [{ kind: "race", id: 2147483647 }])))[0].rights, "unavailable");
    groups.push("independent source-owner, recipient-owner, Canon and missing catalog dependencies; forged Campaign refusal");

    const campaignId = (await pool.query("insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id) values('Synthetic A',150,100,50,25,100,0,'Credits','Assigned',0,'god-a') returning id")).rows[0].id;
    await pool.query("insert into campaign_race(campaign_id,race_id) values($1,$2)", [campaignId, ids[0]]);
    assert.equal((await db.transaction(tx => checkWorldUsageDependencies(tx, "god-a", campaignId, [{ kind: "race", id: ids[0] }])))[0].rights, "explicit");
    await assert.rejects(db.transaction(tx => checkWorldUsageDependencies(tx, "god-b", campaignId, [{ kind: "race", id: ids[0] }])), /unavailable/);
    const association = await import("../src/features/worlds/campaign-association-service");
    const timelineId = (await pool.query("select id from world_timeline where world_id=$1 and is_primary", [worldId])).rows[0].id;
    const campaignUpdatedAt = (await pool.query("select updated_at from campaign where id=$1", [campaignId])).rows[0].updated_at.toISOString();
    await assert.rejects(as("god-a", () => association.changeCampaignAssociation("god-a", worldId, { action: "link", campaignId, campaignUpdatedAt, timelineId, startingYear: null })), /unavailable|reviewed World selector/);
    assert.equal((await pool.query("select count(*)::int n from world_campaign_context where campaign_id=$1", [campaignId])).rows[0].n, 0);
    groups.push("stored Campaign catalog authority preserved; other Campaign and legacy association API cannot bypass source authorization");

    const assetId = randomUUID(), rightsId = randomUUID(), mapId = randomUUID();
    await pool.query("insert into atlas_asset(id,owner_id,revision,head_version) values($1,'creator',1,1)", [assetId]);
    await pool.query("insert into atlas_asset_version(asset_id,version,metadata,filename,format,width,height,bytes,objects) values($1,1,'{}','synthetic.png','png',1,1,1,'[]')", [assetId]);
    await pool.query("insert into atlas_composition(world_id,kind,map_id,revision,layer) values($1,'terrain',$2,1,'{\"version\":1,\"placements\":[]}')", [worldId, mapId]);
    await pool.query("insert into atlas_composition_version(world_id,kind,map_id,revision,layer) values($1,'terrain',$2,1,'{\"version\":1,\"placements\":[]}')", [worldId, mapId]);
    await pool.query("insert into atlas_asset_usage(world_id,kind,map_id,revision,asset_id,asset_version) values($1,'terrain',$2,1,$3,1)", [worldId, mapId, assetId]);
    await pool.query("insert into atlas_source_rights(id,owner_id,subject_kind,subject_id,subject_version,original) values($1,'creator','asset',$2,'1',true)", [rightsId, assetId]);
    const asset = { kind: "asset" as const, id: assetId, version: 1, sourceWorldId: worldId };
    assert.equal((await db.transaction(tx => checkWorldUsageDependencies(tx, "creator", null, [asset])))[0].rights, "owned");
    assert.equal((await db.transaction(tx => checkWorldUsageDependencies(tx, "god-a", null, [asset])))[0].rights, "restricted");
    assert.equal((await db.transaction(tx => checkWorldUsageDependencies(tx, "god-a", null, [{ ...asset, sourceWorldId: randomUUID() }])))[0].rights, "unavailable");
    const review = { decision: "approved", classification: "public-domain", reason: "Synthetic recipient authorization", evidence: "Disposable fixture", uses: ["display", "modify", "customer-access", "editable-data"], credits: "", serviceVerified: true, upstreamVerified: true, noCostVerified: true, outputVerified: true, recipientRightsVerified: true };
    await assert.rejects(pool.query("update atlas_source_rights set original=false where id=$1", [rightsId]), /append-only/);
    const reviewedRightsId = randomUUID();
    await pool.query("insert into atlas_asset_version(asset_id,version,metadata,filename,format,width,height,bytes,objects) values($1,2,'{}','synthetic-reviewed.png','png',1,1,1,'[]')", [assetId]);
    await pool.query("insert into atlas_asset_usage(world_id,kind,map_id,revision,asset_id,asset_version) values($1,'terrain',$2,1,$3,2)", [worldId, mapId, assetId]);
    await pool.query("insert into atlas_source_rights(id,owner_id,subject_kind,subject_id,subject_version,original) values($1,'creator','asset',$2,'2',false)", [reviewedRightsId, assetId]);
    await pool.query("insert into atlas_source_review(source_id,revision,reviewer_id,request_id,input_hash,review) values($1,1,'admin',$2,$3,$4)", [reviewedRightsId, randomUUID(), "a".repeat(64), review]);
    assert.equal((await db.transaction(tx => checkWorldUsageDependencies(tx, "god-a", null, [{ ...asset, version: 2 }])))[0].rights, "explicit");
    groups.push("private original artwork refused, forged association refused, independently reviewed recipient rights accepted without image disclosure");

    const restrictedRelease = randomUUID();
    await as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { ...restore, requestId: randomUUID(), revision: 3, releaseIds: [restrictedRelease] }));
    await assert.rejects(as("god-a", () => usage.assertWorldUsage(db, "god-a", worldId, { releaseId: randomUUID() })), /not authorized/);
    assert.equal((await as("god-a", () => usage.assertWorldUsage(db, "god-a", worldId, { releaseId: restrictedRelease }))).source, "manual-owner");
    await pool.query("update session set expires_at=(clock_timestamp() at time zone 'UTC')-interval '1 minute' where user_id='creator'");
    await assert.rejects(as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { ...command, requestId: randomUUID(), revision: 4 })), /Sign in again/);
    await pool.query("delete from user_role where user_id='god-a'");
    await assert.rejects(usage.assertWorldUsage(db, "god-a", worldId), /not eligible/);
    groups.push("version restrictions, expired session and fresh role revocation");

    // A failed operation must retain the original ledger and its grant revision.
    const grantBefore = (await pool.query("select * from world_usage_grant")).rows;
    await assert.rejects(db.transaction(async tx => { await tx.execute(sql`update world_usage_grant set revision=revision+1`); throw Error("Synthetic rollback"); }), /Synthetic rollback/);
    assert.deepEqual((await pool.query("select * from world_usage_grant")).rows, grantBefore);
    await assert.rejects(pool.query("update world_usage_change set note='Rewrite history'"), /append-only/);
    await assert.rejects(pool.query("delete from world_usage_change"), /append-only/);
    const oldSnapshot = JSON.parse(await readFile("drizzle/meta/0167_snapshot.json", "utf8")), nextSnapshot = JSON.parse(await readFile("drizzle/meta/0168_snapshot.json", "utf8"));
    for (const [table, old] of Object.entries(oldSnapshot.tables)) assert.deepEqual(nextSnapshot.tables[table], old, table);
    groups.push("transaction rollback and exact preservation of every pre-0168 table definition");
  });
  await writeFile("artifacts/atlas-v2/pass-1b-database-results.json", JSON.stringify({ passed: true, groups }, null, 2));
  console.log(JSON.stringify({ passed: true, groups }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
