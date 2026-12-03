"""Hosted owned-daemon regression for the 2026-12-02 Production refusal.
Uses genuine signed 97df9a34, real PG18 and actual installed-command recovery.
Never runs against an owner's daemon, database, configuration or private files.
"""
import json
import http.cookiejar
import os
from pathlib import Path
import secrets
import socket
import time
import uuid
import urllib.request
from ubuntu_deploy import require, Operator
from prebuilt_release import GitHub, IMAGE, legacy

HISTORICAL = "97df9a3453aec666331945f5555ff7a549e82f64"


def guarded(task):
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted" and os.environ.get("SERRIAN_A5_OWNED_DOCKER") == "1", "OWNED_HOSTED_CI_REQUIRED")
    require((Path(task) / "owner").read_text() == "OWNED_PREBUILT_ONLY", "OWNED_RECOVERY_MARKER")
    require(os.environ.get("DOCKER_HOST", "").startswith("unix://" + str(Path(task)) + "/"), "OWNED_RECOVERY_DAEMON")


def start_other_client(op, task, token):
    guarded(task)
    require(len(token) == 32 and all(c in "0123456789abcdef" for c in token), "OWNED_CLIENT_TOKEN")
    fixture = json.loads((Path(task) / "forward-writer-fixture.json").read_text())
    code = r"""const fs=require('fs/promises'),pg=require('pg');(async()=>{if(process.env.SERRIAN_A5_OWNED_FIXTURE!=='1'||await fs.readFile('/owned/.a5-fixture','utf8')!=='OWNED_SYNTHETIC_A5_ONLY\n')throw Error('OWNERSHIP');const token=process.argv[1],info=JSON.parse(await fs.readFile('/owned/info.json','utf8')),url=new URL(info.databaseUrl);if(!/^[a-f0-9]{32}$/.test(token)||url.hostname!=='127.0.0.1'||url.pathname!=='/serrian_deployment_fixture'||url.port!==process.env.SERRIAN_A5_PG_PORT)throw Error('TARGET');const c=new pg.Client({connectionString:info.databaseUrl,application_name:'serrian-a5-transient-fixture'});await c.connect();await c.query('begin read only');const pid=(await c.query('select pg_backend_pid() pid')).rows[0].pid;await fs.writeFile('/owned/'+token+'.ready',JSON.stringify({pid}),{flag:'wx',mode:0o600});let ending=false;const finish=async()=>{if(ending)return;ending=true;clearInterval(timer);await c.query('rollback');await c.end();process.exit(0);};const timer=setInterval(()=>{void fs.access('/owned/'+token+'.stop').then(finish).catch(()=>{});},50);setTimeout(finish,180000).unref();})().catch(()=>process.exit(1));"""
    op.docker("exec", "-d", fixture["databaseContainer"], "node", "-e", code, token)
    for _ in range(100):
        result = op.docker("exec", fixture["databaseContainer"], "cat", "/owned/" + token + ".ready", allow_failure=True)
        if result.returncode == 0:
            return json.loads(result.stdout)["pid"]
        time.sleep(.05)
    raise AssertionError("Owned extra PostgreSQL client did not become ready")


def stop_other_client(op, task, token):
    guarded(task)
    fixture = json.loads((Path(task) / "forward-writer-fixture.json").read_text())
    op.docker("exec", fixture["databaseContainer"], "node", "-e", "require('fs').writeFileSync('/owned/'+process.argv[1]+'.stop','stop',{flag:'wx',mode:0o600})", token)
    for _ in range(100):
        code = "const pg=require('pg'),f=require('/owned/info.json');(async()=>{const p=new pg.Pool({connectionString:f.databaseUrl});const n=(await p.query(\"select count(*)::int n from pg_stat_activity where datname=current_database() and application_name='serrian-a5-transient-fixture'\")).rows[0].n;await p.end();if(n)process.exit(1);})()"
        if op.docker("exec", fixture["databaseContainer"], "node", "-e", code, allow_failure=True).returncode == 0:
            return
        time.sleep(.05)
    raise AssertionError("Owned extra client remained connected; no recovery attempted")


