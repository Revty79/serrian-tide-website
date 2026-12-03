# Historical 0172 checksum compatibility correction

The owner reported a complete Production ledger of 173 entries with correct timestamps and one rejected checksum. This correction changes no migration SQL, database row or ledger value. Production access and deployment remain owner actions. The final qualification report supplies the exact signed hotfix commit and installation block; this document alone does not assert a published release or verified Production state.

## Exact reviewed representation

Migration `0172_world_continuity_unit_updates` has published LF SHA-256 `56b78b1389735f0fb07633b6d048266537898a6a2421e17103ae15bc37c2043c`. The existing Windows file has exactly the same 2,632 normalized bytes, with 25 LF newlines and the final newline CRLF (2,633 raw bytes), SHA-256 `704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0`. Both hashes were independently reproduced from local raw bytes and the accepted Major Pass 1 Git blob.

The Python updater/bootstrap and TypeScript database/recovery/application checks accept this one additional hash only when both the exact migration tag and published canonical LF hash match. Arbitrary mixed line endings, unknown checksums, changed SQL, changed timestamps, missing entries and reordered or newer histories remain rejected. No checksum submitted by the server can add an exception. Reproducing another representation is not automatic review authority.

The read-only 0172 diagnostic additionally checks all six columns and defaults, all eleven PG18 constraints (including six NOT NULL records), exact primary/foreign keys and actions, the validated index, exact normalized trigger-function body, function properties and enabled INSERT/UPDATE/DELETE trigger. It rejects a correct ledger paired with missing or altered schema. Normal startup and deployment retain their other original checks.

## Owner installation and use

Use the final report's **full qualified hotfix commit** as `RELEASE`. The one-time installer block extracts four public operator files from that exact main commit, verifies its required completed CI and signed-image publication, verifies the existing managed package byte for byte, preserves the former root launcher/package and atomically installs the new launcher. It supports both the original managed v1 and the existing prebuilt v2 installation. It preserves configuration, credentials, database and storage paths, permissions and the running website. An unrelated, modified or active updater refuses replacement. Repeating the same installation is a no-op.

After installation run `serrian-update --status`. This verifies the selected signed release, the actual running website's protected database target, the complete actual ledger and 0172 schema using a new bounded read-only probe. It does not pull an image, stop/start a service, migrate, restore or change a ledger. A successful report contains `ledgerCompatible: true`, `functionBodyExact: true` and `triggerEnabled: true`. This owner-run diagnostic supplies fresh Production evidence; local disposable success does not establish Production state.

Then run `serrian-update`. The normal signed-image, source identity, resource, configuration, frozen-state, health, confirmation and data-aware rollback safeguards still apply. The hotfix includes the accepted Major Pass 1 implementation, with no unfinished Major Pass 2 renderer or map work. A failed status or update retains actionable private diagnostics. Do not rerun 0172 or edit its ledger checksum. The broader guided migration assignment remains separate work in progress.

The status also reports whether the **previous application's** ledger matches the actual database. If a manual migration already made the previous image incompatible, the confirmation explains that a failed activation will leave writers stopped for reviewed recovery. Automatic rollback still requires unchanged database/files and now also refuses to restart an incompatible previous image. No image rollback reverses a schema migration; no production restoration is automatic.

## Future migration line endings

`.gitattributes` requires LF for every four-digit migration from 0173 through 9999 without changing attributes or contents of historical migrations. Mandatory operator tests check the boundary paths and reject a new journaled migration containing CR bytes or lacking a final LF. Historical SQL remains byte-identical to the accepted release. Mixed-ending aliases for other migrations require separate explicit evidence and review; this correction creates none.

## Verification

Targeted tests reproduce both hashes, refuse modified SQL/wrong tags/unknown aliases and verify deterministic future checkout attributes. Actual owned PG18 tests apply the mixed SQL through Drizzle, preserve existing user data and the actual resulting ledger, and exercise five altered-schema refusals. Hosted recovery additionally starts the exact built production application against that real mixed ledger and verifies Next.js health. Hosted prebuilt acceptance upgrades actual Major Pass 1 v2 tooling to this version, repeats installation and exercises the literal read-only status mode plus the original signed activation/fault/health tests. Final exact-main release qualification is required before the report labels this correction deployable.
