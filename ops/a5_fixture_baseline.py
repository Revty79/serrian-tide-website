"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 187-entry schema and owned fixture must match the candidate exactly.
BASELINE = "2f7dcf3cfd8d00a2237131fc0c10d51389e2da85"
