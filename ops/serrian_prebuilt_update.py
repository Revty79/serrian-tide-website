#!/usr/bin/env python3
"""Permanent prebuilt frontend; original A5 owns all cutover and rollback logic."""
import argparse
import ctypes
import copy
from contextlib import contextmanager
import importlib.util
import json
import ipaddress
import os
from pathlib import Path
import re
import shutil
import signal
import socket
import struct
import subprocess
import sys
import tempfile
import time
from types import SimpleNamespace
import uuid

spec = importlib.util.spec_from_file_location("serrian_release", Path(__file__).with_name("prebuilt_release.py"))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
legacy, require, Stopped = release.legacy, release.require, release.Stopped
MODULES = ("serrian_prebuilt_update.py", "prebuilt_release.py", "serrian_update.py")
GH_BINARY_SHA = "b768184570b12536be4ac1528893f6340d1c6a7b40b56ad45bca9cd0e87ad34d"


def recovery_receipt(git, run_id):
    """Only an actual stopped-before-create refusal is eligible for this repair.
    No arbitrary image/SHA or inferred old-container restart is exposed."""
    require(re.fullmatch(r"[a-f0-9]{32}", run_id or ""), "RECOVERY_RECEIPT: supply the exact deployment run ID.")
    parent = legacy.private_directory(Path(git.run("rev-parse", "--absolute-git-dir")) / "serrian-deployment")
    directory = legacy.private_directory(parent / run_id)
    plan = legacy.private_json(directory / "cutover-plan.json")
    refused = legacy.private_json(directory / "unsafe-rollback.json")
    validate_recovery_receipt(plan,refused,(directory / "success.json").exists(),(directory / "new-container.json").exists())
    return {"runId": run_id, "directory": str(directory), "plan": plan}


def validate_recovery_receipt(plan,refused,succeeded=False,candidate_created=False):
    require(not succeeded and not candidate_created, "RECOVERY_REVIEW_REQUIRED: a candidate was created or succeeded; preserve both containers for separate review.")
    require(refused.get("automaticRollback") is False and refused.get("previousApplicationCompatible") is False and refused.get("newContainer") is None and refused.get("oldContainer") == plan.get("oldContainer"), "RECOVERY_RECEIPT: this is not the reviewed stopped/incompatible/no-candidate state.")
    require(legacy.SHA.fullmatch(plan.get("commit", "")) and all(re.fullmatch(r"sha256:[a-f0-9]{64}", plan.get(k, "")) for k in ("oldImage", "newImage")) and re.fullmatch(r"[a-f0-9]{64}", plan.get("oldContainer", "")), "RECOVERY_RECEIPT: exact source/image/container identities are required.")
    require(re.fullmatch(r"(?:no|always|unless-stopped|on-failure(?::[1-9][0-9]*)?)", plan.get("originalRestart", "")), "RECOVERY_RECEIPT: unrecognized original restart policy.")
    require(re.fullmatch(r"serriantide-rollback-[a-f0-9]{32}", plan.get("rollbackName", "")), "RECOVERY_RECEIPT: exact retained rollback name is required.")


def optional_container(operator, name):
    result = operator.docker("inspect", name, allow_failure=True)
    return json.loads(result.stdout)[0] if result.returncode == 0 else None


def stopped_host(operator, module, git, receipt, image_id, provided_probe=None):
    """Fresh read-only target reconstruction from the retained exact container.
    The ordinary running-container guard stays intact on the normal update path."""
    require(os.name == "posix", "RECOVERY_HOST: use the reviewed Ubuntu host.")
    context = json.loads(operator.docker("context", "inspect").stdout)[0]
    require(context["Endpoints"]["docker"]["Host"].startswith("unix://"), "DOCKER_CONTEXT: only the local host daemon is supported.")
    plan = receipt["plan"]
    old = operator.inspect(plan["oldContainer"])
    live = optional_container(operator, "serriantide")
    original_name = old.get("Name") == "/serriantide" and live is not None and live["Id"] == old["Id"]
    retained_name = re.fullmatch(r"/serriantide-rollback-[a-f0-9]{32}", old.get("Name", "")) and live is None
    require((original_name or retained_name) and old["Image"] == plan["oldImage"], "RECOVERY_CONTAINER_CHANGED: retain all containers and review the original receipt.")
    require(not old["State"]["Running"] and not old["State"].get("Restarting") and not old["State"].get("Paused") and old["HostConfig"]["RestartPolicy"]["Name"] == "no" and old["HostConfig"]["NetworkMode"] == "host", "RECOVERY_WRITER_STATE: the original must remain stopped with restart disabled.")
    data = module.private_file(operator.env_file)
    env = module.parse_env(data)
    actual = dict(value.split("=", 1) for value in old["Config"].get("Env", []) if "=" in value)
    require(all(actual.get(key) == value for key, value in env.items()), "RECOVERY_CONFIG_CHANGED: protected environment and retained container differ; do not rewrite either.")
    listen = actual.get("SERRIAN_WEBSITE_LISTEN")
    require(actual.get("PORT") == "3003" and listen in ("127.0.0.1", "0.0.0.0", "::"), "RECOVERY_LISTEN: retain the original explicit address and port.")
    declared = {"roots": {kind: {"path": env.get(key, "")} for key, kind in zip(module.ROOT_KEYS, ("terrain", "artwork", "raster"))}}
    provisional = {"mounts": module.mapped_roots(old, env, declared)}
    operator.stage = "read-only stopped-container target diagnostic"
    args = ["run", "--rm", "-i", "--entrypoint", "node", "--network", "host", "--read-only", "--memory", "512m", "--memory-swap", "512m", "--env-file", str(operator.env_file), "-e", "SERRIAN_PROBE_READ_ONLY_ROOTS=1", *operator.mount_args(provisional), image_id, "--max-old-space-size=256", "--input-type=module", "-", "--probe"]
    probe = provided_probe() if provided_probe else json.loads(operator.docker(*args, data=git.blob(operator.commit, "ops/host-probe.mjs")).stdout)
    require(probe.get("passed") and probe.get("readOnly") and probe.get("websiteListen") is None, "RECOVERY_PORT_OCCUPIED: port 3003 must be unoccupied; no process is stopped automatically.")
    mounts = module.mapped_roots(old, env, probe)
    info = json.loads(operator.docker("info", "--format", "{{json .}}").stdout)
    memory = {line.split(":")[0]: int(line.split()[1]) * 1024 for line in Path("/proc/meminfo").read_text().splitlines() if line.startswith(("MemAvailable:", "MemTotal:"))}
    report = {"version": 1, "container": old["Id"], "containerName":old["Name"],"image": old["Image"], "network": "host", "port": 3003, "listen": listen, "envSha256": module.sha(data), "envFile": str(operator.env_file), "mounts": [{key: m.get(key) for key in ("Type", "Name", "Source", "Destination", "RW")} for m in mounts], "roots": probe["roots"], "database": probe["database"], "auth": probe["auth"], "daemonId": info["ID"], "recoveryOf": receipt["runId"]}
    return {"report": report, "approval": module.sha(module.canonical(report)), "resources": {"memoryAvailable": memory["MemAvailable"], "diskFree": min(shutil.disk_usage(operator.repo).free, shutil.disk_usage(info["DockerRootDir"]).free)}, "container": old, "env": env, "mounts": mounts}


