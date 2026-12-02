# Convergence Phase 0 restructuring

Release handoff follows the [permanent owner workflow](development-workflow.md), including main-only development, proportionate local testing and the required final signed-image publication/eligibility checks. Earlier technical PASS receipts below do not constitute a deployable handoff while publication is pending. The final release identity, actual gate results and explicit readiness status are supplied in the delivery receipt; the owner retains deployment control.

Owner assignment: 1 December 2026. **Overall Phase 0 classification: PASS for the requested technical implementation.** Passes 0.2–0.5 were completed sequentially on `codex/phase0-convergence-foundation`, starting from the separately pushed Pass 0.1 commit `1e388b75a2e73f317153f0b1adb3c7eee878e4cc`. Each earlier pass was committed and pushed before implementation of the next. This final closeout is published as Pass 0.5. Owner/independent acceptance and physical-device review remain open. No gameplay rebuilding, owner-service restart, shared/Production database operation or Production deployment was performed. Atlas authoring remains paused.

## Main publication correction — 1 December 2026

The owner explicitly rejected separate development branches and required direct `main`/`origin/main` development. Creating the Convergence branch was a workflow error. Before correction, the checkout and both main refs were clean at `d6b0721df0bfa29cd3e91cced1a621f29fc2ef76`, while the completed five-pass branch ended at `0b597cf16bc347cd54732dc09ef08de861e90689`. All five ordered pass commits and their exact 64-path inventory were verified; no unrelated owner changes were present. `main` was safely fast-forwarded to that completed history without reset, force-push, discarded work or rewritten commits.

The correction updates only AGENTS, this report and the permanent development/deployment standard. Product, schema and gameplay bytes remain the completed Phase 0 candidate. All future assignments must verify `main` before work, commit/push tested passes directly there and verify all four required source/recovery/Ubuntu/publisher workflows plus signed-image/updater eligibility. The final correction SHA, complete workflow receipts, immutable image digest and actual release eligibility are reported in the delivery receipt. Publication does not authorize homeserver deployment or Phase 1.

## Destination architecture

Release scheduling correction: GitHub inspection found that the documentation-only main head received only normal CI because path filters skipped recovery, Ubuntu deployment regressions and image publication. Those main-push filters are removed so every head runs all four original gates. No updater, signature, backup, resource, health or rollback check is relaxed. Until the exact-main workflows and immutable signed image pass verification, the older `df456da` fallback is expected and the new release is not declared eligible. The existing review-branch references below describe the earlier historical closeout; all five commits are now integrated into main.

| Destination | Canonical route | Purpose and permission boundary |
| --- | --- | --- |
| Administration | `/admin` | Existing administrator account/role management; unchanged. |
| Heavens | `/heavens` | Existing G.O.D. Campaign, catalog and administrative management; original guards remain. |
| Realms | `/realms` | Existing Player/Character management, creation and Character tools; original guards remain. |
| Worlds | `/worlds` | Existing World creation/management and Atlas. Ownership, invitations, privacy and authoring are unchanged. |
| The Commons | `/commons` | Existing assigned-role Chat access, global rooms and exact-member account DMs. |
| Convergence | `/convergence` | Visible to every authenticated account, including accounts without a role or Campaign. Both entry choices are visible without granting privileges. |

Convergence routes: `/convergence/play`, `/convergence/god`, `/convergence/god/prepare`, `/convergence/god/run-active`, and functional `/convergence/communication?campaign=<id>&room=<slug>`. The first four are selection/navigation foundations with explicit future-gameplay placeholders. Campaign and Character IDs are positive safe integers and are rechecked against the original server readers. Prepare/Run Active preserve the selected Campaign in their links. Communication uses existing owner/member room authorization independently of unfinished gameplay.

Compatibility: `/chat?room=...` and `/crossroads?room=...` authenticate and resolve through Commons. An authorized Campaign room continues to the exact Convergence Campaign/room; an authorized global or direct room stays in Commons. An authorized community conversation supplied to Convergence resolves back to Commons. Forged Campaign/room selections cannot broaden access. Routes accept local, bounded slug selections only. There is no external redirect or redirect loop.

