"""Guided updater support loaded from the exact qualified release.

No command-line entry point and no independent deployment authority. The
installed frontend must supply its verified operator, policy, image and locks.
"""
import hashlib
import copy
import json
import os
from pathlib import Path
import re
import select
import subprocess
import time
import uuid


def durable_json(file, value):
    """Append a private phase receipt; never overwrite an earlier witness."""
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(file, flags, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
        json.dump(value, stream, separators=(",", ":"))
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())
    if os.name == "posix":
        parent = os.open(Path(file).parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent)
        finally:
            os.close(parent)


def operation_root(config, policy, create=False):
    # Paired data and keys live outside Git metadata and immutable packages.
    # A checkout reset/cleanup must never remove the only recovery point.
    base = Path.home() / ".local/share/serrian-update"
    policy.private_directory(base)
    root = policy.private_directory(base / "guided", create=create)
    repo = Path(config["repo"]).resolve()
    policy.require(root != repo and repo not in root.parents, "GUIDED_PRIVATE_LOCATION: recovery points must remain outside the application checkout.")
    for parent in (root, *root.parents):
        if (parent / ".git").exists():
            ignored = policy.Git(parent).run("check-ignore", "--no-index", "--quiet", "--", str(root / "serrian-private-probe"), optional=True)
            policy.require(ignored, "GUIDED_GIT_PRIVATE_DATA: this private operator location is inside an unignored repository; preserve the running website and arrange a private location.")
            break
    return root


def operation(config, identity, policy):
    policy.require(re.fullmatch(r"[a-f0-9]{32}", identity or ""), "GUIDED_OPERATION_ID: use the exact printed operation ID.")
    directory = policy.private_directory(operation_root(config, policy) / identity)
    plan = policy.private_json(directory / "operation.json")
    policy.require(plan.get("version") == 1 and plan.get("operation") == identity and plan.get("uid") == os.getuid()
                   and plan.get("repo") == str(Path(config["repo"]).resolve()) and policy.SHA.fullmatch(plan.get("commit", ""))
                   and re.fullmatch(r"sha256:[a-f0-9]{64}", plan.get("digest", ""))
                   and re.fullmatch(r"sha256:[a-f0-9]{64}", plan.get("image", ""))
                   and re.fullmatch(r"[a-f0-9]{64}", plan.get("sourceHash", ""))
                   and re.fullmatch(r"[a-f0-9]{64}", plan.get("oldContainer", ""))
                   and re.fullmatch(r"sha256:[a-f0-9]{64}", plan.get("oldImage", "")), "GUIDED_OPERATION_IDENTITY: preserve this receipt for review; no SQL or container change.")
    return directory, plan


def phase(directory, name, **details):
    durable_json(Path(directory) / ("phase-" + str(time.time_ns()) + "-" + uuid.uuid4().hex + ".json"), {"version": 1, "phase": name, **details})


def new_operation(config, operator, host, image, digest, source_hash, plan, policy):
    directory = operation_root(config, policy, create=True) / operator.run_id
    directory.mkdir(mode=0o700)
    policy.private_directory(directory)
    policy.require(plan["kind"] == "reviewed-prefix", "GUIDED_PENDING_REVIEW_REQUIRED")
    restart = host["container"]["HostConfig"]["RestartPolicy"]
    restart = restart["Name"] + ((":" + str(restart["MaximumRetryCount"])) if restart["Name"] == "on-failure" and restart["MaximumRetryCount"] else "")
    policy.require(re.fullmatch(r"(?:no|always|unless-stopped|on-failure(?::[1-9][0-9]*)?)", restart), "GUIDED_RESTART_POLICY")
    value = {"version": 1, "operation": operator.run_id, "uid": os.getuid(), "repo": str(Path(config["repo"]).resolve()), "commit": operator.commit,
             "digest": digest, "image": image, "sourceHash": source_hash, "oldContainer": host["container"]["Id"], "oldImage": host["container"]["Image"],
             "originalRestart": restart, "originalHost": host["report"], "plan": plan, "initialAttempt": operator.run_id}
    value["previousCommit"] = policy.deployed_commit(operator, host)
    durable_json(directory / "operation.json", value)
    phase(directory, "planned", attempt=operator.run_id)
    return directory, value


def phases(directory, policy):
    result = []
    for file in sorted(Path(directory).glob("phase-*.json")):
        value = policy.private_json(file)
        policy.require(value.get("version") == 1 and isinstance(value.get("phase"), str) and re.fullmatch(r"[a-z][a-z-]{1,63}", value["phase"]), "GUIDED_PHASE_RECEIPT")
        result.append(value)
    return result


def operation_status(directory, policy):
    events = phases(directory, policy)
    paired = next((event for event in reversed(events) if event["phase"] == "paired-point-ready"), None)
    return {"lastRecordedPhase": events[-1]["phase"] if events else "unknown", "pairedPointAndRehearsalRecorded": paired is not None,
            "snapshotId": paired.get("binding", {}).get("snapshotId") if paired else None,
            "liveCommitReceipts": sum(event["phase"] == "live-committed" for event in events),
            "activationComplete": any(event["phase"] == "complete" for event in events)}


