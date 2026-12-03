# Atlas V2: ownership and independent Campaign continuities

## Authority, scope and current checkpoint

The owner's Major Implementation Pass 1 authorizes six sequential passes on `main`: 1A architecture, 1B ownership/entitlements, 1C Campaign Builder association, 1D independent continuities, 1E selective imports, and 1F combined verification/signed release. It covers roadmap stages A0–A2. The reference baseline is `0c2d9cd5f15ff11711ae3ee2269984ce492ef998`; implementation starts from synchronized `732dcdaff46c4fca4f0aae2b10a686401cfb4b54`, retaining the subsequent shared-card and immediate-selection corrections.

**Major Pass 1 accepted; Major Pass 2 is in progress.** The owner accepted `1bb215aea7d544e3012ddad63ddef5eb0a6eb14a` and authorized all six 2A–2F passes plus the permanent guided migration supplement. The [map architecture and measured checkpoints](atlas-v2-maps.md) record the new independent Phaser foundation and map persistence; editor, recovery/artwork and final qualification remain ongoing. The [content coverage register](atlas-v2-content-coverage.json) preserves the Major Pass 1 reconciliation of every table in the earlier [source/field inventory](atlas-convergence-source-inventory.json). The [Major Pass 1 roadmap and receipts](../operations/atlas-v2-major-pass-1.md) retain its historical evidence and boundaries.

The owner designated the existing **The Test World** on DEV for development testing. A read-only repeatable-read check identified exactly one active record, `dedb1358-b5f5-49f6-ab5f-443b01a204e9`, at revision 1, with 168 applied migrations through 0167. This identifies the target; it is not a backup, migration grant, restore test or acceptance receipt. Preserve its owner, original identity and unrelated DEV records. Use disposable databases/accounts for security, failure, migration and concurrent-operation tests. Before any shared DEV schema/data transition, verify the actual target and ledger and satisfy the applicable recovery requirements; never substitute Git for a database/private-storage backup.

Major Pass 2 authorizes fresh Phaser map storage/rendering/editing under its own bounded roadmap. Earth, the old Atlas engines/routes and combat remain retired; no RPG Creator reuse, gameplay-rule invention, marketplace or agent Production migration/restoration/deployment is authorized. Complete the full combined 2A–2F and guided-migration assignment, then stop for independent review before Major Pass 3. The owner's deployment command remains `serrian-update`.

## Existing foundations and reconciliation

* `world.owner_id` remains original World ownership. Existing authoring services use World-scoped UUIDs, revisions, original chronology, immutable History/Lore versions, relationship tables, protected-field projections and the central editing-lease boundary.
* `world_campaign_context` already identifies a Campaign, original World, source timeline, historical starting year, creator, revision and retained removal. Its unique Campaign/World/timeline relationship, `world_campaign_home`, private `world_authoring_selection` and append-only `world_campaign_context_change` remain authoritative. They currently require matching World/Campaign ownership; they are **not** independent content inheritance.
* World System Canon already exists: administrator-only `changeWorldCanon`, fresh session/role checks, exact request receipts and ordered `world_access_audit` decisions. `readWorldCanon` is the single status reader. Current System Canon Worlds are ordinary/read-only publications; primary timelines are a separate concept. Reuse this administration/audit model rather than inventing a second Canon flag or silently changing owners/publication.
* Existing personal Canon copying has durable preparation, UUID mappings and ordinary/private projections. It is not a complete Campaign inheritance implementation: its geographic projection deliberately drops foreign commerce/Lore links and does not cover all 33 narrative families. Do not call it and claim complete Campaign continuity.
* Towns/Shops use UUID World definitions and separate integer Campaign runtime identities. A World Shop has one identity with multiple entrance links. Existing gameplay commerce, inventory, accounting, NPC constructors and Tabletop preparation remain authoritative; Source names never establish identity.
* The prior [Town/Shop reconciliation](worlds-town-shop-unification.md) correctly rejected an unsolicited legacy conversion wizard at that time. This new assignment explicitly authorizes a deliberate, versioned World-to-Campaign bridge. It does not authorize adopting unrelated records by name or copying live state.

