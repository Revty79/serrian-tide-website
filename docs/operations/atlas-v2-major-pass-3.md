# Atlas V2 Major Pass 3 implementation and qualification

Status: **in progress; not ready for deployment**. The owner authorized continuous 3A–3F implementation on 3 December 2026, including the mandatory workspace/input supplement. Major Pass 4, legacy Earth authoring and Production operations remain excluded.

The complete [assignment](../architecture/atlas-v2-major-pass-3-assignment.md) and [workspace supplement](../architecture/atlas-v2-workspace-supplement.md) are retained verbatim. The accepted starting commit is `82cd119ba063b12199c5691d42619d52bbc78671`. A fresh remote fetch confirmed local/remote main equality. GitHub independently reports success for normal CI 47155029062, recovery 47155029224, Ubuntu 47155029295 and publisher 47155029147, all attempt 1 at that exact commit. This establishes the accepted starting state, not qualification of later changes.

The owner identified the eight pre-existing dirty files as interrupted work and authorized incorporating suitable changes or removing unsuitable ones. Their original tracked diff and untracked window module were retained under ignored `artifacts/atlas-v2-major-pass-3/` before implementation. No owner service, database or private recovery point was changed.

## Ordered passes and open qualification register

| Pass | Implementation and required proof | State |
| --- | --- | --- |
| 3A | Input lifecycle; full-screen/fallback workspace; family limits; bounded window retrieval/cache; repeated terrain; immutable incremental storage; bounded operations; populated target-size browser measurements | Implemented locally; combined hosted qualification pending |
| 3B | World/continent creation, calibration/wrap, geographic terrain construction and existing-record identities | Pending |
| 3C | Regional footprints, editable connected waterways/transport, borders and zoom-aware labels | Pending |
| 3D | Settlement workflows, stable structures, snapping/alignment/previews/overlap/property controls, World location/shop/town links and future interior references | Pending |
| 3E | Cycle-safe connected maps/breadcrumb return anchors, independent Campaign copies/selective imports, pinned construction kits and editable templates | Pending |
| 3F | Native geographic/fantasy/modern/science-fiction journeys; two-Campaign isolation; artwork/security/recovery/regressions; guided upgrades; exact-source hosted/signed-image/installed-command/OCI/updater qualification | Pending |

The unchanged 100-ms sparse-pan p95 and 512-MiB sampled browser-heap gates remain mandatory. Empty logical maps do not qualify capacity. Browser, server, transfer/save/storage/overview/history/recovery measurements must identify actual workloads and their limits. Native screenshots and owner/artistic/physical-device acceptance are separate.

Migration-bearing changes require new immutable SQL, exact canonical and repaired-DEV prefix rehearsals, paired restore, failure/interruption/writer/cutover tests and actual signed installed-command acceptance. Shared DEV transitions require their own current recovery and authorization; the previous correction grant is consumed. Production deployment remains an owner action through `serrian-update` after independent review.

## Pass 3A implementation and local receipts

The same browser-only Phaser editor now implements the family limits below, repeated background terrain, exact manifest/window retrieval, a bounded serialized LRU, incremental overview patches and modified-body saves. The expanded workspace has native, popover and no-top-layer fallbacks, local gesture/scroll/keyboard control and independently scrolling collapsible panels. A map switch initializes that map; workspace transitions retain the same canvas, map, tool, selected artwork/layer, camera, selection and undo state. See [scalability architecture](../architecture/atlas-v2-map-scalability.md) for exact operation/storage bounds.

New immutable migration `0176_large_map_windows` appends ledger entry 177. It replaces the dimension guard with family-aware limits and adds a checksum-associated immutable overview/ordinary-visual index, including deterministic backfill of old chunks. It changes no existing map, history, CAS body, account, session, private file or historical migration/ledger row. Its reviewed SHA-256 is `1e796ac3e4b3fe20b03893aa52dc56fbb28ed986826e93ac5a9c2cec6aee1130`. The permanent advisory lock remains `(19372026, 175)`. The guided plan and exact bootstrap/current-ledger tests recognize the new source. Source publication does not update an installed command or authorize a live transition.

### Native DEV capacity measurements

Each case uses the native website to create the map, repeat ocean artwork over its full logical extent, paint three separated terrain regions, zoom into a local area, author a connected path and object, save/reopen, pan with actual keyboard input for 120 animation frames, retain a new one-cell edit in IndexedDB, and save it with one changed body. These are sparse capacity fixtures, not completed geographic or artistic examples. Core building/underground capacity testing does not implement the excluded Major Pass 4 construction systems. Interior 1024 capacity is also verified through the actual PostgreSQL service.

