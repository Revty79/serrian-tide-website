# Convergence Phase 0 restructuring

Owner assignment: 1 December 2026. Work proceeds sequentially through Passes 0.2–0.5 on `codex/phase0-convergence-foundation`, starting from the separately pushed Pass 0.1 commit `1e388b75a2e73f317153f0b1adb3c7eee878e4cc`. Each pass is committed and pushed before implementation of the next. No gameplay rebuilding, owner-service restart, shared/Production database operation or Production deployment is authorized. Atlas authoring remains paused.

## Pass 0.1 — legacy retirement

PASS. See the [complete original inventory and receipt](tabletop-phase0-pass01-retirement.md). Original Heavens/Realms page implementations remain unmounted; the two Tabletop routes and old Character encounter bookmark authenticate and redirect to `/access`. Navigation and both legacy breadcrumbs remain absent. Full original mechanics, services and records are preserved.

Prerequisite verification for this assignment: clean local/origin commit parity; 16 fresh executable navigation/route-boundary unit cases passed; fresh authenticated direct/deep requests against the preserved production build returned to Pathways. The original final receipt records 3,210 feature cases, 116 current DB cases, 252 route checks and preservation of 403 non-auth tables. Normal hosted CI and environment-recovery CI passed. The Ubuntu workflow had a package-index timeout and was retried; its final state is recorded in the delivery report. A redundant whole-harness replay was interrupted; its partial output is not counted as a completed test. Only its owned processes/cluster were stopped before the targeted prerequisite replay.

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

## Remaining authorized sequence

Pass 0.3 will establish authenticated Convergence selection/placeholder foundations without importing a legacy workspace. Pass 0.4 will place existing explicitly Campaign-scoped conversations in Convergence while community/direct conversations remain in The Commons. Pass 0.5 will verify the combined result and add the final owner acceptance checklist, exact pass commits, preservation and test receipts. These sections are updated only after the corresponding pass is implemented and verified.
