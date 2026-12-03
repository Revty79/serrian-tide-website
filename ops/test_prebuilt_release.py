"""Fail-closed identity, eligibility, transport and shared-engine regressions."""
import copy
import hashlib
import io
import json
from pathlib import Path
import subprocess
import os
import stat
import tempfile
from types import SimpleNamespace
import unittest
import urllib.error
from unittest.mock import patch

import prebuilt_release as release
import serrian_prebuilt_update as updater
import install_serrian_prebuilt_update as installer
from test_serrian_update import API, History, GOOD, NEW, run

DIGEST = "sha256:" + "d" * 64
PUBLICATION = {"run": 123, "attempt": 2}


def statement():
    return [{"verificationResult": {
        "signature": {"certificate": {"sourceRepositoryIdentifier": release.REPOSITORY_ID,
            "sourceRepositoryOwnerIdentifier": release.OWNER_ID, "sourceRepositoryDigest": GOOD,
            "sourceRepositoryRef": "refs/heads/main", "runnerEnvironment": "github-hosted",
            "buildTrigger": "push", "runInvocationURI": f"https://github.com/{release.REPOSITORY}/actions/runs/123/attempts/2"}},
        "verifiedTimestamps": [{"type": "Tlog"}],
        "statement": {"predicateType": "https://slsa.dev/provenance/v1", "subject": [{"name": release.IMAGE, "digest": {"sha256": "d" * 64}}]}}}]


