# Atlas V2 Major Implementation Pass 1

The owner authorized stages A0–A2: ownership, usage entitlements, independent Campaign World continuities and selective source updates. Source reference: `0c2d9cd5f15ff11711ae3ee2269984ce492ef998`; starting synchronized main: `732dcdaff46c4fca4f0aae2b10a686401cfb4b54`. Preserve the intervening card/selection corrections.

Read [the architecture and permission model](../architecture/atlas-v2.md), [content coverage register](../architecture/atlas-v2-content-coverage.json), [permanent workflow](development-workflow.md), [theme/card standard](../architecture/theme-development.md) and [prior retirement report](atlas-convergence-restoration.md).

## Pass checkpoints

| Pass | Classification at this checkpoint | Scope / evidence |
| --- | --- | --- |
| 1A | PASS: architecture reconciliation | Existing context/home/audit, System Canon, 33 Lore families, chronology/history/geography/commerce, rights and gameplay identities reconciled; exhaustive prior field inventory cross-reference. Editorial/source/link/coverage validation. No schema or content mutation. |
| 1B | INCOMPLETE | Next: reuse World Canon; implement explicit World-use grants, dependency authority and targeted security/schema tests. |
| 1C | INCOMPLETE | Then: integrate reviewed independent continuity initialization with existing Heavens Campaign creation/management and retained multi-World/home associations. |
| 1D | INCOMPLETE | Then: materialized independent World scope, existing authoring interface, all safe non-Atlas families, lineage and existing-runtime bridge. |
| 1E | INCOMPLETE | Then: version discovery, individual import selection, conflict/retain/defer, dependency/retry/state protection. |
| 1F | INCOMPLETE | Then: complete coverage, creator/two-Campaign/Player/outsider/admin browser/database workflow, migration/recovery/performance/regressions and exact signed release. |

Each pass is committed directly to main and preserves prior passes. Intermediate validation is proportionate; all mandatory final release checks remain required. This checkpoint is not a final implementation/release claim. Commit IDs and actual later evidence will be recorded as work proceeds; no self-referential receipt commit is needed after final qualification.

## Design decisions / preserved constraints

Reuse `world_campaign_context` rather than a competing association system; use an extension keyed by that context for the independent World. Reuse existing administrator-only World Canon decisions, original World editors/leases/privacy, immutable History/Lore representations and existing gameplay services. Use stable explicit mappings, never names or replacement foreign keys. Preserve primary/alternate source timelines and classifications independently.

Snapshots must be reproducible and rights-filtered. Campaign edits must target local World records. New source versions/imports are deliberate, not automatic. Source removal or grant revocation must not erase acquired Campaign history. No secondary Character, inventory, commerce or simulation engine. Narrative NPC origins require an explicit existing mechanical source/binding; do not invent values. Reconcile the existing Campaign Shop's single-Town restriction with permanent multi-entrance World Shop identity without splitting live balances.

Current task changes do not authorize Phaser/editor installation, legacy Atlas/combat reactivation, Earth authoring, payment/marketplace work or Production deployment/restoration. Major Pass 2 requires independent review and separate owner authorization.

## DEV identity and preservation

Read-only verification on configured `serrian_tide_dev` found exactly one active **The Test World**, ID `dedb1358-b5f5-49f6-ab5f-443b01a204e9`, revision 1, and 168 applied migration rows through 0167. No write, migration, service restart, backup restore or deployment was performed by this check. Private raw receipts/test artifacts are ignored under `artifacts/atlas-v2/`; public documentation contains no credentials, recovery archive or private content.

The designated World is the development target. Destructive failure, security and migration tests use disposable fixtures. Any actual DEV transition must first verify exact target/ledger, preserve unrelated data and satisfy applicable paired database/private-storage recovery requirements. No existing migration is edited or reapplied merely to establish a new baseline.

## Final report still required

At 1F, replace pending checkpoints with actual pass results, commits/push confirmation, files, reused systems, migration impact, preservation, tests, decisions and limitations. Supply the exact 20-step owner navigation/acceptance checklist; database/older-backup readiness; representative performance/storage evidence; final main SHA and all required workflow/build/deployment/publication/signature/updater-selection evidence. Do not claim full inheritance for unverified or deferred families.