Retired `/heavens/tabletop`, `/realms/tabletop`, and `/realms/characters/[characterId]/encounter` retain their original enclosing role guards and go to `/access`; old queries/fragments cannot restore a workspace. Original page implementations are unmounted `legacy-page.tsx` references. No browser page was added for those references, combat helpers, action-only modules or legacy subpaths. No existing service/API or persistent gameplay record was removed.

## Communication ownership and permissions

| Existing scope | Home | Read/write authority |
| --- | --- | --- |
| `global` | The Commons | Existing valid Chat account roles. Existing administrator moderation is preserved. |
| `direct` | The Commons | Exact account membership in `chat_room_member`; shared Campaign membership changes neither classification nor recipients. |
| `campaign` | Convergence | Original Campaign creator or member. Administrator role alone does not expose private Campaign history. Campaign-owner moderation and author deletion remain unchanged. |

Every relevant request authenticates on the server. Scoped history, exact-message reads, posting, deletion, directory refresh and direct-conversation/search adapters call the original services, with destination validation added before room operations. SSE authorizes the actual room and selected home, checks again after LISTEN, and rechecks before relevant updates/heartbeats. Its payload contains invalidation identities, never message bodies. No session, IC/OOC, attachment, persistent unread or G.O.D.-private channel capability is claimed where none exists in the schema.

## Pass 0.1 — legacy retirement

PASS. See the [complete original inventory and receipt](tabletop-phase0-pass01-retirement.md). Original Heavens/Realms page implementations remain unmounted; the two Tabletop routes and old Character encounter bookmark authenticate and redirect to `/access`. Navigation and both legacy breadcrumbs remain absent. Full original mechanics, services and records are preserved.

Prerequisite verification for this assignment: clean local/origin commit parity; 16 fresh executable navigation/route-boundary unit cases passed; fresh authenticated direct/deep requests against the preserved production build returned to Pathways. The original final receipt records 3,210 feature cases, 116 current DB cases, 252 route checks and preservation of 403 non-auth tables. Normal hosted CI and environment-recovery CI passed. Ubuntu run `46778272791` first timed out obtaining the PG package index. Its retry passed dependency setup and the bounded exact-source build, then the existing updater fixture refused the feature-branch checkout with `BRANCH: work only on main; no reset or new checkout is performed`. This remains a separate deployment-fixture limitation; no release/merge is performed to bypass it. A redundant whole-harness replay was interrupted; its partial output is not counted as a completed test. Only its owned processes/cluster were stopped before the targeted prerequisite replay.

The separately executed historical Build 8 integration suite retains three known failures against an intentionally closed legacy commitment path. Neither that service nor its assertions are changed to reopen the old engine.

## Pass 0.2 — The Commons

Implementation: canonical `/commons`; guarded `/chat` and `/crossroads` compatibility redirects preserve the first valid bounded `room` slug. There are no external redirects. Existing session and Chat role checks still apply. Pathways, shared desktop/mobile navigation, the chat heading/sidebar/mobile groups, metadata and appearance preview use The Commons. Help remains attached to the canonical page.

The existing `crossroads` card key, built-in room slug/name, database schema and services keep their stable identities. A display-only label maps the known built-in global room to The Commons without changing custom room names or historical message content. Existing Campaign conversations remain available during this pass, until equivalent Convergence access is delivered in Pass 0.4.

Files: navigation/access models and their tests; Commons page and two compatibility pages; chat route/display helper and tests; existing chat workspace/metadata and source tests; appearance preview; page-help route recognition; the Phase 0 disposable production/browser checks; ignored evidence; this report and the bounded AGENTS authorization.

Database/migrations: none. Existing history, authors, timestamps, room and member IDs, deletion state and permissions stay in their original tables. Validation runs only in independently created loopback databases and private storage.

PASS. Validation: 89 focused Chat/navigation/retirement cases; changed-file lint with zero errors; ordinary production build with integrated TypeScript; all 11 disposable production/browser/database groups, including 252 legacy route responses, all role combinations, desktop/mobile/touch navigation, old conversation bookmarks, actual sending/reload/history and 116 current DB service cases. All 403 non-authentication tables stayed exact around retired-route requests. Original messages remained exact after the new test message. The earlier single stale metadata expectation was corrected to the new display label without changing the stored fixture name.