class PrebuiltTests(unittest.TestCase):
    def test_attestation_transient_transport_retries_then_still_verifies_signature(self):
        opener = SimpleNamespace(open=unittest.mock.Mock(side_effect=[
            urllib.error.HTTPError("https://private.invalid", 503, "secret response", {}, None),
            urllib.error.URLError("credential-bearing transport text"),
            io.BytesIO(b'{"attestations":[{"bundle":{"fixture":true}}]}')]))
        with patch.object(release.urllib.request, "build_opener", return_value=opener), patch.object(release.time, "sleep") as sleep, \
                patch.object(release, "command", return_value=json.dumps(statement()).encode()) as verify:
            self.assertEqual(release.Registry("/private/gh").verify(GOOD, DIGEST, PUBLICATION)["source"], GOOD)
            self.assertEqual(opener.open.call_count, 3)
            self.assertEqual(sleep.call_args_list, [unittest.mock.call(1), unittest.mock.call(2)])
            self.assertEqual(verify.call_count, 1)

    def test_attestation_permanent_and_exhausted_failures_remain_private_and_fail_closed(self):
        for status, attempts in ((401, 1), (403, 1), (404, 1), (429, 3), (503, 3)):
            error = urllib.error.HTTPError("https://secret.invalid/token", status, "secret detail", {}, None)
            opener = SimpleNamespace(open=unittest.mock.Mock(side_effect=error))
            with self.subTest(status=status), patch.object(release.urllib.request, "build_opener", return_value=opener), \
                    patch.object(release.time, "sleep"), patch.object(release, "command") as verify:
                with self.assertRaisesRegex(release.Stopped, "HTTP_" + str(status)) as caught:
                    release.Registry("/private/gh").verify(GOOD, DIGEST, PUBLICATION)
                self.assertEqual(opener.open.call_count, attempts)
                self.assertNotIn("secret", str(caught.exception))
                verify.assert_not_called()

    def test_attestation_invalid_payload_and_bad_signature_never_gain_a_retry(self):
        for data in (b"not JSON", b"[]", b'{"attestations":[]}', b'{"attestations":[{}]}', b"x" * (8 * 1024 * 1024 + 1)):
            opener = SimpleNamespace(open=unittest.mock.Mock(return_value=io.BytesIO(data)))
            with self.subTest(length=len(data)), patch.object(release.urllib.request, "build_opener", return_value=opener), \
                    patch.object(release.time, "sleep") as sleep, patch.object(release, "command") as verify:
                with self.assertRaises(release.Stopped):
                    release.Registry("/private/gh").verify(GOOD, DIGEST, PUBLICATION)
                self.assertEqual(opener.open.call_count, 1)
                sleep.assert_not_called()
                verify.assert_not_called()
        opener = SimpleNamespace(open=unittest.mock.Mock(return_value=io.BytesIO(b'{"attestations":[{"bundle":{}}]}')))
        with patch.object(release.urllib.request, "build_opener", return_value=opener), patch.object(release.time, "sleep") as sleep, \
                patch.object(release, "command", side_effect=release.Stopped("IMAGE_VERIFICATION_FAILED")):
            with self.assertRaises(release.Stopped):
                release.Registry("/private/gh").verify(GOOD, DIGEST, PUBLICATION)
            self.assertEqual(opener.open.call_count, 1)
            sleep.assert_not_called()

    @unittest.skipUnless(os.name == "posix", "POSIX private-package permissions and flock")
    def test_existing_prebuilt_upgrade_verifies_every_old_module_and_refuses_edits(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); package = root / "prebuilt" / GOOD
            package.mkdir(parents=True, mode=0o700)
            target = root / "serrian-update"; target.write_bytes(installer.launcher(package)); target.chmod(0o755)
            sources = {name: ("reviewed old " + name).encode() for name in updater.MODULES}
            for name, data in sources.items(): (package / name).write_bytes(data); (package / name).chmod(0o600)
            verifier = b"owned verifier fixture"; (package / "gh").write_bytes(verifier); (package / "gh").chmod(0o700)
            config = {"version": 2, "repo": str(root), "uid": os.getuid(), "command": str(target), "commit": GOOD, "verifier": str(package / "gh"), "modules": {name: updater.legacy.digest(data) for name, data in sources.items()}}
            (package / "installation.json").write_text(json.dumps(config)); (package / "installation.json").chmod(0o600)
            git = SimpleNamespace(repo=root, ancestor=lambda *_args: True, blob=lambda _commit, name: sources[name.removeprefix("ops/")])
            original_lstat = Path.lstat
            def checked_stat(path, *args, **kwargs):
                if path == target: return SimpleNamespace(st_mode=stat.S_IFREG | 0o755, st_uid=0, st_size=len(target.read_bytes()))
                return original_lstat(path, *args, **kwargs)
            with patch.object(Path, "lstat", checked_stat), patch.object(installer.runtime, "GH_BINARY_SHA", updater.legacy.digest(verifier)):
                self.assertEqual(installer.prior_command(target, git, root), updater.legacy.digest(target.read_bytes()))
                (package / "prebuilt_release.py").write_bytes(b"modified")
                with self.assertRaisesRegex(installer.Stopped, "INSTALL_CONFLICT"):
                    installer.prior_command(target, git, root)
                (package / "prebuilt_release.py").write_bytes(sources["prebuilt_release.py"])
                import fcntl
                with (package / "update.lock").open("w") as lock:
                    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    with self.assertRaisesRegex(installer.Stopped, "UPDATE_BUSY"):
                        installer.prior_command(target, git, root)

    def test_fixed_repo_ids_source_attempt_subject_and_transparency_are_all_required(self):
        self.assertEqual(release.verify_statement(statement(), GOOD, DIGEST, PUBLICATION)["source"], GOOD)
        for field in statement()[0]["verificationResult"]["signature"]["certificate"]:
            value = statement()
            value[0]["verificationResult"]["signature"]["certificate"][field] = "wrong"
            with self.subTest(field=field), self.assertRaises(release.Stopped):
                release.verify_statement(value, GOOD, DIGEST, PUBLICATION)
        for key, value in [("verifiedTimestamps", []), ("statement", {"subject": []}), ("signature", {})]:
            data = statement()
            data[0]["verificationResult"][key] = value
            with self.assertRaises(release.Stopped):
                release.verify_statement(data, GOOD, DIGEST, PUBLICATION)
        with self.assertRaises(release.Stopped):
            release.verify_statement(statement(), GOOD, "sha256:" + "e" * 64, PUBLICATION)
        with self.assertRaises(release.Stopped):
            release.verify_statement(statement(), GOOD, DIGEST, {"run": 123, "attempt": 3})

    def test_only_single_reviewed_platform_and_full_digest_are_accepted(self):
        payload = {"Descriptor": {"digest": DIGEST, "platform": {"os": "linux", "architecture": "amd64"}}}
        self.assertEqual(release.descriptor(payload), DIGEST)
        for invalid in ([payload], {}, {"Descriptor": {"digest": GOOD, "platform": payload["Descriptor"]["platform"]}}):
            with self.assertRaises(release.Stopped):
                release.descriptor(invalid)
        for os_name, arch in (("windows", "amd64"), ("linux", "arm64")):
            data = copy.deepcopy(payload)
            data["Descriptor"]["platform"] = {"os": os_name, "architecture": arch}
            with self.assertRaises(release.Stopped):
                release.descriptor(data)

    def test_publication_success_is_required_in_addition_to_original_three(self):
        api = API()
        recent = api.recent()
        recent[release.WORKFLOW] = {GOOD: run(GOOD, release.WORKFLOW, 99, "in_progress", None)}
        with patch.object(api, "recent", return_value=recent), self.assertRaises(release.Stopped):
            release.select_release(History(), api)
        recent[release.WORKFLOW][GOOD].update(status="completed", conclusion="success")
        with patch.object(api, "recent", return_value=recent):
            self.assertEqual(release.select_release(History(), api), (GOOD, 1))

    def test_publisher_latest_attempt_and_all_jobs_must_match(self):
        api = release.GitHub()
        record = run(GOOD, release.WORKFLOW, 123)
        job = {"name": "publish", "head_sha": GOOD, "run_id": 123, "run_attempt": 1, "status": "completed", "conclusion": "success"}
        with patch.object(api, "runs", return_value=[record]), patch.object(api, "get", return_value={"total_count": 1, "jobs": [job]}):
            self.assertEqual(api.publication(GOOD)["run"], 123)
            for field, value in (("conclusion", "skipped"), ("head_sha", NEW), ("run_attempt", 2), ("name", "other")):
                bad = {**job, field: value}
                with patch.object(api, "get", return_value={"total_count": 1, "jobs": [bad]}), self.assertRaises(release.Stopped):
                    api.publication(GOOD)

    def test_registry_pull_is_digest_only_bounded_and_has_no_fallback(self):
        registry = release.Registry("/private/gh")
        with patch.object(release, "command", return_value=b"") as command:
            registry.pull(DIGEST)
            command.assert_called_once_with(["docker", "pull", "--platform", "linux/amd64", release.IMAGE + "@" + DIGEST], timeout=1800)
        with patch.object(release, "command", side_effect=release.Stopped("unavailable")) as command:
            with self.assertRaises(release.Stopped):
                registry.pull(DIGEST)
            self.assertEqual(command.call_count, 1)
        with self.assertRaises(release.Stopped):
            registry.pull("latest")

    def test_timeout_interruption_corruption_and_registry_errors_fail_closed(self):
        for effect in (OSError(), subprocess.TimeoutExpired("docker", 1)):
            with patch.object(subprocess, "run", side_effect=effect), self.assertRaises(release.Stopped):
                release.command(["docker", "pull", "unused"])
        for code in (1, 130, 137):
            with patch.object(subprocess, "run", return_value=SimpleNamespace(returncode=code, stdout=b"", stderr=b"private credential must not print")), self.assertRaisesRegex(release.Stopped, "IMAGE_VERIFICATION_FAILED"):
                release.command(["docker", "pull", "unused"])

    def test_mismatched_repo_digest_platform_source_are_rejected_after_pull(self):
        image = {"Id": "sha256:" + "b" * 64, "RepoDigests": [release.IMAGE + "@" + DIGEST], "Os": "linux", "Architecture": "amd64", "Config": {"Labels": {"org.opencontainers.image.source": "https://github.com/" + release.REPOSITORY}}}
        registry = release.Registry("gh")
        operator = SimpleNamespace(inspect=lambda *_args, **_kwargs: image)
        self.assertEqual(registry.identity(operator, DIGEST), image["Id"])
        for field, value in (("RepoDigests", []), ("Os", "windows"), ("Architecture", "arm64"), ("Config", {})):
            bad = {**image, field: value}
            with self.assertRaises(release.Stopped):
                registry.identity(SimpleNamespace(inspect=lambda *_a, **_k: bad), DIGEST)

    def test_shared_cutover_rollback_and_local_build_default_remain_in_core(self):
        from ubuntu_deploy import Operator
        cls = updater.adapter(Operator, None, None, None, None, None, None, {})
        operator = cls(Path.cwd(), GOOD)
        operator.registry_digest = DIGEST
        self.assertEqual(operator.release_image(), release.IMAGE + "@" + DIGEST)
        self.assertEqual(Operator(Path.cwd(), GOOD).release_image(), "serriantide:" + GOOD)
        with self.assertRaises(updater.Stopped):
            operator.build(b"", "image")
        with patch.object(Operator, "run", return_value=None) as invoke:
            operator.docker("create", "--name", "test", "image")
            self.assertEqual(invoke.call_args.args[0][:3], ["docker", "create", "--pull=never"])

    def test_previous_image_with_older_ledger_cannot_be_an_automatic_rollback(self):
        from ubuntu_deploy import Operator
        cls = updater.adapter(Operator, None, SimpleNamespace(), None, None, None, None, {})
        op = cls(Path.cwd(), GOOD)
        host = {"report": {"database": {"ledger": [{"created_at": "10", "hash": "a" * 64}]}}}
        with patch.object(updater.legacy, "deployed_commit", return_value=GOOD), patch.object(updater.legacy, "expected_ledger", return_value=[{"created_at": "10", "hashes": {"a" * 64}}]):
            self.assertTrue(op.previous_application_compatible(host))
        with patch.object(updater.legacy, "deployed_commit", return_value=GOOD), patch.object(updater.legacy, "expected_ledger", return_value=[]):
            self.assertFalse(op.previous_application_compatible(host))

    def test_installer_fixed_root_scope_and_no_automatic_service_actions(self):
        self.assertIn("os.link(target, retained", installer.PUBLISH)
        self.assertIn("os.replace(temporary, target)", installer.PUBLISH)
        self.assertNotIn("subprocess", installer.PUBLISH)
        self.assertNotIn("docker", installer.PUBLISH)
        command = installer.launcher(Path("/private/with a space"))
        self.assertIn(b"-I -B", command)
        self.assertIn(b"managed prebuilt updater v2", command)

    def test_matching_managed_local_version_does_not_download_rebuild_or_restart(self):
        class Existing:
            commit = GOOD
            def docker(self, *_a, **_k): return SimpleNamespace(returncode=1)
            def save(self, *_a): pass
            def expected_source(self): return b"", "source"
            def checked_image(self, image, _source): return image
            def http_health(self, *_a): return True
            def inspect(self, *_a, **_k): return {"RepoDigests": []}
        def forbidden(*_a, **_k): raise AssertionError("Unexpected download or replacement")
        registry = SimpleNamespace(resolve=lambda _c: DIGEST, verify=lambda *_a: {}, pull=forbidden, identity=forbidden)
        github = SimpleNamespace(publication=lambda _c: PUBLICATION)
        git = SimpleNamespace(ancestor=lambda *_a: True)
        module = SimpleNamespace(resource_check=lambda *_a, **_k: None)
        cls = updater.adapter(Existing, module, git, github, registry, forbidden, lambda *_a: None, {})
        host = {"approval": "same", "report": {"database": {"ledger": []}}, "resources": {"memoryAvailable": 1, "diskFree": 1}, "container": {"Image": "existing", "Id": "old"}}
        with patch.object(updater.legacy, "deployed_commit", return_value=GOOD), patch.object(updater.legacy, "verify_ledger"), patch.object(updater.legacy, "expected_ledger", return_value=[]), patch.object(updater.legacy, "configuration_epoch", return_value=1):
            result = cls().deploy_locked(host, "same")
        self.assertTrue(result["unchanged"])
        self.assertFalse(result["runningImageHasRegistryProvenance"])

    def test_verifier_download_hash_precedes_extraction_or_installation(self):
        import io
        with patch.object(installer.urllib.request, "urlopen", return_value=io.BytesIO(b"corrupt or interrupted archive")), self.assertRaises(installer.Stopped):
            installer.download_verifier()

    def test_corrupt_or_truncated_image_archive_never_reaches_docker_load(self):
        import ci_prebuilt_release as publisher
        original = b"public synthetic Docker image transport bytes"
        metadata = {"version": 1, "commit": GOOD, "imageId": DIGEST,
                    "tarSha256": hashlib.sha256(original).hexdigest(), "bytes": len(original)}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "transport.json").write_text(json.dumps(metadata))
            for damaged in (original[:-1], b"X" + original[1:]):
                (root / "website.tar").write_bytes(damaged)
                with patch.object(publisher, "Operator") as operator, self.assertRaisesRegex(release.Stopped, "TRANSPORT_CORRUPT"):
                    publisher.load_image(GOOD, root)
                operator.assert_not_called()


if __name__ == "__main__":
    unittest.main()