WEBSITE_SOCKET_OBSERVER = r"""
export async function readWebsiteSockets(fs,uid){
 const inodes=new Set();
 for(const pid of await fs.readdir('/proc')){
  if(!/^[0-9]+$/.test(pid))continue;
  let descriptors;
  try{
   // Docker helpers may use another UID. Their sockets confer no website
   // exception: any such database client remains unexpected and will refuse.
   if((await fs.stat('/proc/'+pid)).uid!==uid)continue;
   descriptors=await fs.readdir('/proc/'+pid+'/fd');
  }catch(e){if(e.code==='ENOENT'||e.code==='ESRCH')continue;throw e;}
  for(const fd of descriptors){try{const link=await fs.readlink('/proc/'+pid+'/fd/'+fd),m=/^socket:\[([0-9]+)\]$/.exec(link);if(m)inodes.add(m[1]);}catch(e){if(e.code!=='ENOENT'&&e.code!=='ESRCH')throw e;}}
 }
 const sockets=[];
 for(const file of ['/proc/net/tcp','/proc/net/tcp6']){
  let text;try{text=await fs.readFile(file,'utf8');}catch(e){if(file.endsWith('tcp6')&&e.code==='ENOENT')continue;throw e;}
  for(const line of text.split('\n').slice(1)){const f=line.trim().split(/\s+/);if(f.length>9&&f[3]==='01'&&inodes.has(f[9]))sockets.push({local:f[1],remote:f[2]});}
 }
 return sockets;
}
"""


def proc_socket_clients(operator, host):
    """Read actual website-owned sockets without host UID/name assumptions."""
    if not host["container"]["State"]["Running"]:
        return set()
    source = "import fs from 'node:fs/promises';\n" + WEBSITE_SOCKET_OBSERVER + "\ntry{console.log(JSON.stringify(await readWebsiteSockets(fs,process.getuid())));}catch(e){const code=/^[A-Z0-9_]+$/.test(e.code??'')?e.code:'UNKNOWN';const syscall=/^[a-z]+$/.test(e.syscall??'')?e.syscall:'unknown';console.log(JSON.stringify({failed:true,code,syscall}));process.exitCode=1;}"
    operator.stage = "read-only website socket ownership diagnostic"
    result=operator.docker("exec",host["container"]["Id"],"node","--input-type=module","-e",source,allow_failure=True)
    if result.returncode:
        try:
            failure=json.loads(result.stdout)
            code=failure.get("code","")
            syscall=failure.get("syscall","")
        except (ValueError,AttributeError):
            code,syscall="UNKNOWN","unknown"
        require(re.fullmatch(r"[A-Z0-9_]{1,40}",str(code)) and re.fullmatch(r"[a-z]{1,40}",str(syscall)),"WRITER_DIAGNOSTIC: socket inspection failed; retain the running website and private diagnostics.")
        raise Stopped("WRITER_DIAGNOSTIC: socket inspection refused ("+code+"/"+syscall+"). The website remains running; review container process permissions. No client or security exception was added.")
    rows=json.loads(result.stdout)
    target = host["report"]["database"]
    try:
        addresses = {str(ipaddress.ip_address(row[4][0])) for row in socket.getaddrinfo(target["host"].strip("[]"), target["port"], type=socket.SOCK_STREAM)}
    except (OSError, ValueError):
        raise Stopped("WRITER_DIAGNOSTIC: cannot verify configured database socket endpoints; leave the website running.") from None
    def decode(value):
        address, port = value.split(":")
        require(re.fullmatch(r"(?:[A-Fa-f0-9]{8}|[A-Fa-f0-9]{32})", address) and re.fullmatch(r"[A-Fa-f0-9]{4}", port), "WRITER_DIAGNOSTIC: unrecognized kernel socket identity.")
        raw = b"".join(bytes.fromhex(address[i:i + 8])[::-1] for i in range(0, len(address), 8))
        return str(ipaddress.ip_address(raw)), int(port, 16)
    connections = set()
    for row in rows:
        local, remote = decode(row["local"]), decode(row["remote"])
        if remote[0] in addresses and remote[1] == target["port"]:
            connections.add(local)
    return connections


def cgroup_handle(directory):
    """Read the kernel's full 64-bit cgroup ID, including inode generation.
    Same name_to_handle_at lookup as Linux's cgroup selftests; never opens a
    file by handle, writes cgroups or requests an additional capability."""
    libc = ctypes.CDLL(None, use_errno=True)
    lookup = libc.name_to_handle_at
    lookup.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_void_p, ctypes.POINTER(ctypes.c_int), ctypes.c_int]
    lookup.restype = ctypes.c_int
    handle = ctypes.create_string_buffer(16)
    struct.pack_into("=Ii", handle, 0, 8, 0)
    mount = ctypes.c_int()
    require(lookup(-100, os.fsencode(directory), handle, ctypes.byref(mount), 0) == 0
            and struct.unpack_from("=I", handle)[0] == 8, "WRITER_DIAGNOSTIC: kernel cgroup identity is unavailable; keep the website running. No permission or capability change is attempted.")
    value = struct.unpack_from("=Q", handle, 8)[0]
    require(value > 1, "WRITER_DIAGNOSTIC: an exclusive website cgroup is required.")
    return value


def website_cgroup(container):
    identity, pid = container.get("Id", ""), container.get("State", {}).get("Pid")
    require(re.fullmatch(r"[a-f0-9]{64}", identity) and type(pid) is int and pid > 1 and container["State"].get("Running"), "WRITER_DIAGNOSTIC: exact running container/PID required.")
    entries = Path(f"/proc/{pid}/cgroup").read_text().splitlines()
    require(len(entries) == 1 and entries[0].startswith("0::/"), "WRITER_DIAGNOSTIC: reviewed cgroup-v2 ownership is required; keep the website running.")
    relative = entries[0][3:]
    parts = Path(relative).parts
    require(".." not in parts and "." not in parts and any(part in (identity, "docker-" + identity + ".scope") for part in parts), "WRITER_DIAGNOSTIC: the kernel process cgroup does not identify this exact Docker container.")
    directory = Path("/sys/fs/cgroup") / relative.lstrip("/")
    require(directory.resolve() == directory and (Path("/sys/fs/cgroup") / "cgroup.controllers").is_file(), "WRITER_DIAGNOSTIC: unlinked cgroup-v2 metadata required.")
    uids = re.findall(r"^Uid:\s+([0-9]+)\s+([0-9]+)\s+([0-9]+)\s+([0-9]+)\s*$", Path(f"/proc/{pid}/status").read_text(), re.MULTILINE)
    require(len(uids) == 1 and len(set(uids[0])) == 1 and int(uids[0][0]) > 0, "WRITER_DIAGNOSTIC: a consistent non-root website identity is required; no UID assumption or privilege change is permitted.")
    return cgroup_handle(directory), int(uids[0][0]), pid


