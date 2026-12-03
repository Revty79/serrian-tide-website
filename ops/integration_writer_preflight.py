"""Fast genuine signed-97 Next.js/PG18 writer diagnostic, before any build.
Only fresh hosted-runner containers, roots and synthetic accounts are used.
"""
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import time
import urllib.request
import uuid
from ubuntu_deploy import Operator, require
from prebuilt_release import Registry, GitHub, IMAGE, legacy
from install_serrian_prebuilt_update import download_verifier
from serrian_prebuilt_update import writer_diagnostic, Stopped
from bootstrap_tls_fixture import require_fixture_listener_available

HISTORICAL = "97df9a3453aec666331945f5555ff7a549e82f64"


def main():
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted" and os.environ.get("SERRIAN_A5_OWNED_DOCKER") == "1", "OWNED_HOSTED_CI_REQUIRED")
    os.umask(0o077)
    repo = Path.cwd()
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    task = Path(tempfile.mkdtemp(prefix="serrian-writer-preflight-"))
    (task / "owned-marker").write_text("OWNED_WRITER_PREFLIGHT_ONLY")
    verifier = task / "gh"
    verifier.write_bytes(download_verifier()["gh"])
    verifier.chmod(0o700)
    registry, github = Registry(verifier), GitHub()
    evidence = github.verify(HISTORICAL)
    digest = registry.resolve(HISTORICAL)
    registry.verify(HISTORICAL, digest, next(e for e in evidence if e["workflow"] == "prebuilt-release.yml"))
    registry.pull(digest)
    op = Operator(repo, commit)
    op.output = task
    image = registry.identity(op, digest)
    old = Operator(repo, HISTORICAL)
    old.output = task / "old-check"
    old.output.mkdir(mode=0o700)
    _archive, source = old.expected_source()
    require(old.checked_image(image, source) == image, "OWNED_SIGNED_SOURCE")
    env_file = repo / ".env.production"
    require(not env_file.exists() and not env_file.is_symlink(), "OWNED_ENV_OCCUPIED")
    require(op.docker("inspect", "serriantide", allow_failure=True).returncode != 0, "OWNED_WRITER_OCCUPIED")
    require_fixture_listener_available(3003)
    owned = task / "roots"
    owned.mkdir(mode=0o700)
    (owned / ".a5-fixture").write_text("OWNED_SYNTHETIC_A5_ONLY\n")
    op.docker("run", "--rm", "--network", "none", "--user", "0", "--mount", f"type=bind,src={owned},dst=/owned", image, "chown", "-R", "1000:1000", "/owned")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    token = uuid.uuid4().hex
    containers = []
    original = None
    try:
        created = op.docker("run", "-d", "--name", "serrian-writer-database-" + token, "--label", "serrian.writer-owned=" + token, "--network", "host", "--memory", "1024m", "--memory-swap", "1024m", "--mount", f"type=bind,src={owned},dst=/owned", "-e", "SERRIAN_A5_OWNED_FIXTURE=1", "-e", "SERRIAN_A5_PG_PORT=" + str(port), "-e", "SERRIAN_A5_PG_PASSWORD=" + secrets.token_hex(32), image, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts")
        database = created.stdout.decode().strip()
        containers.append(database)
        for _ in range(180):
            result = op.docker("exec", database, "cat", "/owned/info.json", allow_failure=True)
            if result.returncode == 0:
                info = json.loads(result.stdout)
                break
            time.sleep(1)
        else:
            raise AssertionError("Owned signed PG18 startup failed")
        op.docker("exec", database, "node", "--conditions=react-server", "--import", "tsx", "scripts/deployment-a5-fixture.ts", "--upgrade")
        settings = {"DATABASE_URL": info["databaseUrl"], "BETTER_AUTH_URL": "http://localhost:3003", "BETTER_AUTH_SECRET": secrets.token_hex(32), "BETTER_AUTH_TRUSTED_ORIGINS": "http://127.0.0.1:3003", "SERRIAN_TERRAIN_ROOT": "/owned/terrain", "SERRIAN_ASSET_ROOT": "/owned/artwork", "SERRIAN_RASTER_ROOT": "/owned/raster"}
        original = "".join(key + "=" + value + "\n" for key, value in settings.items()).encode()
        env_file.write_bytes(original)
        env_file.chmod(0o600)
        created = op.docker("create", "--name", "serriantide", "--label", "serrian.writer-owned=" + token, "--network", "host", "--restart=no", "--read-only", "--memory", "2048m", "--memory-swap", "2048m", "--env-file", str(env_file), "-e", "PORT=3003", "-e", "SERRIAN_WEBSITE_LISTEN=127.0.0.1", "-e", "SERRIAN_RELEASE_COMMIT=" + HISTORICAL, "-e", "SERRIAN_EXPECTED_SOURCE_HASH=" + source, "--mount", f"type=bind,src={owned},dst=/owned", "--tmpfs", "/tmp:uid=1000,gid=1000,mode=700", "--tmpfs", "/app/.next/cache:uid=1000,gid=1000,mode=700", image)
        website = created.stdout.decode().strip()
        containers.append(website)
        op.docker("start", website)
        require(op.await_health(website, 3003), "OWNED_SIGNED_NEXT_STARTUP")
        client = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        request = urllib.request.Request("http://127.0.0.1:3003/api/auth/sign-in/email", data=json.dumps({"email": "a5-owner@example.invalid", "password": "Synthetic-Deployment-Only-Password!"}).encode(), headers={"Content-Type": "application/json", "Origin": "http://127.0.0.1:3003"})
        require(client.open(request, timeout=20).status == 200, "OWNED_SIGNED_LOGIN")
        host = op.host()
        try:
            report = writer_diagnostic(op, host, image, running=True)
        except Stopped as error:
            print("OWNED_ACTUAL_NEXT_WRITER_REFUSAL " + str(error), flush=True)
            raise
        require(report["passed"] and report["knownWebsiteClients"] > 0 and op.inspect(website)["State"]["Running"], "OWNED_WEBSITE_CLIENT_NOT_RECOGNIZED")
        print("PASS actual signed Next.js parent/child and authenticated PG18 client ownership before any new build; no writer stopped", flush=True)
    finally:
        for identity in reversed(containers):
            observed = op.inspect(identity)
            require(observed["Config"].get("Labels", {}).get("serrian.writer-owned") == token, "OWNED_CLEANUP_IDENTITY")
            op.docker("rm", "--force", identity)
        if original is not None:
            require(env_file.is_file() and not env_file.is_symlink() and env_file.read_bytes() == original, "OWNED_ENV_CHANGED")
            env_file.unlink()


if __name__ == "__main__":
    main()
