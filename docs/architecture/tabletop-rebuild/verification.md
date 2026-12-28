# Regression baseline and reproducibility

[Pass 1](README.md) · [Scope and next steps](roadmap.md) · [Deployment standard](../../operations/pass-deployment-standard.md)

Observed 28 December 2026 on Windows from Atlas `9300eb137d15a48a3b094252351aac17513fa04b`, synchronized main. This pass changes documentation, regression tests and isolated test support only. The baseline application and schema were unchanged. No shared DEV, owner records or Production used as fixtures. Local evidence stays ignored under `artifacts/phase0-convergence/tabletop-p1`. The final Git commit and its hosted jobs must be reported externally after publication. Nothing here certifies the state of a live server.

## Executed checks

| Check | Result and limits |
|---|---|
| Full `npm.cmd run validate:unit` | Initial 3,339/3,341. The Render client-IP and local-IP/tunnel origin subprocesses timed out at about 30 s while other fixtures were starting. Unchanged isolated rerun **3,341/3,341** in 443 files. Final **3,346/3,346** in 444 files, zero skipped and exit 0. Includes Character, inventory, shop, Convergence, retirement, permissions, maps and sprite feature tests. |
| New `src/features/convergence/tabletop-rebuild.test.ts` | Five focused and full-suite passes. A notification cannot authorize reading a private Roll. Unbound subscriptions can receive broad hints. Completion beats a tied start after a state copy. Repeated suspended allocation is characterized. Hidden square/both hex geometry retains measured distance distinct from legacy fractional movement and injury timing. These are characterization tests, not approval of suspended accrual or a step simulator. |
| `npm.cmd run typecheck` | Exit 0, all 3,146 original roots covered, 8 shared plus 1,800 application, 444 feature-test and 894 tooling inputs. No higher heap. |
| `npm.cmd run lint` | Exit 0, zero errors, one pre-existing unused LoreFamily warning in `scripts/worlds-stories-checks.ts`. |
| `npm.cmd run validate:tabletop-shop-commerce-db` | Exit 0, one real PostgreSQL suite. Includes repeated intent, last-stock competition, concurrent approval and departure, privacy, holdings and rollback checks. |
| `npm.cmd run validate:campaign-skills-db` | Initial lifecycle child passed, create/edit failed. Unowned noncanon definitions were absent under `campaignCatalogWhere`. The test now assigns synthetic Skills, Race and Creature to the actual synthetic Campaign owner. Both real action and lifecycle children passed, outer exit 0. No visibility rule changed. |
| `scripts/inventory-containment-disposable.test.ts` | **Failed** on starting application, exit 1. See breakdown below. No exclusions or bypass of combat guards to obtain a green result. |
| `scripts/atlas-convergence-disposable.test.ts` E | Exit 0, 16 groups on isolated Next development/StrictMode, headless Chrome, 192 migrations. No shared DB or service restart. |
| Same runner F | Exit 0, 24 groups on a fresh optimized build, 192 migrations, build ID `B61bqfN7Xdjgpdwk1Ikq6`. No previous build reuse. Application input fingerprint including test scripts `229137ac9c4e10e919d4e28f8e3513316aaaa0822be6dacbcf069e9abfae4eb8`, distinct from Git or OCI identity. |

### Historical inventory run

The disposable runner executed 12 child suites. Aggregate TAP counts include failed parents. **140 passed, 94 failed out of 234**. Of 94 failures, 89 contained the intentional Combat Coming Soon refusal, four summarized child failures and one concurrent theft versus instantaneous retrieval assertion observed zero fulfilled promises where one was expected (`scripts/container-access-db-cases.mjs`, active combat fixture). That assertion alone cannot establish the reason for both rejections. It is not evidence of working theft arbitration.

| Children in runner order | Passed / total |
|---|---|
| Physical container and custody | 81 / 99 |
| Lifecycle containment, lifecycle service, Skill references and Tabletop lifecycle | 11 / 11, 1 / 1, 1 / 1, 1 / 1 |
| Inventory containment and magazine inventory | 30 / 32, 8 / 8 |
| Combat completion firearm, Item/Ability and Freeze | 5 / 71, 1 / 3, 1 / 5 |
| Firearm readiness and attack | 0 / 1, 0 / 1 |