def socket_record(payload):
    """Decode Linux inet_diag_msg and its cgroup ID; reject unknown evidence."""
    require(len(payload) >= 72, "WRITER_DIAGNOSTIC: truncated kernel socket record.")
    family, state = payload[0], payload[1]
    require(family in (2, 10), "WRITER_DIAGNOSTIC: unsupported kernel address family.")
    if state != 1:
        return None
    ports = struct.unpack_from("!HH", payload, 4)
    size, af = (4, socket.AF_INET) if family == 2 else (16, socket.AF_INET6)
    def address(offset):
        return normalized_address(socket.inet_ntop(af, payload[offset:offset + size]))
    group, offset = None, 72
    while offset < len(payload):
        require(offset + 4 <= len(payload), "WRITER_DIAGNOSTIC: truncated socket attribute.")
        length, kind = struct.unpack_from("=HH", payload, offset)
        require(length >= 4 and offset + length <= len(payload), "WRITER_DIAGNOSTIC: malformed socket attribute.")
        if kind & 0x3fff == 21:  # INET_DIAG_CGROUP_ID, Linux UAPI
            require(length == 12 and group is None, "WRITER_DIAGNOSTIC: ambiguous cgroup socket identity.")
            group = struct.unpack_from("=Q", payload, offset + 4)[0]
        offset += (length + 3) & ~3
    require(offset == len(payload) and group is not None and group > 0, "WRITER_DIAGNOSTIC: kernel socket cgroup evidence is missing.")
    return {"local": (address(8), ports[0]), "remote": (address(24), ports[1]), "uid": struct.unpack_from("=I", payload, 64)[0], "cgroup": group}


def kernel_sockets():
    """Unprivileged read-only NETLINK_SOCK_DIAG; no BPF, sudo or ptrace."""
    require(sys.platform.startswith("linux"), "WRITER_DIAGNOSTIC: Linux kernel ownership observation is required.")
    rows, total, deadline = [], 0, time.monotonic() + 10
    with socket.socket(socket.AF_NETLINK, socket.SOCK_DGRAM, 4) as channel:
        channel.bind((0, 0))
        channel.settimeout(5)
        port = channel.getsockname()[0]
        for family in (2, 10):
            sequence = int.from_bytes(os.urandom(4), "little") or 1
            request = struct.pack("=BBBBI", family, 6, 0, 0, 2) + bytes(40) + struct.pack("=II", 0xffffffff, 0xffffffff)
            channel.sendto(struct.pack("=IHHII", len(request) + 16, 20, 0x301, sequence, port) + request, (0, 0))
            done = False
            while not done:
                require(time.monotonic() < deadline, "WRITER_DIAGNOSTIC: kernel observation deadline exceeded; keep the website running.")
                channel.settimeout(min(5, max(.01, deadline - time.monotonic())))
                data, sender = channel.recvfrom(1024 * 1024)
                total += len(data)
                require(sender[0] == 0 and total <= 32 * 1024 * 1024, "WRITER_DIAGNOSTIC: unavailable or oversized kernel socket evidence.")
                offset = 0
                while offset < len(data):
                    require(offset + 16 <= len(data), "WRITER_DIAGNOSTIC: truncated netlink header.")
                    length, kind, flags, seq, recipient = struct.unpack_from("=IHHII", data, offset)
                    require(length >= 16 and offset + length <= len(data) and seq == sequence and recipient in (0, port) and not flags & 0x10, "WRITER_DIAGNOSTIC: incomplete or mismatched kernel dump; retry before stopping the website.")
                    payload = data[offset + 16:offset + length]
                    if kind == 3:
                        require(len(payload) >= 4 and struct.unpack_from("=i", payload)[0] == 0, "WRITER_DIAGNOSTIC: kernel dump did not complete.")
                        done = True
                    elif kind == 2:
                        require(len(payload) >= 4 and struct.unpack_from("=i", payload)[0] == 0, "WRITER_DIAGNOSTIC: kernel socket query refused; no permission change is attempted.")
                    else:
                        require(kind == 20 and not done, "WRITER_DIAGNOSTIC: unexpected kernel message.")
                        row = socket_record(payload)
                        if row:
                            rows.append(row)
                            require(len(rows) <= 100000, "WRITER_DIAGNOSTIC: kernel socket inventory exceeded its safe bound.")
                    offset += (length + 3) & ~3
                require(offset == len(data), "WRITER_DIAGNOSTIC: malformed netlink alignment.")
    return rows


def normalized_address(value):
    address = ipaddress.ip_address(value)
    return str(address.ipv4_mapped if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped else address)


def website_socket_clients(operator, host):
    if not host["container"]["State"]["Running"]:
        return set()
    try:
        observed = operator.inspect(host["container"]["Id"])
        identity = website_cgroup(observed)
        target = host["report"]["database"]
        addresses = {normalized_address(item[4][0]) for item in socket.getaddrinfo(target["host"].strip("[]"), target["port"], type=socket.SOCK_STREAM)}
        rows = kernel_sockets()
        fresh = operator.inspect(observed["Id"])
        require(fresh["Image"] == observed["Image"] and website_cgroup(fresh) == identity, "WRITER_DIAGNOSTIC: the website process/cgroup changed during observation; retry safely.")
        return {row["local"] for row in rows if row["cgroup"] == identity[0] and row["uid"] == identity[1] and row["remote"][0] in addresses and row["remote"][1] == target["port"]}
    except (OSError, ValueError, AttributeError):
        raise Stopped("WRITER_DIAGNOSTIC: read-only kernel ownership evidence is unavailable. Keep the website running and review host cgroup/socket-diagnostic support; no permission or client exception was added.") from None


def writer_diagnostic(operator, host, image_id, running=False, owned_observer=None):
    allowed = website_socket_clients(operator, host) if running else set()
    if owned_observer is not None:
        # Internal guided lease only: its exact run/image/command/process is
        # checked by the controller before the same kernel ownership proof.
        owned = owned_observer.container_snapshot()
        allowed |= website_socket_clients(operator, {**host, "container": owned})
    expected = {key: host["report"]["database"][key] for key in ("name", "role", "port")}
    source = """import pg from 'pg';const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:10000,application_name:'serrian-writer-diagnostic'});try{const c=await pool.connect();try{await c.query('begin read only');await c.query(\"set local statement_timeout='15s'\");const identity=(await c.query('select current_database() name,current_user role,inet_server_port() port')).rows[0];const clients=(await c.query(\"select pid,usename role,application_name,host(client_addr) client_address,client_port,state,backend_type,round(extract(epoch from clock_timestamp()-backend_start))::int connected_seconds,round(extract(epoch from clock_timestamp()-xact_start))::int transaction_seconds from pg_stat_activity where datid=(select oid from pg_database where datname=current_database()) and (backend_type='client backend' or backend_type is null) and pid<>pg_backend_pid() order by pid\")).rows;await c.query('commit');console.log(JSON.stringify({identity,clients}));}finally{await c.query('rollback').catch(()=>{});c.release();}}finally{await pool.end();}"""
    operator.stage = "read-only database writer diagnostics"
    args = ["run", "--rm", "-i", "--network", "host", "--read-only", "--memory", "512m", "--memory-swap", "512m", "--env-file", str(operator.env_file), "--entrypoint", "node", image_id, "--max-old-space-size=256", "--input-type=module", "-"]
    result = json.loads(operator.docker(*args, data=source.encode()).stdout)
    require(result.get("identity") == expected, "WRITER_DATABASE_CHANGED: actual target differs; no application is changed.")
    clients = result["clients"]
    def socket_key(row):
        try:
            return (normalized_address(row.get("client_address", "")), row.get("client_port"))
        except (ValueError,TypeError):
            return (None, row.get("client_port"))
    unexpected = [row for row in clients if socket_key(row) not in allowed]
    # No query text, credentials, environment or connection strings are logged.
    safe = [{key: row.get(key) for key in ("pid", "role", "client_address", "client_port", "state", "backend_type", "connected_seconds", "transaction_seconds")} for row in unexpected]
    report = {"readOnly": True, "database": expected, "knownWebsiteClients": len(clients) - len(unexpected), "unexpectedClients": safe, "passed": not unexpected}
    if operator.output:
        operator.save("writer-diagnostic-" + uuid.uuid4().hex + ".json", report)
    if unexpected:
        raise Stopped("WRITERS_ACTIVE: other database clients remain connected: " + json.dumps(safe, separators=(",", ":")) + ". Disconnect pgAdmin/VS Code, other DEV instances, jobs and importers using this Production database, then retry the same command. No sessions were killed; the final frozen-state check remains required.")
    return report


