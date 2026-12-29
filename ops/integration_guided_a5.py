"""Actual installed guided command, signed image, owned PG18 and interruptions.
Only invoked inside the positively marked independent hosted Docker daemon.
No fixture success result replaces source CI, SQL, image or cryptographic proof.
"""
import hashlib
import json
import http.cookiejar
import os
from pathlib import Path
import secrets
import socket
import subprocess
import time
import uuid
import urllib.request
from ubuntu_deploy import Operator, require
from prebuilt_release import GitHub, legacy
from integration_forward_recovery_a5 import HISTORICAL, guarded


def verify_bundled_registry(shipped, inventory):
    collections = inventory["collections"]
    required_packs = {
        "terrain", "settlement", "interiors", "household", "underground", "mobile",
        "celestial", "railway", "rail-track", "decks", "utility-pipes", "fences",
    }
    require(len(shipped) == len(collections) == len(required_packs)
            and {pack["slug"] for pack in collections} == required_packs
            and all(pack["version"] == 1 for pack in collections), "GUIDED_BUNDLED_STARTER_REGISTRY")
    expected = []
    for pack in collections:
        asset = pack["asset"]
        require(set(pack["output"]) == {"32", "64", "128"}, "GUIDED_BUNDLED_STARTER_VARIANTS")
        expected.append({
            "asset_id": asset["id"], "version": pack["version"],
            "columns": asset["slicing"]["columns"], "rows": asset["slicing"]["rows"],
            "images": pack["output"],
        })
    require(shipped == sorted(expected, key=lambda row: (row["asset_id"], row["version"])), "GUIDED_BUNDLED_STARTER_PINS")


