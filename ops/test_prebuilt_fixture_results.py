import unittest
from prebuilt_fixture_results import completed_deployment


class ReceiptSelectionTests(unittest.TestCase):
    def test_status_cancel_and_noop_receipts_cannot_replace_the_actual_deployment(self):
        commit = "a" * 40
        deployment = {"mode": "verified-prebuilt", "commit": commit, "passed": True,
                      "localBuild": False, "timings": {"imageAlreadyCached": False, "downloadSeconds": 2}}
        others = [{"passed": True, "readOnly": True, "selectedRelease": commit},
                  {**deployment, "cancelled": True}, {**deployment, "unchanged": True},
                  {**deployment, "commit": "b" * 40}, {**deployment, "passed": False}]
        self.assertIs(completed_deployment([*others, deployment], commit), deployment)
        self.assertIs(completed_deployment([deployment, *reversed(others)], commit), deployment)
        for receipts in (others, [deployment, dict(deployment)], [{**deployment, "timings": None}],
                         [{**deployment, "localBuild": True}]):
            with self.assertRaises(AssertionError):
                completed_deployment(receipts, commit)


if __name__ == "__main__":
    unittest.main()
