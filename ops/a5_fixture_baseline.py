"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 180-entry schema and owned fixture must match the candidate exactly.
BASELINE = "20b56a347203b8c0de64746dac3dd980b2d60bf1"