def run(op, repo, task, registry, env_file, owned_ids, entry, arguments, invoke, commit, digest):
    guarded(task)
    historical_digest = registry.resolve(HISTORICAL)
    registry.verify(HISTORICAL, historical_digest, GitHub().publication(HISTORICAL))
    old_image = registry.identity(op, historical_digest)
    old = Operator(repo, HISTORICAL)
    _archive, old_hash = old.expected_source()
    require(old.checked_image(old_image, old_hash) == old_image, "GUIDED_HISTORICAL_SIGNATURE_SOURCE")
    live = op.inspect("serriantide")
    require(live["State"]["Running"] and op.http_health(live["Id"], 3003), "GUIDED_EXISTING_FIXTURE_HEALTH")
    op.docker("stop", live["Id"])
    op.docker("rename", live["Id"], "before-guided-" + uuid.uuid4().hex)
    root = Path(task) / "guided-owned"
    root.mkdir(mode=0o700)
    (root / ".a5-fixture").write_text("OWNED_SYNTHETIC_A5_ONLY\n")
    op.docker("run", "--rm", "--network", "none", "--user", "0", "--mount", f"type=bind,src={root},dst=/owned", old_image, "chown", "-R", "1000:1000", "/owned")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    database = "prebuilt-guided-database-" + uuid.uuid4().hex
    password = secrets.token_hex(32)
    op.docker("run", "-d", "--name", database, "--network", "host", "--mount", f"type=bind,src={root},dst=/owned", "-e", "SERRIAN_A5_OWNED_FIXTURE=1", "-e", "SERRIAN_A5_PG_PORT=" + str(port), "-e", "SERRIAN_A5_PG_PASSWORD=" + password, old_image, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts")
    owned_ids.add(op.inspect(database)["Id"])
    for _ in range(180):
        result = op.docker("exec", database, "cat", "/owned/info.json", allow_failure=True)
        if result.returncode == 0:
            info = json.loads(result.stdout)
            break
        time.sleep(1)
    else:
        raise AssertionError("Owned guided PG18 fixture failed")
    # Only the historical image runs its own reviewed 173-entry upgrade. The
    # candidate's pending migrations must execute through the installed command.
    op.docker("exec", database, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts", "--upgrade")
    settings = {"DATABASE_URL": info["databaseUrl"], "BETTER_AUTH_URL": "http://localhost:3003", "BETTER_AUTH_SECRET": secrets.token_hex(32), "BETTER_AUTH_TRUSTED_ORIGINS": "http://127.0.0.1:3003,https://synthetic-guided.trycloudflare.com", "SERRIAN_TERRAIN_ROOT": "/owned/terrain", "SERRIAN_ASSET_ROOT": "/owned/artwork", "SERRIAN_RASTER_ROOT": "/owned/raster"}
    original_env = "".join(key + "=" + value + "\n" for key, value in settings.items()).encode()
    env_file.write_bytes(original_env)
    env_file.chmod(0o600)
    op.docker("create", "--name", "serriantide", "--network", "host", "--restart=unless-stopped", "--read-only", "--memory", "2048m", "--memory-swap", "2048m", "--env-file", str(env_file), "-e", "PORT=3003", "-e", "SERRIAN_WEBSITE_LISTEN=127.0.0.1", "-e", "SERRIAN_RELEASE_COMMIT=" + HISTORICAL, "-e", "SERRIAN_EXPECTED_SOURCE_HASH=" + old_hash, "--mount", f"type=bind,src={root},dst=/owned", "--tmpfs", "/tmp:uid=1000,gid=1000,mode=700", "--tmpfs", "/app/.next/cache:uid=1000,gid=1000,mode=700", old_image)
    previous = op.inspect("serriantide")
    owned_ids.add(previous["Id"])
    op.docker("start", previous["Id"])
    require(op.await_health(previous["Id"], 3003), "GUIDED_HISTORICAL_START_FAILED")
    cookies = http.cookiejar.CookieJar()
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(cookies))
    login = urllib.request.Request("http://127.0.0.1:3003/api/auth/sign-in/email", data=json.dumps({"email": "a5-owner@example.invalid", "password": "Synthetic-Deployment-Only-Password!"}).encode(), headers={"Content-Type": "application/json", "Origin": "http://127.0.0.1:3003"})
    require(client.open(login, timeout=20).status == 200, "GUIDED_OLD_SESSION_LOGIN")
    session = json.load(client.open("http://127.0.0.1:3003/api/auth/get-session", timeout=20))["session"]["id"]

    def ledger():
        code = "const{Client}=require('pg'),f=require('/owned/info.json');(async()=>{const c=new Client({connectionString:f.databaseUrl});await c.connect();console.log((await c.query('select count(*)::int n from drizzle.__drizzle_migrations')).rows[0].n);await c.end();})()"
        return int(op.docker("exec", database, "node", "-e", code).stdout)

    require(ledger() == 173, "GUIDED_FIXTURE_PREFIX")

    # Seed the owned legacy fixture before its first backup. All schema
    # changes still go through the actual installed command.
    def campaign_rows(statement):
        program = """
const {Client}=require("pg"), f=require("/owned/info.json");
(async()=>{
  const client=new Client({connectionString:f.databaseUrl});
  await client.connect();
  try { console.log(JSON.stringify((await client.query(process.argv[1])).rows)); }
  finally { await client.end(); }
})()
"""
        return json.loads(op.docker("exec", database, "node", "-e", program, statement).stdout)

    original = campaign_rows("""
        with world_party as (
          insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,
              max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,created_by_user_id)
          values ('A5 travelers',10,10,5,1,10,0,'Credits','Rolled','a5-owner') returning id
        ), animal as (
          insert into creatures(canonical_id,canonical_name,size,created_by_user_id)
          values ('A5_OWNED_BEAST','A5 fox','Small','a5-owner') returning id
        )
        select world_party.id as campaign_id, animal.id as creature_id from world_party cross join animal
    """)
    require(len(original) == 1, "GUIDED_CREATURE_FIXTURE")
    check_choices = """
        select s.campaign_id, x.creature_id from campaign_creature_selection s
        join campaign_creature x using (campaign_id)
        join campaign a on a.id=s.campaign_id join creatures c on c.id=x.creature_id
        where s.revision=1 and a.name='A5 travelers' and c.canonical_id='A5_OWNED_BEAST'
          and c.created_by_user_id='a5-owner' and a.created_by_user_id='a5-owner'
    """
    code, text, _ = invoke(entry, arguments, "guided-decline-maintenance", "n")
    require(code == 0 and op.inspect(previous["Id"])["State"]["Running"] and ledger() == 173, "GUIDED_FIRST_DECLINE_CHANGED_SOURCE")
    code, text, _ = invoke(entry, arguments, "guided-decline-sql", ["y", "n"])
    require(code == 0 and not op.inspect(previous["Id"])["State"]["Running"] and ledger() == 173 and "Live SQL was not requested" in text, "GUIDED_SECOND_DECLINE_CHANGED_SQL")
    # Normal command discovers the active operation before LIVE_CONTAINER.
    code, text, _ = invoke(entry, arguments, "guided-commit-interrupted", "y")
    require(code == 137 and ledger() == 196 and not op.inspect(previous["Id"])["State"]["Running"], "GUIDED_COMMITTED_INTERRUPTION_NOT_REPRODUCED")
    code, text, _ = invoke(entry, arguments, "guided-create-interrupted", "y")
    require(code == 137 and ledger() == 196 and not op.inspect("serriantide")["State"]["Running"], "GUIDED_PARTIAL_CANDIDATE_NOT_REPRODUCED")
    candidate_before = op.inspect("serriantide")["Id"]
    code, text, _ = invoke(entry, [*arguments, "--status"], "guided-partial-status")
    require(code == 0 and '"partialCandidate"' in text and op.inspect("serriantide")["Id"] == candidate_before and not op.inspect(candidate_before)["State"]["Running"], "GUIDED_PARTIAL_STATUS_CHANGED_WEBSITE")
    code, text, _ = invoke(entry, arguments, "guided-startup-failure", ["y", "y"])
    require(code != 0 and "UNSAFE_ROLLBACK" in text and ledger() == 196 and not op.inspect(previous["Id"])["State"]["Running"], "GUIDED_INCOMPATIBLE_OLD_RESTARTED")
    # Accepted post-migration data invalidates the old full equality point.
    # This deliberate OWNED fixture write must survive a newly approved
    # current-schema paired restore/rehearsal without any old SQL replay.
    op.docker("exec", database, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts", "--mutate")
    code, text, _ = invoke(entry, arguments, "guided-resume", ["y", "y"])
    require(code == 0, "GUIDED_INSTALLED_RESUME_FAILED")
    current = op.inspect("serriantide")
    candidate = registry.identity(op, digest)
    require(current["Image"] == candidate and current["State"]["Running"] and current["HostConfig"]["RestartPolicy"]["Name"] == "unless-stopped" and op.http_health(current["Id"], 3003), "GUIDED_NEW_APPLICATION_HEALTH")
    require(env_file.read_bytes() == original_env and not op.inspect(previous["Id"])["State"]["Running"], "GUIDED_SOURCE_CONFIG_OR_OLD_CHANGED")
    require(campaign_rows(check_choices) == original, "GUIDED_CAMPAIGN_CREATURE_MISSING")
    require(json.load(client.open("http://127.0.0.1:3003/api/auth/get-session", timeout=20))["session"]["id"] == session, "GUIDED_ORIGINAL_SESSION_CHANGED")
    require(any(world["id"] == info["world"] for world in json.load(client.open("http://127.0.0.1:3003/api/worlds", timeout=20))["worlds"]), "GUIDED_ORIGINAL_WORLD_LOST")
    db_code = "const{Client}=require('pg'),f=require('/owned/info.json');(async()=>{const c=new Client({connectionString:f.databaseUrl});await c.connect();console.log(JSON.stringify((await c.query('select asset_id,version,columns,rows,images from atlas_pixel_bundled_artwork order by asset_id,version')).rows));await c.end();})()"
    shipped = json.loads(op.docker("exec", database, "node", "-e", db_code).stdout)
    source_index = json.loads(subprocess.check_output(["git", "show", f"{commit}:public/atlas-v2/environments/inventory.json"], cwd=repo))
    verify_bundled_registry(shipped, source_index)
    art_base = "http://127.0.0.1:3003/atlas-v2/environments"
    with client.open(art_base + "/inventory.json", timeout=20) as response:
        require(json.load(response) == source_index, "GUIDED_BUNDLED_STARTER_SERVED_INVENTORY")
    for pack in source_index["collections"]:
        for pixels, metadata in pack["output"].items():
            with client.open(f"{art_base}/{pack['slug']}/v{pack['version']}/tiles-{pixels}.png", timeout=20) as response:
                sheet = response.read(metadata["bytes"] + 1)
            require(len(sheet) == metadata["bytes"] and hashlib.sha256(sheet).hexdigest() == metadata["sha256"],
                    f"GUIDED_BUNDLED_STARTER_SHEET {pack['slug']} {pixels}px")
    sheet_count = sum(len(pack["output"]) for pack in source_index["collections"])
    print(f"PASS PREBUILT all {len(shipped)} built-in environment artwork versions and {sheet_count} served sprite sheets match the exact source", flush=True)
    sprites_db = db_code.replace("select asset_id,version,columns,rows,images from atlas_pixel_bundled_artwork order by asset_id,version",
                                 "select asset_id,version,collection_id,collection_version,sha256,bytes from sprite_bundled_asset order by asset_id,version")
    sprite_registry = json.loads(op.docker("exec", database, "node", "-e", sprites_db).stdout)
    sprite_expected = []
    for folder, manifest in (("starter-v1", "manifest.json"), ("movement-v1", "manifest.json"), ("movement-v1", "components.json"),
                             ("movement-v1", "wardrobe.json"), ("movement-v1", "compact-wardrobe.json")):
        edition = json.loads(subprocess.check_output(["git", "show", f"{commit}:data/sprites/{folder}/{manifest}"], cwd=repo))
        for sprite in edition["assets"]:
            metadata = sprite["render"]
            sprite_expected.append({"asset_id": sprite["id"], "version": sprite["version"], "collection_id": edition["collection"]["id"],
                                    "collection_version": edition["collection"]["version"], "sha256": metadata["sha256"], "bytes": metadata["bytes"]})
            with client.open(f"http://127.0.0.1:3003/sprites/{folder}/{sprite['id']}-v{sprite['version']}-render.png", timeout=20) as response:
                sheet = response.read(metadata["bytes"] + 1)
            require(len(sheet) == metadata["bytes"] and hashlib.sha256(sheet).hexdigest() == metadata["sha256"],
                    f"GUIDED_DIRECTIONAL_SPRITE_SHEET {folder} {sprite['id']}")
    require(sprite_registry == sorted(sprite_expected, key=lambda row: (row["asset_id"], row["version"])), "GUIDED_DIRECTIONAL_SPRITE_REGISTRY")
    print(f"PASS PREBUILT all {len(sprite_expected)} registered Character, NPC, Creature and equipment sprite sheets match the exact source", flush=True)
    # The source worker verified full actual before/after equality to the signed
    # offline rehearsal, including all original rows, sessions and private files.
    private_root = Path.home() / ".local/share/serrian-update/guided"
    records = []
    for directory in private_root.iterdir():
        record = legacy.private_json(directory / "operation.json")
        if record["oldContainer"] == previous["Id"]:
            records.append((directory, record))
    complete = [(d, r) for d, r in records if any(json.loads(p.read_text()).get("phase") == "complete" for p in d.glob("phase-*.json"))]
    require(len(complete) == 1, "GUIDED_COMPLETE_RECEIPT")
    directory, record = complete[0]
    events = [json.loads(file.read_text()) for file in sorted(directory.glob("phase-*.json"))]
    commits = [event["result"] for event in events if event["phase"] == "live-committed"]
    require(len(commits) == 4 and commits[0]["alreadyApplied"] is False and all(result["alreadyApplied"] for result in commits[1:]) and commits[-1].get("sqlExecuted") is False, "GUIDED_REPLAYED_COMMITTED_SQL")
    require(any(event["phase"] == "paired-point-ready" for event in events) and record["repo"] == str(Path(repo).resolve()), "GUIDED_PAIRED_POINT_LOST")
    code, text, _ = invoke(entry, arguments, "guided-repeat")
    require(code == 0 and "Already deployed and healthy" in text and op.inspect("serriantide")["Id"] == current["Id"], "GUIDED_REPEAT_CHANGED_WEBSITE")
    require(json.loads(op.docker("exec", database, "node", "-e", db_code).stdout) == shipped, "GUIDED_BUNDLED_STARTER_REPEAT")
    require(campaign_rows(check_choices) == original, "GUIDED_CAMPAIGN_CREATURE_REPEAT")
    print("PASS PREBUILT original Campaign and Creature IDs selected after guided migration, recovery and unchanged repeat", flush=True)
    print("PASS PREBUILT installed guided 173-to-196, separate approvals, signed paired restoration/ordinary offline Next.js, committed frontend death/orphan recovery, interrupted created candidate retained, failed new startup/incompatible old retained, accepted writes preserved by fresh current-schema no-SQL rehearsal, original authenticated session/World and unchanged repeat", flush=True)