| Family | Cells | Pan p95 ms | Sampled JS MiB | Reopen ms | Manifest JSON bytes | Navigation JSON bytes | One-cell save bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| building | 1024 x 1024 | 18.1 | 88.9 | 1983 | 2975 | 2454 | 1963 |
| underground | 4096 x 4096 | 18.1 | 84.7 | 2060 | 6542 | 6227 | 3812 |
| settlement | 8192 x 8192 | 18.1 | 90.0 | 2075 | 10526 | 6599 | 7846 |
| regional | 8192 x 8192 | 18.1 | 92.6 | 2014 | 10522 | 6599 | 7842 |
| continental | 16384 x 16384 | 18.1 | 102.7 | 2011 | 22532 | 3061 | 19853 |
| world | 32768 x 16384 | 18.1 | 147.0 | 1801 | 55212 | 2671 | 51913 |

All six cases retain the unchanged 100-ms p95 and 512-MiB sampled-heap gates. Reopening the overview transfers zero body windows. JSON byte counts are decoded payloads, not compressed wire totals or artwork-transfer measurements. The one-cell request includes the complete bounded revision manifest and one new CAS body. Initial opening/overview edit timings are UI-to-render acknowledgements, not isolated renderer CPU times. Sampled heap is not browser/GPU peak memory. DEV listener RSS includes the Next.js development compiler and is not production memory qualification.

| Family | First create/render ms | Three overview edits/render ms | Stored map bytes | Four revision snapshots bytes | Unique referenced bodies stored bytes | Device retain ms / bytes | DEV listener RSS MiB |
| --- | ---: | --- | ---: | ---: | ---: | --- | ---: |
| building | 1188 | 353, 175, 269 | 1804 | 5423 | 2491 | 476 / 3318 | 641.4 |
| underground | 617 | 369, 233, 192 | 2211 | 8129 | 9255 | 464 / 6743 | 691.8 |
| settlement | 581 | 391, 255, 192 | 2501 | 9071 | 10339 | 497 / 14763 | 660.6 |
| regional | 583 | 462, 284, 174 | 2504 | 9057 | 10339 | 411 / 14759 | 691.6 |
| continental | 565 | 471, 250, 290 | 3202 | 11176 | 7609 | 475 / 38772 | 745.4 |
| world | 600 | 690, 444, 460 | 5062 | 16562 | 9022 | 498 / 103503 | 762.4 |

Stored-body bytes count each referenced CAS identity once within that map; sharing across maps means they are not an exclusive per-map allocation. Relation-level totals and exact samples are retained in the private JSON receipt. Each device packet is independently read from IndexedDB and its complete document compared to the subsequent database save. The packet retains original base revision 3; the new save becomes revision 4. Partial device exports require their original immutable server base for untouched content and are not independent server backups.

### Verification and retained failures

- 23 focused geometry/editing/cache/migration-policy contracts pass, including all family bounds, atomic large-operation refusal/cancellation, distant coordinates, erased background holes, concurrent cache loads, byte-bound eviction, dirty pins, scope reset and unknown unloaded-reference refusal and exact no-op chunk identity after a background change. Full TypeScript and focused lint pass.
- The actual PostgreSQL service passes all family targets, ordinary manifest/window projection, exact visual hashes, one-body changes, immutable summaries, old/new history, duplicate and explicitly pinned older-base recovery copy. A separate 35,748,336-byte fixture retains the full-hydration refusal and proves bounded reads beyond it. Ordinary source projection also drops private-only annotation locations while retaining real visible background holes.
- Native workspace tests pass repeated native transitions, both fallback paths, same canvas identity, pointer exits/release/focus loss, all four edge strokes, middle-button prevention, wheel zoom, Space-pan, sidebar scroll, text-field isolation, resize, Escape, normal save/reopen, a phone viewport, restored scrolling and zero canvases on leaving Atlas. Native IndexedDB scope/corruption/partial-base/tab/acknowledgement/capacity contracts and renderer loading/failure/StrictMode/touch/cleanup checks pass.
- Existing native advanced editor regression passes layers, selection/copy/paste, undo/redo, anchored crop review, checkpoints/history preview and a committed-but-lost save recovered after reload without an extra revision. Existing source/two-Campaign and authorization/CSRF/retired-route checks pass; the new connected large hierarchy remains 3E/3F work.
- Owned canonical and exact historical-draft repaired prefixes upgrade to 177 while preserving earlier rows/data. The paired PostgreSQL/private-file restoration and transactional rehearsal pass writer refusal, bad approval refusal, rollback of final-migration failure, exact source/rehearsal equality and committed-response retry. The fixtures use synthetic image binding only; actual signed installed-command proof remains mandatory. Nine guided operator plan tests and nine bootstrap unit tests pass; one Linux-only bootstrap test is skipped on this Windows host and remains required in Ubuntu.