## Authoritative layers

| Layer | Authority and behavior |
| --- | --- |
| Original definitions | Existing `world` and family tables; creator/collaborators retain established permissions. Campaign edits never target these rows. |
| Source versions | Immutable, bounded, content-addressed snapshots of an authorized source timeline and its closed dependency graph. A timestamp or pointer to a mutable current row is insufficient. |
| Campaign association | Existing context/home/selection/change records. One continuity extension is keyed by the existing context ID. No second Campaign–World association system. |
| Campaign definitions | A separate materialized World under that context, with independent UUIDs and existing World authoring models/services. Source identity/version and original creator are retained in lineage. |
| Inherited/modified content | Stable source-to-local mappings and accepted source versions; compare current local definitions to the last accepted local baseline to detect changes. |
| Campaign-created content | Ordinary local World records without a source mapping; full existing authoring workflows, stable local IDs and no original-World publication. |
| Gameplay records | Existing Campaign Town/Shop/Place/Character/catalog services and IDs. Explicit bridge receipts connect definitions to these records; no parallel runtime. |
| Temporary play/history | Existing Session, Scene, Encounter, reveals, immutable roll/commerce/award history and persistent Character state. No automatic promotion to World canon. |
| Future distribution | Typed content/version/dependency/rights descriptors. No storefront, payment receipt, price, subscription or invented license agreement. |

## Ownership and authorization matrix

| Actor/capability | Original World | Campaign use / imports | Campaign continuity | Publishing / redistribution |
| --- | --- | --- | --- | --- |
| Original owner | Established owner access and editing/Canon rules | Own source, subject to dependency rights | Only their own Campaign management authority or an explicit continuity editor grant | Can prepare authorized source versions and issue manual World-use grants; no automatic third-party redistribution rights |
| System Canon audience | Existing ordinary read-only access | Campaign managers may use authorized ordinary Canon content without purchase | Their own independent continuity | No ownership or original edit grant |
| Explicit usage recipient | No implicit collaborator/editor role | Only the grant's valid World/version/protection scope | Their own Campaign, with retained lineage | No implicit export/redistribution license |
| Original viewer/editor | Existing invitation scopes and protected-content permission | Viewing/editing alone is insufficient | No automatic access to another Campaign | No usage or distribution right inferred from collaboration |
| Campaign creator/manager | No original ownership acquired | Must pass source-use and dependency checks | Existing G.O.D./administrator Campaign-management authority; independent original-World edit rights unnecessary | Cannot publish another creator's World or privately acquired assets |
| Explicit continuity editor | No automatic source access | Cannot self-grant source licenses/import rights | Existing scoped World collaboration, expressly authorized by the Campaign owner | No independent license or sharing entitlement |
| Player / Campaign member | Only independently granted ordinary source access | Membership grants no independent World-use entitlement | Existing revealed gameplay projections; no World editor or G.O.D. notes by membership alone | No implicit publication |
| Administrator | Existing deliberate read-only review; only administrators designate System Canon | Canon classification does not erase creator attribution or asset rights | Existing explicit administrative review, not owner impersonation or ordinary Player escalation | Review is not a commercial license |

Fresh server authorization is required for direct APIs/actions, publication, preview, initialization, import, grant management and the gameplay bridge. A guessed World/context/Campaign/version/local-record ID must not broaden access. Revalidate after slow work and before commit/response. Losing Campaign-management authority or an editor invitation must close access, including cached responses. Creator ownership of the source does not confer access to a G.O.D.'s private derivative continuity.

## Usage grants and conservative policy