def schema_diagnostic(operator, git, host):
    journal = json.loads(git.blob(operator.commit, "drizzle/meta/_journal.json"))
    if not any(entry["tag"] == "0172_world_continuity_unit_updates" for entry in journal["entries"]):
        return {"passed": True, "readOnly": True, "applicable": False}
    source = git.blob(operator.commit, "ops/migration-0172-check.mjs").decode()
    sql = git.blob(operator.commit, "drizzle/0172_world_continuity_unit_updates.sql").decode()
    target = host["report"]["database"]
    # Execute public, exact-release diagnostic code in a NEW bounded read-only
    # container of the running image. Never exec mutations in the website.
    source += "\nconst {default:pg}=await import('pg');const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:10000});try{const client=await pool.connect();try{await client.query('begin isolation level repeatable read read only');await client.query(\"set local statement_timeout='30s'\");const who=(await client.query('select current_database() name,current_user role,inet_server_port() port')).rows[0];assert.deepEqual(who," + json.dumps({key: target[key] for key in ("name", "role", "port")}) + ", 'DATABASE_IDENTITY');console.log(JSON.stringify(await checkContinuityUnitSchema(client," + json.dumps(sql) + ")));await client.query('commit');}finally{await client.query('rollback').catch(()=>{});client.release();}}finally{await pool.end();}\n"
    operator.stage = "read-only historical 0172 schema diagnostic"
    args = ["run", "--rm", "-i", "--network", "host", "--read-only", "--memory", "512m", "--memory-swap", "512m", "--env-file", str(operator.env_file), "--entrypoint", "node", host["container"]["Image"], "--max-old-space-size=256", "--input-type=module", "-"]
    result = json.loads(operator.docker(*args, data=source.encode()).stdout)
    require(result.get("passed") and result.get("readOnly"), "SCHEMA_0172_REFUSED: preserve the running website; review the actual schema without rerunning SQL.")
    return result


@contextmanager
def selected_guided(git, commit):
    # Identical trust boundary to the selected A5 engine. Mutable checkout code
    # and an environment-selected Python path never authorize live SQL.
    with tempfile.TemporaryDirectory(prefix="serrian-guided-code-") as directory:
        file = Path(directory) / "guided_update.py"
        file.write_bytes(git.blob(commit, "ops/guided_update.py"))
        file.chmod(0o400)
        specification = importlib.util.spec_from_file_location("serrian_guided_" + uuid.uuid4().hex, file)
        guided = importlib.util.module_from_spec(specification)
        specification.loader.exec_module(guided)
        yield guided