Earlier receipts remain under ignored `artifacts/atlas-v2-major-pass-3/`: the initial wrong Overview-tab locator, React ref lint failures, pre-family-cap assertions, a map-switch camera defect, duplicate status announcements caught by the unchanged native regression, and an asynchronous IndexedDB measurement observer that returned before data existed. Corrections preserve the original thresholds/assertions and add an actual retained-document equality check. None of those earlier receipts is relabeled as a passing run.

Native screenshots include `workspace-native-fullscreen.png`, `workspace-fallback.png`, `workspace-phone-viewport.png` and `large-<family>-overview.png`. The complete local receipts are `3a-native-camera-status-final.log`, `large-browser-results.json`, `3a-source-projection-final.log`, `3a-native-advanced-status-repeat.log`, `workspace-extended-fallback.log`, `3a-device-drafts-final.log`, `3a-renderer-lifecycle-current.log`, `3a-guided-paired-transaction.log` and `canonical-repaired-prefix-upgrade.log`. Private images, snapshots, fixture data and large diagnostics are not public delivery.

The mandatory Ubuntu artwork/guided job now also runs actual-image workspace and large-map browser cases plus bounded database and IndexedDB contracts. Fresh exact-source hosted jobs, actual production server memory, signed publication, installed guided command, independent OCI/updater eligibility and the full 3B-3F product/genre/isolation demonstration remain pending. No shared DEV/Production transition occurred. Major Pass 3 remains incomplete.

## 3A hosted refusal and metadata correction

Implementation commit `fe7889534421b8e54fc1271ff19cb067ede11cfe` was pushed directly to main. Its first exact hosted attempt refused: [normal CI 47193999665](https://github.com/Revty79/serrian-tide-website/actions/runs/47193999665) failed two lifecycle test modules because `0176_snapshot.json` was missing; [recovery 47193999345](https://github.com/Revty79/serrian-tide-website/actions/runs/47193999345) stopped at a stale 176-versus-177 assertion after its preceding real paired-backup/restoration checks passed; [Ubuntu 47193999438](https://github.com/Revty79/serrian-tide-website/actions/runs/47193999438) stopped at the old TypeScript bootstrap release expectation before its website build, and its dependent artwork/guided job was skipped. [Publisher 47193999298](https://github.com/Revty79/serrian-tide-website/actions/runs/47193999298) correctly refused. That source was never qualified.

The correction adds the Drizzle overview model and a generated current ORM snapshot, retaining every prior table descriptor exactly and adding only the new overview table/FK/checks. It also explicitly recognizes the reviewed 177-entry release in both remaining bootstrap paths and updates the existing recovery/restore/rights fixtures to that exact ledger. Historical snapshots, migration SQL/checksums and ledger rows are unchanged. The 26 affected bootstrap and lifecycle contracts pass locally. All four workflows must rerun on the correction; an earlier backup or source-test pass does not satisfy those pending jobs.

Follow-up `fb2a94e97d2474369eba4c5a5bcbb9e3187c2e79` passed [normal validation](https://github.com/Revty79/serrian-tide-website/actions/runs/47197607665). [Recovery](https://github.com/Revty79/serrian-tide-website/actions/runs/47197607706) then caught the old 24-table upgrade delta; the additive overview makes the exact delta 25. [Ubuntu](https://github.com/Revty79/serrian-tide-website/actions/runs/47197607647) built the website successfully, then correctly refused its obsolete 176-entry same-schema fixture baseline. [Publication](https://github.com/Revty79/serrian-tide-website/actions/runs/47197607561) refused and the dependent artwork/guided job remained skipped. The next correction retains exact per-table before/after equality and baseline blob equality, selecting the real source-built 177-entry predecessor only as owned test input, never as Production release eligibility. The existing signed historical 173-to-current guided upgrade proof remains mandatory.

The corrected owned populated upgrade and independent PG18 dump/restore pass locally: all 409 old tables retain exact bytes, all original 168 ledger rows remain exact, and the new 25 tables yield 434 total. Private roots compare exactly and the restored database upgrades to ledger 177. No owner environment was accessed.