Preserve the existing World Canon audit as the System Canon authority. Add a World-specific grant ledger with stable grant ID, source World, recipient account, issuing owner, source kind, version/release scope, ordinary/protected scope, status/revision, timestamps and immutable changes/request receipts. Source owners manage their grants; ordinary collaborators cannot grant licenses. Existing legitimate same-owner associations have an explicit compatibility path and must not be discarded or automatically licensed to unrelated accounts.

Default grants cover authorized ordinary source versions. Protected source material requires an explicit permitted scope; a private source version must not become public because a World is attached to a Campaign. A source version prepared for authorized recipients does not itself change original World visibility or designate System Canon. Ownership permits private snapshots for the owner's own Campaigns. Canon's already published ordinary source can be pinned without a purchase. Other creators deliberately prepare releasable versions; grants do not expose their unpublished private drafts.

Grant revocation/withdrawal blocks new associations and new source imports. It does not delete acquired Campaign content, its lineage, or historical gameplay. Existing private Campaign work is retained; actual upstream copyright/source-rights restrictions still use the existing rights system. Do not invent final purchased-license revocation, expiration, transfer, refund or redistribution terms. Future verified purchase providers may supply the same entitlement decision/provenance contract without changing continuity storage.

World permission is not an entitlement to every referenced catalog entry or asset. Dependency checks distinguish source-owned, System Canon, explicitly authorized, restricted, unavailable and changed content. Reuse existing Campaign catalog grants/discovery and source-rights reviews. Missing rights block the affected operation/record, with a privacy-safe explanation; they never create a fake purchase or silently copy restricted data.

## Source snapshot and materialization contract

### Implemented entitlement boundary (1B)

Migration `0168_world_usage_entitlements` adds only `world_usage_grant` and its append-only `world_usage_change` ledger. Existing World ownership, Canon decisions, collaboration, contexts and all older table definitions remain unchanged. Grants are unique per source World/recipient, issued only by the current source owner under a current request session, revision checked, serialized on the source World and deduplicated by exact request/hash. They retain actor, reason, before/after, protection scope and optional release UUID restrictions. The only supported issuance source is `manual-owner`; there are no payment records. Bounds are 200 retained grants per World, 30 accepted decisions per actor/minute and 50-row inspection/history pages.

Worlds → open original World → Manage access → Campaign usage grants exposes issue, inspect, change, revoke and history controls. Exact registered usernames avoid a public account search. Retained local packets support exact retry, export and deliberate discard. A release restriction is a scope filter; later release capture/preview/application must establish that each actual release belongs to the source and is deliberately published. An empty restriction means all authorized published releases, never private drafts. An old schema reports required readiness for these controls while original World workflows remain usable.

`assertWorldUsage` reuses current roles, sessions, original ownership and `readWorldCanon`; it does not confer original viewing/editing. `lockWorldUsage` supplies the World lock for subsequent transactional capture/application. Own private usage retains the existing display/modify source-rights policy; external distribution requires existing recipient/output/editable-data approval. `checkWorldUsageDependencies` reuses catalog master and actual retained Campaign assignments, separately checks versioned artwork associations/recipient rights and returns bounded descriptors without catalog bodies or private filenames. Source-creator ownership is not recipient authorization. Administrator catalog review retains its existing master-access policy; it does not designate World Canon.

Validated by 11 focused policy tests and 11 disposable database groups, including the populated 0167 upgrade, real collaboration/Canon services, forged actors/Worlds/Campaigns, independent dependency rights, exact retries, stale/competing requests, expiry/role loss, rollback and immutable audit refusal. Full inheritance, published snapshots and final end-to-end/release qualification are not claimed at this checkpoint.

