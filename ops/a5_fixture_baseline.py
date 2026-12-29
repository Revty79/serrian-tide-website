"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 196-entry schema and owned fixture must match the candidate exactly.
BASELINE = "e0d56d82ba0b70b09b67ba7fa5a91d03c92bf5fb"
