# Convergence workspace · Tabletop Major Pass 2 of 16

Base `17c78b3665e1198aa1fc9be2db9e46e475b12a4d` on main. This is the technical review record. The delivery message gives the final commit, hosted results and updater qualification for that exact commit. Owner review remains independent. No deployment or Pass 3 work is included.

## Design sources

The [master plan](../../design/tabletop/serrian-tide-tabletop-master-plan-v2.md) includes §24. The first PDF supplied was a nine-page edition. The owner supplied the full [ten-page website theme edition](../../design/tabletop/serrian-tide-tabletop-design-guide.pdf) during investigation. Only that edition is retained here. It preserves the eight original embedded screen references and page 10 comparison without recompression. Both files live under docs, outside public assets, routes and runtime imports.

The assignment and confirmed §§19–24 govern. The early sketches of routes, sample statistics and unconfirmed defaults do not change the existing game or permissions. Read the [Pass 1 audit](README.md) alongside this record.

## Using the workspace

1. Open Convergence from Pathways. Choose Play and an assigned Character, G.O.D. and an owned Campaign, or Campaign Communication. A selection alone never starts play.
2. Choose Prepare. The overview shows the current Scene in focus, roster, prepared Scenes and private Session notes. Session Record edits title, number and date. Notes edits the same Session draft. New Session includes notes on its initial form. Both save buttons submit the complete draft. Roster, Scene, participant and Encounter notes remain independent records.
3. Choose a Scene before inspecting its Encounters or placements. Locations use the existing Session preparations and per-Scene reveal controls. Events links to scheduling and manual preparation. Automation explains current manual operation. Nothing in those sections is a prerequisite for starting play.
4. Run Active returns to the selected Session and Scene. Review Start Session, then confirm explicitly. An active Session can be resumed. Choose another Scene to inspect it without moving anyone. Use roster and Scene membership controls for deliberate changes. Quick Add opens the working editors for Scenes, Encounters, roster NPCs, checks and private notes. Requests, visits and Session Closeout use the existing guarded services and explicit approvals.
5. On Play, open the Character sheet or inspect Status, Equipment, Skills, Spells, Abilities, Alerts, visits and History. The status summary leaves the individual Health tracks and Mana pools in Status. Skills are a projection of the assigned Character's saved allocations. No separate Frequently Used Skills collection was found in this revision. Tool favorites do not create or change skill records.
6. Narrative uses authorized Scene text. Table offers the current description, locations and Campaign chat. Map explains the unavailable published-map connection. No generated map, fake portraits, sample handout, implied sharing, pause command, Player preview or combat controls are presented.
7. Use Tools to open any available window. Drag its title or resize from the corner. Arrange supports keyboard positioning, size, pin, opacity and docks. Snapping occurs near the sides and bottom. Collapse keeps the title, minimize moves it to the bottom bar, and closing tucks local editors away. Settings changes shortcut order and visibility, animation and layout. Reset restores the role defaults. A narrow display uses the front window as a drawer. Exit to website returns to Pathways.
8. Open Dice tray for free rolls and checks. Roll history shows recent receipts. Pop out results opens a separately authorized read-only viewer with no gameplay submission controls. The browser can refuse the pop-out, in which case the in-page viewer opens. The calculator accepts one binary operation on decimal numbers. Player scratch notes are tab-local, with a warning before leaving. G.O.D. Session notes have an explicit server save.

## Architecture and authority

