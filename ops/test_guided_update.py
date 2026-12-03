"""Guided pre-stop policy. No daemon, live URL, SQL execution or owner paths."""
import copy
import hashlib
import io
import json
from pathlib import Path
import subprocess
import unittest
from types import SimpleNamespace
from unittest.mock import patch
import guided_update as guided
import serrian_update as policy
import serrian_prebuilt_update as frontend


class Sources:
    def __init__(self):
        self.files = {}
        for name in ("drizzle/meta/_journal.json", "ops/guided-database-plan.json"):
            self.files[name] = Path(name).read_bytes()
        self.journal = json.loads(self.files["drizzle/meta/_journal.json"])["entries"]
        for entry in self.journal:
            name = "drizzle/" + entry["tag"] + ".sql"
            self.files[name] = Path(name).read_bytes()
        self.ledger = [{"hash": hashlib.sha256(self.files["drizzle/" + item["tag"] + ".sql"]).hexdigest(), "created_at": str(item["when"])} for item in self.journal]

    def blob(self, _commit, name):
        return self.files[name]


class GuidedPolicyTests(unittest.TestCase):
    def test_api_budget_observation_is_read_only_and_missing_headers_do_not_cache_approval(self):
        client=policy.GitHub()
        response=io.BytesIO(b'{"workflow_runs":[]}');response.headers={"X-RateLimit-Remaining":"37"}
        client.opener=SimpleNamespace(open=lambda *_a,**_k:response)
        self.assertEqual(client.get('actions/workflows/validate.yml/runs?per_page=1'),{"workflow_runs":[]})
        self.assertEqual(client.rate_remaining,37)
        response=io.BytesIO(b'{"fresh":true}');response.headers=None
        client.opener=SimpleNamespace(open=lambda *_a,**_k:response)
        self.assertEqual(client.get('actions/workflows/validate.yml/runs?per_page=1'),{"fresh":True})
        self.assertEqual(client.rate_remaining,37)

    def test_critical_phase_rechecks_latest_signature_digest_and_remaining_verification_budget(self):
        commit="a"*40;digest="sha256:"+"b"*64;image="sha256:"+"c"*64
        latest={"workflow":frontend.release.WORKFLOW,"run":100,"attempt":2,"commit":commit}
        github=SimpleNamespace(verify=lambda _:[latest],rate_remaining=5000)
        calls=[]
        registry=SimpleNamespace(resolve=lambda _:digest,verify=lambda *args:calls.append(args)or{"source":commit},identity=lambda *_:image)
        class Base:
            def __init__(self):self.commit,self.registry_digest=commit,digest;self.receipts=[]
            def save(self,*args):self.receipts.append(args)
        kind=frontend.adapter(Base,None,None,github,registry,None,None,{},{"workflow":frontend.release.WORKFLOW,"run":100,"attempt":1})
        operator=kind();operator.recheck_guided_release(image,remaining_phases=2)
        self.assertEqual(calls[-1],(commit,digest,latest))
        github.rate_remaining=21
        with self.assertRaisesRegex(frontend.Stopped,"CI_VERIFICATION_BUDGET"):operator.recheck_guided_release(image,remaining_phases=2)
        github.rate_remaining=5000;registry.resolve=lambda _:"sha256:"+"d"*64
        count=len(calls)
        with self.assertRaisesRegex(frontend.Stopped,"GUIDED_RELEASE_CHANGED"):operator.recheck_guided_release(image)
        self.assertEqual(len(calls),count)
        registry.resolve=lambda _:digest
        def unavailable(*_):raise frontend.Stopped("IMAGE_ATTESTATION_IDENTITY")
        registry.verify=unavailable
        with self.assertRaisesRegex(frontend.Stopped,"IMAGE_ATTESTATION_IDENTITY"):operator.recheck_guided_release(image)

    def test_status_records_recovery_progress_without_reading_paired_private_data(self):
        events=[{"phase":"planned"},{"phase":"paired-point-ready","binding":{"snapshotId":"owned-point"}},{"phase":"live-committed"}]
        with patch.object(guided,"phases",return_value=events):
            value=guided.operation_status(Path('.'),policy)
        self.assertEqual(value,{"lastRecordedPhase":"live-committed","pairedPointAndRehearsalRecorded":True,"snapshotId":"owned-point","liveCommitReceipts":1,"activationComplete":False})

    def test_orphan_reservation_requires_exact_image_empty_command_and_no_private_configuration(self):
        record={"initialAttempt":"c"*32,"oldImage":"sha256:"+"a"*64,"image":"sha256:"+"b"*64}
        original={"Id":"d"*64,"Image":record["oldImage"],"State":{"Running":False,"Status":"created"},"Config":{"Env":["PATH=public"],"Cmd":None,"Entrypoint":["/bin/false"],"Labels":{"org.serriantide.deployment-run":record["initialAttempt"]}},"HostConfig":{"NetworkMode":"none","ReadonlyRootfs":True},"Mounts":[]}
        removed=[]
        current=copy.deepcopy(original)
        def docker(*args,**_kwargs):
            if args[0]=="ps":return SimpleNamespace(stdout=b"")
            if args[0]=="inspect":return SimpleNamespace(returncode=0,stdout=json.dumps([current]).encode())
            if args[0]=="rm":removed.append(args[1]);return SimpleNamespace(returncode=0)
            raise AssertionError(args)
        operator=SimpleNamespace(docker=docker,inspect=lambda *_a,**_k:{"Config":{"Env":["PATH=public"],"Cmd":["node","ops/website-start.mjs"]}})
        with patch.object(guided,"phases",return_value=[]):
            guided.recover_owned_workers(Path('.'),record,operator,policy)
            self.assertEqual(removed,[original["Id"]])
            variants=[{"Image":"sha256:"+"f"*64},{"Mounts":[{"Source":"foreign"}]},{"Config":{**original["Config"],"Cmd":["sh"]}},{"Config":{**original["Config"],"Env":["DATABASE_URL=private-fixture"]}},{"State":{"Running":True,"Status":"running"}}]
            for variant in variants:
                removed.clear();current={**copy.deepcopy(original),**variant}
                with self.subTest(variant=variant),self.assertRaises(policy.Stopped):guided.recover_owned_workers(Path('.'),record,operator,policy)
                self.assertEqual(removed,[])

    def test_owned_source_lease_refuses_changed_container_image_label_or_command(self):
        observer = guided.SourceObserver.__new__(guided.SourceObserver)
        observer.require, observer.identity, observer.image = policy.require, "a" * 64, "sha256:" + "b" * 64
        observer.process = SimpleNamespace(poll=lambda: None)
        value = {"Id": observer.identity, "Image": observer.image, "State": {"Running": True}, "Config": {"Labels": {"org.serriantide.guided-run": "c" * 32}, "Cmd": ["node", "--conditions=react-server", "--import", "tsx", "ops/guided-source.ts", "--source-observer", "/guided"]}}
        observer.operator = SimpleNamespace(run_id="c" * 32, inspect=lambda _: value)
        self.assertEqual(observer.container_snapshot(), value)
        for key in ("Id", "Image", "State", "Config"):
            changed = copy.deepcopy(value)
            changed[key] = {"Running": False} if key == "State" else {"Labels": value["Config"]["Labels"], "Cmd": ["node", "other.js"]} if key == "Config" else "changed"
            observer.operator.inspect = lambda _, changed=changed: changed
            with self.subTest(key=key), self.assertRaisesRegex(policy.Stopped, "OBSERVER_IDENTITY"):
                observer.container_snapshot()

    def test_safe_writer_categories_never_return_query_or_arbitrary_application_labels(self):
        row = {"pid": 12, "role": "owned", "application": "other", "query": "private query fixture", "application_name": "private application fixture"}
        observed = guided.safe_writer_clients([row], policy.require)
        self.assertNotIn("private", json.dumps(observed))
        self.assertEqual(observed[0]["pid"], 12)
        for changed in ({**row, "application": "credential-bearing arbitrary label"}, {**row, "role": "bad\nlabel"}):
            with self.assertRaises(policy.Stopped): guided.safe_writer_clients([changed], policy.require)

    def test_exact_node_and_python_approval_plans_agree_on_actual_frozen_sql(self):
        sources = Sources()
        for length in (168, 173, 174, 175, 176, 177, 178, 179, 180):
            ledger = sources.ledger[:length]
            observed = guided.classify(sources, "a" * 40, ledger, policy)
            code = "import fs from 'node:fs';import {migrationPlan}from './ops/guided-migration-plan.ts';const input=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify(migrationPlan(input.journal,new Map(input.files.map(([k,v])=>[k,Buffer.from(v,'base64')])),input.ledger,input.reviewed)));"
            import base64
            payload = {"journal": sources.journal, "files": [[item["tag"], base64.b64encode(sources.files["drizzle/" + item["tag"] + ".sql"]).decode()] for item in sources.journal], "ledger": ledger, "reviewed": json.loads(sources.files["ops/guided-database-plan.json"])["migrations"]}
            result = subprocess.run(["node", "--import", "tsx", "--input-type=module", "-e", code], input=json.dumps(payload).encode(), capture_output=True, check=True)
            self.assertEqual(observed, json.loads(result.stdout))

    def test_ahead_divergent_missing_and_unreviewed_sql_refuse_before_maintenance(self):
        sources = Sources()
        cases = [sources.ledger + [sources.ledger[-1]], sources.ledger[:167], [*sources.ledger[:170], *sources.ledger[171:173]], [{**sources.ledger[0], "hash": "0" * 64}, *sources.ledger[1:173]]]
        for ledger in cases:
            with self.subTest(length=len(ledger)), self.assertRaises(policy.Stopped):
                guided.classify(sources, "a" * 40, ledger, policy)
        pending = "drizzle/" + sources.journal[173]["tag"] + ".sql"
        original = sources.files[pending]
        sources.files[pending] = original + b"select 1;\n"
        with self.assertRaisesRegex(policy.Stopped, "UNREVIEWED_MIGRATION"):
            guided.classify(sources, "a" * 40, sources.ledger[:173], policy)
        sources.files[pending] = original.replace(b"\n", b"\r\n")
        with self.assertRaisesRegex(policy.Stopped, "NONDETERMINISTIC"):
            guided.classify(sources, "a" * 40, sources.ledger[:173], policy)

    def test_only_reviewed_historical_alias_and_complete_monotonic_journal_are_accepted(self):
        sources = Sources()
        ledger = copy.deepcopy(sources.ledger[:173])
        ledger[172]["hash"] = "704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0"
        self.assertEqual(guided.classify(sources, "a" * 40, ledger, policy)["from"], 173)
        ledger[171]["hash"] = ledger[172]["hash"]
        with self.assertRaisesRegex(policy.Stopped, "DIVERGENT"):
            guided.classify(sources, "a" * 40, ledger, policy)
        journal = copy.deepcopy(sources.journal)
        journal[1]["when"] = journal[0]["when"]
        sources.files["drizzle/meta/_journal.json"] = json.dumps({"entries": journal}).encode()
        with self.assertRaisesRegex(policy.Stopped, "INVALID_JOURNAL"):
            guided.classify(sources, "a" * 40, sources.ledger[:173], policy)


if __name__ == "__main__":
    unittest.main()
