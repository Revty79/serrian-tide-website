"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 177-entry schema and owned fixture must match the candidate exactly.
BASELINE = "fb2a94e97d2474369eba4c5a5bcbb9e3187c2e79"
