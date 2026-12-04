/** Fresh/populated migration and actual service integration. No owner database. */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { emptyMap, mapChunk, mapDocument, mapReader } from "../src/features/map-rendering/map-document";
import { worldContentHash } from "../src/features/worlds/world-continuity-codec";
import type {WorldEditorProof} from "../src/features/worlds/world-permissions";

async function main() {
 const groups: string[] = [];
 await withAtlasV2Database(async ({ pool, migrateCurrent }) => {
  if (process.argv.includes("--fresh")) { await migrateCurrent(); assert.equal((await pool.query("select count(*)::int n from drizzle.__drizzle_migrations")).rows[0].n, 184); assert.equal((await pool.query("select count(*)::int n from information_schema.tables where table_schema='public' and (table_name like 'world_pixel_%' or table_name in ('atlas_pixel_artwork','atlas_pixel_bundled_artwork'))")).rows[0].n, 13); groups.push("fresh owned PostgreSQL 18 applies all 184 reviewed migrations and creates the thirteen map/artwork/overview/reference and entrance tables"); return; }
  for (const actor of ["creator", "god-a", "god-b", "outsider"]) { await pool.query('insert into "user"(id,name,email,username)values($1,$1,$2,$1)', [actor, `${actor}@example.invalid`]); await pool.query("insert into user_role(user_id,role)values($1,'god')", [actor]); await pool.query("insert into session(id,token,user_id,expires_at,updated_at)values($1,$1,$2,(clock_timestamp() at time zone 'UTC')+interval '2 hours',now())", [`session-${actor}`, actor]); }
  const worlds = await import("../src/features/worlds/world-service"), service = await import("../src/features/worlds/pixel-map-service"), { db } = await import("../src/db");
  const worldId = await worlds.createWorld("creator", { name: "Owned synthetic map World" }), timelineId = (await worlds.getWorld("creator", worldId)).selectedTimeline.id;
  assert.equal((await service.listPixelMaps("creator", worldId)).ready, false);
  const before = (await pool.query("select to_jsonb(w) row from world w where id=$1", [worldId])).rows[0].row, oldLedger = (await pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;
  assert.equal(oldLedger.length, 173); await migrateCurrent();
  assert.deepEqual((await pool.query("select to_jsonb(w) row from world w where id=$1", [worldId])).rows[0].row, before); assert.deepEqual((await pool.query("select * from drizzle.__drizzle_migrations order by id limit 173")).rows, oldLedger);
  assert.equal((await pool.query("select count(*)::int n from drizzle.__drizzle_migrations")).rows[0].n, 184);
  groups.push("populated 173-to-184 migrations preserves the exact existing World and all 173 ledger entries; pre-migration map catalog remains safely unavailable");
  const regions = await import("../src/features/worlds/region-definitions-service"), geographyId = (await regions.changeRegionDefinition("creator", worldId, { action: "save", requestId: randomUUID(), id: null, revision: null, draft: { name: "Village region", description: "A real World location", context: "region", parentId: null } })).id;
  const layer = randomUUID(), document = emptyMap(layer, "tactical"), body = mapChunk.parse({ version: 1, runs: [[0, 1024, { artwork: "starter", frame: 0 }]], mechanics: { "10": { classification: "grass", elevation: 5, notes: "CREATOR-PRIVATE-MAP" } } }), hash = worldContentHash(body);
  document.chunks[`${layer}:0:0`] = hash; document.chunks[`${layer}:1:0`] = hash; document.chunks[`${layer}:0:1`] = hash; document.chunks[`${layer}:1:1`] = hash;
  document.objects.push({ id: randomUUID(), layer, tile: { artwork: "starter", frame: 12 }, x: 12, y: 12, width: 3, height: 3, anchorX: 0.5, anchorY: 0.5, turn: 0, mirrorX: false, mirrorY: false, mechanics: { interactive: true } });
  const command = { action: "create", requestId: randomUUID(), mapId: randomUUID(), name: "Village", description: "A reproducible new map", geographyId, protected: false, document, bodies: { [hash]: body } };
  const saved = await service.changePixelMap("creator", worldId, command); assert.deepEqual(await service.changePixelMap("creator", worldId, command), saved);
  await assert.rejects(service.changePixelMap("creator", worldId, { ...command, name: "Changed request" }), /different original/);
  const source = await service.getPixelMap("creator", worldId, saved.id); assert.deepEqual(source.document, document); assert.equal(Object.keys(source.bodies).length, 1); assert.equal(source.geographyId, geographyId);
  const reader = mapReader(source.document, source.bodies, "1", () => ""); assert.equal(reader.tileAt(layer, 63, 63)?.frame, 0); assert.equal(reader.tileAt(layer, 64, 0), null);
  assert.equal((await pool.query("select count(*)::int n from world_pixel_chunk")).rows[0].n, 1);
  await assert.rejects(pool.query("update world_pixel_chunk set body=body"), /immutable/); await assert.rejects(pool.query("delete from world_pixel_map_version"), /immutable/); await assert.rejects(pool.query("delete from world_pixel_map"), /Archive/);
  const checkpoint = await service.changePixelMap("creator", worldId, { action: "checkpoint", requestId: randomUUID(), mapId: saved.id, revision: 1, label: "Original village" }); assert.ok(checkpoint.checkpointId);
  for(let n=0;n<55;n++)await pool.query("insert into world_pixel_map_checkpoint(id,map_id,revision,label,creator_id)values($1,$2,1,$3,'creator')",[randomUUID(),saved.id,`Owned checkpoint page ${n}`]);
  const checkpointPage=await service.pixelMapHistory("creator",worldId,saved.id),checkpointTail=await service.pixelMapHistory("creator",worldId,saved.id,0,50);assert.equal(checkpointPage.checkpoints.length,50);assert.equal(checkpointPage.hasMoreCheckpoints,true);assert.equal(checkpointTail.checkpoints.length,6);assert.equal(checkpointTail.hasMoreCheckpoints,false);
  await assert.rejects(service.changePixelMap("creator", worldId, { action: "save", requestId: randomUUID(), mapId: saved.id, revision: 1, name: source.name, description: source.description, geographyId, protected: false, document: { ...document, calibration: { unit: "ft", x: 5, y: 5 } }, bodies: {} }), /exactly 3 ft/);
  for (const family of ["world", "regional", "settlement", "building", "interior", "underground", "mobile", "local", "tactical"] as const) assert.equal(mapDocument.parse(emptyMap(randomUUID(), family)).family, family);
  groups.push("exact tactical geometry, all map families, real location association, compressed shared chunks, checksum validation, explicit checkpoints, immutable versions and exact retry");
  const { withWorldRequestAuthority } = await import("../src/features/worlds/world-authorization-context"), as = <T>(actor: string, run: () => Promise<T>, proof:WorldEditorProof|null=null) => withWorldRequestAuthority({ userId: actor, sessionId: `session-${actor}`, proof, review: false, operationId: randomUUID(), reads: new Map() }, run);
  await assert.rejects(as("outsider", () => service.getPixelMap("outsider", worldId, saved.id)), /unavailable/); await assert.rejects(as("creator", () => service.changePixelMap("creator", worldId, { action: "archive", requestId: randomUUID(), mapId: saved.id, revision: 1 })), /editing control|control|lease/i);
  const releases = await import("../src/features/worlds/world-source-release-service"), usage = await import("../src/features/worlds/world-usage-service"), continuity = await import("../src/features/worlds/world-continuity-service");
  const release = await as("creator", () => releases.createSourceRelease("creator", { requestId: randomUUID(), worldId, timelineId, scope: "ordinary", published: true, confirm: true }));
  const rows = await db.transaction(tx => releases.sourceReleaseRows(tx, release.id)), mapPin = rows.find(r => r.tableName === "world_pixel_map")!; assert.equal(mapPin.unitKey, `pixel-map:${saved.id}`);
  const pinDocument = mapPin.payload.document as typeof document; assert.notEqual(pinDocument.chunks[`${layer}:0:0`], hash); assert.equal((await pool.query("select body::text body from world_pixel_chunk where hash=$1", [pinDocument.chunks[`${layer}:0:0`]])).rows[0].body.includes("CREATOR-PRIVATE"), false);
  assert.deepEqual((await service.getPixelMap("creator", worldId, saved.id)).document, document);
  const copies: { actor: string; worldId: string; mapId: string }[] = [];
  for (const actor of ["god-a", "god-b"]) {
   await as("creator", () => usage.changeWorldUsageGrant("creator", worldId, { requestId: randomUUID(), username: actor, revision: 0, state: "active", note: "Synthetic map inheritance" }));
   const campaignId = (await pool.query("insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id)values($1,150,100,50,25,100,0,'Credits','Assigned',0,$2)returning id", [`Map Campaign ${actor}`, actor])).rows[0].id;
   const preview = await as(actor, () => continuity.previewWorldContinuity(actor, { campaignId, config: { worldId, timelineId, releaseId: release.id, name: `Independent map ${actor}`, classification: "independent" } })); assert.equal(preview.blocked, false);
   const copy = await as(actor, () => continuity.initializeWorldContinuity(actor, { campaignId, previewId: preview.id, requestId: randomUUID(), confirm: true }));
   const inherited = (await service.listPixelMaps(actor, copy.worldId)).records[0]; assert.ok(inherited); assert.notEqual(inherited.id, saved.id); copies.push({ actor, worldId: copy.worldId, mapId: inherited.id });
   const local = await service.getPixelMap(actor, copy.worldId, inherited.id); assert.deepEqual(local.document, pinDocument); assert.notEqual(local.geographyId, geographyId);
  }
  const a = copies[0], b = copies[1], aBefore = await service.getPixelMap(a.actor, a.worldId, a.mapId), bBefore = await service.getPixelMap(b.actor, b.worldId, b.mapId), localDoc = structuredClone(aBefore.document), dirt = mapChunk.parse({ version: 1, runs: [[0, 1024, { artwork: "starter", frame: 1 }]], mechanics: {} }), dirtHash = worldContentHash(dirt);
  localDoc.chunks[`${layer}:0:0`] = dirtHash; localDoc.layers.push({ id: randomUUID(), name: "A details", visible: true, locked: false, opacity: 1 }); localDoc.objects[0].x = 20;
  const edit = { action: "save", requestId: randomUUID(), mapId: a.mapId, revision: aBefore.revision, name: "A's changed village", description: aBefore.description, geographyId: aBefore.geographyId, protected: false, document: localDoc, bodies: { [dirtHash]: dirt } };
  await service.changePixelMap(a.actor, a.worldId, edit); await assert.rejects(service.changePixelMap(a.actor, a.worldId, { ...edit, requestId: randomUUID() }), /newer map revision/);
  assert.deepEqual(await service.getPixelMap(b.actor, b.worldId, b.mapId), bBefore); assert.deepEqual(await service.getPixelMap("creator", worldId, saved.id), source);
  await assert.rejects(service.getPixelMap(a.actor, a.worldId, b.mapId), /unavailable/);
  await assert.rejects(service.pixelMapHistory(a.actor,a.worldId,b.mapId),/unavailable/);
  const forged = structuredClone(localDoc); forged.chunks[`${layer}:1:1`] = "a".repeat(64); await assert.rejects(service.changePixelMap(a.actor, a.worldId, { ...edit, requestId: randomUUID(), revision: 2, document: forged, bodies: {} }), /exact body/);
  const duplicate = await service.changePixelMap(a.actor, a.worldId, { action: "duplicate", requestId: randomUUID(), mapId: a.mapId, revision: 2, name: "A second independent map" }); assert.notEqual(duplicate.id, a.mapId); assert.equal((await service.listPixelMaps(b.actor, b.worldId)).records.length, 1);
  await service.changePixelMap(a.actor, a.worldId, { action: "restore-version", requestId: randomUUID(), mapId: a.mapId, revision: 2, sourceRevision: 1, confirm: true }); assert.deepEqual((await service.getPixelMap(a.actor, a.worldId, a.mapId)).document, aBefore.document);
  await service.changePixelMap(a.actor, a.worldId, { action: "archive", requestId: randomUUID(), mapId: a.mapId, revision: 3 }); await service.changePixelMap(a.actor, a.worldId, { action: "restore", requestId: randomUUID(), mapId: a.mapId, revision: 4 });
  assert.deepEqual((await service.pixelMapHistory(a.actor, a.worldId, a.mapId)).versions.map(v => v.revision), [5, 4, 3, 2, 1]);
  groups.push("ordinary source removes private map annotations without changing original data; two Campaigns inherit distinct maps and same immutable CAS bodies; A's tiles, object, layer, duplicate, restore, archive and reopen preserve B and original exactly");
  await service.changePixelMap("creator",worldId,{action:"save",requestId:randomUUID(),mapId:saved.id,revision:1,name:"Source village second edition",description:source.description,geographyId,protected:false,document,bodies:{}});
  const nextRelease=await as("creator",()=>releases.createSourceRelease("creator",{requestId:randomUUID(),worldId,timelineId,scope:"ordinary",published:true,confirm:true}));
  const updates=await import("../src/features/worlds/world-continuity-update-service"),collaboration=await import("../src/features/worlds/world-collaboration-service");
  const proof:WorldEditorProof={clientId:randomUUID(),token:randomBytes(32).toString("hex")};const access=await as(a.actor,()=>collaboration.changeWorldCollaboration(a.actor,a.worldId,{action:"acquire-control",requestId:randomUUID(),proof}),proof);const fence=access.access.editor.fence;assert.equal(typeof fence,"number");proof.fence=fence!;
  const decisions=[{unitKey:`pixel-map:${saved.id}`,decision:"import",replaceConflict:false,unlinkRelationships:false}];
  const conflict=await as(a.actor,()=>updates.previewSourceUpdates(a.actor,a.worldId,{releaseId:nextRelease.id,decisions}),proof);assert.ok(conflict.issues.some(issue=>issue.includes("replacement")));
  await assert.rejects(as(a.actor,()=>updates.applySourceUpdates(a.actor,a.worldId,{requestId:randomUUID(),previewId:conflict.id,confirm:true}),proof),/conflicts/);
  const allowed=await as(a.actor,()=>updates.previewSourceUpdates(a.actor,a.worldId,{releaseId:nextRelease.id,decisions:decisions.map(d=>({...d,replaceConflict:true}))}),proof);assert.deepEqual(allowed.issues,[]);
  const importCommand={requestId:randomUUID(),previewId:allowed.id,confirm:true};const imported=await as(a.actor,()=>updates.applySourceUpdates(a.actor,a.worldId,importCommand),proof);assert.deepEqual(await as(a.actor,()=>updates.applySourceUpdates(a.actor,a.worldId,importCommand),proof),imported);
  assert.equal((await service.getPixelMap(a.actor,a.worldId,a.mapId)).name,"Source village second edition");assert.deepEqual(await service.getPixelMap(b.actor,b.worldId,b.mapId),bBefore);assert.equal((await service.getPixelMap("creator",worldId,saved.id)).revision,2);
  groups.push("later source editions do not propagate automatically; selective whole-map import requires explicit local-conflict replacement, preserves immutable local history, retries exactly and cannot affect the original or other Campaign");
  const lifecycle = await import("../src/features/lifecycle/admin-account-lifecycle-service");
  await pool.query("insert into user_role(user_id,role)values('outsider','admin')"); const deletion = await lifecycle.previewAdminAccountDeletion("outsider", "creator"); assert.equal(deletion.canDelete, false); assert.ok(deletion.blockers.some(r => r.tableName === "world_pixel_map_version" && r.count > 0 && r.blocking));
  groups.push("actual account deletion inventory protects retained map/version/checkpoint authorship; unauthorized World/map IDs, stale save, altered retry and unknown chunk references refuse");
 }, process.argv.includes("--fresh") ? -1 : 172);
 await writeFile(process.argv.includes("--fresh") ? "artifacts/atlas-v2/pass-2b-fresh-results.json" : "artifacts/atlas-v2/pass-2b-map-results.json", JSON.stringify({ passed: true, groups }, null, 2)); console.log(JSON.stringify({ passed: true, groups }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