def active_operation(config, policy):
    root = operation_root(config, policy, create=True)
    active = []
    for item in root.iterdir():
        policy.require(re.fullmatch(r"[a-f0-9]{32}", item.name), "GUIDED_UNKNOWN_PRIVATE_ENTRY")
        directory, record = operation(config, item.name, policy)
        events = phases(directory, policy)
        if not any(event["phase"] in ("complete", "cancelled-before-maintenance") for event in events):
            active.append(record)
    policy.require(len(active) <= 1, "GUIDED_MULTIPLE_ACTIVE: retain all points and review their exact targets before continuing.")
    return active[0] if active else None


def worker_area(directory, record, operator, host, policy, previous_compatible, allow_current=False):
    """Allocate only a fresh private attempt. Never modify source-root modes."""
    attempt = Path(directory) / ("attempt-" + operator.run_id)
    if attempt.exists():
        attempt = Path(directory) / ("attempt-" + uuid.uuid4().hex)
    attempt.mkdir(mode=0o700)
    policy.private_directory(attempt)
    area = attempt / "worker"
    area.mkdir(mode=0o700)
    (area / "peer").mkdir(mode=0o700)
    policy.require("," not in str(area) and all(not (value["path"] == "/guided" or value["path"].startswith("/guided/") or "/guided".startswith(value["path"].rstrip("/") + "/")) for value in host["report"]["roots"].values()), "GUIDED_RESERVED_MOUNT: private operation storage must not overlap an application root.")
    target = host["report"]["database"]
    app = {"directory": "/app", "origin": host["report"]["auth"]["base"], "trustFile": "/guided/input/trust.json", "hosting": "ubuntu"}
    if previous_compatible:
        app["commit"] = record["previousCommit"]
    profile = {"version": 1, "environmentId": "guided-" + record["operation"], "purpose": "source",
               "database": {"urlEnv": "SERRIAN_INFRA_GUIDED_SOURCE", "expectedName": target["name"], "expectedHost": target["host"], "expectedPort": target["port"], "expectedRole": target["role"]},
               "roots": {kind: value["path"] for kind, value in host["report"]["roots"].items()}, "application": app, "reserveBytes": 1024 * 1024 * 1024}
    marker = {"kind": "serrian-guided-operation", "version": 1, "id": str(uuid.UUID(hex=record["operation"]))}
    durable_json(area / "guided-operation.json", marker)
    durable_json(area / "source-config.json", {"version": 1, "commit": record["commit"], "digest": record["digest"], "sourceHash": record["sourceHash"], "profile": profile, "allowCurrentRecovery": allow_current, "preflightWhileRunning": True})
    # Fixed root helper touches only the just-created empty attempt's two
    # metadata files and empty peer directory. No recursive permission command.
    code = """const f=require('node:fs'),a=require('node:assert/strict');a.deepEqual(f.readdirSync('/owned').sort(),['guided-operation.json','peer','source-config.json']);for(const n of ['guided-operation.json','source-config.json']){const p='/owned/'+n;a.ok(f.lstatSync(p).isFile()&&!f.lstatSync(p).isSymbolicLink());f.chownSync(p,1000,1000);f.chmodSync(p,0o600);}a.deepEqual(f.readdirSync('/owned/peer'),[]);for(const p of ['/owned/peer','/owned']){a.ok(f.lstatSync(p).isDirectory()&&!f.lstatSync(p).isSymbolicLink());f.chownSync(p,1000,1000);f.chmodSync(p,0o700);}console.log('OWNED_NEW_GUIDED_AREA_READY');"""
    operator.docker("run", "--rm", "--network", "none", "--read-only", "--user", "0", "--mount", "type=bind,src=" + str(area) + ",dst=/owned", record["image"], "node", "-e", code)
    phase(directory, "attempt-created", attempt=operator.run_id, worker=str(area))
    return attempt, area


def offline_rehearsal(directory, record, operator, input_directory, peer_directory, require, emit):
    name = "serrian-guided-peer-" + uuid.uuid4().hex
    phase(directory, "rehearsal-starting", attempt=operator.run_id, containerName=name, input=str(input_directory), output=str(peer_directory))
    emit("Restoring and rehearsing the paired point in a separate offline container. No Production credentials, mounts or network are supplied.")
    args = ["run", "--name", name, "--label", "org.serriantide.guided-run=" + operator.run_id, "--network", "none", "--read-only", "--memory", "3072m", "--memory-swap", "3072m",
            "--tmpfs", "/tmp:uid=1000,gid=1000,mode=700,size=256m", "--tmpfs", "/app/.next/cache:uid=1000,gid=1000,mode=700,size=128m",
            "--mount", "type=bind,src=" + str(input_directory) + ",dst=/input,readonly", "--mount", "type=bind,src=" + str(peer_directory) + ",dst=/operation", record["image"],
            "node", "--conditions=react-server", "--import", "tsx", "ops/guided-rehearsal.ts", "--offline-rehearsal", "/input", "/operation"]
    operator.stage = "isolated actual application/database migration rehearsal"
    result = operator.docker(*args, allow_failure=True)
    # Keep every failed offline container and its private output for review.
    operator.save("guided-rehearsal-result.json", {"returncode": result.returncode, "stdout": result.stdout.decode(errors="replace"), "stderr": result.stderr.decode(errors="replace")})
    require(result.returncode == 0, "GUIDED_REHEARSAL_FAILED: source writers remain stopped; retain the signed point and use the printed resume/review command. No live SQL or restoration was performed.")
    value = json.loads(result.stdout)
    require(value.get("passed") and value.get("commit") == record["commit"], "GUIDED_REHEARSAL_IDENTITY")
    phase(directory, "rehearsal-complete", attempt=operator.run_id, receipt=value, containerName=name)
    return value


