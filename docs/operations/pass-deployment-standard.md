# Independent pass deployment

The [permanent development, testing and release workflow](development-workflow.md) governs every assignment. Use proportionate local validation, preserve valid unchanged evidence and rely on mandatory GitHub automation without redundant local duplication. Documentation-only changes need editorial/link/diff review and mandatory repository/release gates. Final comprehensive regressions, security, data integrity, mechanical accuracy and deployment safeguards remain mandatory. No assignment is complete before its intended signed release is actually eligible for `serrian-update`.

## Mandatory main-only development

All Serrian Tide website development occurs directly on `main`. Before every assignment, verify `git branch --show-current` reports `main`, inspect local changes and refresh `origin/main`. Separate development, feature, temporary and Codex branches require explicit owner authorization. Preserve all owner changes and commits; safely integrate existing authorized work, preferably by fast-forward, without force-pushing, resetting, discarding work or rewriting history.

Commit and push each completed, tested implementation pass directly to `origin/main`. The owner corrected the Convergence review-branch publication on 1 December 2026; this requirement applies to all future assignments, including Convergence. Stop at the authorized feature/pass boundary after verifying and reporting its release status.

## Required release qualification

All four required workflows must run on every main push, including documentation-only commits. Main-push path filters previously allowed a new `main` head to receive only normal CI and no signed release. Scheduling every main push broadens execution of the original qualification, signing and acceptance gates; it changes no updater permission or owner-host safeguard.

A GitHub push alone does not constitute a deployable release. Verify the exact main release commit's latest attempts of all four required workflows: `validate.yml`, `environment-recovery.yml`, `deployment-a5.yml` and `prebuilt-release.yml`. Inspect every required job/step, including the real bounded production build, database/storage recovery, deployment/updater/bootstrap/rollback regressions and independent signed-image publication acceptance. Correct genuine pipeline blockers without weakening any deployment safeguard or bypassing failed tests.

Confirm the immutable GHCR production digest, signed GitHub-hosted provenance and exact source/ref/workflow identity using the existing `prebuilt_release.py`/`serrian-update` verification policy. Report whether the implementation is actually eligible for the ordinary `serrian-update` command, together with any pending/failed gate. Never describe a pushed source commit, uploaded image, mutable tag or incomplete publisher run as a qualified release.

Signed-image verification, verified backups, host/configuration identity, resource limits, owner confirmation, health checks, retained previous releases and data-aware rollback remain intact. Release publication/eligibility is distinct from deployment. The owner performs Phase 0 deployment using `serrian-update`; do not access or deploy to the owner's homeserver without separate explicit authorization.

This permanent requirement applies from Worlds Pass 2A onward. Each completed pass must be usable and deployable by itself, with all earlier functionality intact. Future passes may add capabilities, but may not be prerequisites for current routes, navigation, persistence or controls. Split work into smaller complete increments when necessary.

Before declaring completion:

- Deliver working interfaces and server behavior, including empty states, validation, authorization, failed saves and concurrent edits.
- Commit complete ordered migrations and their snapshots/journal. Rehearse both fresh installs and upgrades over existing data in disposable PostgreSQL. Preserve older data representations and document any compatibility limits.
- Execute applicable local validation according to change risk; verify the mandatory hosted production build, TypeScript, lint, comprehensive final regressions and release gates. Include relevant unit/database/browser and desktop/phone evidence for behavior changes. Avoid duplicating unchanged automated checks locally or rerunning application tests for documentation alone. Record actual results and unresolved failures honestly.
- Preserve all systems outside the authorized pass and unrelated checkout changes.
- Commit and push the completed, tested pass directly to `main`, verify its required release pipeline and stop at the authorized pass boundary.

The completion report must state the release commit, completed features, build/tests, migration ordering, configuration changes, controlled deployment steps, rollback/recovery considerations, remaining blockers and readiness for GitHub push/server deployment.

Include every completion field and the explicit **READY FOR DEPLOYMENT** or **NOT READY FOR DEPLOYMENT** ending required by the [permanent workflow](development-workflow.md#completion-report). Pending publication is incomplete work, not a deployable handoff.

Normal tested-pass commit/push to `origin/main` is required by the permanent workflow. Server deployment and Production database writes require separate explicit authorization.

## Controlled release and recovery

Follow the existing operator-managed deployment process. Verify the exact release commit, target database identity and applied migration ledger before selecting pending migrations. Protect a verified database backup and the currently running release. Use committed migrations in journal order with `npx drizzle-kit migrate`; do not use schema push, edit applied migrations, or assume the target ledger matches a local checkout. Stage and verify the application build before activating the release, then perform authenticated and role-specific smoke checks.

Every pass must describe its own rollback compatibility. Additive schema often allows an older reader, but older writers can discard metadata introduced by a newer release. Keep those writes paused or retain the newer compatible code until recovery is complete. A Git revert leaves database schema/data and the migration ledger unchanged. Prefer a reviewed forward fix; when restoring a backup is necessary, stop writers, preserve post-backup changes for reconciliation, restore into a verified target, and reconcile both application and migration versions. Never remove live columns or migration ledger entries merely to make an old checkout appear current.
