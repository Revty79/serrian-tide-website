"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 179-entry schema and owned fixture must match the candidate exactly.
BASELINE = "5403a4e4cd43e7dfa937e257e685e39467b975e2"
