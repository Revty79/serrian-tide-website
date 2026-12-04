"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 184-entry schema and owned fixture must match the candidate exactly.
BASELINE = "d260e2a298e4520b1a551d8c70fa90b6f7c4b9d3"