def retained_receipt(record):
    return {"runId": record["operation"], "plan": {"oldContainer": record["oldContainer"], "oldImage": record["oldImage"]}}


def same_host(record, host, policy):
    before, after = record["originalHost"], host["report"]
    for key in ("container", "image", "network", "port", "listen", "envSha256", "envFile", "mounts", "roots", "auth", "daemonId"):
        policy.require(before[key] == after[key], "GUIDED_HOST_CHANGED: original container, protected configuration, mounts or target changed; preserve the point for review.")
    for key in ("host", "name", "role", "port", "version"):
        policy.require(before["database"][key] == after["database"][key], "GUIDED_DATABASE_CHANGED")


def same_replacement(record, host, policy):
    """A replacement must preserve every original target/configuration binding."""
    before, after = record["originalHost"], host["report"]
    for key in ("network", "port", "listen", "envSha256", "envFile", "mounts", "roots", "auth", "daemonId"):
        policy.require(before[key] == after[key], "GUIDED_REPLACEMENT_CHANGED: signed source alone does not approve changed configuration or private storage.")
    for key in ("host", "name", "role", "port", "version"):
        policy.require(before["database"][key] == after["database"][key], "GUIDED_REPLACEMENT_DATABASE_CHANGED")


def review_partial_candidate(directory, record, operator, module, policy, candidate, api, confirm, emit):
    """Under existing checkout/daemon locks, retain a known interrupted candidate.
    Never restores data, starts old code or deletes a container. Full source
    state is independently rechecked/rehearsed by the following guided resume.
    """
    prior = [event["attempt"] for event in phases(directory, policy) if event["phase"] == "activation-starting"]
    plans = []
    git_dir = Path(operator.git("rev-parse", "--absolute-git-dir"))
    parent = policy.private_directory(git_dir / "serrian-deployment")
    for attempt in prior:
        policy.require(isinstance(attempt, str) and re.fullmatch(r"[a-f0-9]{32}", attempt), "GUIDED_CANDIDATE_ATTEMPT")
        path = policy.private_directory(parent / attempt) / "cutover-plan.json"
        if path.exists():
            plan = policy.private_json(path)
            if plan.get("oldContainer") == record["oldContainer"] and plan.get("oldImage") == record["oldImage"] and plan.get("newImage") == record["image"] and plan.get("commit") == record["commit"]:
                plans.append(plan)
    policy.require(plans, "GUIDED_CANDIDATE_UNREVIEWED: no exact preceding activation plan identifies this partial candidate; retain it for review.")
    old = operator.inspect(record["oldContainer"])
    policy.require(old["Image"] == record["oldImage"] and not old["State"]["Running"] and old["HostConfig"]["RestartPolicy"]["Name"] == "no", "GUIDED_RETAINED_OLD_CHANGED")
    fresh = operator.inspect(candidate["Id"])
    policy.require(fresh["Id"] == candidate["Id"] and fresh["Image"] == record["image"] and fresh.get("Name") == "/serriantide"
                   and fresh["HostConfig"].get("NetworkMode") == "host" and fresh["HostConfig"].get("ReadonlyRootfs")
                   and fresh["Config"].get("Cmd") == ["node", "ops/website-start.mjs"], "GUIDED_CANDIDATE_IDENTITY")
    data = module.private_file(operator.env_file)
    env = module.parse_env(data)
    policy.require(module.sha(data) == record["originalHost"]["envSha256"], "GUIDED_CONFIG_CHANGED")
    actual = dict(value.split("=", 1) for value in fresh["Config"].get("Env", []) if "=" in value)
    policy.require(all(actual.get(key) == value for key, value in env.items()) and actual.get("SERRIAN_RELEASE_COMMIT") == record["commit"]
                   and actual.get("SERRIAN_EXPECTED_SOURCE_HASH") == record["sourceHash"] and actual.get("PORT") == "3003"
                   and actual.get("SERRIAN_WEBSITE_LISTEN") == record["originalHost"]["listen"], "GUIDED_CANDIDATE_CONFIG_CHANGED")
    mounts = module.mapped_roots(fresh, env, record["originalHost"])
    shape = [{key: mount.get(key) for key in ("Type", "Name", "Source", "Destination", "RW")} for mount in mounts]
    policy.require(shape == record["originalHost"]["mounts"], "GUIDED_CANDIDATE_MOUNTS_CHANGED")
    if fresh["State"]["Running"]:
        policy.require(not operator.http_health(fresh["Id"], 3003), "GUIDED_CANDIDATE_NOW_HEALTHY: rerun status to review this exact recovered website without stopping it.")
        api.writer_diagnostic(operator, {"container": fresh, "report": record["originalHost"]}, record["image"], running=True)
    emit("Interrupted exact candidate " + fresh["Id"] + " is not serving a healthy website. Its signed image, original configuration/mounts and prior activation plan match. Retain it stopped and rehearse forward from current data; never restore the database or restart old incompatible code.")
    if confirm("Retain this interrupted candidate stopped and continue reviewed forward recovery? [y/N]: ").strip().lower() not in ("y", "yes"):
        return False
    latest = operator.inspect(fresh["Id"])
    policy.require(latest["Id"] == fresh["Id"] and latest["Image"] == fresh["Image"] and latest.get("Name") == fresh.get("Name") and latest["Config"] == fresh["Config"] and latest["Mounts"] == fresh["Mounts"] and latest["HostConfig"] == fresh["HostConfig"], "GUIDED_CANDIDATE_CHANGED_DURING_APPROVAL")
    operator.docker("update", "--restart=no", fresh["Id"])
    operator.docker("stop", "--time", "30", fresh["Id"])
    policy.require(not operator.inspect(fresh["Id"])["State"]["Running"], "GUIDED_CANDIDATE_STILL_RUNNING")
    retained = "serriantide-failed-" + uuid.uuid4().hex
    operator.docker("rename", fresh["Id"], retained)
    phase(directory, "partial-candidate-retained", attempt=operator.run_id, container=fresh["Id"], retainedName=retained)
    return True


