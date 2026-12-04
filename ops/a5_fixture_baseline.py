"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 186-entry schema and owned fixture must match the candidate exactly.
BASELINE = "d0fe79afd875202344b29f667b98a6fee2f546e5"