def adapter(base, module, git, github, registry, confirm, emit, metrics, publication=None, installation=None):
    class PrebuiltOperator(base):
        def release_image(self):
            return release.IMAGE + "@" + self.registry_digest

        def build(self, *_args):
            raise Stopped("LOCAL_BUILD_DISABLED: ordinary updates only deploy verified registry images. Keep the running website and retry later.")

        def docker(self, *args, **kwargs):
            # All application/probe/lock images must already be present locally.
            if args and args[0] in ("run", "create"):
                args = (args[0], "--pull=never", *args[1:])
            return super().docker(*args, **kwargs)

        def update(self):
            # Original deploy_locked invokes this before checks. Fast-forward is
            # deferred until consent, preserving even the checkout on decline.
            pass

        def previous_application_compatible(self, host):
            current = legacy.deployed_commit(self, host)
            try:
                legacy.verify_ledger(host["report"]["database"]["ledger"], legacy.expected_ledger(git, current))
                return True
            except Stopped:
                return False

        def advance_guided_checkout(self):
            require(self.git("branch", "--show-current") == "main", "BRANCH: guided deployment requires main.")
            if git.ancestor("HEAD", self.commit):
                module.Operator.update(self)
            else:
                require(git.ancestor(self.commit, "HEAD"), "GUIDED_CHECKOUT_HISTORY: preserve divergent owner commits for review.")
                # The immutable image/source stays pinned. A newer main checkout
                # is preserved during recovery, never rewound or reset.

        def recheck_guided_release(self, image_id, remaining_phases=0):
            checks = github.verify(self.commit)
            latest = next(value for value in checks if value["workflow"] == release.WORKFLOW)
            require(registry.resolve(self.commit) == self.registry_digest, "GUIDED_RELEASE_CHANGED: the pinned published digest changed; retain the exact recovery point for review.")
            signature = registry.verify(self.commit, self.registry_digest, latest)
            require(registry.identity(self, self.registry_digest) == image_id, "GUIDED_IMAGE_CHANGED")
            # No cached CI approval. Reserve the known remaining fresh checks
            # before maintenance/SQL when GitHub supplies its live API budget.
            remaining = getattr(github, "rate_remaining", None)
            required = remaining_phases * (2 * len(release.WORKFLOWS) + 1) + 4
            if remaining_phases and type(remaining) is int:
                require(remaining >= required, "CI_VERIFICATION_BUDGET: GitHub's remaining request budget cannot cover the remaining mandatory checks. Wait for its reset or use an existing optional read-only credential, then retry the printed command. No verification gate is skipped.")
            self.save("guided-release-check-" + uuid.uuid4().hex + ".json", {"checks": checks, "signature": signature, "digest": self.registry_digest})
            self.last_guided_checks = checks
            return checks

        def deploy_locked(self, host, approval):
            require(host["approval"] == approval, "HOST_CHANGED: read-only approval changed; no cutover.")
            current = legacy.deployed_commit(self, host)
            require(git.ancestor(current, self.commit), "DOWNGRADE_REFUSED: retain the newer/different running release.")
            guided_plan = None
            if installation is not None and git.run("cat-file", "-e", self.commit + ":ops/guided_update.py", optional=True):
                with selected_guided(git, self.commit) as guided:
                    guided_plan = guided.classify(git, self.commit, host["report"]["database"]["ledger"], legacy)
            if guided_plan is None or guided_plan["kind"] == "current":
                legacy.verify_ledger(host["report"]["database"]["ledger"], legacy.expected_ledger(git, self.commit))
            if len(host["report"]["database"]["ledger"]) >= 173:
                self.save("migration-0172-schema.json", schema_diagnostic(self, git, host))
            require(legacy.configuration_epoch(git, current, legacy=True) == legacy.configuration_epoch(git, self.commit), "CONFIGURATION_APPROVAL_REQUIRED: this release changes configuration; separate review is required.")
            module.resource_check(host["resources"]["memoryAvailable"], host["resources"]["diskFree"], build_mib=2048)
            started = time.monotonic()
            self.registry_digest = registry.resolve(self.commit)
            evidence = registry.verify(self.commit, self.registry_digest, publication or github.publication(self.commit))
            metrics["registryAndProvenanceSeconds"] = time.monotonic() - started
            self.save("registry-provenance.json", evidence)
            emit("Verified signed image " + self.release_image())
            cached = self.docker("image", "inspect", self.release_image(), allow_failure=True).returncode == 0
            metrics["imageAlreadyCached"] = cached
            if current == self.commit and (not guided_plan or guided_plan["kind"] == "current"):
                _archive, source_hash = self.expected_source()
                image_id = host["container"]["Image"]
                require(self.checked_image(image_id, source_hash) == image_id and self.http_health(host["container"]["Id"], 3003), "CURRENT_IDENTITY: existing managed source/build or website health differs.")
                metrics["downloadSeconds"] = 0
                registry_match = self.release_image() in self.inspect(image_id, image=True).get("RepoDigests", [])
                if registry_match:
                    require(registry.identity(self, self.registry_digest) == image_id, "CURRENT_IDENTITY: registry identity differs.")
                emit("Already deployed and healthy. No download, build or restart.")
                if not registry_match:
                    emit("The existing managed local build is retained; the next new release will use the verified registry path.")
                return {"passed": True, "unchanged": True, "commit": self.commit, "image": image_id, "runningImageHasRegistryProvenance": registry_match}
            metrics["downloadSeconds"] = 0 if cached else registry.pull(self.registry_digest)
            image_id = registry.identity(self, self.registry_digest)
            started = time.monotonic()
            if guided_plan and guided_plan["kind"] == "reviewed-prefix":
                _archive, source_hash = self.expected_source()
                require(self.checked_image(image_id, source_hash) == image_id, "GUIDED_IMAGE_SOURCE")
                self.smoke(image_id)
                with selected_guided(git, self.commit) as guided:
                    api = SimpleNamespace(legacy=legacy, writer_diagnostic=writer_diagnostic, stopped_host=stopped_host)
                    return guided.run_guided(installation, self, module, git, github, registry, api, confirm, emit, host, image_id, self.registry_digest, source_hash, guided_plan)
            result = super().deploy_locked(host, approval)
            metrics["applicationChecksAndCutoverSeconds"] = time.monotonic() - started - metrics.get("confirmationSeconds", 0)
            return result

        def cutover(self, host, image_id, source_hash):
            # A5 has completed the real source/build, DB/files/auth/schema and
            # isolated Next.js smoke checks before the single owner confirmation.
            self.save("prebuilt-ci.json", {"checks": github.verify(self.commit)})
            writer_diagnostic(self, host, image_id, running=True)
            emit("Image and A5 checks passed. PostgreSQL, mounts, sessions and port 3003 will be preserved.")
            emit("Leave the website and tunnel running. Close pgAdmin and stop other database/file writers before confirming.")
            if not self.previous_application_compatible(host):
                emit("The database has already moved beyond the previous application's ledger. If activation fails, both writers stay stopped for reviewed recovery; the old image will not be restarted against an incompatible schema. No database restoration is automatic.")
            started = time.monotonic()
            answer = confirm("Update now? [y/N]: ")
            metrics["confirmationSeconds"] = time.monotonic() - started
            if answer.strip().lower() not in ("y", "yes"):
                emit("Cancelled. The running website and checkout are unchanged.")
                return {"passed": True, "cancelled": True, "commit": self.commit}
            fresh = self.host()
            require(fresh["approval"] == host["approval"], "HOST_CHANGED: the writer/configuration changed while awaiting confirmation.")
            module.resource_check(fresh["resources"]["memoryAvailable"], fresh["resources"]["diskFree"], build_mib=2048)
            require(registry.identity(self, self.registry_digest) == image_id, "IMAGE_CHANGED: local digest identity changed before cutover.")
            writer_diagnostic(self, fresh, image_id, running=True)
            super().update()
            started = time.monotonic()
            result = super().cutover(fresh, image_id, source_hash)
            metrics["cutoverAndHealthSeconds"] = time.monotonic() - started
            return result
    return PrebuiltOperator