def recover_owned_workers(directory, record, operator, policy):
    """Only called while this checkout and installed frontend are exclusively locked.
    Closing an orphan's one client rolls back an uncommitted transaction; source
    state is independently verified afterwards. No website or unrelated worker.
    """
    attempts = {record["initialAttempt"], *(event.get("attempt") for event in phases(directory, policy))}
    for run in attempts:
        if not isinstance(run, str) or not re.fullmatch(r"[a-f0-9]{32}", run):
            continue
        listing = operator.docker("ps", "-aq", "--filter", "label=org.serriantide.guided-run=" + run)
        for identity in listing.stdout.decode().splitlines():
            observed = operator.inspect(identity)
            policy.require(observed["Config"].get("Labels", {}).get("org.serriantide.guided-run") == run and observed["Image"] == record["image"], "GUIDED_ORPHAN_IDENTITY")
            cmd = observed["Config"].get("Cmd", [])
            if cmd == ["node", "--conditions=react-server", "--import", "tsx", "ops/guided-source.ts", "--source-observer", "/guided"]:
                policy.require(observed["HostConfig"]["NetworkMode"] == "host", "GUIDED_ORPHAN_IDENTITY")
                if observed["State"]["Running"]:
                    operator.docker("stop", "--time", "30", observed["Id"])
                remaining = operator.docker("ps", "-q", "--no-trunc", "--filter", "id=" + observed["Id"])
                policy.require(not remaining.stdout.strip(), "GUIDED_ORPHAN_ACTIVE")
            elif "--offline-rehearsal" in cmd:
                policy.require(observed["HostConfig"]["NetworkMode"] == "none", "GUIDED_ORPHAN_IDENTITY")
                # Preserve a completed/failed peer; a still-running independent
                # rehearsal is safe to finish and retry later without stopping it.
                policy.require(not observed["State"]["Running"], "GUIDED_REHEARSAL_STILL_RUNNING: the isolated peer is still running; wait and resume the same operation.")
            else:
                policy.require(False, "GUIDED_ORPHAN_COMMAND_CHANGED")
    lock = operator.docker("inspect", "serriantide-deployment-lock", allow_failure=True)
    if lock.returncode == 0:
        value = json.loads(lock.stdout)[0]
        expected_image = operator.inspect(record["oldImage"], image=True)
        # Docker's explicit --entrypoint clears the image CMD. This reservation
        # must retain the exact /bin/false entrypoint and no command arguments.
        policy.require(value["Image"] == record["oldImage"] and value["Config"].get("Env") == expected_image["Config"].get("Env") and not value["Config"].get("Cmd")
                       and value["Config"].get("Labels", {}).get("org.serriantide.deployment-run") in attempts and not value["State"]["Running"]
                       and value["State"].get("Status") == "created" and value["HostConfig"]["NetworkMode"] == "none"
                       and value["HostConfig"].get("ReadonlyRootfs") and value["Config"].get("Entrypoint") == ["/bin/false"] and not value.get("Mounts"), "GUIDED_DAEMON_LOCK_BUSY: another or changed reservation is retained.")
        operator.docker("rm", value["Id"])