- The Convergence foundation retains authentication, exact active Campaign ownership or membership and exact Character assignment. Server pages validate parent IDs and constrain options. Query parameters select initial views. Browser history keeps in-page tools in the URL fragment, and record navigation returns to the server. Malformed or mismatched record selections still fail closed. The active workspace takes the browser viewport, with optional document fullscreen and independently scrolling content.
- `src/features/convergence/workspace/` owns the shared frame, Preparation layout, active table, tool windows, sanitized layout model, calculator and references, percentile display and companion. `src/app/convergence/` composes the existing server loaders. The Heavens and Realms Tabletop modules remain adapters for those services. No legacy routes were re-enabled. No dependency, migration, second session store, gameplay model or new authority was added.
- The existing Session, roster, Scene, location, Encounter, equipment, magazine, spell, source-use, check, roll, shop, commerce, chat, reward and closeout services still own data and mutations. The G.O.D. can see all authorized Session rolls through the paginated ledger. Players receive the existing bounded, Character-filtered projection. A table-visible roll is still subject to those existing query limits. The new recent-results viewer is not an exhaustive Session archive.
- Each result window loads the same route with `companion=ledger`. It gets an independent server read, live refresh and rechecks on focus, return and a periodic refresh. There is no cross-window state transfer. Live events trigger fresh reads. General G.O.D. roll creation, voids and corrections now restrict the notification itself to the allowed audience. Unrevealed secret checks must remain absent from Player data, badges, animation and notifications. Called Check resolution and selective G.O.D. reveals use the existing server checks. Revocation cannot recall data already displayed offline.
- The browser stores only whitelisted tool IDs, geometry, pin/fold state, opacity, display mode, animation and shortcut order under a versioned account and role key. Storage failure falls back to memory. Preferences carry no Character, Campaign, Session, roll, chat or note data. Screen bounds are recalculated after resize. No generic layout is a backup. Main editors stay mounted through view and tool switches. Record navigation and unload guard dirty drafts. Browser traversal cancellation depends on browser support. An interrupted tab can still lose unsaved text.
- The blue tens and gold ones are artwork. The existing server determines the physical or generated percentile result, interpretation, modifiers, history and any corrections. The existing parser accepts 00 as 100. A revealed 100 shows 00 and 0. Lightweight 2D is the default, 3D uses two ten-face CSS solids with one bounded turn, and Instant and reduced motion avoid animation. The display has no roll callback. A Player retry of the same unresolved free-roll submission keeps the established idempotency key.
- The website owns the six colors, published settings, typography, shared cards, controls, focus and global background. No independent palette or theme editor is introduced. Layouts use the site's glass surfaces and semantic variables. The owner guide's scenery and portraits require authorized content, so real Scene prose and initials occupy those positions today.

## Handoff boundaries

| Area | Disposition |
| --- | --- |
| Q12 | PARTIAL. Current free physical entry and check-specific permitted roll methods remain available. Per-Session and per-Player policy records, pending acceptance and confirmation audit require a new authoritative contract. |
| Q13 | PARTIAL. Exact private roller and G.O.D. visibility and existing check reveals remain. A Player cannot yet grant selected viewers access to a past private free roll. Add an audited audience grant with server projection and reconnect tests before offering that choice. |
| Q14 and Q15 | Existing secret and targeted checks, snapshots, method controls, responses and authorized rulings remain. Automated triggers and new opposition policies require later work. |
| Membership | Direct addition remains direct. Review genuine invitation records, expiration, revocation, recipient acceptance, concurrency and assignment checks in Pass 3. Never grant membership or a Character from an unaccepted invitation. |
| Later capabilities | DEFERRED BY ROADMAP. Pass 3 covers deeper prep, Quick Start and launch. Pass 4 covers published Atlas and measurement. Pass 5 covers movement. Pass 6 expands objects, visits, improvisation and handouts in coordination with Pass 3. Pass 7 covers synchronization and recovery. Passes 8–9 cover simulator and tactical combat. Passes 10–12 cover automation, visibility and integrated qualification. Passes 13–16 cover adventure authoring and unattended play. |
| Historical combat | Keep the read-only context, pending effects and closeout blockers. No execution, Initiative reset, silent cleanup or invented completion. The [historical inventory failures](verification.md) remain separately recorded. |

Before Pass 3, obtain independent owner review of both roles, mobile and physical devices, the mapless fallback, toolbar and restored layouts. Agree on invitation semantics, physical-roll confirmation, audiences, launch cancellation and which draft fields need durable recovery. Retain a populated fixture with parallel Scenes, two Players and unfinished combat.

## Review matrix

The scope of each result is the existing noncombat service plus the new interface. Verification uses synthetic records on an isolated loopback website.