def recover_forward(config, run_id, github=None, registry=None, confirm=input, emit=print, status_only=False):
    git = legacy.Git(config["repo"])
    git.fetch()
    receipt = recovery_receipt(git, run_id)
    commit = receipt["plan"]["commit"]
    require(git.ancestor(commit, "origin/main"), "RECOVERY_RELEASE: the exact failed release must remain on main.")
    github = github or release.GitHub()
    registry = registry or release.Registry(config["verifier"])
    checks = github.verify(commit)
    publication = next(check for check in checks if check["workflow"] == release.WORKFLOW)
    digest = registry.resolve(commit)
    registry.verify(commit, digest, publication)
    emit("Verified exact failed release " + commit + " and signed image " + release.IMAGE + "@" + digest)
    with legacy.selected_operator(git, commit, github) as (original, module):
        normal = adapter(type(original), module, git, github, registry, confirm, emit, {}, publication)

        class RecoveryOperator(normal):
            def fetch(self):
                # Recovery uses immutable source/image bytes and must not rewind
                # or fast-forward the owner's possibly newer main checkout.
                git.fetch()
                require(git.ancestor(commit, "origin/main"), "RECOVERY_RELEASE_CHANGED: preserve the stopped state.")

            def host(self):
                image_id = registry.identity(self, self.registry_digest)
                require(image_id == receipt["plan"]["newImage"], "RECOVERY_IMAGE_CHANGED: the signed image differs from the original cutover plan.")
                return stopped_host(self, module, git, receipt, image_id)

            def cutover(self, host, image_id, source_hash):
                require(not self.previous_application_compatible(host), "RECOVERY_STATE_CHANGED: previous compatibility differs from this reviewed refusal; no old application is restarted.")
                self.save("forward-recovery-plan.json", {"recoveryOf": run_id, "commit": commit, "digest": self.registry_digest, "oldContainer": receipt["plan"]["oldContainer"], "oldRemainsIncompatible": True, "databaseMigration": False, "databaseRestore": False})
                writer_diagnostic(self, host, image_id)
                emit("Target/schema, signed image, private roots and isolated application checks passed. The incompatible old application stays stopped. No database migration or restore will run.")
                if confirm("Recover this exact verified release now? [y/N]: ").strip().lower() not in ("y", "yes"):
                    return {"passed": True, "cancelled": True, "commit": commit, "recoveryOf": run_id}
                fresh = self.host()
                require(fresh["approval"] == host["approval"], "RECOVERY_HOST_CHANGED: target/configuration changed during review.")
                module.resource_check(fresh["resources"]["memoryAvailable"], fresh["resources"]["diskFree"], build_mib=2048)
                writer_diagnostic(self, fresh, image_id)
                require(registry.identity(self, self.registry_digest) == image_id, "RECOVERY_IMAGE_CHANGED: retain the original receipt.")
                # The exact tested A5 engine still captures the final frozen
                # state, retains the old container, starts one verified writer,
                # checks real HTTP/schema/roots and refuses unsafe rollback.
                # No checkout update or incompatible-old-image start occurs.
                # A failed stop disabled the live old policy. Restore the
                # original reviewed policy for the NEW container only.
                approved = copy.deepcopy(fresh)
                restart = receipt["plan"]["originalRestart"]
                name, _, retries = restart.partition(":")
                approved["container"]["HostConfig"]["RestartPolicy"] = {"Name": name, "MaximumRetryCount": int(retries) if retries else 0}
                result = type(original).cutover(self, approved, image_id, source_hash)
                result.update(recoveryOf=run_id, forwardRecovery=True)
                return result

        operator = RecoveryOperator(git.repo, commit)
        operator.registry_digest = digest
        try:
            live = optional_container(operator,"serriantide")
            if live and live["Id"] != receipt["plan"]["oldContainer"] and live["State"]["Running"]:
                old = operator.inspect(receipt["plan"]["oldContainer"])
                require(old["Image"] == receipt["plan"]["oldImage"] and not old["State"]["Running"] and old["HostConfig"]["RestartPolicy"]["Name"] == "no" and re.fullmatch(r"/serriantide-rollback-[a-f0-9]{32}", old.get("Name", "")), "RECOVERY_RETAINED_IDENTITY: review the preserved original container.")
                require(live["Image"] == receipt["plan"]["newImage"] and registry.identity(operator, digest) == live["Image"], "RECOVERY_CURRENT_IMAGE: another application is running; no change is permitted.")
                policy=live["HostConfig"]["RestartPolicy"]
                restart=policy["Name"]+((":"+str(policy["MaximumRetryCount"])) if policy["Name"]=="on-failure" and policy["MaximumRetryCount"] else "")
                require(restart==receipt["plan"]["originalRestart"],"RECOVERY_RESTART_POLICY: the website is running but its restart policy differs from the original receipt; review it without restarting the old application.")
                host = module.Operator.host(operator)
                require(legacy.deployed_commit(operator, host) == commit, "RECOVERY_CURRENT_SOURCE: running source differs from the signed receipt release.")
                old_env = dict(v.split("=", 1) for v in old["Config"].get("Env", []) if "=" in v)
                require(all(old_env.get(key) == value for key, value in host["env"].items()), "RECOVERY_CONFIG_CHANGED: original protected configuration differs.")
                old_mounts = module.mapped_roots(old, host["env"], host["report"])
                shape = lambda mounts: [{key: m.get(key) for key in ("Type", "Name", "Source", "Destination", "RW")} for m in mounts]
                require(shape(old_mounts) == shape(host["mounts"]), "RECOVERY_MOUNTS_CHANGED: original private storage mapping differs.")
                legacy.verify_ledger(host["report"]["database"]["ledger"], legacy.expected_ledger(git, commit))
                _archive, source_hash = operator.expected_source()
                require(operator.checked_image(live["Image"], source_hash) == live["Image"] and operator.http_health(live["Id"], 3003), "RECOVERY_CURRENT_HEALTH: verify source and real Next.js health; no restart is attempted.")
                operator.check(host, live["Image"], source_hash)
                emit("This exact signed release is already recovered and healthy. No application, database, storage, configuration or session change.")
                return {"passed": True, "readOnly": True, "unchanged": True, "recoveryOf": run_id, "commit": commit, "digest": digest, "oldRemainsStopped": True, "websiteChanged": False}
            if not status_only:
                if operator.docker("image", "inspect", release.IMAGE + "@" + digest, allow_failure=True).returncode != 0:
                    registry.pull(digest)
            host = operator.host()
            current = legacy.deployed_commit(operator, host)
            require(git.ancestor(current, commit), "RECOVERY_DOWNGRADE_REFUSED: preserve the retained newer/different source.")
            legacy.verify_ledger(host["report"]["database"]["ledger"], legacy.expected_ledger(git, commit))
            require(legacy.configuration_epoch(git, current, legacy=True) == legacy.configuration_epoch(git, commit), "RECOVERY_CONFIGURATION: configuration requires independent review.")
            image_id = registry.identity(operator, digest)
            _archive, source_hash = operator.expected_source()
            require(operator.checked_image(image_id, source_hash) == image_id, "RECOVERY_SOURCE: immutable build/source identity differs.")
            operator.check(host, image_id, source_hash)
            writer_diagnostic(operator, host, image_id)
            if status_only:
                return {"passed": True, "readOnly": True, "recoveryOf": run_id, "selectedRelease": commit, "digest": digest, "ledgerCompatible": True, "websiteChanged": False, "oldRemainsStopped": True, "nextCommand": "serrian-update --recover-forward " + run_id}
            result = operator.deploy(host["approval"], module.FROZEN)
            if not result.get("cancelled"):
                emit("Forward recovery complete: " + commit + ". The exact incompatible old container remains retained and stopped. Normal future use: serrian-update")
            return result
        except module.Refused as error:
            location = operator.run_id if operator.output and (operator.output / "unsafe-rollback.json").exists() else run_id
            raise Stopped(str(error) + "; supported retry: serrian-update --recover-forward " + location) from None