def run_guided(config, operator, module, git, github, registry, api, confirm, emit, host, image, digest, source_hash, plan=None, resume=None, status_only=False):
    """Live controller, exclusively entered under the existing A5 locks.
    SQL and before/after proof stay in the exact signed-image worker. The shared
    A5 engine retains final frozen checks, startup, health and rollback logic.
    """
    policy = api.legacy
    if resume is None:
        policy.require(plan and plan["kind"] == "reviewed-prefix", "GUIDED_PENDING_REVIEW_REQUIRED")
        directory, record = new_operation(config, operator, host, image, digest, source_hash, plan, policy)
    else:
        directory, record = operation(config, resume, policy)
        policy.require(record["commit"] == operator.commit and record["image"] == image and record["digest"] == digest and record["sourceHash"] == source_hash, "GUIDED_PINNED_RELEASE_CHANGED")
        same_host(record, host, policy)
    command = "serrian-update --resume-guided " + record["operation"]
    emit("Private recovery operation: " + record["operation"] + ". Recovery points and keys remain outside Git at " + str(directory))
    emit("If interrupted, use: " + command)
    emit("Actual protected database target: " + json.dumps({key: host["report"]["database"][key] for key in ("host", "port", "name", "role")}, separators=(",", ":")))
    emit("Reviewed plan: " + str(record["plan"]["from"]) + " -> " + str(record["plan"]["to"]) + "; " + ", ".join(step["tag"] for step in record["plan"].get("steps", [])))
    events = phases(directory, policy)
    pending = classify(git, operator.commit, host["report"]["database"]["ledger"], policy)
    if status_only:
        return {"passed": True, "readOnly": True, "operation": record["operation"], "commit": operator.commit, "plan": pending, "nextCommand": command, "websiteChanged": False}
    # The resume adapter already recovered old leases while holding the Git
    # lock, before acquiring this attempt's new daemon reservation.
    previous_compatible = operator.previous_application_compatible(host)
    attempt, area = worker_area(directory, record, operator, host, policy, previous_compatible, pending["kind"] == "current")
    paired = next((event for event in reversed(events) if event["phase"] == "paired-point-ready"), None)
    if paired:
        old_attempt = paired.get("workerAttempt", paired.get("attempt", ""))
        policy.require(isinstance(old_attempt, str) and re.fullmatch(r"[a-f0-9]{32}", old_attempt), "GUIDED_POINT_ATTEMPT")
        expected_worker = directory / ("attempt-" + old_attempt) / "worker"
        policy.require(paired.get("input") == str(expected_worker / "input") and paired.get("peer") == str(expected_worker / "peer"), "GUIDED_POINT_PATH_CHANGED")
    source_input = paired["input"] if paired else None
    source_peer = paired["peer"] if paired else None
    observer = None
    stopped = not host["container"]["State"]["Running"]
    original_check, original_host = operator.check, operator.host
    try:
        observer = SourceObserver(operator, image, host, area, policy.require, source_input, source_peer)
        phase(directory, "observer-started", attempt=operator.run_id, container=observer.identity)
        if not paired:
            preview = observer.request("preflight")
            policy.require(preview["plan"] == pending, "GUIDED_PLAN_CHANGED")
            phase(directory, "source-preflight", attempt=operator.run_id, result=preview)
        if not stopped:
            api.writer_diagnostic(operator, host, image, running=True, owned_observer=observer)
            emit("The exact older schema and reviewed SQL plan passed. A paired backup, independent offline restoration and real application rehearsal will run during maintenance before any live SQL.")
            emit("Close database tools, other DEV instances, jobs, importers and direct private-file writers. The final zero-other-client frozen checks remain mandatory.")
            if not previous_compatible:
                emit("The current database already exceeds the old application's ledger. Once stopped, that incompatible application will not be restarted; only reviewed forward recovery is supported.")
            if confirm("Stop this website for the guided migration rehearsal? [y/N]: ").strip().lower() not in ("y", "yes"):
                phase(directory, "cancelled-before-maintenance", attempt=operator.run_id)
                return {"passed": True, "cancelled": True, "websiteChanged": False, "operation": record["operation"]}
            fresh = original_host()
            same_host(record, fresh, policy)
            api.writer_diagnostic(operator, fresh, image, running=True, owned_observer=observer)
            module.resource_check(fresh["resources"]["memoryAvailable"], fresh["resources"]["diskFree"], build_mib=4096)
            operator.recheck_guided_release(image, remaining_phases=2)
            operator.advance_guided_checkout()
            phase(directory, "maintenance-starting", attempt=operator.run_id, oldContainer=record["oldContainer"])
            operator.docker("update", "--restart=no", record["oldContainer"])
            operator.docker("stop", "--time", "30", record["oldContainer"])
            policy.require(not operator.inspect(record["oldContainer"])["State"]["Running"], "GUIDED_OLD_WRITER_ACTIVE")
            stopped = True
            phase(directory, "maintenance-stopped", attempt=operator.run_id)
        try:
            frozen = observer.request("freeze")
        except policy.Stopped as error:
            # Accepted writes after an earlier activation make its old full
            # equality proof unusable. Preserve it and require a fresh CURRENT
            # schema paired point/rehearsal. Never restore it or replay old SQL.
            if not paired or pending["kind"] != "current" or "GUIDED_INTERRUPTED_SOURCE_DIFFERS_FROM_BOTH_REVIEWED_STATES" not in str(error):
                raise
            observer.close()
            observer = None
            emit("Current data differs from the earlier before/after point. That original point is retained. A fresh current-schema paired recovery point and independent application rehearsal are required; no historical SQL will execute.")
            if confirm("Create and rehearse a fresh current-schema forward-recovery point? [y/N]: ").strip().lower() not in ("y", "yes"):
                return {"passed": True, "cancelled": True, "maintenance": True, "operation": record["operation"], "nextCommand": command}
            attempt, area = worker_area(directory, record, operator, host, policy, previous_compatible, allow_current=True)
            observer = SourceObserver(operator, image, host, area, policy.require)
            phase(directory, "observer-started", attempt=operator.run_id, container=observer.identity, currentSchemaRecovery=True)
            preview = observer.request("preflight")
            policy.require(preview["plan"]["kind"] == "current", "GUIDED_RECOVERY_SCHEMA_CHANGED")
            frozen = observer.request("freeze")
            paired = None
        if not paired:
            source_input, source_peer = str(area / "input"), str(area / "peer")
            offline_rehearsal(directory, record, operator, source_input, source_peer, policy.require, emit)
            phase(directory, "paired-point-ready", attempt=operator.run_id, workerAttempt=attempt.name.removeprefix("attempt-"), input=source_input, peer=source_peer, binding=frozen["binding"])
        approval = observer.request("approval")
        emit("Verified paired point " + approval["binding"]["snapshotId"] + "; full independent restore, reviewed migrations and ordinary Next.js/HTTP startup passed offline.")
        emit("Exact plan: " + str(frozen["from"]) + " -> " + str(frozen["to"]) + "; approval digest " + approval["approval"])
        emit("No source restoration is performed. After schema changes, an incompatible old application will remain stopped if activation fails. Use the supported resume command above.")
        if confirm("Approve this exact live migration (or verified committed-state retry) and signed-image activation? [y/N]: ").strip().lower() not in ("y", "yes"):
            phase(directory, "live-approval-declined", attempt=operator.run_id)
            emit("Live SQL was not requested. The maintenance state and recovery point are retained. Resume with: " + command)
            return {"passed": True, "cancelled": True, "maintenance": True, "operation": record["operation"], "nextCommand": command}
        operator.recheck_guided_release(image, remaining_phases=1)
        operator.advance_guided_checkout()
        # Recheck protected target/configuration, free port and activation
        # resources after the owner considered the rehearsal, BEFORE live SQL.
        before_sql = api.stopped_host(operator, module, git, retained_receipt(record), image, lambda: observer.request("diagnostic"))
        same_host(record, before_sql, policy)
        module.resource_check(before_sql["resources"]["memoryAvailable"], before_sql["resources"]["diskFree"], build_mib=2048)
        phase(directory, "live-approval", attempt=operator.run_id, approval=approval)
        result = observer.request("apply", approval=approval["approval"])
        phase(directory, "live-committed", attempt=operator.run_id, result=result)

        def held_host():
            current = api.stopped_host(operator, module, git, retained_receipt(record), image, lambda: observer.request("diagnostic"))
            same_host(record, current, policy)
            return current

        def held_check(current, checked_image, checked_source, frozen=False):
            policy.require(checked_image == image and checked_source == source_hash, "GUIDED_CHECK_IDENTITY")
            value = observer.request("frozen-check" if frozen else "check")
            policy.require(value.get("passed") and value.get("commit") == record["commit"] and value.get("sourceHash") == source_hash
                           and value.get("roots") == current["report"]["roots"] and value.get("auth") == current["report"]["auth"], "GUIDED_CHECK_TARGET_CHANGED")
            return value

        operator.host, operator.check = held_host, held_check
        approved = copy.deepcopy(held_host())
        policy.verify_ledger(approved["report"]["database"]["ledger"], policy.expected_ledger(git, operator.commit))
        module.resource_check(approved["resources"]["memoryAvailable"], approved["resources"]["diskFree"], build_mib=2048)
        # Restart policy belongs to the NEW healthy writer. Actual post-migration
        # ledger remains in this host so old-image rollback cannot look compatible.
        name, _, retries = record["originalRestart"].partition(":")
        approved["container"]["HostConfig"]["RestartPolicy"] = {"Name": name, "MaximumRetryCount": int(retries) if retries else 0}
        operator.recheck_guided_release(image)
        phase(directory, "activation-starting", attempt=operator.run_id)
        deployed = module.Operator.cutover(operator, approved, image, source_hash)
        deployed.update(databaseMigrated=record.get("plan", {}).get("from", frozen["from"]) < frozen["to"], databaseMigratedThisAttempt=not result.get("alreadyApplied", False), guidedOperation=record["operation"], recoveryPoint=approval["binding"]["snapshotId"])
        phase(directory, "complete", attempt=operator.run_id, result=deployed)
        emit("Guided update complete: " + record["commit"] + ". Real application health, exact ledger/schema, original configuration and private roots passed. The previous container and every recovery point remain retained.")
        return deployed
    except Exception:
        if stopped:
            emit("Guided maintenance is retained. No database restoration or incompatible-old-image restart was requested. Supported retry: " + command)
        raise
    finally:
        operator.check, operator.host = original_check, original_host
        if observer is not None:
            observer.close()


