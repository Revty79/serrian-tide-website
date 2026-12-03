# DEV artwork migration diagnosis and forward repair

## Authorized correction

The owner subsequently confirmed running the earlier DEV migration and authorized its repair. Preserve the forensic findings below as the original read-only observation. New migration `0175_artwork_draft_forward_repair` retains the truthful 0174 draft ledger row and adds only the missing reservation column, corrected bound and five functions/eight guards. The exact recovered historical draft is retained under `ops/historical-migrations/0174_artwork_library.initial-dev.sql`; its fixed hash is recognized only against the exact committed canonical 0174. This is an explicit different-SQL history, never an equivalence or line-ending exception.

The owned PG18 regression passes both populated canonical 175-to-176 and exact draft 175-to-176 paths, preserves all earlier ledger rows and old table data, verifies the complete independently reconstructed repaired draft catalog and guard refusals, and proves repeated Drizzle migration is a no-op. A nonempty unguarded draft refuses atomically. An unknown checksum, altered canonical SQL or incorrect tag receives no exception. Historical 0174 stays byte-exact.

Shared DEV requires a fresh complete paired database/private-root recovery point and independently verified restoration/rehearsal before the explicit 0175 transaction. Its repair receipts and keys stay in the private local recovery directory outside Git. No source restoration, prior migration rerun or historical ledger edit is permitted. Keep the existing `.env.local`, authentication, private roots and unrelated services unchanged. Shared repair and restart results must be recorded separately from these disposable test results.

Production with the earlier canonical prefix follows the ordinary reviewed sequence through canonical 0174 and then 0175. Its existing artwork/reservations remain intact. The owner's Production locale requires a matching libc 2.39 rehearsal runtime. Exact source qualification, signed image publication, installed-command acceptance, paired recovery and owner live approval remain required; this DEV repair is not Production deployment authorization.

## Original read-only observation

On 3 December 2026, the positively identified local `serrian_tide_dev:5432` database had 175 ledger entries. The Test World (`dedb1358-b5f5-49f6-ab5f-443b01a204e9`) remained at revision 1 with Revty79's ownership and roles intact. This observation concerns DEV, not the owner's recovered Production database.

0174's recorded SHA-256 is `06cc5fdde9e7dc842464376fa55b8fd9f9dfe794c2ee6331da0a7aefe39a6d7a`. Offline reconstruction recovered exactly 6,907 LF-terminated SQL bytes matching that hash: the initial generated artwork tables, foreign keys and indexes, without the later reservation column/check and custom guards. This is a genuine earlier SQL draft. It is not an alternative line-ending representation of committed 0174 (`8becf58319ed2d04cc4935ce77dbdab2185eb543824b420d4e48a65ba18cecc5`). Who applied that draft and when remain unverified.

An independently owned PG18 replay of the accepted first 174 entries followed by those exact recovered draft bytes produced schema SHA-256 `70c4c87dd713140ff56a8088b7407eb6b83a1273a27294b6c011b388142adcfa`, exactly matching the read-only DEV catalog. The approved current schema is `f95bad541f25cc68673fbcc136a4d3d534f883b42733eaaef403ca19edb017cb`.

The earlier draft lacks `artwork_operation.reserved_bytes`, its range/not-null check, and all five custom artwork functions: immutable library history, collection head revision/identity, complete collection heads, complete historical versions and immutable operation receipts. The corresponding eight custom triggers are also missing. Each of the seven new `artwork_*` tables had zero rows at observation time. That empty count is time-specific; it must be rechecked before any proposed transition.

The first independent replay attempt correctly refused `MIGRATION_HISTORY` when the normal current-schema state reader encountered the divergent draft. The successful forensic comparison constructed the draft only in its own temporary database and compared its catalog directly. It did not change the production verifier or accept the draft into the normal release policy.

No shared schema, ledger, record, private file, configuration or service was changed. No migration was rerun, database restored or checksum alias added. The updater must continue refusing this ledger. Merely adding the missing guards would not make its historical ledger canonical.

A separate reviewed forward-repair decision is required for this DEV state. It must preserve the truthful historical ledger, recover and review the exact draft SQL, define an explicit supported transition, prove the complete before/after catalog and data in disposable tests, and obtain current paired database/private-storage recovery with independent restoration before any shared write. Do not edit committed 0174, rewrite its ledger hash or silently treat different SQL as equivalent. This diagnosis does not block the ordinary reviewed 173-to-175 Production plan; it also does not establish that Production's locale, privileges or current state have passed that plan's actual preflight.

Private evidence remains under `artifacts/atlas-v2/dev-0174-catalog-diagnostic.json`, `recovered-applied-0174.sql` and `dev-draft-owned-proof.json`. These are diagnostic evidence, not a shared-environment repair command.
