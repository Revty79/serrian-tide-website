import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { profileSchema } from "./environment/model";
import { createPrivateDirectory, keygen } from "./environment/private-files";
import type { SpriteReference } from "../src/features/appearances/sprite-appearance";

const owner = "sprite-restore-owner";
const session = "sprite-restore-session";
const evidence = "artifacts/sprite-appearances";

async function main() {
  const archive = await readFile(path.join(evidence, "sprite-browser-authorized-export.zip"));
  await withAtlasV2Database(async ({ pool, port, root, databaseUrl, migrateCurrent, quiesce }) => {
    const { backupEnvironment } = await import("./environment/snapshot");
    const { checkRestored, restoreEnvironment } = await import("./environment/restore");
    const { db } = await import("../src/db");
    const artwork = await import("../src/features/worlds/artwork-library-service");
    const appearances = await import("../src/features/appearances/appearance-service");
    const { withWorldRequestAuthority } = await import("../src/features/worlds/world-authorization-context");
    const asOwner = <T>(run: () => Promise<T>) => withWorldRequestAuthority({ userId: owner, sessionId: session, proof: null, review: false, operationId: randomUUID(), reads: new Map() }, run);
    assert.equal(await appearances.spriteAppearanceAvailable(),false);
    await migrateCurrent();
    assert.equal(await appearances.spriteAppearanceAvailable(),true);

    await pool.query('insert into "user"(id,name,email,username) values($1,$1,$2,$1)', [owner, `${owner}@example.invalid`]);
    await pool.query("insert into user_role(user_id,role) values($1,'god'),($1,'admin')", [owner]);
    await pool.query("insert into session(id,token,user_id,expires_at,updated_at) values($1,$1,$2,(clock_timestamp() at time zone 'UTC')+interval '2 hours',now())", [session, owner]);
    const { rows: [creature] } = await pool.query("insert into creatures(canonical_id,canonical_name,creature_type,family,size,created_by_user_id) values('SPRITE-RESTORE','Private sprite recovery creature','Animal','Reptile','Large',$1) returning id", [owner]);

    const roots = { terrain: path.join(root,"terrain"), artwork: path.join(root,"assets"), raster:path.join(root,"raster") };
    for (const directory of Object.values(roots)) await createPrivateDirectory(directory);
    const preview = await asOwner(() => artwork.previewArtworkZip(owner, randomUUID(), archive, false, false));
    assert.ok(preview.stage);
    const { manifest } = preview.stage;
    assert.equal(manifest.version, 3);
    await asOwner(() => artwork.changeArtwork(owner,{ action:"commit", requestId:randomUUID(), previewId:preview.id, manifest }));
    await asOwner(() => artwork.changeArtwork(owner,{ action:"publish", requestId:randomUUID(), collectionId:manifest.collection.id, revision:1, version:manifest.collection.version, reviewedLicense:true }));
    assert.deepEqual(await asOwner(() => artwork.exportArtwork(owner,manifest.collection.id,manifest.collection.version)),archive);
    const ref: SpriteReference = { collectionId:manifest.collection.id, collectionVersion:manifest.collection.version, assetId:manifest.assets[0].id, assetVersion:manifest.assets[0].version };
    const subject = {kind:"creature",id:creature.id} as const;
    const document = {version:1,primary:{kind:"complete",artwork:ref},forms:[]};
    const revision = await asOwner(() => db.transaction(tx => appearances.saveAppearance(tx,owner,subject,0,document)));
    assert.equal(revision,1);
    const image = await asOwner(() => appearances.readAppearanceImage(owner,subject,revision,ref));
    const signed = (await pool.query("select v.document,p.collection_id,p.asset_id,p.asset_version from sprite_appearance_version v join sprite_appearance_pin p using(target_id,revision)")).rows;
    assert.equal(signed.length,1);
    assert.deepEqual(signed[0].document,document);

    await quiesce();
    const operator = path.join(root,"sprite-restore");
    await createPrivateDirectory(operator);
    const key = path.join(operator,"temporary.key"), trustFile = path.join(operator,"trust.json");
    await keygen(key,trustFile);
    const restoredName = "serrian_sprite_restored";
    process.env.SERRIAN_INFRA_SPRITE_BACKUP_SOURCE = databaseUrl;
    process.env.SERRIAN_INFRA_SPRITE_BACKUP_ADMIN = `postgresql://postgres@127.0.0.1:${port}/postgres`;
    process.env.SERRIAN_INFRA_SPRITE_BACKUP_TARGET = `postgresql://postgres@127.0.0.1:${port}/${restoredName}`;
    const source = profileSchema.parse({version:1,environmentId:"owned-sprite-source",purpose:"source",database:{urlEnv:"SERRIAN_INFRA_SPRITE_BACKUP_SOURCE",expectedName:"serrian_atlas_v2_dev",expectedHost:"127.0.0.1",expectedPort:port,expectedRole:"postgres",adminUrlEnv:"SERRIAN_INFRA_SPRITE_BACKUP_ADMIN"},roots,pgBin:process.env.SERRIAN_TEST_POSTGRES_BIN??(process.platform==="win32"?"C:/Program Files/PostgreSQL/18/bin":undefined),application:{directory:process.cwd(),origin:"http://127.0.0.1:1",trustFile,hosting:"local"},reserveBytes:0});
    const snapshot = path.join(operator,"snapshot"), isolated = path.join(operator,"isolated");
    const target = profileSchema.parse({...source,environmentId:"owned-sprite-restored",purpose:"dev",environmentDirectory:isolated,database:{...source.database,urlEnv:"SERRIAN_INFRA_SPRITE_BACKUP_TARGET",expectedName:restoredName},roots:{terrain:path.join(isolated,"terrain"),artwork:path.join(isolated,"artwork"),raster:path.join(isolated,"raster")}});
    const backup = await backupEnvironment(source,snapshot,key,"Owned sprite reimport and restore","ALL_APPLICATION_JOB_IMPORT_AND_DIRECT_WRITERS_STOPPED");
    assert.equal(backup.migrations,190);
    assert.ok(backup.files>=2);
    assert.equal((await restoreEnvironment(target,snapshot,key,`${target.environmentId}/${restoredName}`)).restored,true);
    assert.equal((await checkRestored(target)).verified,true);
    const restored = new pg.Pool({ connectionString:process.env.SERRIAN_INFRA_SPRITE_BACKUP_TARGET });
    try {
      assert.deepEqual((await restored.query("select v.document,p.collection_id,p.asset_id,p.asset_version from sprite_appearance_version v join sprite_appearance_pin p using(target_id,revision)")).rows,signed);
      assert.deepEqual((await restored.query("select size from creatures where id=$1",[creature.id])).rows,[{size:"Large"}]);
      assert.equal((await restored.query("select count(*)::int n from session where id=$1",[session])).rows[0].n,1);
    } finally { await restored.end(); }
    await writeFile(path.join(evidence,"paired-sprite-restore.json"),JSON.stringify({migrations:backup.migrations,files:backup.files,retainedAppearancePins:signed.length,portableBytes:archive.length,portableSha256:createHash("sha256").update(archive).digest("hex"),renderSha256:createHash("sha256").update(image).digest("hex"),verified:true},null,2)+"\n");
    console.log("PASS independent native sprite export reimport, exact appearance pin, paired snapshot and verified isolated restore");
  },188);
}

void main().catch(error => { console.error(error); process.exitCode=1; });
