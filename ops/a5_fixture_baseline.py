"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 194-entry schema and owned fixture must match the candidate exactly.
BASELINE = "afea6eb7c20a7b5612c9878851f4717b41a46ddf"
