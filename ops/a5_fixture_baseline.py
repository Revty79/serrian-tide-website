"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 188-entry schema and owned fixture must match the candidate exactly.
BASELINE = "ce92c6176163c339b6f1a408c0717a3586050a0f"
