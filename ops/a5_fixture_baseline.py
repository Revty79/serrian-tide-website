"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 185-entry schema and owned fixture must match the candidate exactly.
BASELINE = "b3bd7f680e14308ea85bf608bf9228c0ba19041e"
