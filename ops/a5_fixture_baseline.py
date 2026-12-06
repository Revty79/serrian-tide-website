"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 190-entry schema and owned fixture must match the candidate exactly.
BASELINE = "d94e0a3745c2f5ba662fed05f3347a36c2cd4498"