Build `Mm6dfVf9XHdzjrF5KrjMH`, application-input SHA-256 `2a8a224f351f83a6f6ed5d7fdd0ab22a647bdcb3d2deda4096469c10dd6097ee`. No new migration or shared data operation. Private evidence: `artifacts/phase0-convergence/0.2/` and the root Pass 0.2 check logs. The separate pass commit and confirmed push are recorded in the subsequent pass/final delivery history.

## Current communication architecture audit

The existing schema supports exactly three `chat_room.scope` values: `global`, `campaign`, `direct`. Campaign rooms have an explicit `campaign_id`; direct rooms use `chat_room_member` account membership. `chat_message` retains its room/author IDs, immutable timestamps/content, retry identity and soft-deletion metadata. Campaign general rooms are created/synchronized through the existing Campaign services. Direct messages remain account conversations regardless of shared Campaign membership.

The existing services enforce current assigned-role access, Campaign creator/member access and exact direct-room membership. Administrators may moderate global messages and Campaign creators may moderate their Campaign room; administrator role alone does not grant private Campaign or direct-message access. History pagination, bounded user search, duplicate-send reconciliation, message deletion and PostgreSQL LISTEN/NOTIFY with SSE already exist. Campaign membership removal publishes directory/session invalidation. The existing client reconnects and reloads authorized history.

There are no attachment columns, attachment endpoints, persistent unread/read-state records, separate session channels, IC/OOC channel types or G.O.D.-private Campaign channels in this schema. Those capabilities are not invented for Phase 0. Existing real-time notifications and message/history behavior are preserved and tested where supported.

## Pass 0.3 — Convergence foundation

Pass 0.2 was committed and pushed as `8e38becae141d7d892067142d8c7543c3d411700` before this implementation began.

Implementation: authenticated `/convergence`, `/convergence/play`, `/convergence/god`, `/convergence/god/prepare` and `/convergence/god/run-active`. Every authenticated account, including an account without roles, receives exactly one Pathways card. The existing all-role six-card layout is extended using the shared design system. Shared navigation, breadcrumbs, return links and contextual help recognize Convergence.

Both entry choices are always visible. Player and G.O.D. selectors call the existing `listPlayerCampaigns`, `listCharactersForCampaign` and `listGodCampaigns` readers, with fresh session/role checks. Only the selected account's Campaign memberships and Character assignments, or its G.O.D.-owned Campaigns, are used. Forged or malformed IDs are rejected server-side. Selecting an entry creates no roles or memberships. An administrator without G.O.D. permission sees an explanation, while existing administrator review/management remains in Heavens; it does not gain private preparation authority.

Player gameplay, Prepare and Run Active are honest placeholders. No legacy workspace is imported, no Session or runtime is loaded, no record is duplicated and no gameplay action is offered. Character creation/management remains in Realms; Campaign/catalog administration remains in Heavens. This conservative G.O.D.-owner interpretation follows the existing runtime authority boundary rather than turning administrator catalog review into live gameplay authority.

Files: Convergence server pages/layout/shared foundation component/CSS; pure selection/route helpers, server service and regression cases; existing Pathways/navigation models and tests; the six-card CSS; current role navigation and page-help; expanded owned browser checks; this report. No database or migration changes.

PASS. Validation: all 92 focused Chat/navigation/Convergence cases; changed TypeScript lint with zero errors (the explicitly supplied CSS path has no ESLint configuration); ordinary production build with integrated TypeScript; all 12 owned production/browser/database groups and 116 existing DB service cases. Browser checks cover every account-role combination and anonymous requests, both entries, eligible and empty selectors, exact selected Character, forged IDs, owner-only G.O.D. selection, unchanged role assignments, desktop and 390px layouts, and preserved retirement restrictions. Mobile Player and desktop Run Active screenshots were visually inspected. Build `94uGonNTSNcEVW2fKBIqA`, application-input SHA-256 `1116d8ef3da4be0634c515a8d9588d9fce84d4ab3b84afc2c738458ffb41249a`.

Retained initial refusals: one browser selector matched a hidden Character option; another matched both the page and workspace-card headings. Their corrected selectors target visible content and heading level without changing assertions or deadlines. The first run also exposed the service's uncaught anonymous-session error; it now performs the same direct login redirect as the layout, and all anonymous child routes pass. Earlier receipts remain in the ignored evidence folder; only the completed final run is counted. Browser emulation does not establish physical-device or owner acceptance.