def classify(git, commit, ledger, policy):
    require = policy.require
    journal = json.loads(git.blob(commit, "drizzle/meta/_journal.json"))["entries"]
    require(isinstance(journal, list) and 0 < len(journal) <= 10000, "GUIDED_INVALID_JOURNAL")
    previous = 0
    for index, entry in enumerate(journal):
        require(type(entry.get("idx")) is int and entry["idx"] == index and re.fullmatch(r"[0-9]{4}_[A-Za-z0-9_]+", entry.get("tag", "")) and type(entry.get("when")) is int and entry["when"] > previous, "GUIDED_INVALID_JOURNAL")
        previous = entry["when"]
    require(isinstance(ledger, list) and len(ledger) <= len(journal), "GUIDED_DATABASE_AHEAD")
    for row, entry in zip(ledger, journal):
        raw = git.blob(commit, "drizzle/" + entry["tag"] + ".sql")
        require(isinstance(row, dict) and set(row) == {"hash", "created_at"} and row["created_at"] == str(entry["when"]) and row["hash"] in policy.migration_hashes(raw, entry["tag"]), "GUIDED_DIVERGENT_LEDGER")
    baseline = len(ledger)
    def sha(data):
        return hashlib.sha256(data).hexdigest()
    if baseline == len(journal):
        return {"version": 1, "kind": "current", "from": baseline, "to": len(journal), "steps": [], "planHash": sha(json.dumps({"baseline": baseline, "ledger": ledger}, separators=(",", ":")).encode())}
    require(baseline >= 168, "GUIDED_UNSUPPORTED_OLDER_PREFIX: retain the website and obtain a reviewed earlier-prefix plan.")
    register = json.loads(git.blob(commit, "ops/guided-database-plan.json"))
    require(register.get("version") == 1 and isinstance(register.get("migrations"), list), "GUIDED_PLAN_REVIEW_REQUIRED")
    approvals = register["migrations"]
    require(len(approvals) <= 10000 and all(isinstance(item, dict) and set(item) == {"idx", "tag", "when", "sha256"} and type(item["idx"]) is int and type(item["when"]) is int and isinstance(item["sha256"], str) and re.fullmatch(r"[a-f0-9]{64}", item["sha256"]) for item in approvals), "GUIDED_INVALID_REVIEW")
    require(len({item["idx"] for item in approvals}) == len(approvals), "GUIDED_DUPLICATE_REVIEW")
    steps = []
    for entry in journal[baseline:]:
        raw = git.blob(commit, "drizzle/" + entry["tag"] + ".sql")
        canonical = sha(raw.replace(b"\r\n", b"\n"))
        approval = next((item for item in approvals if item["idx"] == entry["idx"]), None)
        require(approval == {"idx": entry["idx"], "tag": entry["tag"], "when": entry["when"], "sha256": canonical}, "GUIDED_UNREVIEWED_MIGRATION: no shutdown or SQL is authorized; obtain a reviewed release plan.")
        require(entry["idx"] < 173 or raw and b"\r" not in raw and raw.endswith(b"\n"), "GUIDED_NONDETERMINISTIC_MIGRATION")
        steps.append({"idx": entry["idx"], "tag": entry["tag"], "created_at": str(entry["when"]), "sha256": sha(raw), "canonicalSha256": canonical})
    return {"version": 1, "kind": "reviewed-prefix", "from": baseline, "to": len(journal), "steps": steps, "planHash": sha(json.dumps({"baseline": baseline, "ledger": ledger, "steps": steps}, separators=(",", ":")).encode())}