1. Select an authorized original World, effective source timeline and ordinary/protected release scope. Reject a Campaign derivative as an implicitly redistributable original.
2. Capture under an appropriate consistent transaction/World lock. Use existing effective History/Lore heads, chronology/calendar versions, geographic privacy and protected-field projections. Include actual structured fields and permitted relationships, not names alone.
3. Capture immutable content/version/dependency descriptors and bounded payload blobs. Reuse unchanged blobs across revisions; do not duplicate artwork or numerical arrays. Preserve source creator, source entity/version and timeline independently of the local author.
4. Separate transferable non-Atlas definitions from immutable legacy map/asset association descriptors. Retain exact source identities/versions/metadata for future Atlas adoption; do not manufacture replacement geometry or reactivate native authoring.
5. Preview family/record counts, authorization, dependencies, exclusions, baseline, existing Campaign state and any proposed gameplay materialization. Do not expose unauthorized record bodies or metadata. Return bounded/paginated summaries.
6. Bind the approved plan to actor, Campaign/context, source World/timeline/version, input hash, entitlement revision and expected continuity revision. Validate the dependency closure again on application.
7. Allocate stable local identities and materialize supported definitions into the separate World using existing schemas/codecs and same-World constraints. Preserve structured JSON references, date sources, relationships and required historical pins. Never replace narrative text merely because it resembles a UUID.
8. Register association extension, identity/version mappings, initial local baselines and exact receipts atomically. Publish ready state only after the chosen authorized graph is complete. Fail/rollback safely on partial work; retry the same request without duplicates. Any staged processing must expose explicit pending/progress/recovery rather than a partly usable World.
9. Open that World's **existing** authoring interface with a conspicuous Campaign/source/baseline banner. Clone scope, not the source World, supplies every read/write target. Existing leases, validation, drafts, archive/restore and ordinary/private projections remain effective.

Source snapshots have finite row/byte budgets, indexed record lookup and pagination. Over-budget capture must refuse before exposing an incomplete baseline, retain the previous accepted version and explain recovery. No permanent background worker or second application server is required. Measure representative creation/import/loading/storage behavior in 1F.

### Additive schema extension

Migrations 0168 and 0169 implement the entitlement, source snapshot and independent initialization foundations and pass populated disposable upgrade checks. They remain unapplied to shared DEV/Production. Gameplay mappings and selective import decisions follow in 1D–1E; full family coverage and final qualification remain 1F work. See the pass report for the exact verified scope.

* `world_usage_grant` / `world_usage_change`: explicit manual usage authority and immutable grant history, separate from collaboration and System Canon decisions.
* Source snapshot header, content-addressed payload and per-source-record/version/dependency tables: reproducible release scope, hashes, source creator and stable descriptors; immutable accepted data.
* `world_campaign_continuity`: one extension keyed by `world_campaign_context.id`, pointing to the independent World and accepted source baseline; classification/name/description/divergence, state and optimistic revision. Do not change the source association's World/timeline identity into the derivative's identity.
* Continuity identity/content acceptance maps: unique context/source identity to local identity, accepted source versions and accepted local fingerprints. New local records remain authoritative in existing World tables.
* Continuity operation/import decisions: exact request hash, actor, expected/resulting revisions, accepted/retained/deferred records, conflicts and recovery receipts.
* Gameplay identity map: unique context/local definition/target family to existing Campaign runtime ID and accepted definition version. Preserve historical mappings; never infer them by equal names.

Keep every original migration byte-identical. New migrations must be non-destructive, tested from fresh and populated old schemas and fail closed for incompatible ledgers. Existing raw original-World reads must remain safe during staged rollout; new capabilities explicitly report required migration readiness. `serrian-update` retains its current compatibility/preflight policy and does not silently migrate the owner's database.

## Campaign association and compatibility lifecycle

Campaign creation/management stay in Heavens. Worlds owns original and Campaign-specific authoring. Convergence consumes authorized gameplay identities. Retain mapless Campaign creation and mapless Sessions.

The Builder and existing settings integrate an authorized World selector, source timeline/starting context, Primary Timeline / Alternate Timeline / Alternate Reality / Independent Continuity classification, continuity name/description and optional divergence. **All classifications are independent**, including Primary Timeline. A classification never edits or creates a timeline in the original World.