## Pass 0.4 — communication separation

Pass 0.3 was committed and pushed as `e4e4bd0c9acbcd16d6fbce4e5db8dc6e4a70868a` before this implementation began.

Implementation: `/convergence/communication` uses the existing authorized Chat directory to select a Campaign. Its existing channels work without creating or loading an active gameplay Session. The same Chat workspace renders either Commons global/direct rooms or the selected Campaign's rooms. Player/G.O.D. foundations, the landing page and shared Convergence navigation link to it. Old authorized Campaign-room bookmarks through `/chat`, `/crossroads` and `/commons` redirect to the exact Campaign and stable room slug in Convergence. Unknown/private selections never expose an unauthorized room. DMs remain account conversations in Commons even when their participants share a Campaign.

The new scoped Server Actions authenticate through the original error/session wrapper and validate the requested destination, room scope and exact Campaign ID before calling the original transactional history, exact-message, post, deletion, directory or direct-message operations. Current role, creator/member and direct-member authorization is reused. A multi-Campaign account cannot supply another Campaign's room to the selected Campaign context. Existing unscoped actions/services remain available for legitimate shared infrastructure, with their original authorization intact.

SSE retains its dedicated PostgreSQL LISTEN connection, generic invalidations, session-revocation notifications, history reconciliation and cleanup. Initial authorization and the post-LISTEN race check include destination scope. Every matching invalidation, directory update and 20-second heartbeat rechecks the unexpired session and current room permission. Pending message IDs are bounded at 64; overflow asks the existing client to reconcile authorized history. Revoked clients close and their normal error/directory handling clears private state. No message content travels in the invalidation payload.

Offline recovery now opens a fresh subscription on the browser's `online` event. Its normal ready/history reconciliation recovers message fetches interrupted during the outage. Interrupted callback promises are contained while the stream's existing retry and fresh online reconciliation remain responsible for recovery. There is no polling or new message engine.

Files: Commons and new Convergence communication server pages; existing Chat workspace; scoped Chat action/service adapters; the extracted unchanged authentication/error wrapper; pure destination filters/routes and tests; existing bootstrap/subscription scope checks; live route/client; navigation/help/contextual links; expanded disposable browser/security checks and source-boundary tests. Database/migrations: none. Original message/room/member tables, IDs, Campaign associations, timestamps and moderation metadata remain in place.

PASS. Final validation: all 95 focused cases; changed TypeScript lint with zero errors; normal production compilation/typecheck; all 15 owned runtime groups, 252 retired-route checks, unchanged 403 non-auth tables around those checks, and 116 current DB cases. Multiple-account tests cover live global/DM/Campaign messages, exact old-room redirects, actual forged Server Action rejection with zero inserted records, scoped history/message/deletion denials, outsider administrator and legitimate administrator/Player membership behavior, no-session Campaign communication, offline and terminated-listener reconnection, membership-only revocation without logout or a revocation notification, and preserved full original message/room/member rows including deleted-message metadata. Native-touch emulation and both 390px/desktop viewport geometry pass. Both final Campaign chat screenshots were visually inspected. Build `pt7lkHdLGcoGVW-8eYWY4`, application-input SHA-256 `560d5ecd7dcf3c5839eb33b4abf0914a9312185fd0e90d87230c9d042676e496`; fresh working-byte comparison matches the completed receipt. No shared data or owner service was used.

Retain the first source-test refusal after extracting the unchanged central authentication wrapper, and the first production typecheck refusal from a fixture calling the existing Campaign-room synchronizer with positional arguments. The source assertion now checks the shared wrapper and the fixture uses the original structured argument. Build reuse additionally requires a matching completed-build hash/ID receipt, and the harness checks current application bytes again before reporting success.

Other retained browser refusals: rapid cross-room test sending hit the unchanged one-second rate limit, while the observer could match the retained composer draft. The observer now requires persisted history and respects the rate interval. A forged-action assertion incorrectly expected `ACCESS_DENIED` for a nonmember; the original non-disclosing policy returns `ROOM_UNAVAILABLE`/404, while an authorized room in the wrong destination returns 403. The tests now assert those distinct original policies and zero inserted messages. The offline test separately exposed the interrupted-fetch recovery gap corrected above. A duplicate Campaign Communication breadcrumb was removed and has an executable regression assertion. Original failed receipts remain separate from the completed final run.

