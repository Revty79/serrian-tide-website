# Permanent development, testing and release workflow

These standing owner requirements apply to every Serrian Tide website assignment, regardless of size, complexity or duration. The 1 December 2026 main-only and release-publication correction, together with its testing-efficiency amendment, supersedes conflicting historical branch or source-only completion guidance. Preserve all other valid scope, canon, privacy, recovery and deployment restrictions.

## Start on synchronized main

Before implementation, inspect `git branch --show-current`, local changes, local `main` and the refreshed `origin/main`. Work directly on synchronized `main`. Preserve owner edits and existing history; safely integrate already authorized work, preferably by fast-forward, if needed. Do not create or work on development, feature, temporary or Codex branches without explicit owner authorization. Never force-push, destructively reset, discard owner work or rewrite commits.

Commit and push each completed, tested implementation pass directly to `origin/main`. Keep identifiable ordered pass commits and verification checkpoints for combined autonomous assignments. Git integration does not authorize a homeserver deployment, Production write or later feature pass.

## Implement the authorized workflow completely

Review existing behavior and the approved roadmap first. Follow the owner's requirements and exact Serrian Tide mechanics; do not invent rules. Preserve functionality unless its removal is authorized, and preserve data and server-side permission boundaries. Deliver complete usable workflows, including appropriate empty states, errors, concurrency and recovery, rather than disconnected controls. Compilation alone does not establish successful implementation. Correct defects and document limitations, deviations, unresolved issues and decisions made without explicit owner guidance.

## Choose validation according to risk

The objective is maximum efficiency with implementation quality, reliability, security and deployment safety intact.

- Run local checks that resolve a concrete risk in the change: affected functionality, integration, security, data integrity, mechanics, edge cases and regressions as applicable.
- Reuse valid evidence for unchanged inputs. Repeat or broaden checks when changes, failures or unresolved concerns justify it; avoid identical repeated runs with no new reason.
- Let GitHub Actions perform its automated validation, production build and publication. Do not unnecessarily duplicate the same checks locally merely because they are also mandatory in CI.
- Documentation-only changes need editorial, link and diff review plus mandatory automated repository/release requirements. They do not require redundant application/browser/database tests.
- Combined assignments retain appropriate per-pass checks. Before declaring the final deployable assignment complete, require comprehensive regression coverage and every mandatory release check.
- Never omit necessary security, data-integrity, mechanical-accuracy or deployment-safety verification. Do not relax resource bounds, change acceptance thresholds, bypass failures or transfer exact-commit CI approval to another source identity to save time.

Use the existing feature, database, browser and operator checks relevant to the change. An unchanged, previously verified result may inform which local checks are necessary; it never substitutes for the final intended release's required hosted gates, signature or image identity.

## Publish and qualify the intended release

A GitHub push alone is not assignment completion. For each implementation assignment, or the final result of a combined assignment:

1. Complete the authorized implementation and applicable local validation.
2. Commit and push the tested changes to `main`.
3. Verify the exact main commit's latest required workflows, jobs and steps: `validate.yml`, `environment-recovery.yml`, `deployment-a5.yml` and `prebuilt-release.yml`.
4. Verify the actual production build and deployment/updater/bootstrap/rollback regressions, along with the required recovery and ordinary repository checks.
5. Confirm the production image is published to GHCR by immutable digest and corresponds to the intended completed commit.
6. Verify its signature, repository/source/main-ref/workflow/run/attempt identity and signed provenance through the existing `prebuilt_release.py` policy.
7. Confirm the normal `serrian-update` selection policy recognizes the release as eligible. Preserve forward-main ancestry requirements; a mutable tag, successful push or uploaded but incomplete candidate is insufficient.

All four workflows are scheduled on every main push, including documentation-only heads. This scheduling requirement broadens execution of existing gates; it does not permit treating failed, skipped, cancelled, pending or mismatched evidence as success.

If a gate fails, inspect the actual logs and identify its cause. Correct authorized blockers, rerun appropriate checks and verify the corrected release. Do not dismiss a failure as unrelated without supporting evidence. Do not report a pending publication as complete. If permissions or scope prevent resolution, state the assignment is incomplete and give the precise blocker, evidence and required next action.

## Keep ordinary deployment simple and safe

The owner's ordinary deployment command remains `serrian-update`. Routine completed work must not require branch switching, manual Docker builds/pulls, commit selection, publication repair, deployment-script modification or signature/test bypass by the owner. Fix authorized release-process failures before claiming completion.

Retain all existing signed-image and commit identity verification, CI/build gates, database compatibility, backup requirements, private storage and credential protections, resource and host/configuration checks, owner confirmation, health checks and rollback capabilities. Migration or configuration incompatibility must fail closed and follow its separately authorized recovery/rollout process; the updater never silently repairs it.

Do not automatically deploy to the owner's homeserver. The owner retains deployment control by running `serrian-update`. Publishing and verifying an image is not authorization to perform that deployment. See the [deployment standard](pass-deployment-standard.md) and [verified prebuilt update contract](deployment-a5-prebuilt.md).

## Completion report

Every implementation completion report includes:

- Assignment summary and requirements completed.
- Files modified, tests executed with actual results, and regression results.
- Database/migration impact, known limitations, outstanding issues and decisions made without explicit owner guidance.
- Branch confirmation, final full commit SHA and GitHub push confirmation.
- Hosted CI, production build, deployment regression and release publication status.
- Published immutable image reference/digest, signature verification and actual `serrian-update` eligibility.

End with one explicit status:

**READY FOR DEPLOYMENT:** all required implementation, testing, publication and eligibility checks passed. The owner may run `serrian-update`.

**NOT READY FOR DEPLOYMENT:** one or more required checks are incomplete, pending or failed. Identify every blocker, its evidence and the required next action. Never claim readiness without verification.