Keep the original historical witnesses. Before simulator acceptance add independent admission-denial and simulator-specific versions of the affected cases with explicit rejection causes, actual successful custody transfer where lawful and no duplicate consumption. Never open the retired route to satisfy them.

### Browser proof and failed attempts

- The older restoration runner first refused a different Atlas cache prefix. A dedicated evidence/cache root and inherited-environment refusal now separate these fixtures. The initial isolated E then correctly failed on the obsolete Atlas Coming Soon selector. Tests now require the V2 region, working return to World Overview, absence of the old canvas and unchanged stale mutation refusals. No product workaround.
- The first F optimized compilation succeeded but integrated all-input type checking exhausted its 4 GiB process. **Failed.** The dedicated rebuild F path uses the three required phases of `ops/build-website.mjs` with 3,328 MiB and one worker in the private checkout. Compile, generate routes and run `tsc --project tsconfig.website.json --noEmit --incremental false` before starting the server. Full project type checking above remains independent and mandatory. No local release stamp. Local font response cache was available for the harness. Only the exact hosted build qualifies for release.
- `scripts/atlas-convergence-journey.ts` exercised real Campaign selection, Prepare, persisted roster, two Scenes, Encounter planning, Run Active, assigned Player, private physical check, immediate purchase, Campaign chat, explicit closeout, 5 XP and retained Health. `atlas-convergence-integration-journey.ts` added parallel Scenes, membership transfer, reviewed sale, eight role combinations, invalid contexts, read-only protected history filtering, tabs/Back, phone viewport, World role checks, Commons and DM isolation, and reconnect catch-up. Creature request replay uses the captured request. Manual Item/Spell approval, concurrent/replayed confirmation, single stack/Mana costs and foreign denial use real service transactions within F, not clicks through every dialog.
- `scripts/atlas-convergence-retirement-journey.ts` exercised active and interrupted combat placeholders, 78 actual stale compiled action requests over six auth/role states, mixed lifecycle/roll/item rejection and real unfinished closeout blockers. Stored fixture maps, associations, hierarchy and combat history remained equal. Separately `combat-retirement.test.ts` inventories 180 retired exports across 21 modules with four retained exports in the manifest. The browser did not individually invoke all 180.
- Visually reviewed `prepare-encounter-desktop.png`, `active-session-finalized.png`, `player-history.png` and `player-production-phone.png` from F. The desktop preparation form is long, with encounters below membership and placement. Player status, history tabs and awards remain identifiable on the narrow view. A long Campaign selection truncates in the phone selector. Retain context and improve switching in Pass 2. No physical device, art, performance, full accessibility or owner acceptance claim.
- F's results record no captured page errors. Server diagnostics include intentional denial responses and closed streams during navigation. Successful browser checks do not establish long-lived stream reliability. Keep the failed attempts, logs and private screenshots separate from the public report.

## Reproduce only in an owned checkout

Use the repository Node dependencies, a populated offline npm cache, PG18 executables, Chrome and the repository's development build prerequisites. Review scripts before running. Never point them at an existing Campaign or application database. Do not use historic scripts that load a shared environment. Run separately to avoid competing for the same build directory or test timeouts.

```powershell
$env:SERRIAN_TABLETOP_REBUILD_AUDIT = '1'
$env:SERRIAN_RESTORATION_REUSE_PRODUCTION = '0'
foreach ($phase in 'E','F') {
  $env:SERRIAN_RESTORATION_PASS = $phase
  node --conditions=react-server --import tsx scripts/atlas-convergence-disposable.test.ts
  if ($LASTEXITCODE -ne 0) { throw "Convergence fixture $phase failed" }
}
```

Review `E/results.json` and `F/results.json` plus actual child exits. Retain receipts before subsequent runs. The new tests run automatically in `validate:unit`. Use the [permanent workflow](../../operations/development-workflow.md) for separate source, hosted, signature, updater and owner deployment decisions.
