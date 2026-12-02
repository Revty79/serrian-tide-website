# Tabletop Phase 0, Pass 0.1: retire legacy access

Date: 1 December 2026. Repository: `Revty79/serrian-tide-website`.

Owner direction: retire access to the existing Tabletop interfaces before the future Convergence rebuild. Preserve the existing implementation, mechanics, reusable components and historical data. This report covers Pass 0.1 only. Atlas and U.S. Pass 2 remain paused.

## Result and review boundary

**Result: PASS for the bounded Pass 0.1 retirement, ready for independent review.** The final isolated production run passed all 10 verification groups. The unchanged obsolete Build 8 integration suite has three recorded failures described below; no universal claim that every historical test passes is made. No Convergence destination or replacement gameplay interface is introduced. Crossroads retains its name and its current messaging responsibilities. No Production deployment, shared database operation, owner-service restart or later pass is included.

The route boundaries now run their existing server-side role checks and redirect to `/access`, the current Pathways/Choose Your Path destination. They do not read query parameters, load a legacy workspace, or render the combat interface. An anonymous browser reaches the existing login screen through Access. An authenticated account reaches its available paths. There is no role or feature-flag exception.

## Audit inventory

The audit examined all tracked application source and route files, the Next configuration, navigation and access-directory models, route imports, dashboards, Character/Campaign pages, contextual actions, notification helpers, chat, permissions and role guards. The initial source search retained 2,008 Tabletop/Encounter/combat matches for classification in private evidence. Most are mechanics, schemas, cache invalidations or unmounted components, rather than access points.

| Area or access point | Finding and disposition |
| --- | --- |
| Heavens dashboard and navigation | The Tabletop card/link had already been removed by the earlier Heavens cleanup. They remain absent; Campaign Control, Campaign Settings, NPCs, catalogs and inventory are preserved. |
| Heavens direct page | `/heavens/tabletop` still mounted Session, Scene, location, shop, Called Check, request, Roll and closeout workspaces. Replaced with an authenticated redirect. |
| Heavens query/deep links | `campaign`, `session`, `scene`, `workspace=scenes/checks/requests`, `encounter`, and `combat` selected legacy interfaces. All now terminate at the same redirect, including malformed/repeated parameters. |
| Realms shared navigation | Removed the Player Tabletop item from the shared context model. This removes both desktop and mobile entries because both render that model. |
| Realms breadcrumbs | Removed the explicit Player Tabletop breadcrumb and the generic Character Tool breadcrumb for the retired encounter bookmark, including during a streamed redirect. Character Sheet, Advancement, Spellbook and Magic Calculator navigation remains. |
| Realms dashboard | Removed the TABLETOP CONSOLE quick-action card, including its selected-Character URL. Campaign/Character selection and all four remaining Character tool cards are preserved. |
| Character editor header | Removed the Player Tabletop shortcut from the shared Character editor. Existing return navigation, unsaved-work confirmation, creation recovery, Save/Complete and printing remain. G.O.D. management did not display that shortcut. |
| Realms direct page | `/realms/tabletop` still mounted Character selection and the Player workspace. Replaced with an authenticated redirect. |
| Realms query/deep links | `character`, `combat`, `tab` and `request`, including Shop, Roll, alert and history destinations, can no longer open a legacy interface. The automatic single-Character redirect is unmounted with the preserved page. |
| Old Character encounter shortcut | `/realms/characters/[characterId]/encounter` previously redirected into Player Tabletop. It now redirects directly to Pathways after its existing Player role check, without reading the Character ID. |
| Legacy internal links | Encounter Library Open/Inspect Combat, combat Return to Tabletop/Back to Scene, completed-combat navigation, Player Shop tabs, equipment Open encounter, Character choices and location-selection navigation are preserved in unmounted implementations. No mounted application route can reach the old top-level screens through its import graph. |
| Notifications and requested Rolls | `player-tabletop-navigation.ts` constructs Encounter, Called Check and High/Low alert URLs for the old Player workspace only. Its mechanics and tests remain available for evaluation; its UI consumer is unmounted. The older encounter-notification helper has no mounted UI consumer. No separate active notification portal was found. |
| Session/Encounter links | Live Session/Scene/Encounter interface entry occurs through the two retired page routes and their query variants. No separate Session/Scene/Encounter page route was found outside the Character shortcut above. |
| Pathways | The implementation is `/access`, not a `/pathways` directory. Its role-based cards link to Administration, Heavens, Realms, Worlds and Crossroads; none link directly to Tabletop. No portal or placeholder was added. |
| Crossroads and communication | The implementation is `/chat`, not a `/crossroads` directory. Its directory, Campaign rooms, global chat, direct-message UI, actions and history contain no Tabletop interface link. They remain unchanged. |
| Worlds and Atlas | World pages, Towns/Shops, modern terrain/Atlas routes and historical bookmark handling have no Tabletop interface entry. The active map editor is selected with `?tab=atlas&terrainMap=...`; the older `/worlds/[worldId]/atlas/...` path is a separate historical redirect. All remain unchanged. |
| Administration | Admin dashboard, content summaries, users and role management offer no separate Tabletop destination. Admin or combined-role access to the old Heavens page is now retired too. |
| Other dashboards, sidebars and menus | The shared authenticated navigation supplies desktop navigation, mobile disclosures, path switching and breadcrumbs. No additional Tabletop sidebar/menu entry was found. Public home/login/register and profile do not supply a separate legacy Tabletop entry. |
| Redirects, callbacks and bookmarks | No Next configuration redirect, rewrite, Proxy/middleware rule or additional page alias re-exposes Tabletop. Existing login callbacks to an old page encounter its new server boundary. Query strings and fragments cannot select an alternative renderer. |
| Flags and permissions | No existing feature flag governs retirement. Existing `requireGodOrAdminAccessContext`, `requirePlayer`, enclosing role layouts, Campaign ownership and service-level permissions are preserved. No administrator, multi-role or alternate-menu bypass was added. |
| Action-only/API paths | `/tabletop/source-use-actions.ts` is a source module, not a browser page. `/api/tabletop/live` is a shared authenticated event service, not a legacy interface; it remains available for Character/form functionality. Cache revalidation paths do not mount pages. |