Visual review also found that the existing standalone chat frame added a full viewport below Convergence's navigation. Campaign chat now uses the remaining body flex space, so sending does not scroll the header out of view. This is scoped to Campaign chat; the original Commons frame remains intact. Final desktop and phone full-page geometry and screenshots verify the correction.

## Pass 0.5 — combined review and closeout

Pass 0.4 was committed and pushed as `22fbdcc43df05ddafb1cb32b1a2c0a04937185e0` before this review began. The final Pass 0.5 commit and exact push receipt are published in [draft PR #10](https://github.com/Revty79/serrian-tide-website/pull/10) and the owner's completion message; the commit containing this report cannot contain its own SHA.

The combined owned browser journey follows the actual six-card Pathways directory through G.O.D. Campaign selection, Prepare, Run Active, Campaign communication and return navigation; follows a Player's exact assigned Character to Campaign chat; and checks the phone navigation and roleless account experience. The complete earlier retirement/website/communication/security/database journey is repeated against a fresh owned database. Existing World creation and terrain fixtures, the actual saved World/Atlas renderer and populated Character editor are exercised by the parent journey. No shared World or paused Earth authoring is performed.

The first whole feature-suite run passed 3,217 of 3,218 cases. Its one refusal came from an authorization source test still expecting the old authorizer argument list and inline location of the session query. The assertion now checks the scoped authorizer and actual `confirmAccess()` call after LISTEN; all five targeted revocation cases pass. A second run had loaded the old textual-order assertion before its edit; that refusal is retained. The final full run passes all **3,218 cases in 418 feature files**, with no skipped or cancelled cases. Full `npm run typecheck` passes. Full `npm run lint` passes with zero errors and the single inherited unused `LoreFamily` warning in `scripts/worlds-stories-checks.ts`; final changed-file lint also passes.

The first combined browser observer counted entry links before the roleless account's client navigation completed. It now waits for the visible Convergence heading before counting the two choices. Original completed account-matrix checks already passed for that account. The corrected final journey passes all **16 runtime groups**, including 252 retired-route responses, 403 unchanged non-auth tables around retirement checks, 116 current DB service cases, desktop/phone/native-touch navigation, live global/DM/Campaign traffic, offline and terminated-listener recovery, actual forged Server Actions and membership-only revocation. Both six-card Pathways screenshots and the prior Campaign/Player/G.O.D. screenshots were visually inspected. Initial/invalid receipts remain separate from final completed results.

Final normal production build `8YuqfstnbtAHEwaxebAcJ`, application-input SHA-256 `0757d59665a2ae8a78accdbd4505c5fa048b592c156a424460183e92518acc43`. The final harness and an independent post-run hash comparison confirm the current application inputs match the completed build; no errors, skipped browser groups, new migrations, owner database access, owner-service restart or Production deployment are recorded. Owned server/browser/pool/cluster cleanup completed successfully.

Preservation: compared with the 10,896-file pre-Pass-0.2 raw baseline, all **10,872 other original files** are byte-exact outside the 24 intended original-path edits. This includes all **1,517 protected World/Atlas, Tabletop operations, DB/schema, migration, canon data and unmounted legacy-page paths**. All other original files are also covered by the raw comparison. Full room/message/member record checks preserve original IDs, authors, Campaign associations, timestamps, content, participants and deletion metadata around the controlled fixture's new messages. Local and remote `main` remain `d6b0721df0bfa29cd3e91cced1a621f29fc2ef76`.

Reproduction: `npm run validate:unit`, `npm run typecheck`, `npm run lint`; focused checks use `node --import tsx --test src/features/convergence/*.test.ts src/features/navigation/*.test.ts src/features/chat/*.test.ts`. On the authorized Windows test machine set `$env:SERRIAN_PHASE0_PASS='0.5'`, then run `node --conditions=react-server --import tsx scripts/phase0-convergence-disposable.test.ts`. The harness owns random loopback ports, PG18, its runtime/dependencies, private storage and Chrome contexts, and refuses owner port reuse or environment files. Evidence stays ignored under `artifacts/phase0-convergence/`; it includes source/build, route, preservation, unit/lint/typecheck, failure and screenshot receipts. It is not claimed as externally delivered artwork or physical-device acceptance.

No product mechanics or schema changes are added in this integration pass. Its paths are the consolidated report, bounded AGENTS stop checkpoint, combined disposable harness/browser helpers, new integration-journey helper and the existing authorization source assertion. Physical-device, owner and artistic acceptance remain separate from these technical checks.

## Reused services, records and future integration

Authentication continues through `requireSession`, existing Better Auth sessions and current `user_role` assignments. Player selectors reuse `listPlayerCampaigns`/`listCharactersForCampaign`; G.O.D. selectors reuse `listGodCampaigns`. Campaign chat reuses the original directory and creator/member authorization. Direct messages reuse exact `chat_room_member` participants, including the existing bounded private search and conversation creation.

History pagination/cursors, exact-message loading, sending, rate limits, client request identity/idempotency, moderation/soft deletion, archive behavior and LISTEN/NOTIFY publication remain the original transactional services. New adapters add destination validation before those services; they do not create a second store. The existing Chat React workspace retains draft/send/retry, scroll, history and moderation behavior in both homes. Existing global/DM services and the authenticated unscoped live API remain available to legitimate shared consumers.

Pass 0.1 keeps the complete original page implementations in unmounted `legacy-page.tsx` references. Tabletop operations, live APIs, Campaign/Session/Scene/Encounter data, Roll and combat ledgers, effects/damage/checkpoints, Character rules, Skills/Spells, World/Atlas services and their schemas remain available for later authorized evaluation. None are re-exposed through a mounted legacy page. The final source audit and disposable DB preservation checks qualify this statement; Git is not a backup of owner data.

Future Convergence development can use the bounded selection helpers and established permission readers, fill the clearly marked Player/Prepare/Run Active destinations, and use scoped messaging with existing transactions. Any future Session or G.O.D.-private channel must first define its actual data model and server authorization. Phase 0 creates no such channel and no gameplay engine. Phase 1 requires a new owner authorization.

Database/migration impact for all five passes: no new/changed schema, migration, data move, backfill or duplicate record store. Validation replays the existing migrations only into independently created disposable clusters; it never reuses a consumed shared-DEV migration or restart grant. There is no data migration to roll back. Presentation rollback can use earlier reviewed commits while retaining Pass 0.1 retirement; any rollback/activation is a separate operation and was not performed here.

## Known limits and review state

- The original review-branch closeout below is historical. The owner subsequently authorized and required publication to `main`/`origin/main` through the correction above. The five original commits are preserved. This is not a Production deployment; no owner service was restarted and no shared database was accessed.
- No attachment, persistent read/unread, session, IC/OOC or G.O.D.-private channel feature exists in the audited Chat schema. These are deferred, rather than simulated or silently classified. Historical active-Campaign rooms and original archive/moderation policies remain intact.
- Browser validation uses installed headless Chrome and desktop, 390px and native-touch emulation. It does not establish physical-device or owner acceptance, broad renderer/artistic acceptance, or acceptance of the unfinished gameplay placeholders.
- The separately retained historical Build 8 DB suite has three pre-existing failures against a deliberately closed authored-commitment path. Current service suites are used and the closed path is preserved. Those old cases are not described as passing or repaired by Phase 0.
- Normal CI for Pass 0.1 and Pass 0.3 passed. Pass 0.4 normal run `46788938092` passed TypeScript/lint and reproduced exactly the single outdated revocation source assertion above (3,217/3,218); Pass 0.5 corrects that assertion. The Pass 0.1 Ubuntu deployment workflow's retry built successfully, then the pre-existing deployment fixture refused a feature-branch checkout because it requires `main`. No merge/deployment or unrelated infrastructure change is made to bypass that guard. Exact final hosted workflow states are reported with the delivery receipt.
- Atlas/U.S. Pass 2 stays paused at its original checkpoint, including all accepted/parked terrain, native recovery, roadmap and open paired-recovery requirements. This assignment changes no World ownership policy and does not close any Atlas acceptance or backup gate.

## Owner acceptance checklist

Use the reviewed branch in an authorized DEV environment. Use test accounts/Campaigns for message, membership and moderation writes. Production deployment was not performed.

1. **Pathways:** sign in and open `/access`. An all-role account sees Administration, Heavens, Realms, Worlds, The Commons and Convergence. Compare each single-role account; a roleless account still sees Convergence.
2. **Heavens/Realms cleanup:** open Heavens and its Campaign/catalog tools, then Realms and an existing Character. Confirm the old Tabletop menu, console card and Character shortcut are absent and ordinary management still opens.
3. **Retired direct access:** paste `/heavens/tabletop?workspace=scenes`, `/realms/tabletop?character=<own-id>` and `/realms/characters/<own-id>/encounter?combat=<id>`. Existing role guards apply and authorized requests return to `/access`; no old workspace appears. Anonymous requests must authenticate.
4. **The Commons:** enter from Pathways, shared desktop navigation and a phone's Navigate menu. Confirm its heading/labels. Visit `/chat?room=crossroads` and `/crossroads?room=crossroads`; both reach `/commons?room=crossroads`.
5. **Global chat:** choose The Commons built-in room. Send between two authorized accounts, observe live arrival, reload and read earlier messages. Confirm ordinary rate limits and deletion redaction remain.
6. **Private messaging:** use **New Message**, search for an existing test account and open the conversation. Exchange/reload messages. Confirm a third account cannot load it, and a shared Campaign does not move the DM out of Commons.
7. **Convergence:** enter its Pathways card. Confirm both **I'm Here to Play** and **I'm Here as G.O.D.** remain visible for every authenticated account. Return to Pathways.
8. **Player entry:** choose Play, select a Campaign with **Choose Campaign**, then an owned/assigned Character with **Choose Character**. Confirm the selected name, existing Character-sheet link, empty states and future-gameplay notice.
9. **G.O.D. entry:** use a Campaign-owning G.O.D. and confirm only its eligible owned Campaigns appear. A Player or roleless account receives an explanation and gains no role; an outsider administrator gains no private Campaign authority.
10. **Prepare/Run Active:** choose a Campaign, open Prepare, then Run Active. Confirm the selected Campaign survives the link, both screens remain understandable placeholders and no legacy screen is embedded.
11. **Campaign communication:** use **Open Campaign Communication** from a selected foundation, or `/convergence/communication`. Select an eligible Campaign, send/receive/read history and switch channels if available. A test Campaign without a Session must still work. Campaign rooms must be absent from Commons; an old `/chat?room=campaign-<id>-general` bookmark reaches its exact Convergence Campaign/room.
12. **Communication permissions:** copy a Campaign URL to an outsider/different-Campaign account and confirm refusal. Verify a multi-Campaign account sees only the selected Campaign's rooms and a nonmember administrator has no override. Remove a test peer with no assigned Character through existing Campaign management, keep its old chat open, then send from another member: no new message should be disclosed and current access must be removed. Its account DM should still work in Commons. Toggle network connectivity and confirm history recovers.
13. **Worlds/Atlas regression:** enter Worlds, open a test World and its saved map/Atlas view, then return through the existing navigation and Pathways. Confirm original ownership/privacy and saved terrain remain. Leave paused Earth authoring and its retained drafts untouched.

## Publication ledger

| Pass | Classification | Commit | Branch and push |
| --- | --- | --- | --- |
| 0.1 | PASS | `1e388b75a2e73f317153f0b1adb3c7eee878e4cc` | `codex/phase0-pass01-retire-tabletop`, confirmed pushed; also ancestor of PR #10. |
| 0.2 | PASS | `8e38becae141d7d892067142d8c7543c3d411700` | `codex/phase0-convergence-foundation`, confirmed pushed before 0.3. |
| 0.3 | PASS | `e4e4bd0c9acbcd16d6fbce4e5db8dc6e4a70868a` | Same branch, confirmed pushed before 0.4. |
| 0.4 | PASS | `22fbdcc43df05ddafb1cb32b1a2c0a04937185e0` | Same branch, confirmed pushed before 0.5. |
| 0.5 | PASS | Final SHA is published in PR #10 and the delivery receipt. | Same branch; final closeout commit/push follows the completed checks above. |

The previously separate [PR #9](https://github.com/Revty79/serrian-tide-website/pull/9) remains preserved; PR #10 includes that retirement commit and the entire Phase 0 sequence. Neither PR is merged by this assignment.

## Exact changed-path inventory

Paths below are taken from each committed pass, including additions and replacement route wrappers. No existing gameplay or World schema migration is changed.

### Pass 0.1

```text
.gitignore
AGENTS.md
docs/architecture/tabletop-operations.md
docs/operations/tabletop-phase0-pass01-retirement.md
scripts/tabletop-retirement-disposable.test.ts
src/app/characters/character-editor.tsx
src/app/heavens/tabletop/legacy-page.tsx
src/app/heavens/tabletop/page.tsx
src/app/realms/characters/[characterId]/encounter/page.tsx
src/app/realms/realms-dashboard.tsx
src/app/realms/tabletop/legacy-page.tsx
src/app/realms/tabletop/page.tsx
src/features/lifecycle/tabletop-lifecycle-service.test.ts
src/features/navigation/authenticated-navigation.test.ts
src/features/navigation/authenticated-navigation.ts
src/features/navigation/tabletop-retirement.test.ts
src/features/tabletop-operations/combat-ui-removal.test.ts
src/features/tabletop-operations/player-combat-console-source.test.ts
src/features/tabletop-operations/player-tabletop-console-source.test.ts
```

### Pass 0.2

```text
.gitignore
AGENTS.md
docs/operations/convergence-phase0.md
scripts/phase0-convergence-browser-checks.ts
scripts/phase0-convergence-disposable.test.ts
src/app/admin/appearance/appearance-workspace.tsx
src/app/chat/chat-workspace.tsx
src/app/chat/page.tsx
src/app/commons/page.tsx
src/app/crossroads/page.tsx
src/features/chat/chat-interface-source.test.ts
src/features/chat/chat-interface.test.ts
src/features/chat/chat-interface.ts
src/features/chat/chat-routes.test.ts
src/features/chat/chat-routes.ts
src/features/guidance/page-help.ts
src/features/navigation/access-directory.test.ts
src/features/navigation/access-directory.ts
src/features/navigation/authenticated-navigation.test.ts
src/features/navigation/authenticated-navigation.ts
src/features/navigation/tabletop-retirement.test.ts
```

### Pass 0.3

```text
docs/operations/convergence-phase0.md
scripts/phase0-convergence-browser-checks.ts
scripts/phase0-convergence-disposable.test.ts
src/app/access/access.module.css
src/app/authenticated-navigation.tsx
src/app/convergence/convergence.module.css
src/app/convergence/foundation-page.tsx
src/app/convergence/god/page.tsx
src/app/convergence/god/prepare/page.tsx
src/app/convergence/god/run-active/page.tsx
src/app/convergence/layout.tsx
src/app/convergence/page.tsx
src/app/convergence/play/page.tsx
src/features/convergence/foundation-service.ts
src/features/convergence/foundation.test.ts
src/features/convergence/foundation.ts
src/features/guidance/page-help.ts
src/features/navigation/access-directory.test.ts
src/features/navigation/access-directory.ts
src/features/navigation/authenticated-navigation.test.ts
src/features/navigation/authenticated-navigation.ts
```

### Pass 0.4

```text
docs/operations/convergence-phase0.md
scripts/phase0-communication-checks.ts
scripts/phase0-convergence-browser-checks.ts
scripts/phase0-convergence-disposable.test.ts
src/app/api/chat/live/route.ts
src/app/chat/actions.ts
src/app/chat/chat-workspace.tsx
src/app/chat/chat.module.css
src/app/chat/scoped-actions.ts
src/app/commons/page.tsx
src/app/convergence/communication/page.tsx
src/app/convergence/foundation-page.tsx
src/app/convergence/page.tsx
src/features/chat/chat-action.ts
src/features/chat/chat-home.test.ts
src/features/chat/chat-home.ts
src/features/chat/chat-interface-source.test.ts
src/features/chat/chat-live-connection.tsx
src/features/chat/chat-live-source.test.ts
src/features/chat/chat-runtime.test.ts
src/features/chat/chat-service.ts
src/features/chat/scoped-chat-service.ts
src/features/guidance/page-help.ts
src/features/navigation/authenticated-navigation.test.ts
src/features/navigation/authenticated-navigation.ts
```

### Pass 0.5

```text
AGENTS.md
docs/operations/convergence-phase0.md
scripts/phase0-convergence-browser-checks.ts
scripts/phase0-convergence-disposable.test.ts
scripts/phase0-integration-checks.ts
src/features/authorization/live-session-revocation.test.ts
```