Preserve multiple contexts and an explicit home. Preview before initialization. Preserve all existing Towns, Shops, Characters, Sessions, history and namesakes; materialize only through stable maps. Existing contexts without continuity extensions remain retained and require an explicit reviewed initialization/adoption path rather than automatic destructive conversion. Original World creation with selected owned Campaigns must use the same independent initialization contract, not leave new legacy-only links.

Legacy association endpoints must not bypass entitlement/preview/initialization checks. Removal uses explicit archive/detach semantics and keeps the independent World, runtime records, source mappings, original context audit and historical references. Restoring a retained context must not duplicate it. Home changes retain their original revision checks. A withdrawn source or revoked grant must not strand already acquired Campaign history behind a mutable source read.

## World-to-gameplay bridge

| World definition | Existing Campaign authority | Bridge requirements |
| --- | --- | --- |
| Settlement/profile UUID | `town` integer ID and existing Town validation | Idempotent mapping; source category/description/location/notes within existing bounds; no name matching or existing-town overwrite |
| Place/building UUID | Existing Campaign Town Place records | Same-Campaign Town relationship and original place constructors; full World definition remains in Worlds |
| Shop UUID and entrances | Existing `shop`, Town memberships, offerings, staff and commerce | One Shop per mapped definition per continuity; preserve entrance relationships and Campaign isolation; original creation/accounting rules |
| Offering | Existing catalog authorization and Shop offering services | Validate current legitimate item access; initialize only new runtime stock through existing rules; imports never reset current stock, cash or transactions |
| Individual / historical resident | Existing Race/Creature NPC constructor and Campaign Character IDs | Narrative Individuals have no mechanical Race/Creature origin. Require an explicit authorized existing origin or an explicit existing NPC binding; reuse constructor/defaults, do not infer mechanics or copy live Characters |
| Catalog reference | Existing catalog/master and Campaign authorization | Stable dependency/version/provenance descriptor; no new catalog engine or permission inferred from a World grant |
| Legacy map binding | Version-pinned association descriptor | Future Atlas only; no tactical map or legacy authoring revival |

The existing Campaign Town–Shop membership currently has a one-Town-per-Shop uniqueness rule, unlike the approved permanent multi-entrance World Shop model. Reconcile this deliberately in the bridge: retain one Campaign Shop's inventory/accounting identity across its authorized entrances, preserve same-Campaign constraints, and test existing and multi-entrance commerce paths. Do not quietly create separate Shop balances for one magical Shop.

Existing runtime field capacities and validation remain authoritative. If a World definition cannot fit a runtime field, require a clear explicit gameplay representation/binding rather than truncating data or inventing rules. Preserve the complete World definition and source attribution. Updating a definition is separate from overwriting live state; any reconciliation must use existing services and explicit safe field scope. Never copy HP, Mana, effects, XP, Player inventory, past transactions, rewards or unrelated Campaign history.

## Selective update lifecycle

Updates are deliberate, authorized discovery of a newer source snapshot, never background synchronization. Compare stable source identities/version hashes against each entry's accepted source version and compare current local content with its accepted local baseline.

* New source records may be selected independently, with an explicitly reviewed authorized dependency closure.
* Changed source / unchanged local records can be adopted deliberately. Preserve independent IDs and immutable old versions.
* Both sides changed: record a conflict; offer retain Campaign, defer, or explicitly confirm source adoption. No arbitrary narrative/structured automatic merge.
* Source archive/removal: show the authorized source change and retain acquired local records/history by default. No source deletion cascade into Campaign or gameplay data.
* Repeated acceptance of the same version is a no-op with the same identity mapping; stale revisions and reused request IDs with different bodies refuse.
* Failed dependency/authorization/concurrency checks leave the whole selected operation unchanged and retryable. Revalidate rights, scope and versions before commit.
* Preserve Campaign-created records and unrelated modifications. Audit actor, source versions, selected updates, conflicts/decisions and resulting continuity revision.

