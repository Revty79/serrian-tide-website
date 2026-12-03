"""Receipt selection for owned integration tests; never an updater runtime gate."""


def completed_deployment(results, commit):
    matches = [row for row in results if row.get("mode") == "verified-prebuilt"
               and row.get("commit") == commit and row.get("passed") is True
               and not row.get("readOnly") and not row.get("unchanged") and not row.get("cancelled")]
    if len(matches) != 1:
        raise AssertionError("Exactly one actual deployment receipt is required")
    result = matches[0]
    if not isinstance(result.get("timings"), dict) or result.get("localBuild") is not False:
        raise AssertionError("Actual prebuilt deployment timing and image evidence is missing")
    return result