def resume_guided(config, identity, github=None, registry=None, confirm=input, emit=print, status_only=False):
    git = legacy.Git(config["repo"])
    git.fetch()
    # Installed bytes choose the receipt; the receipt chooses immutable release
    # code. Both identities must independently pass all current source gates.
    with selected_guided(git, config["commit"]) as support:
        directory, record = support.operation(config, identity, legacy)
    commit = record["commit"]
    require(git.ancestor(commit, "origin/main"), "GUIDED_RELEASE_NOT_MAIN")
    github = github or release.GitHub()
    registry = registry or release.Registry(config["verifier"])
    checks = github.verify(commit)
    publication = next(value for value in checks if value["workflow"] == release.WORKFLOW)
    digest = registry.resolve(commit)
    require(digest == record["digest"], "GUIDED_PINNED_DIGEST_CHANGED")
    registry.verify(commit, digest, publication)
    newest_status = None
    if status_only:
        newest_status, _skipped = release.select_release(git, github)
        if newest_status != commit:
            newest_checks = github.verify(newest_status)
            newest_publication = next(value for value in newest_checks if value["workflow"] == release.WORKFLOW)
            registry.verify(newest_status, registry.resolve(newest_status), newest_publication)
    with legacy.selected_operator(git, commit, github) as (original, module), selected_guided(git, commit) as support:
        normal = adapter(type(original), module, git, github, registry, confirm, emit, {}, publication)

        class GuidedResume(normal):
            pending_candidate = None

            def fetch(self):
                require(self.git("branch", "--show-current") == "main", "BRANCH: guided recovery requires main.")
                git.fetch()
                require(git.ancestor(commit, "origin/main"), "GUIDED_RELEASE_NOT_MAIN")

            def host(self):
                old = self.inspect(record["oldContainer"])
                if old["State"]["Running"]:
                    value = module.Operator.host(self)
                    require(value["container"]["Id"] == record["oldContainer"], "GUIDED_OTHER_WRITER")
                else:
                    value = stopped_host(self, module, git, support.retained_receipt(record), record["image"])
                support.same_host(record, value, legacy)
                return value

            @contextmanager
            def daemon_lock(self, image):
                support.recover_owned_workers(directory, record, self, legacy)
                with super().daemon_lock(image):
                    yield

            def deploy(self, approval, freeze):
                if self.pending_candidate is None:
                    return super().deploy(approval, freeze)
                # An interrupted candidate can occupy the managed name. Acquire
                # the same existing checkout and daemon locks before its extra
                # explicit owner review; no ordinary host guard is weakened.
                require(freeze == module.FROZEN, "FREEZE: fence all other writers.")
                parent = Path(self.git("rev-parse", "--absolute-git-dir")) / "serrian-deployment"
                parent.mkdir(mode=0o700, exist_ok=True)
                legacy.private_directory(parent)
                self.output = parent / self.run_id
                self.output.mkdir(mode=0o700)
                import fcntl
                descriptor = os.open(parent / "lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
                with os.fdopen(descriptor, "w") as stream:
                    try:
                        fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    except BlockingIOError:
                        raise Stopped("DEPLOYMENT_BUSY: another deployment owns the lock.") from None
                    self.fetch()
                    with self.daemon_lock(record["oldImage"]):
                        api = SimpleNamespace(legacy=legacy, writer_diagnostic=writer_diagnostic, stopped_host=stopped_host)
                        accepted = support.review_partial_candidate(directory, record, self, module, legacy, self.pending_candidate, api, confirm, emit)
                        if not accepted:
                            return {"passed": True, "cancelled": True, "operation": identity, "websiteChanged": False, "nextCommand": "serrian-update --resume-guided " + identity}
                        self.pending_candidate = None
                        host = self.host()
                        return self.deploy_locked(host, host["approval"])

            def deploy_locked(self, host, approval):
                require(host["approval"] == approval, "GUIDED_HOST_CHANGED")
                require(registry.identity(self, digest) == record["image"], "GUIDED_PINNED_IMAGE_CHANGED")
                _archive, source_hash = self.expected_source()
                require(source_hash == record["sourceHash"] and self.checked_image(record["image"], source_hash) == record["image"], "GUIDED_SOURCE_CHANGED")
                self.smoke(record["image"])
                api = SimpleNamespace(legacy=legacy, writer_diagnostic=writer_diagnostic, stopped_host=stopped_host)
                return support.run_guided(config, self, module, git, github, registry, api, confirm, emit, host, record["image"], digest, source_hash, resume=identity)

        operator = GuidedResume(git.repo, commit)
        operator.registry_digest = digest
        def outcome(value):
            if not status_only:
                value.update(mode="verified-prebuilt-guided", digest=digest, checks=getattr(operator, "last_guided_checks", checks), localBuild=False)
            return value
        try:
            cached = operator.docker("image", "inspect", release.IMAGE + "@" + digest, allow_failure=True).returncode == 0
            if not cached and status_only:
                return {"passed": False, "readOnly": True, "operation": identity, "selectedRelease": commit, "latestEligiblePublishedRelease": newest_status,
                        "imageCached": False, "websiteChanged": False, "recoveryState": support.operation_status(directory, legacy),
                        "blocker": "Pinned image is absent from the cache. Resume will explicitly download and reverify that same signed digest; status does not pull images.", "nextCommand": "serrian-update --resume-guided " + identity}
            if not cached:
                registry.pull(digest)
            require(registry.identity(operator, digest) == record["image"], "GUIDED_LOCAL_IMAGE_CHANGED")
            live = optional_container(operator, "serriantide")
            if live and live["Id"] != record["oldContainer"]:
                old = operator.inspect(record["oldContainer"])
                require(old["Image"] == record["oldImage"] and not old["State"]["Running"] and old["HostConfig"]["RestartPolicy"]["Name"] == "no"
                        and re.fullmatch(r"/serriantide-rollback-[a-f0-9]{32}", old.get("Name", "")), "GUIDED_RETAINED_OLD_CHANGED")
                require(live["Image"] == record["image"], "GUIDED_OTHER_APPLICATION: preserve the running application and original recovery point.")
                _archive, source_hash = operator.expected_source()
                require(source_hash == record["sourceHash"] and operator.checked_image(record["image"], source_hash) == record["image"], "GUIDED_SOURCE_CHANGED")
                if live["State"]["Running"] and operator.http_health(live["Id"], 3003):
                    healthy = module.Operator.host(operator)
                    support.same_replacement(record, healthy, legacy)
                    require(legacy.deployed_commit(operator, healthy) == commit, "GUIDED_CURRENT_SOURCE_CHANGED")
                    legacy.verify_ledger(healthy["report"]["database"]["ledger"], legacy.expected_ledger(git, commit))
                    policy = live["HostConfig"]["RestartPolicy"]
                    restart = policy["Name"] + ((":" + str(policy["MaximumRetryCount"])) if policy["Name"] == "on-failure" and policy["MaximumRetryCount"] else "")
                    require(restart == record["originalRestart"], "GUIDED_CURRENT_RESTART_POLICY_CHANGED")
                    operator.check(healthy, record["image"], source_hash)
                    result = {"passed": True, "readOnly": True, "unchanged": True, "operation": identity, "commit": commit, "digest": digest, "websiteChanged": False, "oldRemainsStopped": True, "latestEligiblePublishedRelease": newest_status, "recoveryState": support.operation_status(directory, legacy)}
                    if not status_only:
                        support.phase(directory, "complete", attempt=operator.run_id, result=result, alreadyRecovered=True)
                    emit("This exact signed guided release is already recovered and healthy. No application, database, storage or configuration change.")
                    return outcome(result)
                if status_only:
                    return {"passed": False, "readOnly": True, "operation": identity, "commit": commit, "partialCandidate": live["Id"], "websiteChanged": False, "latestEligiblePublishedRelease": newest_status, "recoveryState": support.operation_status(directory, legacy), "nextCommand": "serrian-update --resume-guided " + identity, "blocker": "Exact candidate requires explicit stopped-retention review before forward rehearsal."}
                operator.pending_candidate = live
                return outcome(operator.deploy(None, module.FROZEN))
            host = operator.host()
            if status_only:
                plan = support.classify(git, commit, host["report"]["database"]["ledger"], legacy)
                return {"passed": True, "readOnly": True, "operation": identity, "commit": commit, "digest": digest, "plan": plan, "websiteRunning": host["container"]["State"]["Running"], "latestEligiblePublishedRelease": newest_status, "recoveryState": support.operation_status(directory, legacy), "nextCommand": "serrian-update --resume-guided " + identity}
            return outcome(operator.deploy(host["approval"], module.FROZEN))
        except module.Refused as error:
            raise Stopped(str(error) + "; supported retry: serrian-update --resume-guided " + identity) from None


def update(config, github=None, registry=None, confirm=input, emit=print, status_only=False, recovery_run=None, guided_run=None):
    if guided_run:
        result = resume_guided(config, guided_run, github, registry, confirm, emit, status_only)
        if status_only:
            emit(json.dumps(result, indent=2))
        return result
    if recovery_run:
        result = recover_forward(config, recovery_run, github, registry, confirm, emit, status_only)
        if status_only:
            emit(json.dumps(result, indent=2))
        return result
    started = time.monotonic()
    github = github or release.GitHub()
    registry = registry or release.Registry(config["verifier"])
    git = legacy.Git(config["repo"])
    emit("Fetching main and checking tested, published releases...")
    git.fetch()
    if legacy.SHA.fullmatch(config.get("commit", "")) and git.run("cat-file", "-e", config["commit"] + ":ops/guided_update.py", optional=True):
        with selected_guided(git, config["commit"]) as support:
            active = support.active_operation(config, legacy)
        if active:
            emit("Resuming the exact active guided operation before ordinary running-container selection.")
            return update(config, github, registry, confirm, emit, status_only, guided_run=active["operation"])
    commit, skipped = release.select_release(git, github)
    checks = github.verify(commit)
    if skipped:
        emit("Newer main commits are not fully released and will not be deployed.")
    title = "".join(c for c in git.run("show", "-s", "--format=%s", commit) if c.isprintable())[:160]
    emit("Selected " + commit + " - " + title)
    metrics = {}
    with legacy.selected_operator(git, commit, github) as (original, module):
        publication = next(check for check in checks if check["workflow"] == release.WORKFLOW)
        cls = adapter(type(original), module, git, github, registry, confirm, emit, metrics, publication, config)
        operator = cls(git.repo, commit)
        try:
            host = operator.host()
            if status_only:
                current = legacy.deployed_commit(operator, host)
                plan = None
                if git.run("cat-file", "-e", commit + ":ops/guided_update.py", optional=True):
                    with selected_guided(git, commit) as support:
                        plan = support.classify(git, commit, host["report"]["database"]["ledger"], legacy)
                if not plan or plan["kind"] == "current":
                    legacy.verify_ledger(host["report"]["database"]["ledger"], legacy.expected_ledger(git, commit))
                require(legacy.configuration_epoch(git, current, legacy=True) == legacy.configuration_epoch(git, commit), "CONFIGURATION_APPROVAL_REQUIRED: release configuration requires separate review.")
                digest = registry.resolve(commit)
                registry.verify(commit, digest, publication)
                schema = schema_diagnostic(operator, git, host)
                result = {"passed": True, "readOnly": True, "deployedCommit": current, "selectedRelease": commit, "digest": digest, "migrations": len(host["report"]["database"]["ledger"]), "database": {key: host["report"]["database"][key] for key in ("host", "port", "name", "role")}, "ledgerCompatible": not plan or plan["kind"] == "current", "guidedMigrationPlan": plan, "previousApplicationLedgerCompatible": operator.previous_application_compatible(host), "schema0172": schema, "websiteChanged": False}
                emit(json.dumps(result, indent=2))
                return result
            result = operator.deploy(host["approval"], module.FROZEN)
            metrics["totalSecondsExcludingConfirmation"] = time.monotonic() - started - metrics.get("confirmationSeconds", 0)
            result.update({"mode": "verified-prebuilt", "digest": operator.registry_digest, "checks": checks, "timings": metrics, "localBuild": False})
            operator.save("prebuilt-result.json", result)
            if not result.get("cancelled") and not result.get("unchanged"):
                emit("Update complete: " + commit + ". The previous container and image are retained.")
            emit("Elapsed excluding confirmation: " + str(round(metrics["totalSecondsExcludingConfirmation"], 1)) + " seconds.")
            return result
        except module.Refused as error:
            if operator.output and (operator.output / "unsafe-rollback.json").exists():
                try:
                    writer_diagnostic(operator, host, registry.identity(operator, operator.registry_digest))
                    emit("No other database clients remain now. The earlier frozen refusal may have been transient; its original private diagnostics are retained.")
                except Stopped as diagnostic:
                    emit(str(diagnostic))
                raise Stopped(str(error) + "; supported forward recovery: serrian-update --recover-forward " + operator.run_id) from None
            raise Stopped(str(error)) from None


def main(argv=None):
    parser = argparse.ArgumentParser(description="Download a verified Serrian Tide release and update after one confirmation.")
    parser.add_argument("--installation", required=True, help=argparse.SUPPRESS)
    parser.add_argument("--status", action="store_true", help="Verify release, actual ledger and historical 0172 schema read-only; do not deploy.")
    parser.add_argument("--recover-forward", metavar="DEPLOYMENT_RUN_ID", help="Review and recover the exact signed release from a stopped/incompatible/no-candidate deployment receipt. Never restores or migrates data.")
    parser.add_argument("--resume-guided", metavar="OPERATION_ID", help="Resume the exact private guided migration/rehearsal operation; never restores the source or blindly reruns SQL.")
    args = parser.parse_args(argv)
    try:
        require(not (args.recover_forward and args.resume_guided), "RECOVERY_MODE: select one exact recovery receipt.")
        require(sys.platform.startswith("linux") and os.getuid() != 0, "OWNER_REQUIRED: run serrian-update without sudo.")
        os.umask(0o077)
        root = legacy.private_directory(Path(args.installation).absolute().parent)
        config = legacy.private_json(root / "installation.json")
        require(config.get("version") == 2 and config.get("uid") == os.getuid() and config.get("command") == "/usr/local/bin/serrian-update" and config.get("verifier") == str(root / "gh"), "INSTALLATION_CHANGED: preserve and review the private updater package.")
        require(config.get("modules") == {name: legacy.digest((root / name).read_bytes()) for name in MODULES} and legacy.digest((root / "gh").read_bytes()) == GH_BINARY_SHA, "INSTALLATION_CHANGED: updater/verifier bytes differ from the installed release.")
        for name in (*MODULES, "gh"):
            info = (root / name).lstat()
            require((root / name).resolve() == root / name and info.st_uid == os.getuid() and info.st_mode & 0o077 == 0, "INSTALLATION_PERMISSIONS: package must remain private and owner-controlled.")
        import fcntl
        descriptor = os.open(root / "update.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        with os.fdopen(descriptor, "w") as stream:
            try:
                fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Stopped("UPDATE_BUSY: another update is active.") from None
            def confirmation(message):
                require(sys.stdin.isatty(), "INTERACTIVE_CONFIRMATION_REQUIRED: run serrian-update in your terminal.")
                return input(message)
            def interrupted(_signal, _frame):
                raise Stopped("INTERRUPTED: retain the current website state and private recovery receipts; use the printed recovery/resume command.")
            signal.signal(signal.SIGINT, interrupted)
            signal.signal(signal.SIGTERM, interrupted)
            result = update(config, confirm=confirmation, status_only=args.status, recovery_run=args.recover_forward, guided_run=args.resume_guided)
            with (root / ("result-" + uuid.uuid4().hex + ".json")).open("x", encoding="utf-8") as output:
                json.dump(result, output, indent=2)
        return 0
    except (Stopped, OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError, EOFError) as error:
        print(str(error) if isinstance(error, Stopped) else "UPDATE_STOPPED: preserve the running website and private receipts; no fallback build.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