## Retired route disposition

| Route | Server behavior |
| --- | --- |
| `/heavens/tabletop` and every query/fragment variant | Existing G.O.D./Admin check, then redirect to `/access`. No legacy workspace read/render. |
| `/realms/tabletop` and every query/fragment variant | Existing Player check, then redirect to `/access`. No Character chooser, live console, Shop or combat render. |
| `/realms/characters/[characterId]/encounter` | Existing Player check, then redirect to `/access` for valid, missing-record, invalid and negative IDs. No intermediate Tabletop redirect. |
| Trailing slashes | Normal Next canonicalization reaches the same guarded retirement boundary. |
| Encoded static segments | The installed Next server returns 404 for the tested `%74abletop` variants; they do not expose the interface. |
| `/tabletop`, action-module URLs, archived `legacy-page` URLs and invented nested combat paths | No page is mounted; ordinary not-found behavior applies. |

Next may send an HTTP 307 redirect before streaming or emit its standard redirect signal in an HTML/RSC response after streaming begins. The invariant is server-side termination before importing/rendering a legacy interface. Tests cover the actual response forms and final browser destination rather than claiming every streamed response has status 307.

## Preservation and data impact

The former Heavens and Realms `page.tsx` implementations are retained as `legacy-page.tsx` in their original directories, preserving relative imports and their original raw bytes. They are not special Next route files, are not re-exported by a page and are not imported by the active application. Existing Tabletop workspaces, combat screens, reusable controls and CSS remain in place.

All Tabletop services, Initiative, combat and movement mechanics, Active State, Character records, Skills/Spells/abilities, equipment/inventory/commerce, Called Checks, Rolls and combat history, location integration, chat/direct messages and ownership checks remain intact. In particular, Character/form features still import shared Tabletop live refresh, authorization and runtime services; disabling their API or all server actions would have broken unrelated functionality. This pass leaves them unchanged.

There is no migration, schema change, table/relationship deletion, gameplay cleanup, Campaign reset or data conversion. Validation creates a new loopback PostgreSQL cluster and temporary application copy with dedicated private storage. It does not load `.env.local` or connect to the owner's database. The existing owner service is not restarted and existing configuration/storage is not changed. A database snapshot comparison around all retired requests checks populated Session/Scene/Encounter/Initiative/action/reaction/Character data, World/terrain records and message history, not just empty tables.

Git is not a paired database/private-raster backup. The Atlas checkpoint's current paired-recovery requirement remains open and is not claimed by this pass.

## Changed-file inventory