def run(op, repo, task, registry, env_file, owned_ids, entry, arguments, invoke, commit, digest):
    guarded(task)
    historical_digest = registry.resolve(HISTORICAL)
    registry.verify(HISTORICAL, historical_digest, GitHub().publication(HISTORICAL))
    registry.pull(historical_digest)
    old_image = registry.identity(op, historical_digest)
    old_source = Operator(repo, HISTORICAL)
    _archive, old_hash = old_source.expected_source()
    require(old_source.checked_image(old_image, old_hash) == old_image, "RECOVERY_OLD_SIGNED_SOURCE")
    current = op.inspect("serriantide")
    checker=Operator(repo,commit)
    _archive,source_hash=checker.expected_source()
    require(current["State"]["Running"] and checker.checked_image(current["Image"],source_hash)==current["Image"] and op.http_health(current["Id"],3003), "OWNED_RECOVERY_CURRENT_IMAGE")
    op.docker("stop", current["Id"])
    op.docker("rename", current["Id"], "prebuilt-before-forward-" + uuid.uuid4().hex)
    root = Path(task) / "forward-owned"
    root.mkdir(mode=0o700)
    (root / ".a5-fixture").write_text("OWNED_SYNTHETIC_A5_ONLY\n")
    op.docker("run", "--rm", "--network", "none", "--user", "0", "--mount", f"type=bind,src={root},dst=/owned", old_image, "chown", "-R", "1000:1000", "/owned")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    database = "prebuilt-forward-database-" + uuid.uuid4().hex
    pg_password=secrets.token_hex(32)
    op.docker("run", "-d", "--name", database, "--network", "host", "--mount", f"type=bind,src={root},dst=/owned", "-e", "SERRIAN_A5_OWNED_FIXTURE=1", "-e", "SERRIAN_A5_PG_PORT=" + str(port), "-e", "SERRIAN_A5_PG_PASSWORD=" + pg_password, old_image, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts")
    owned_ids.add(op.inspect(database)["Id"])
    for _ in range(180):
        result = op.docker("exec", database, "cat", "/owned/info.json", allow_failure=True)
        if result.returncode == 0:
            info = json.loads(result.stdout)
            break
        time.sleep(1)
    else:
        raise AssertionError("Owned historical PG18 fixture did not initialize")
    op.docker("exec", database, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts", "--upgrade")
    settings = {"DATABASE_URL": info["databaseUrl"], "BETTER_AUTH_URL": "http://localhost:3003", "BETTER_AUTH_SECRET": secrets.token_hex(32), "BETTER_AUTH_TRUSTED_ORIGINS": "http://127.0.0.1:3003,https://synthetic-forward.trycloudflare.com", "SERRIAN_TERRAIN_ROOT": "/owned/terrain", "SERRIAN_ASSET_ROOT": "/owned/artwork", "SERRIAN_RASTER_ROOT": "/owned/raster"}
    original = "".join(key + "=" + value + "\n" for key, value in settings.items()).encode()
    env_file.write_bytes(original)
    env_file.chmod(0o600)
    op.docker("create", "--name", "serriantide", "--network", "host", "--restart=unless-stopped", "--read-only", "--memory", "2048m", "--memory-swap", "2048m", "--env-file", str(env_file), "-e", "PORT=3003", "-e", "SERRIAN_WEBSITE_LISTEN=127.0.0.1", "-e", "SERRIAN_RELEASE_COMMIT=" + HISTORICAL, "-e", "SERRIAN_EXPECTED_SOURCE_HASH=" + old_hash, "--mount", f"type=bind,src={root},dst=/owned", "--tmpfs", "/tmp:uid=1000,gid=1000,mode=700", "--tmpfs", "/app/.next/cache:uid=1000,gid=1000,mode=700", old_image)
    old = op.inspect("serriantide")
    owned_ids.add(old["Id"])
    op.docker("start", old["Id"])
    require(op.await_health(old["Id"], 3003), "OWNED_HISTORICAL_START_FAILED")
    cookies = http.cookiejar.CookieJar()
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(cookies))
    login = urllib.request.Request("http://127.0.0.1:3003/api/auth/sign-in/email", data=json.dumps({"email": "a5-owner@example.invalid", "password": "Synthetic-Deployment-Only-Password!"}).encode(), headers={"Content-Type": "application/json", "Origin": "http://127.0.0.1:3003"})
    require(client.open(login, timeout=20).status == 200, "FORWARD_OLD_SESSION_LOGIN")
    session = json.load(client.open("http://127.0.0.1:3003/api/auth/get-session", timeout=20))["session"]["id"]
    # The actual old writer started against its compatible 173-entry schema.
    # Advance only this owned fixture through genuine additive reviewed SQL.
    candidate = registry.identity(op, digest)
    op.docker("run", "--rm", "--network", "host", "--env-file", str(env_file), "-e", "SERRIAN_A5_OWNED_FIXTURE=1", "-e", "SERRIAN_A5_PG_PORT=" + str(port), "-e", "SERRIAN_A5_PG_PASSWORD=" + pg_password, "--mount", f"type=bind,src={root},dst=/owned", candidate, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts", "--upgrade")
    # Credentials above are passed only in the private subprocess arguments,
    # never printed, uploaded, added to a receipt or used outside this cluster.
    fixture = {"databaseContainer": database, "oldContainer": old["Id"], "raceToken": uuid.uuid4().hex}
    (Path(task) / "forward-writer-fixture.json").write_text(json.dumps(fixture))
    token = uuid.uuid4().hex
    start_other_client(op, task, token)
    code, text, _seconds = invoke(entry, arguments, "forward-prestop-refusal", "y")
    require(code != 0 and "WRITERS_ACTIVE" in text and op.inspect(old["Id"])["State"]["Running"], "FOREIGN_CLIENT_STOPPED_WEBSITE")
    stop_other_client(op, task, token)
    code, text, _seconds = invoke(entry, arguments, "forward-freeze-race", "y")
    require(code != 0 and "UNSAFE_ROLLBACK" in text and not op.inspect(old["Id"])["State"]["Running"], "FROZEN_RACE_NOT_REPRODUCED")
    require(not op.inspect(old["Id"])["State"]["Running"] and op.inspect(old["Id"])["HostConfig"]["RestartPolicy"]["Name"] == "no", "INCOMPATIBLE_OLD_RESTARTED")
    stop_other_client(op, task, fixture["raceToken"])
    directories = (Path(legacy.Git(repo).run("rev-parse", "--absolute-git-dir")) / "serrian-deployment").iterdir()
    matches = []
    for directory in directories:
        if not directory.is_dir() or not (directory / "unsafe-rollback.json").exists():
            continue
        refusal = json.loads((directory / "unsafe-rollback.json").read_text())
        if refusal.get("oldContainer") == old["Id"]:
            require(refusal["previousApplicationCompatible"] is False and refusal["newContainer"] is None, "FORWARD_REFUSAL_STATE")
            matches.append(directory.name)
    require(len(matches) == 1, "FORWARD_RECEIPT_IDENTITY")
    recovery = matches[0]
    import serrian_prebuilt_update as updater
    import ubuntu_deploy as engine
    checker=Operator(repo,commit)
    git=legacy.Git(repo)
    before_host=updater.stopped_host(checker,engine,git,updater.recovery_receipt(git,recovery),candidate)
    _archive,source_hash=checker.expected_source()
    witness=checker.check(before_host,candidate,source_hash,frozen=True)["stateHash"]
    code, text, _seconds = invoke(entry, [*arguments, "--recover-forward", recovery], "forward-recovery", "y")
    require(code == 0 and "Forward recovery complete" in text, "FORWARD_COMMAND_FAILED")
    live = op.inspect("serriantide")
    require(live["Image"] == candidate and live["State"]["Running"] and live["HostConfig"]["RestartPolicy"]["Name"] == "unless-stopped" and op.http_health(live["Id"], 3003), "FORWARD_APPLICATION_HEALTH")
    require(env_file.read_bytes() == original and not op.inspect(old["Id"])["State"]["Running"], "FORWARD_CONFIGURATION_OR_OLD_CHANGED")
    require(json.load(client.open("http://127.0.0.1:3003/api/auth/get-session", timeout=20))["session"]["id"] == session, "FORWARD_ORIGINAL_SESSION_CHANGED")
    after_host=checker.host()
    op.docker("stop",live["Id"])
    require(checker.check(after_host,candidate,source_hash,frozen=True)["stateHash"]==witness,"FORWARD_DATABASE_FILES_OR_SESSIONS_CHANGED")
    op.docker("start",live["Id"])
    require(op.await_health(live["Id"],3003),"FORWARD_COMPATIBLE_RESTART_FAILED")
    code, text, _seconds = invoke(entry, [*arguments, "--status", "--recover-forward", recovery], "forward-repeat")
    require(code == 0 and "already recovered and healthy" in text and op.inspect("serriantide")["Id"] == live["Id"], "FORWARD_REPEAT_RESTARTED")
    print("PASS PREBUILT real old signed ledger-173 writer, genuine additive upgrade, external-client pre-stop refusal, after-stop WRITERS_ACTIVE/incompatible/no-candidate refusal, zero-client installed-command forward recovery and unchanged repeat", flush=True)
