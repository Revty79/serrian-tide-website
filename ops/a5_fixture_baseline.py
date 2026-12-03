"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 178-entry schema and owned fixture must match the candidate exactly.
BASELINE = "018a45a005182cfc0285c709358e5aa0f174109d"
