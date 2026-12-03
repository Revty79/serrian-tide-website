"""Approval/fencing/rollback orchestration using the real shared A5 engine.
No Docker daemon, live SQL, registry or owner paths. Actual signed-image journeys
are separately mandatory and are not replaced by these modeled failures.
"""
import copy
from pathlib import Path
from types import SimpleNamespace
import tempfile
import shutil
import unittest
from unittest.mock import patch
import guided_update as guide
import serrian_update as policy
import ubuntu_deploy as engine
import test_ubuntu_deploy as cutover_fixture


class GuidedControllerTests(unittest.TestCase):
    def execute(self, answers=("y", "y"), healthy=True, writers=False, fail_at=None, memory_gib=16):
        fixture = cutover_fixture.DeploymentTests()
        self.addCleanup(fixture.doCleanups)
        operator, host = fixture.case(healthy=healthy)
        host.update(approval="same", resources={"memoryAvailable": memory_gib * engine.GIB, "diskFree": 100 * engine.GIB}, env={}, mounts=[])
        host["container"].update(State={"Running": True}, Image="old-image")
        host["report"].update(container="old", image="old-image", network="host", port=3003, envFile=str(operator.env_file), mounts=[], roots={}, auth={}, daemonId="owned", database={"host": "127.0.0.1", "port": 55444, "name": "owned", "role": "postgres", "version": 180001, "ledger": [173]})
        operator.output = Path(tempfile.mkdtemp(prefix="serrian-guided-model-"))
        self.addCleanup(shutil.rmtree, operator.output)
        operator.host = lambda: copy.deepcopy(host)
        operator.advance_guided_checkout = lambda: None
        state = {"migrations": 173}
        operator.previous_application_compatible = lambda value: value["report"]["database"]["ledger"] == [173]
        plan = {"kind": "reviewed-prefix", "from": 173, "to": 175}
        record = {"operation": operator.run_id, "initialAttempt": operator.run_id, "oldContainer": "old", "oldImage": "old-image", "originalHost": copy.deepcopy(host["report"]), "originalRestart": "unless-stopped", "commit": operator.commit, "plan": plan}
        phases, calls = [], []
        def release_check(_image, remaining_phases=0):
            calls.append("release-check")
            if fail_at == "activation-ci" and state["migrations"] == 175: raise policy.Stopped("CI_NOT_PASSED")
            return []
        operator.recheck_guided_release = release_check
        queue = iter(answers)

        class Observer:
            identity = "owned-source"
            def __init__(self, *_args, **_kwargs): calls.append("observer")
            def request(self, command, **_kwargs):
                calls.append(command)
                if command == fail_at: raise policy.Stopped("OWNED_TEST_FAULT")
                if command == "preflight": return {"plan": plan}
                if command == "freeze": return {"binding": {}, "from": 173, "to": 175}
                if command == "approval": return {"approval": "a" * 64, "binding": {"snapshotId": "owned-point"}}
                if command == "apply":
                    state["migrations"] = 175
                    return {"alreadyApplied": False}
                if command in ("check", "frozen-check"):
                    return {"passed": True, "commit": operator.commit, "sourceHash": "owned-source-hash", "roots": {}, "auth": {}, "stateHash": "exact-post-migration-state"}
                if command == "diagnostic": return {}
                raise AssertionError(command)
            def close(self): calls.append("close")

        def fresh(*_args):
            value = copy.deepcopy(host)
            value["container"]["State"]["Running"] = operator.states["old"]
            value["report"]["database"]["ledger"] = [state["migrations"]]
            return value

        def diagnostic(*_args, **_kwargs):
            calls.append("writers")
            if writers: raise policy.Stopped("WRITERS_ACTIVE")

        fake_policy = SimpleNamespace(require=policy.require, Stopped=policy.Stopped, verify_ledger=lambda actual, expected: self.assertEqual(actual, expected), expected_ledger=lambda *_a: [175])
        api = SimpleNamespace(legacy=fake_policy, writer_diagnostic=diagnostic, stopped_host=fresh)
        github = SimpleNamespace(verify=lambda _: calls.append("ci"))
        registry = SimpleNamespace(identity=lambda *_a: "candidate")
        def confirm(_message):
            answer = next(queue)
            calls.append("approve" if answer == "y" else "decline")
            return answer
        def offline(*_args):
            calls.append("offline-rehearsal")
            if fail_at == "offline-rehearsal": raise policy.Stopped("OWNED_TEST_FAULT")
        with patch.object(guide, "new_operation", return_value=(operator.output, record)), patch.object(guide, "phase", side_effect=lambda _d, name, **detail: phases.append((name, detail))), patch.object(guide, "phases", return_value=[]), patch.object(guide, "classify", return_value=plan), patch.object(guide, "worker_area", return_value=(operator.output / ("attempt-" + operator.run_id), operator.output / "worker")), patch.object(guide, "SourceObserver", Observer), patch.object(guide, "offline_rehearsal", side_effect=offline):
            try:
                result = guide.run_guided({}, operator, engine, None, github, registry, api, confirm, lambda _: None, host, "candidate", "digest", "owned-source-hash", plan)
            except (policy.Stopped, engine.Refused) as error:
                result = error
        return result, operator, state, calls, phases

    def test_actual_a5_cutover_uses_post_migration_compatibility_and_final_frozen_witness(self):
        result, operator, state, calls, phases = self.execute()
        self.assertTrue(result["passed"])
        self.assertEqual(state["migrations"], 175)
        self.assertLess(calls.index("offline-rehearsal"), calls.index("apply"))
        self.assertEqual(calls[:calls.index("apply")].count("approve"), 2)
        self.assertIn("frozen-check", calls)
        self.assertTrue(operator.states[operator.new])
        self.assertFalse(operator.states["old"])
        self.assertEqual(phases[-1][0], "complete")

    def test_failed_new_application_never_restarts_now_incompatible_old(self):
        result, operator, state, calls, _ = self.execute(healthy=False)
        self.assertIsInstance(result, engine.Refused)
        self.assertIn("UNSAFE_ROLLBACK", str(result))
        self.assertEqual(state["migrations"], 175)
        self.assertFalse(any(operator.states.values()))
        self.assertNotIn(("start", "old"), operator.events)
        self.assertEqual(calls.count("frozen-check"), 2)

    def test_each_owner_decline_prevents_live_sql_and_retains_correct_writer_state(self):
        for answers, running in [(("n",), True), (("y", "n"), False)]:
            result, operator, state, calls, _ = self.execute(answers=answers)
            self.assertTrue(result["cancelled"])
            self.assertEqual(operator.states["old"], running)
            self.assertEqual(state["migrations"], 173)
            self.assertNotIn("apply", calls)
            self.assertFalse(any(event[0] == "create" for event in operator.events))

    def test_foreign_client_refuses_before_any_stop_or_live_approval(self):
        result, operator, state, calls, _ = self.execute(answers=(), writers=True)
        self.assertIsInstance(result, policy.Stopped)
        self.assertTrue(operator.states["old"])
        self.assertEqual(state["migrations"], 173)
        self.assertNotIn("apply", calls)
        self.assertFalse(any(event[0] in ("stop", "update", "start") for event in operator.events))

    def test_original_target_identity_never_infers_permission_from_a_new_ledger(self):
        host = {"report": {key: key for key in ("container", "image", "network", "port", "listen", "envSha256", "envFile", "mounts", "roots", "auth", "daemonId")}}
        host["report"]["database"] = {key: key for key in ("host", "name", "role", "port", "version")}
        record = {"originalHost": copy.deepcopy(host["report"])}
        host["report"]["database"]["ledger"] = [175]
        guide.same_host(record, host, policy)
        for key in ("container", "envSha256", "mounts", "roots", "auth", "daemonId"):
            changed = copy.deepcopy(host)
            changed["report"][key] = "different"
            with self.subTest(key=key), self.assertRaises(policy.Stopped): guide.same_host(record, changed, policy)

    def test_backup_rehearsal_and_live_request_failures_never_continue_or_start_old(self):
        for stage in ("freeze", "offline-rehearsal", "apply"):
            result, operator, state, calls, _ = self.execute(fail_at=stage)
            self.assertIsInstance(result, policy.Stopped)
            self.assertEqual(state["migrations"], 173)
            self.assertFalse(operator.states["old"])
            self.assertFalse(any(event[0] in ("create", "start") for event in operator.events))
            self.assertEqual(calls[-1], "close")

    def test_insufficient_resources_keep_the_original_running_before_maintenance(self):
        result, operator, state, calls, _ = self.execute(answers=("y",), memory_gib=3)
        self.assertIsInstance(result, engine.Refused)
        self.assertTrue(operator.states["old"])
        self.assertEqual(state["migrations"], 173)
        self.assertFalse(any(event[0] in ("stop", "start", "update", "create") for event in operator.events))
        self.assertNotIn("apply", calls)

    def test_changed_ci_after_schema_commit_prevents_activation_and_incompatible_restart(self):
        result, operator, state, calls, _ = self.execute(fail_at="activation-ci")
        self.assertIsInstance(result, policy.Stopped)
        self.assertEqual(state["migrations"], 175)
        self.assertFalse(operator.states["old"])
        self.assertFalse(any(event[0] in ("create", "start") for event in operator.events))
        self.assertEqual(calls[-1], "close")


if __name__ == "__main__":
    unittest.main()
