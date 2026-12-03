"""Exact stopped/incompatible/no-new-container refusal and reviewed recovery.
No Docker daemon, owner files, registry or Production access in this unit suite.
Actual PostgreSQL and isolated Ubuntu Docker journeys supply separate evidence.
"""
import copy
import json
from pathlib import Path
from types import SimpleNamespace
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import serrian_prebuilt_update as updater
import ubuntu_deploy as engine
from test_ubuntu_deploy import Cutover, DeploymentTests

COMMIT = "a" * 40
OLD_COMMIT = "f" * 40
OLD = "a" * 64
IMAGE = "sha256:" + "b" * 64
RUN = "c" * 32


def receipt():
    plan = {"commit": COMMIT, "oldContainer": OLD, "oldImage": "sha256:" + "d" * 64, "newImage": IMAGE, "originalRestart": "unless-stopped", "rollbackName": "serriantide-rollback-" + RUN}
    refused = {"automaticRollback": False, "previousApplicationCompatible": False, "oldContainer": OLD, "newContainer": None}
    return plan, refused


class RecoveryTests(unittest.TestCase):
    def test_actual_next_preflight_fixture_refuses_non_owned_execution_before_network_or_docker(self):
        import integration_writer_preflight as fixture
        with patch.dict(fixture.os.environ, {}, clear=True), patch.object(fixture, "Registry") as registry, self.assertRaisesRegex(engine.Refused, "OWNED_HOSTED_CI_REQUIRED"):
            fixture.main()
        registry.assert_not_called()

    def test_only_exact_reviewed_no_candidate_refusal_is_accepted(self):
        plan, refused = receipt()
        updater.validate_recovery_receipt(plan, refused)
        variants = [({**plan, "commit": "main"}, refused), ({**plan, "newImage": "latest"}, refused), ({**plan, "oldContainer": "serriantide"}, refused), ({**plan, "originalRestart": "unless-stopped --privileged"}, refused), ({**plan, "rollbackName": "../../foreign"}, refused), (plan, {**refused, "newContainer": "b" * 64}), (plan, {**refused, "automaticRollback": True}), (plan, {**refused, "previousApplicationCompatible": True}), (plan, {**refused, "oldContainer": "f" * 64})]
        for p, r in variants:
            with self.subTest(plan=p, refusal=r), self.assertRaises(updater.Stopped):
                updater.validate_recovery_receipt(p, r)
        for succeeded, created in [(True, False), (False, True)]:
            with self.assertRaises(updater.Stopped):
                updater.validate_recovery_receipt(plan, refused, succeeded, created)

    def test_receipt_traversal_is_rejected_before_any_file_read(self):
        for value in ("../foreign", "/apps/elsewhere", "c" * 31, "c" * 33, ""):
            with self.assertRaisesRegex(updater.Stopped, "RECOVERY_RECEIPT"):
                updater.recovery_receipt(None, value)

    def test_writer_diagnostics_never_allow_a_name_or_unowned_socket(self):
        expected = {"name": "owned", "role": "postgres", "port": 55444}
        rows = [{"pid": 101, "client_address": "127.0.0.1", "client_port": 40001, "state": "idle", "application_name": "serrian-website-check", "query": "credential fixture must never print"}, {"pid": 102, "client_address": "127.0.0.1", "client_port": 40002, "state": "active"}]
        op = SimpleNamespace(output=None, env_file=Path("synthetic.env"), docker=lambda *_a, **_k: SimpleNamespace(stdout=json.dumps({"identity": expected, "clients": rows}).encode()))
        host = {"report": {"database": expected}}
        with patch.object(updater, "website_socket_clients", return_value={("127.0.0.1", 40001)}):
            with self.assertRaises(updater.Stopped) as error:
                updater.writer_diagnostic(op, host, IMAGE, running=True)
            self.assertIn('"pid":102', str(error.exception))
            self.assertNotIn("credential fixture", str(error.exception))
            self.assertNotIn('"pid":101', str(error.exception))
        with self.assertRaises(updater.Stopped):
            updater.writer_diagnostic(op, host, IMAGE, running=False)

    def test_writer_target_mismatch_refuses(self):
        op = SimpleNamespace(output=None, env_file=Path("synthetic.env"), docker=lambda *_a, **_k: SimpleNamespace(stdout=b'{"identity":{"name":"different"},"clients":[]}'))
        with self.assertRaisesRegex(updater.Stopped, "WRITER_DATABASE_CHANGED"):
            updater.writer_diagnostic(op, {"report": {"database": {"name": "owned", "role": "postgres", "port": 55444}}}, IMAGE)

    def test_guided_lease_allows_only_its_verified_kernel_endpoints_and_keeps_other_clients_strict(self):
        expected = {"name": "owned", "role": "postgres", "port": 55444}
        rows = [{"pid": index, "client_address": "127.0.0.1", "client_port": 40000 + index, "application_name": "serrian-environment-operator"} for index in (1, 2, 3)]
        op = SimpleNamespace(output=None, env_file=Path("synthetic.env"), docker=unittest.mock.Mock(side_effect=lambda *_a, **_k: SimpleNamespace(stdout=json.dumps({"identity": expected, "clients": rows}).encode())))
        host = {"container": {"Id": "website"}, "report": {"database": expected}}
        observer = SimpleNamespace(container_snapshot=lambda: {"Id": "verified-observer"})
        with patch.object(updater, "website_socket_clients", side_effect=lambda _op, h: {("127.0.0.1", 40001 if h["container"]["Id"] == "website" else 40002)}):
            with self.assertRaises(updater.Stopped) as failure:
                updater.writer_diagnostic(op, host, IMAGE, running=True, owned_observer=observer)
            self.assertIn('"pid":3', str(failure.exception))
            self.assertNotIn('"pid":2', str(failure.exception))
            rows.pop()
            self.assertTrue(updater.writer_diagnostic(op, host, IMAGE, running=True, owned_observer=observer)["passed"])
        op.docker.reset_mock()
        def invalid_lease(): raise updater.Stopped("GUIDED_OBSERVER_IDENTITY")
        observer.container_snapshot = invalid_lease
        with patch.object(updater, "website_socket_clients", return_value=set()), self.assertRaises(updater.Stopped):
            updater.writer_diagnostic(op, host, IMAGE, running=True, owned_observer=observer)
        op.docker.assert_not_called()

    def test_kernel_socket_ownership_uses_real_endpoints_and_valid_javascript(self):
        programs=[]
        rows=[{"local":"0100007F:9C41","remote":"0100007F:1538"},{"local":"0100007F:9C42","remote":"0200007F:1538"}]
        def docker(*args,**_kwargs):
            self.assertEqual(args[:2],("exec",OLD));programs.append(args[-1]);return SimpleNamespace(stdout=json.dumps(rows).encode(),returncode=0)
        op=SimpleNamespace(docker=docker)
        host={"container":{"Id":OLD,"State":{"Running":True}},"report":{"database":{"host":"127.0.0.1","port":5432}}}
        self.assertEqual(updater.proc_socket_clients(op,host),{("127.0.0.1",40001)})
        result=subprocess.run(["node","--input-type=module","--check"],input=programs[0].encode(),capture_output=True)
        self.assertEqual(result.returncode,0,result.stderr.decode())

    def test_socket_reader_excludes_foreign_uid_and_handles_only_disappearance(self):
        source=updater.WEBSITE_SOCKET_OBSERVER+r"""
const error=code=>Object.assign(Error('private fixture message must not be reported'),{code});
const fs={
 async readdir(p){if(p==='/proc')return ['1','2','3','4','self'];if(p==='/proc/1/fd')throw error('EACCES');return ['0'];},
 async stat(p){if(p==='/proc/3')throw error('ESRCH');return {uid:p==='/proc/1'?0:1000};},
 async readlink(p){if(p==='/proc/4/fd/0')throw error('ESRCH');return 'socket:[123]';},
 async readFile(p){if(p.endsWith('tcp6'))throw error('ENOENT');return 'header\n0: 0100007F:9C41 0100007F:1538 01 0:0 0:0 0 1000 0 123\n';}
};
const rows=await readWebsiteSockets(fs,1000);if(rows.length!==1||rows[0].local!=='0100007F:9C41')throw Error('OWNERSHIP');
fs.readlink=async()=>{throw error('EACCES');};let refused=false;try{await readWebsiteSockets(fs,1000);}catch(e){refused=e.code==='EACCES';}if(!refused)throw Error('OWN_UID_PERMISSION_BYPASS');
console.log('PASS foreign UID is never trusted; exited processes and absent IPv6 handled; own-UID permission failure remains strict');
"""
        result=subprocess.run(["node","--input-type=module"],input=source.encode(),capture_output=True)
        self.assertEqual(result.returncode,0,result.stderr.decode())

    def test_socket_refusal_reports_only_safe_error_codes(self):
        op=SimpleNamespace(docker=lambda *_a,**_k:SimpleNamespace(returncode=1,stdout=b'{"failed":true,"code":"EACCES","syscall":"readlink","message":"secret fixture"}'))
        host={"container":{"Id":OLD,"State":{"Running":True}}}
        with self.assertRaises(updater.Stopped) as error:updater.proc_socket_clients(op,host)
        self.assertIn('EACCES/readlink',str(error.exception));self.assertNotIn('secret fixture',str(error.exception))

    def test_actual_cutover_failure_before_witness_never_restarts_incompatible_old(self):
        test = DeploymentTests(); op, host = test.case()
        self.addCleanup(test.doCleanups)
        op.previous_application_compatible = lambda _h: False
        def fail(*_args, **_kwargs):
            raise engine.Refused("WEBSITE_PREFLIGHT_FAILED: WRITERS_ACTIVE")
        op.check = fail
        with self.assertRaisesRegex(engine.Refused, "UNSAFE_ROLLBACK"):
            op.cutover(host, IMAGE, "source")
        self.assertFalse(op.states["old"])
        self.assertFalse(any(e[0] in ("create", "start") for e in op.events))
        refusal = next(e[2] for e in op.events if e[:2] == ("receipt", "unsafe-rollback.json"))
        self.assertFalse(refusal["previousApplicationCompatible"])
        self.assertIsNone(refusal["newContainer"])

    def model(self, answer="y", healthy=True, frozen_failure=False):
        test = DeploymentTests(); fixture, host = test.case()
        self.addCleanup(test.doCleanups)
        host.update(approval="same", resources={"memoryAvailable": 16 * engine.GIB, "diskFree": 100 * engine.GIB}, env={})
        host["report"]["database"] = {"ledger": [COMMIT]}
        host["container"]["Image"] = "old-image"
        host["container"]["HostConfig"]["RestartPolicy"] = {"Name": "no", "MaximumRetryCount": 0}
        models = []
        class Model(Cutover):
            def __init__(self, repo, commit):
                super().__init__(healthy=healthy)
                self.repo, self.commit, self.env_file = Path(repo), commit, fixture.env_file
                self.states["old"] = False
                models.append(self)
            def deploy(self, approval, freeze): return self.deploy_locked(host, approval)
            def expected_source(self): return b"source", "source-hash"
            def checked_image(self, _image, _hash): return IMAGE
            def smoke(self, _image): self.events.append(("smoke",))
            def check(self, *_a, frozen=False):
                if frozen and frozen_failure: raise engine.Refused("WRITERS_ACTIVE")
                return {"passed": True, "stateHash": "same"}
            def docker(self, *args, **kwargs):
                if args[0] == "inspect": return subprocess.CompletedProcess(args, 1, b"", b"")
                return super().docker(*args, **kwargs)
        plan, _ = receipt(); plan.update(oldContainer="old", newImage=IMAGE)
        github = SimpleNamespace(verify=lambda _c: [{"workflow": updater.release.WORKFLOW, "run": 1, "attempt": 1}])
        registry = SimpleNamespace(resolve=lambda _c: "sha256:" + "b" * 64, verify=lambda *_a: {}, identity=lambda *_a: IMAGE, pull=lambda *_a: None)
        git = SimpleNamespace(repo=Path("."), fetch=lambda: None, ancestor=lambda *_a: True)
        from contextlib import contextmanager
        @contextmanager
        def selected(*_args): yield Model(".", COMMIT), engine
        def verify(actual, expected):
            if actual != expected: raise updater.Stopped("SCHEMA_MIGRATION_REQUIRED")
        with patch.object(updater.legacy, "Git", return_value=git), patch.object(updater, "recovery_receipt", return_value={"plan": plan, "runId": RUN}), patch.object(updater.legacy, "selected_operator", selected), patch.object(updater, "stopped_host", return_value=host), patch.object(updater, "writer_diagnostic", return_value={"passed": True}), patch.object(updater.legacy, "deployed_commit", return_value=OLD_COMMIT), patch.object(updater.legacy, "expected_ledger", side_effect=lambda _g, commit: [commit]), patch.object(updater.legacy, "verify_ledger", side_effect=verify), patch.object(updater.legacy, "configuration_epoch", return_value=1):
            result = updater.recover_forward({"repo": ".", "verifier": "owned"}, RUN, github, registry, confirm=lambda _m: answer, emit=lambda _m: None)
        return result, models[-1]

    def test_forward_recovery_uses_unchanged_frozen_cutover_and_never_starts_old(self):
        result, op = self.model()
        self.assertTrue(result["forwardRecovery"])
        self.assertFalse(op.states["old"])
        self.assertTrue(op.states[op.new])
        self.assertFalse(any(e[:2] == ("start", "old") for e in op.events))
        self.assertTrue(any(e[:2] == ("update", "--restart=unless-stopped") and e[-1] == op.new for e in op.events))

    def test_declined_recovery_performs_no_cutover(self):
        result, op = self.model(answer="n")
        self.assertTrue(result["cancelled"])
        self.assertFalse(any(e[0] in ("start", "stop", "rename", "create") for e in op.events))

    def test_failed_startup_keeps_incompatible_old_stopped(self):
        with self.assertRaisesRegex(updater.Stopped, "UNSAFE_ROLLBACK"):
            self.model(healthy=False)

    def test_recovery_still_rejects_a_failed_final_frozen_check(self):
        with self.assertRaisesRegex(updater.Stopped, "UNSAFE_ROLLBACK"):
            self.model(frozen_failure=True)


if __name__ == "__main__":
    unittest.main()
