"""One genuine same-schema source for the owned A5 integration fixtures.

This is test input only, never a production release selection or CI override.
The updater, trusted-origin, and prebuilt tests share the image built from it.
"""

# Source-built test baseline, not a qualified Production release selection.
# Its 195-entry schema and owned fixture must match the candidate exactly.
BASELINE = "3fd957753e4c7e3564c1fd60390ca91944aeae11"