class SourceObserver:
    """One bounded source-container session. No SQL or image substitution here."""
    def __init__(self, operator, image, host, directory, require, input_directory=None, peer_directory=None):
        self.operator, self.require = operator, require
        self.name = "serrian-guided-source-" + uuid.uuid4().hex
        self.image, self.directory = image, Path(directory)
        self.buffer, self.sequence, self.identity = bytearray(), 0, None
        self.process, self.error_log = None, None
        self.require(re.fullmatch(r"sha256:[a-f0-9]{64}", image), "GUIDED_EXACT_IMAGE_REQUIRED")
        self.error_log = (operator.output / (self.name + ".stderr.log")).open("xb")
        args = ["docker", "run", "--pull=never", "--rm", "-i", "--name", self.name, "--label", "org.serriantide.guided-run=" + operator.run_id,
                "--network", "host", "--read-only", "--memory", "1024m", "--memory-swap", "1024m", "--tmpfs", "/tmp:uid=1000,gid=1000,mode=700,size=256m",
                "--env-file", str(operator.env_file), "-e", "SERRIAN_PROBE_READ_ONLY_ROOTS=1", "-e", "SERRIAN_RELEASE_COMMIT=" + operator.commit,
                "--mount", "type=bind,src=" + str(self.directory) + ",dst=/guided", *operator.mount_args(host)]
        for source, destination in ((input_directory, "/guided/input"), (peer_directory, "/guided/peer")):
            if source is not None:
                require(Path(source).is_absolute() and "," not in str(source), "GUIDED_PRIVATE_BIND_PATH")
                args += ["--mount", "type=bind,src=" + str(source) + ",dst=" + destination + ",readonly"]
        args += [image,
                "node", "--conditions=react-server", "--import", "tsx", "ops/guided-source.ts", "--source-observer", "/guided"]
        try:
            self.process = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.error_log)
            ready = self.read(90)
            self.require(ready == {"ready": True, "version": 1}, "GUIDED_OBSERVER_START_FAILED: retain maintenance and private diagnostics.")
            observed = operator.inspect(self.name)
            self.require(observed["Config"].get("Labels", {}).get("org.serriantide.guided-run") == operator.run_id and observed["Image"] == image and observed["State"]["Running"], "GUIDED_OBSERVER_IDENTITY")
            self.identity = observed["Id"]
        except Exception:
            self.close()
            raise

    def container_snapshot(self):
        self.require(self.identity is not None and self.process is not None and self.process.poll() is None, "GUIDED_OBSERVER_UNAVAILABLE")
        value = self.operator.inspect(self.identity)
        self.require(value["Id"] == self.identity and value["Image"] == self.image and value["State"]["Running"]
                     and value["Config"].get("Labels", {}).get("org.serriantide.guided-run") == self.operator.run_id
                     and value["Config"].get("Cmd") == ["node", "--conditions=react-server", "--import", "tsx", "ops/guided-source.ts", "--source-observer", "/guided"], "GUIDED_OBSERVER_IDENTITY")
        return value

    def read(self, timeout):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if b"\n" in self.buffer:
                line, _, rest = self.buffer.partition(b"\n")
                self.buffer = bytearray(rest)
                self.require(len(line) <= 1024 * 1024, "GUIDED_PROTOCOL_LIMIT")
                return json.loads(line)
            self.require(self.process is not None and self.process.stdout is not None, "GUIDED_OBSERVER_UNAVAILABLE")
            if select.select([self.process.stdout], [], [], min(1, max(0, deadline - time.monotonic())))[0]:
                chunk = os.read(self.process.stdout.fileno(), 65536)
                self.require(chunk, "GUIDED_OBSERVER_EXITED: retain the signed point and use the printed resume command.")
                self.buffer.extend(chunk)
                self.require(len(self.buffer) <= 1024 * 1024, "GUIDED_PROTOCOL_LIMIT")
        self.require(False, "GUIDED_OBSERVER_TIMEOUT: retain maintenance and resume only from the exact operation receipt.")

    def request(self, command, **arguments):
        self.sequence += 1
        self.require(self.process is not None and self.process.stdin is not None and self.process.poll() is None, "GUIDED_OBSERVER_UNAVAILABLE")
        self.process.stdin.write((json.dumps({"id": self.sequence, "command": command, **arguments}, separators=(",", ":")) + "\n").encode())
        self.process.stdin.flush()
        result = self.read(3600)
        self.require(isinstance(result, dict) and result.get("id") == self.sequence, "GUIDED_PROTOCOL_IDENTITY")
        if "error" in result:
            code = result["error"]
            self.require(isinstance(code, str) and re.fullmatch(r"[A-Z0-9_]{1,80}", code), "GUIDED_PROTOCOL_ERROR")
            diagnostic = ""
            if code == "WRITERS_ACTIVE":
                diagnostic = " " + json.dumps(safe_writer_clients(result.get("clients"), self.require), separators=(",", ":")) + ". Disconnect those database tools/jobs/DEV clients and retry; no session is killed."
            if code == "SOURCE_DDL_AUTHORITY_REQUIRED":
                diagnostic = ". Have the database administrator separately review this target role's required public-object creation and ledger/sequence privileges. No privileges were granted and no migration SQL was requested"
            # Raw stderr/SQL/configuration never reaches an operator terminal.
            self.require(False, "GUIDED_" + code + diagnostic + ": source operation refused; retain the private point and printed recovery command.")
        self.require("result" in result, "GUIDED_PROTOCOL_RESULT")
        return result["result"]

    def close(self):
        if self.process is not None:
            if self.process.poll() is None:
                try:
                    self.request("close")
                except Exception:
                    pass
                if self.process.stdin:
                    self.process.stdin.close()
                try:
                    self.process.wait(timeout=20)
                except subprocess.TimeoutExpired:
                    raw = self.operator.docker("inspect", self.name, allow_failure=True)
                    if raw.returncode == 0:
                        observed = json.loads(raw.stdout)[0]
                        self.require(observed["Config"].get("Labels", {}).get("org.serriantide.guided-run") == self.operator.run_id and observed["Image"] == self.image and (self.identity is None or observed["Id"] == self.identity), "GUIDED_OBSERVER_CLEANUP_IDENTITY")
                        self.operator.docker("stop", "--time", "30", observed["Id"])
                    self.process.wait(timeout=20)
            self.process = None
        if self.error_log is not None:
            self.error_log.close()
            self.error_log = None


def safe_writer_clients(rows, require):
    require(isinstance(rows, list) and len(rows) <= 100, "GUIDED_INVALID_WRITER_DIAGNOSTIC")
    allowed = ("pid", "role", "client_address", "client_port", "state", "backend_type", "connected_seconds", "transaction_seconds", "application")
    result = []
    for row in rows:
        require(isinstance(row, dict), "GUIDED_INVALID_WRITER_DIAGNOSTIC")
        safe = {}
        for key in allowed:
            value = row.get(key)
            require(value is None or type(value) is int or isinstance(value, str) and len(value) <= 128 and not any(ord(char) < 32 for char in value), "GUIDED_INVALID_WRITER_DIAGNOSTIC")
            safe[key] = value
        require(safe["application"] in ("serrian-website-readonly-preflight", "serrian-website-check", "serrian-environment-operator", "serrian-writer-diagnostic", "pgAdmin", "VS Code", "other"), "GUIDED_INVALID_WRITER_DIAGNOSTIC")
        result.append(safe)
    return result