| Files | Change |
| --- | --- |
| `.gitignore` | Keep generated Pass 0.1 logs, screenshots, snapshots and runtime receipts private. |
| `src/app/heavens/tabletop/page.tsx` | Guarded retirement redirect. |
| `src/app/realms/tabletop/page.tsx` | Guarded retirement redirect. |
| `src/app/heavens/tabletop/legacy-page.tsx`, `src/app/realms/tabletop/legacy-page.tsx` | Preserve both original page implementations without mounting them. |
| `src/app/realms/characters/[characterId]/encounter/page.tsx` | Retire the old Player bookmark redirect. |
| `src/features/navigation/authenticated-navigation.ts` | Remove shared Player entry and breadcrumb. |
| `src/app/realms/realms-dashboard.tsx` | Remove the Tabletop quick-action card. |
| `src/app/characters/character-editor.tsx` | Remove the Player Tabletop shortcut and its unused URL. |
| `src/features/navigation/authenticated-navigation.test.ts` | Update expected navigation and breadcrumb behavior. |
| `src/features/navigation/tabletop-retirement.test.ts` | New role/navigation, executable route-boundary and mounted import-graph regressions. |
| `src/features/lifecycle/tabletop-lifecycle-service.test.ts` | Continue checking the preserved implementation and its original authority contract. |
| `src/features/tabletop-operations/player-tabletop-console-source.test.ts` | Continue checking the preserved Player implementation. |
| `src/features/tabletop-operations/combat-ui-removal.test.ts` | Retain earlier component/mechanics checks, point historical implementation checks to reference files and update the bookmark expectation. |
| `src/features/tabletop-operations/player-combat-console-source.test.ts` | Update the retired bookmark expectation while preserving service checks. |
| `scripts/tabletop-retirement-disposable.test.ts` | Add isolated production/database/browser regression with populated preservation evidence and existing service suites. |
| `docs/architecture/tabletop-operations.md` | Identify the current retirement boundary while retaining historical architecture/contracts. |
| `AGENTS.md` | Record this bounded owner direction and review stop without altering the Atlas pause checkpoint. |
| This report | Audit, route disposition, preservation, verification, limits and publication handoff. |

## Verification receipt

| Check | Actual result |
| --- | --- |
| TypeScript (`npm run typecheck` and final `tsc --noEmit`) | Passed. |
| Full ESLint | Passed with zero errors and the inherited unused `LoreFamily` warning in `scripts/worlds-stories-checks.ts`. Final harness-only lint also passed. |
| Focused navigation, retirement, source and lifecycle regressions | 59 passed, zero failures/skips. |
| Full feature suite (`scripts/run-feature-tests.mjs`, the `validate:unit` command) | Final normal run: 3,210 passed across 415 files, zero failures/skips. |
| Production build | Passed using ordinary Next/Turbopack build and integrated TypeScript validation in the isolated application copy. Cached original Geist font responses were used. |
| Direct URL and navigation-response matrix | 252 GET, HEAD, RSC and canonicalization responses checked across all seven nonempty role combinations, a signed-in roleless account and anonymous access. All retired entries remain unavailable. |
| Data comparison around the retired requests | All 403 non-authentication public tables matched exactly, including populated gameplay, World/terrain and message data. Authentication/session tables were excluded because signing in creates sessions. |
| Alternative route checks | Archived component URLs, the action-only directory and invented combat paths return 404. |
| Navigation/browser coverage | Desktop and 390px responsive navigation passed for every nonempty role combination; a native-touch-emulated mobile menu also reached Crossroads. Pathways, profile, administration, Heavens, Realms, Worlds and Crossroads pages remained available to their authorized accounts. |
| Populated management and Atlas | Passed Campaign/Character selection, the actual Player Character editor and a saved World/Atlas canvas. Screenshots were inspected. No owner World was opened or authored. |
| Messaging and shared services | Passed global/private message history, direct-message privacy and the unchanged shared live API's role rejection. |
| Existing DB service suites | Final Tabletop operations, Roll runtime and chat suites passed all 66 cases; the four current combat-screen/checkpoint/damage/effect suites passed all 50 cases. All 116 passed with zero failures/skips. |
| Raw source preservation | 10,877 existing tracked files outside the 14 modified tracked paths matched their initial SHA-256 values. This includes all 337 existing migration-directory files. Both original full page implementations are retained byte for byte. |

