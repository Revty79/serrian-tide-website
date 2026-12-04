"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 182-entry schema and owned fixture must match the candidate exactly.
BASELINE = "6ac57416ea1df2fde414bdbca95a32bcb6966141"