| Feature | Classification | Evidence and limits |
| --- | --- | --- |
| Convergence, context, role and stale selections | COMPLETE AND VERIFIED | Campaign and Character selection, direct URLs, reload, narrow layout, stale parent rejection, assignment and role checks. Local tool changes use the URL fragment to keep the server page identity stable across live refreshes. Existing query links still work. |
| Preparation and explicit lifecycle | COMPLETE AND VERIFIED | Edit metadata, guard a dirty departure, reconnect during editing, save and check the record, add participants, prepare parallel Scenes and Encounters, start explicitly and finalize an eligible Session. |
| Active G.O.D. and Player tools | COMPLETE AND VERIFIED | Current noncombat roster and Scene focus, Called Checks and history, approvals, scoped chat, buying, selling, inventory, Character tools, rewards and closeout. No change to assignment, advancement or membership semantics. |
| Presentation and handouts | PARTIAL | Narrative and Table use current authorized text and tools. Map reports its dependency. Published Atlas content, protected files and audience-specific handouts have no new implementation here. |
| Display, windows and preferences | COMPLETE AND VERIFIED | Desktop and phone viewport, keyboard, fullscreen, multiple windows, positioning, size, docks, pinning, collapse, restore and reset. A secondary window is intentionally limited to authorized results. |
| Percentile display and existing operations | COMPLETE AND VERIFIED | Free entry, Called Checks, 100, replay, history, three modes, reduced motion, popup synchronization and privacy probes. Q12 and Q13 above cover the missing extensions. |
| Theme and accessibility | COMPLETE AND VERIFIED | Both published presets on an owned database, isolated custom preview, keyboard focus, measured foreground pairs, native options and contained scrolling. Physical hardware and screen reader acceptance remain unverified. |
| Historical preservation | COMPLETE AND VERIFIED | Completed records and retained combat viewed without mutation. Compare historical data before and after. No retired action exposed to make a test pass. |
| Later systems | DEFERRED BY ROADMAP | See the handoff table. |

## Visual comparison

The local review gallery is in `artifacts/phase0-convergence/tabletop-p2/F/index.html`. It links to the original Playwright captures from the running application. These private test artifacts do not ship as website assets.

- Entry and Preparation use `01-entry`, `02-overview` and `03-session`. Page 2's selector bar, preparation rail, center and contextual inspector use the existing cards and site controls. Session Record keeps editing separate from Overview. Start review remains in Run Active. Quick Start is deferred.
- `04-active`, `05-player`, `07-tools`, `08-narrow` and `10-waiting` cover the shared foundation. Pages 3–4 and 9 use the same active frame for both roles. The center remains available for play. Actual Scene text and roster initials stand in for unpublished game art. Selecting a focus is distinct from assigning members. Communication opens the current Campaign. A narrow drawer replaces overlapping desktop windows.
- Pages 5 and 8 reserve future combat layout. There is no playable combat mockup. Completed and interrupted contexts retain their own protected history.
- Page 6's shared surface uses permitted descriptive content. File sharing awaits the audience, retrieval and revocation contract. Page 7's paired artwork uses real outcomes, including the 100 case. See `06-dice`, `06-3d` and `06-companion`. The optional 3D turn settles on a readable face.
- `09-classic-prepare`, `09-serrian-tide-prepare` and `09-custom-scope` show the comparison. Page 10 compares the same preparation hierarchy under Classic. Active views, settings and pop-outs use the website theme. The isolated custom preview leaves the published page unchanged.

## File inventory

- `scripts/` includes `atlas-convergence-disposable.test.ts`, `atlas-convergence-integration-journey.ts`, `atlas-convergence-journey.ts`, `atlas-convergence-retirement-journey.ts`, `tabletop-workspace-journey.ts`.
- `src/app/convergence/communication/` includes `page.tsx`.
- `src/app/convergence/` includes `convergence.module.css`, `foundation-page.tsx`, `layout.tsx`, `page.tsx`.
- `src/app/convergence/god/` includes `workspace-page.tsx`.
- `src/app/convergence/play/` includes `page.tsx`.
- `src/app/` includes `globals.css`.
- `src/app/heavens/tabletop/` includes `roll-actions.ts`, `roll-ledger.tsx`, `roll-tray.tsx`, `scene-workspace.tsx`, `tabletop-workspace.tsx`.
- `src/app/realms/tabletop/` includes `player-tabletop-actions.tsx`, `player-tabletop-tabs.tsx`, `player-tabletop-workspace.tsx`.
- `src/features/combat-screen/` includes `encounter-library.tsx`.
- `src/features/lifecycle/` includes `tabletop-lifecycle-service.test.ts`.
- `src/features/tabletop-operations/` includes `build-ten-source.test.ts`, `combat-ui-removal.test.ts`, `player-tabletop-console-source.test.ts`, `scene-foundation.test.ts`, `session-roster.test.ts`, `tabletop-live-events.ts`, `tabletop-live-refresh.tsx`.
- `docs/architecture/tabletop-rebuild/` includes `workspace.md`.
- `docs/design/tabletop/` includes `.gitattributes`, `serrian-tide-tabletop-design-guide.pdf`, `serrian-tide-tabletop-master-plan-v2.md`.
- `src/features/convergence/workspace/` includes `companion.tsx`, `frame.tsx`, `layout.ts`, `percentile.tsx`, `play-table.tsx`, `preparation.tsx`, `tool-window.tsx`, `utilities.tsx`, `workspace.css`, `workspace.test.ts`.

