# Guided database updates through serrian-update

The 2 December owner-reported recovered Production incident adds mandatory pre-stop foreign-client detection, safe PID/state diagnostics, final frozen verification and a reviewed forward-recovery entry point for an incompatible stopped writer. See [the incident and exact recovery contract](../operations/prebuilt-forward-recovery.md). Preserve the original receipt and actual zero-client retry; do not infer an unrecorded PID or weaken safeguards. The owned installed-command regression must reproduce this exact refusal and recovery. This correction does not complete the broader migration planner, paired rehearsal, explicit approval, transactional migration or interruption-state assignment.

Status: implementation in progress under the Atlas V2 Major Pass 2 supplemental assignment. This document is a design checkpoint, not an installed or operational capability. A separately authorized read-only diagnostic on 2 December verified actual Production at ledger 173, including the exact reviewed mixed-ending 0172 alias and full required 0172 schema. The owner corrected DEV back to local `serrian_tide_dev`; fresh read-only verification confirms ledger 173 and The Test World/Revty79 rights intact. These observations are not live migration approvals and must be refreshed by the eventual operator. No owner-server installation, migration or deployment is authorized for the development agent. New map migration 0173 requires ledger 174 and remains unapplied to shared DEV and Production.

The owner continues to run `serrian-update`. A compatible ledger follows the existing signed prebuilt path. An incompatible ledger must first be classified against the selected release's immutable journal and SQL hashes. An exact older prefix can enter a separately approved migration operation; ahead, divergent, incomplete, missing-schema and ambiguous states refuse. A matching ledger alone is insufficient evidence of matching schema.

## Reused infrastructure

- `prebuilt_release.py`: exact latest-attempt CI eligibility, immutable registry digest and independent cryptographic provenance.
- `serrian_prebuilt_update.py`: owner confirmation, no local build or implicit image pull, verified source and image identity.
- `ubuntu_deploy.py`: protected configuration and persistent mount identity, local-daemon and checkout locks, bounded resources, read-only checks, real application health and preserved containers. Its existing application-only rollback must not be applied across a database migration.
- `scripts/environment`: signed paired PostgreSQL/private-storage backup, complete table/schema/sequence/large-object and file inventories, independent isolated restoration, exact candidate binding and migration rehearsal. The restored-candidate migration command remains candidate-only.
- The image's pinned PG18 tools and immutable Drizzle SQL/journal. Historical migrations and ledger entries are never edited to force compatibility.
- `install_serrian_prebuilt_update.py`: verified source extraction, private immutable packages, pinned verifier and narrow atomic root-launcher publication. Extend its recognized managed-package upgrade path; preserve configuration and unrelated commands.

## Required operation boundaries

Pin commit, registry digest, image configuration, complete migration sequence and database identity throughout preparation and cutover. Bind approval to that concrete plan and its recovery receipts. A changed release, database identity, configuration, migration set or rehearsal input invalidates approval. Never switch to another release silently.

Inspect the connection actually used by the managed running website, cross-check its protected environment and authenticated PostgreSQL identity, and show only redacted target information. Inspect the complete actual ledger; do not presume migration 0167 or presume the manual migration attempt was atomic or used the intended target. Detect partial SQL/schema effects independently of ledger entries by comparing to a separately constructed expected schema for the exact prefix. Unexpected schema changes require investigation rather than replay.

Preparation must check resources, stop the positively identified writer with restart disabled, verify no other database clients or file writers, capture and verify the paired recovery point, independently restore it to an owned isolated environment, rehearse the exact reviewed sequence and validate the intended application. Until writes are fenced, any earlier backup or rehearsal is provisional. The final approved recovery point must match the state actually migrated; changed data requires a fresh paired snapshot and rehearsal. Do not take two identical expensive snapshots merely to label one final.

Only after presenting successful concrete recovery and rehearsal evidence may the command request explicit live migration approval. Declining before migration can return to the exact healthy prior application only after unchanged-state proof. Interrupted operations have durable stage receipts and must not automatically rerun SQL or restart an incompatible old writer. Hold a database advisory lock as well as the existing updater/daemon locks throughout the critical operation.

Run reviewed transactional migrations in journal order, verify the exact resulting ledger and expected schema, and activate only the pinned signed image. After schema commit, old-image restart is not automatic recovery. On migration or activation failure, stop writers and retain both images, recovery information and redacted actionable diagnostics. Restoration of production data requires a separate explicit decision identifying the data-loss boundary. Never automatically restore production.

## Installation, status and verification

Provide a single reviewed copy-and-paste Ubuntu installer block at the final qualified commit. Test upgrading the original managed updater and the currently deployed version-two prebuilt package, repeat installation, permissions, active-update refusal and retained originals. Publishing source does not update an installed command. Future tooling upgrades must use the same verified managed-package path.

Expose a read-only status mode showing deployed commit, newest eligible published commit, ledger classification, pending migrations, application compatibility, maintenance/recovery state and blockers. Status does not migrate, stop/start services, create backups, pull images or expose credentials.

The implementation must prove actual disposable populated PG18 behavior for successful/no-op updates, older/multiple/current/ahead/divergent/partial schemas, bad target, backup/restore/migration/startup failures, interruption, concurrent operations, insufficient space, changed release and declined approval. Reuse valid unchanged evidence and add final signed-image activation and health proof in representative Ubuntu integration. Verify the Major Pass 1 target `1bb215aea7d544e3012ddad63ddef5eb0a6eb14a` with migrations 0168–0172 and all new Major Pass 2 migrations.

Completion separates release publication, migration readiness, operator-tool readiness, actual production ledger and actual deployment. An image containing migrations is not operationally complete solely because it is signed and published. Finish the original Atlas acceptance criteria and this supplement, qualify the exact final main release, then stop for independent review without deploying.