Worlds hosts source version preparation, Campaign continuity authoring and import review. Reuse its actual record editors and History/Lore version machinery. Convergence sees only the correct Campaign's established Town/Shop/Place/NPC IDs and permitted reveals; membership is not World-editor access, including accounts with multiple roles.

## Major Pass 2 integration contract

Future Phaser editing must receive a server-authorized scope identifying original World or continuity context, independent World ID, Campaign ID where applicable, actor permission/lease fence, expected revision, inherited source baseline and permitted versioned dependencies. Every new map has a stable identity owned by that scope. Source maps and Campaign maps have independent immutable revisions with explicit lineage/import decisions.

Maps associate with existing local geography, settlement, place, individual and History identities. Map/asset descriptors preserve original identity, version/hash, creator and usage scope. Source metadata is not permission to fetch private asset bytes. Future Convergence consumption uses read-only authorized projections pinned to the intended Campaign/map version, with existing reveal/privacy filtering.

Physical calibration is separate from artwork resolution. The default tactical square is **3 feet by 3 feet**. Mechanical geometry and physical dimensions must not depend on sprite pixels or artwork bounding boxes. This contract does not implement grid movement, collision, combat, a renderer, map storage or Phaser installation.

Do not reuse any abandoned standalone RPG Creator code, Godot project, asset, sprite, tileset, animation, format or architectural dependency. Phaser is the approved future free framework; implementation requires the next owner authorization after this pass is reviewed.

## Verification and release requirements

Target intermediate tests at the changed authority/schema/inheritance/bridge/import paths. Preserve existing source/canon/collaboration, Campaign, Character, commerce, chat, mapless noncombat and retired-engine boundaries. In 1F demonstrate the full lifecycle with creator, two independent Campaign G.O.D.s, administrator, Player and outsider accounts; test actual interfaces, forged/direct requests, dependency revocation, retries, stale/concurrent edits and transaction failures. Update every coverage row with actual evidence and limitations.

Only the final exact-main implementation with all four required latest-attempt workflows/jobs/steps, production/recovery/deployment regression, immutable published image and cryptographic provenance can be reported eligible for `serrian-update`. A push or uploaded candidate is insufficient. Preserve backups, compatibility checks, owner confirmation, health and rollback. Do not deploy to the homeserver. The exact uninspected older backup remains separately unverified.

## Open product policy / explicit exclusions

Final commercial licensing, purchased-license revocation/transfer/refunds, pricing, creator payouts, redistribution and bundle sales remain unresolved and unimplemented. Current manual World-use grants and descriptors are private-use foundations, not simulated transactions or final contracts. Future purchasing must supply authenticated entitlements and dependency rights.

Legacy graphical maps, numerical terrain, artwork libraries and native spatial operations are retained references/metadata, with the exact future Map V2 integration boundary recorded in the coverage matrix. Their authoring stays retired. Narrative definitions are not automatically mechanical Races/NPCs, and temporary gameplay is not automatically permanent canon. Any implementation-specific limitation must remain explicit; do not label a missing non-Atlas content family complete.


## Combined verification contract (1F)

Source imports use the same domain constraints as local authoring: retained geographic ancestry, active dependencies, immutable elapsed-day origin and used dating-system epoch/numbering cannot be reinterpreted silently. Configured Campaign World identity is a conflict. Deliberate comparison caches only bounded metadata; every page rechecks current source/Campaign/dependency authority and continuity revision, and apply recomputes the entire selected plan. Restricted new catalog/artwork metadata is withheld before review. Independent grant revocation preserves previously acquired content.

The existing deployment workflow tests the already built exact production image in an owned PG18/browser environment. Recovery adds entitlement, populated upgrade/independent restore and near-capacity admission checks. No duplicate local production build or second runtime service is required. Final signed image eligibility is verified read-only through the original updater policy. The expected release ledger is 173; a different actual target ledger requires separately reviewed backup/rehearsal/migration, never automatic updater repair. Detailed measurements, source-preservation proof, explicit family limitations and owner navigation are in the consolidated pass report.