## Verification record

- Before editing, the reviewed main passed 627 focused checks, the isolated shop commerce database test and 16 StrictMode groups. The original Pass 1 inventory of 94 failures remains separate. It was not used to enable obsolete execution or rerun as a new release suite.
- `npm.cmd run typecheck` covered all 3,156 roots across the application, tests and tooling. `npm.cmd run lint` finished with zero errors and one existing unused `LoreFamily` warning in `scripts/worlds-stories-checks.ts`. Git whitespace and source document byte checks passed.
- `node --import ./scripts/register-test-css.mjs --import tsx --test src/features/convergence/*.test.ts src/features/tabletop-operations/*.test.ts src/features/appearance/*.test.ts src/features/campaigns/*.test.ts src/features/lifecycle/*.test.ts src/features/convergence/workspace/*.test.ts src/features/chat/*.test.ts` passed 645 checks without skips. `npm.cmd run validate:campaign-skills-db` and `npm.cmd run validate:tabletop-shop-commerce-db` each passed their isolated integration test.
- `npm.cmd run validate:unit` passed all 3,352 tests across 445 files, with no skips or cancellations.
- Run `node --conditions=react-server --import tsx scripts/atlas-convergence-disposable.test.ts` with `SERRIAN_TABLETOP_REBUILD_AUDIT=1` and `SERRIAN_RESTORATION_PASS=E`, then `F`. Each stage creates its own PostgreSQL fixture. Use the default clean build for F. The harness archives attempts separately and refuses inherited application environment files. It uses 192 existing ledger entries with no schema changes. Local development StrictMode passed 19 groups. The clean optimized build `p2mGuYwSIpO7GFVqFqPM-` passed 28 groups including Back and Forward, two simultaneous Scenes, eight assigned role combinations, one-time Item and Spell costs, commerce, protected history and scoped chat recovery. Both processes exited zero with matching harness input SHA-256 `b050253714e6f31e591c6a24d608d2265dc42b0eb7713e1d4548a0453a14a453`.
- The production build uses one build CPU and sequential Next build, type generation and website TypeScript checks with the 3,328 MiB Node heap setting. This limits individual heaps, not total process memory. Next compiled in 20.2 seconds and generated 42 static pages. The separate website compiler passed. No performance benchmark or physical device acceptance is implied.

### Earlier attempts and limitations

Local attempts remain under the ignored evidence directory. Initial compiler, focused and lint runs respectively found an extra delimiter, stale structural expectations about the retired markup, and a mutation after JSX creation. The fixes retain permission and behavioral checks. Early browser runs exposed a rendered waiting-label mismatch, a development badge overlay on a small screen, and an ambiguous control locator. The original 16 groups passed before the extra coverage. One expanded run finished the interactions but failed its console check when the repeated action used the same Next development tracing ID. The replay now varies only the development transport ID while keeping the same authoritative request. No console errors were exempted.

The next attempts exposed a missing save message and then an old title after a rapid panel switch and save. A fragment-only attempt preserved typed text but lost the selected panel on refresh. The corrected history update keeps the editor mounted. The regression disconnects and reconnects with a dirty field, verifies its value, saves a revised title and checks the true record heading and SQL row. An unchanged Session no longer offers an enabled save.

The optimized run passed on the first attempt with no captured browser errors. The server logged the deliberate sign-in and retired combat refusals. It also logged ten React destination streams closing early during the run with disconnects and navigation. The logs do not identify each originating request. No lost committed data or failed assertion coincided with those messages. Retain the logs for the Pass 7 reconnect review. A native select can still shorten long labels in the field itself. The full selection appears separately on narrow screens.

No shared DEV service, production target or existing owner data was used. A previous compatible image can read the same database schema. It would lose this UI and the narrower live notification behavior. Prefer a tested forward correction. Leave the database history and private files intact. Hosted release qualification, actual installation and independent owner review are separate outcomes.
