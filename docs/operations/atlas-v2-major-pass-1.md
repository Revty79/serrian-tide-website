# Atlas V2 Major Implementation Pass 1

The owner authorized stages A0–A2: ownership, usage entitlements, independent Campaign World continuities and selective source updates. Source reference: `0c2d9cd5f15ff11711ae3ee2269984ce492ef998`; starting synchronized main: `732dcdaff46c4fca4f0aae2b10a686401cfb4b54`. Preserve the intervening card/selection corrections.

Read [the architecture and permission model](../architecture/atlas-v2.md), [content coverage register](../architecture/atlas-v2-content-coverage.json), [permanent workflow](development-workflow.md), [theme/card standard](../architecture/theme-development.md) and [prior retirement report](atlas-convergence-restoration.md).

## Pass checkpoints

| Pass | Classification at this checkpoint | Scope / evidence |
| --- | --- | --- |
| 1A | PASS: architecture reconciliation | `aedc8c6a` committed/pushed main. Existing context/home/audit, System Canon, 33 Lore families, chronology/history/geography/commerce, rights and gameplay identities reconciled. Exact 218-table/2,111-field/469-FK coverage and links verified. No schema or content mutation. |
| 1B | PASS: targeted entitlement foundation | `f5d113c3` committed/pushed main. Existing Canon/collaboration retained. Owner usage controls, revisioned grants, append-only history, session/role checks, bounded dependency decisions and readiness guard. 11 unit tests and 11 disposable database groups pass; full types and changed-file lint pass. Additive migration 0168 is not applied to shared DEV/Production. |
| 1C | PASS: reviewed independent initialization | Heavens new/existing Campaigns consume immutable authorized source baselines into separate Worlds. Eight disposable database groups and the actual browser Builder/settings journey pass; full types, changed-file lint and 14 focused unit cases pass. Additive migration 0169 remains unapplied to shared DEV/Production. Full family/bridge/update qualification remains 1D–1F. |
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

## Pass 1B verification and limits

New authority/schema: `src/db/world-usage-schema.ts`, `world-usage.ts`, `world-usage-service.ts`, `world-usage-dependencies.ts` and the usage API. UI: `world-usage-panel.tsx` mounted in the existing access dialog; the established retained-request hook gains a label while preserving existing Canon behavior. Migration/snapshot 0168 introduces only the two new tables and an append-only audit trigger. Existing 0167 table definitions and old ledger rows compare exactly after the populated upgrade. All previous migration files remain byte-identical.

`world-usage.test.ts` passes 11 policy cases. `scripts/atlas-v2-usage-disposable.test.ts` passes 11 groups covering own/private/Canon usage, real accepted editor invitations without usage escalation, owner-only grant management, direct forged identities and legacy association requests, grant retry/hash/stale/concurrent revision handling, revoke/restore, protected/release scope, retained Campaign catalog authority, private/independently reviewed artwork, current roles/sessions, rollback and append-only source/usage histories. The random loopback database is stopped and its port verified closed; no owner service/data is touched. Private raw receipts remain ignored.

Preserved fixture refusals: the first cleanup observer compared different Windows slash conventions; its exact owned data/port were independently checked before shutdown. A synthetic session initially used local timestamp instead of the authentication service's UTC convention, a synthetic Canon Race omitted mandatory designation attribution, and a fixture attempted to modify immutable source evidence. The corrected fixtures supply proper session/Canon records and a separately reviewed asset version; no product permission, history or source-rights constraint was relaxed. Type/lint checks pass. Final browser/integration/performance and exact release gates remain 1F work; this intermediate checkpoint is not final deployability.

## Pass 1C verification and limits

Migration 0169 adds seven tables: immutable content-addressed source bodies, release headers/records, a continuity extension keyed by the existing context, local/source lineage, immutable previews and exact operation receipts. It extends the existing context/home/selection guards rather than replacing their identities or audit. New contexts require complete independent initialization at transaction commit. Existing contexts require an explicit previewed adoption; their IDs and history remain intact. Historical migrations remain unchanged. Snapshot payloads and complete releases are bounded by 32 MiB; a release additionally permits at most 20,000 records. No partial initialization is exposed.

The existing Heavens Builder and Campaign settings use the same actor-bound preview and transactional initializer. Mapless creation remains valid. Source selection applies immediately; initialization remains an explicit reviewed mutation. All four classifications create separate Worlds. Alternate source history is projected through the existing partial-era rules, including an unknown ending and matching dating metadata. Original timeline metadata and original author attribution remain in immutable source records; the Campaign actor authors the local materialization. World and Campaign ownership, leases, fresh sessions/roles and independently checked dependencies remain authoritative. Local acquisition survives later usage revocation and source withdrawal. Acquired content cannot be republished as an implicitly authorized original or designated Canon through these controls.

`atlas-v2-continuity-disposable.test.ts` passes eight groups: populated upgrade; primary initialization and exact retry; alternate/partial-era projection and multiple contexts; two-Campaign isolation; private association visibility and home-safe detach/restore after revocation; mapless creation and direct-link bypass refusal; explicit legacy adoption and current role loss; and append-only SQL guards. The owned real-browser journey creates exactly one Campaign with the selected classification/year, opens its independent World from settings, withholds creator-private markers and rejects a stale account header. The runtime/database use random owned loopback ports and are stopped afterward. Full types, changed-file lint and the 14 focused entitlement/codec cases pass. Readiness guards keep existing Worlds functional before the new migrations are applied.

Retained refusals include the original same-owner context guard, omitted virtual History identity remapping, attempted source-author impersonation, synthetic auth username validation, an ambiguous label observer and a checkbox observer running before React acknowledged readiness. Corrected adapters preserve the original SQL authorship checks; corrected fixtures/observers preserve normal authentication and deadlines. A new source timeline carries its own primary metadata locally without modifying source timelines. Pass 1C does not claim exhaustive family authoring, runtime bridging, selective importing, shared DEV activation or final release eligibility; those remain the following passes.