Original failed/partial attempts are retained in `artifacts/tabletop-retirement-01/`; they are not substituted for successful executions. The initial full unit run hit two unchanged authentication child-process timeouts. A bounded-concurrency retry exposed the existing time-sensitive Atlas cancellation assertion; its separate unchanged 10-case suite passed, followed by the full normal 3,210-case pass. No deadlines, Atlas implementation or test assertions were changed to obtain that result.

The first lint attempt rejected the new test's variable name `module`; it was renamed. The first isolated build copy omitted `ops` helpers required by existing scripts; including those unchanged helpers fixed that harness omission. Normal sign-in throttling returned HTTP 429 while seeding independent browser sessions; retries now respect the server's `Retry-After`. Observations also corrected two harness assumptions: encoded static paths return 404, and an RSC request without its marker first receives Next's `_rsc` canonical redirect. The Campaign selector was located by its actual combobox name after an exact label-text lookup failed. A minimal backend Character fixture was replaced with the existing full browser fixture for the editor check; its dependency import now occurs only after the owned database URL is set. The current checkpoint suite's dedicated database-name guard refused the first fixture name, so the fresh owned cluster now uses its required `serrian_combat_completion_dev` name and random non-owner port. Intermediate harness type errors were corrected. These are retained as separate failed observations; no application guard, rate limit, test deadline or ownership check was relaxed.

**Known historical test issue:** the additional original four-file integration attempt executed 72 cases: 69 passed and three failed in the unchanged `scripts/tabletop-runtime-integration-db.test.ts`. Those old Build 8 cases try to start authored commitments through `startAuthoredActionInTransaction`, which the unchanged service intentionally rejects with “New combat actions use the locked Action Declaration and Effect Plan route.” The failure is not an environment skip or a successful test. The script and service are byte-identical to the starting checkout. Neither was repaired or reopened during interface retirement. The final retirement harness instead executes the current declaration/checkpoint/damage/effect suites and the preserved operations/Roll/chat suites. Reconciliation of that historical suite is deferred to a separately authorized pass.

The tested application fingerprint is `498af5c725fba29b97603e8cf07b644eeb58c9bbf9e4a71ce99d512afdf6ce03`, with production build `1TLQnD_sfRri8nAL5-CLd`. This fingerprint covers 2,290 application inputs (excluding test scripts and migrations); the runtime copy contains 3,528 files in total. The final run reused the identical completed application build after comparing application inputs; harness-only corrections did not silently rebuild or change the interface. A final current-checkout recomputation matched the tested fingerprint exactly.

Private evidence includes `results.json`, `route-results.json`, `preservation.json`, `baseline-files.json`, build/test logs, original refusal receipts, the direct RSC observation and browser screenshots under `artifacts/tabletop-retirement-01/`. They remain ignored. Mobile verification is browser emulation, not physical-device acceptance or owner acceptance. This pass does not claim a new full Atlas authoring/visual/performance acceptance, nor a fresh paired backup of the owner environment.

The full production regression can be rerun with `node --conditions=react-server --import tsx scripts/tabletop-retirement-disposable.test.ts` after installing the locked dependencies. PostgreSQL/Chrome paths can use the existing `SERRIAN_TEST_POSTGRES_BIN` and `SERRIAN_TEST_CHROME` test overrides. All test services are stopped on completion; retained files are private validation evidence, not a delivered backup of the owner's data.

## Publication

Review branch: `codex/phase0-pass01-retire-tabletop`, based on `d6b0721df0bfa29cd3e91cced1a621f29fc2ef76`. The delivery message and draft pull request identify the exact final commit, push confirmation and hosted-check status. The branch remains separate from `main` for independent review; no merge or deployment is performed.

## Decisions and release considerations

Conservative implementation decisions were made without asking routine questions: use the existing `/access` destination; preserve role guards and redirect without carrying obsolete gameplay parameters; preserve complete former page implementations as unmounted reference modules; remove only the active links and obsolete bookmark destination; retain shared APIs/actions and all mechanics; publish a separate review branch without merging or deploying.

No new dependencies, environment variables or activation flags are required by the application. When separately authorized, deploy the reviewed application through the existing operator workflow; no database migration is required. Until a reviewed release is activated, another running deployment may continue to expose its previous interfaces. Source publication is not Production deployment or owner acceptance. Rolling back the application reopens legacy access; it does not reverse or delete gameplay data.

Stop at Pass 0.1. Await independent review and explicit authorization before Pass 0.2. Do not rename Crossroads, create Convergence, move chat, rebuild Initiative/combat/maps, add tokens/artwork/AI, or change Atlas authoring.
